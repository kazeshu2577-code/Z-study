# -*- coding: utf-8 -*-
"""Z-study 本地声纹克隆 worker（F5-TTS，离线）。

由 electron/main.cjs 用本机 voice-runtime 的 Python 启动：
  stdin 逐行 JSON：{"id":"vc1","text":"...","refAudio":"...wav","refText":"...","out":"...wav","speed":1.0}
  stdout 逐行 JSON：{"event":"ready"} / {"id":"vc1","ok":true,"wav":"...","sr":24000,"dur":6.5} / {"id":"vc1","ok":false,"error":"..."}

模型加载后常驻，后续每句只做推理（首次加载约 20~30 秒，RTX 5060 上每句约 5 秒）。
"""

import json
import re
import os
import sys
import time
import traceback

# 协议输出通道先保存下来：F5-TTS 内部会往 stdout 打很多调试 print，必须重定向到 stderr
PROTO_OUT = sys.stdout
sys.stdout = sys.stderr
try:
    PROTO_OUT.reconfigure(encoding="utf-8")
except Exception:
    pass
try:
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")
except Exception:
    pass

HERE = os.path.dirname(os.path.abspath(__file__))
os.environ.setdefault("HF_HOME", os.path.join(HERE, "hf-cache"))
os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")
# 本机 NO_PROXY 里 [::1] 的写法会让 httpx 解析报错，这里改成合法值
os.environ["NO_PROXY"] = "localhost,127.0.0.1"
os.environ["no_proxy"] = "localhost,127.0.0.1"

import numpy as np  # noqa: E402
import soundfile as sf  # noqa: E402
import torch  # noqa: E402
import torchaudio  # noqa: E402


def _sf_load(path, *args, **kwargs):
    """torchaudio 2.11 默认走 torchcodec 解码，本机 torchcodec DLL 加载失败；改用 soundfile 读取。"""
    data, sr = sf.read(path, dtype="float32", always_2d=True)
    return torch.from_numpy(np.ascontiguousarray(data.T)), sr


torchaudio.load = _sf_load


def emit(obj):
    PROTO_OUT.write(json.dumps(obj, ensure_ascii=False) + "\n")
    PROTO_OUT.flush()


def estimate_seconds(text, zh_rate=1.0, en_rate=1.0):
    """Estimate articulation plus pauses, independently of the reference's UTF-8 byte count."""
    words = re.findall(r"[A-Za-z]+(?:'[A-Za-z]+)?", text)
    han = len(re.findall(r"[\u3400-\u9fff]", text))
    digits = len(re.findall(r"\d", text))
    english = 0.0
    for word in words:
        if word.isupper() and 2 <= len(word) <= 5:
            english += 0.30 * len(word)
            continue
        base = word.lower().rstrip("e") or word.lower()
        syllables = max(1, len(re.findall("[aeiouy]+", base)))
        english += 0.14 + 0.165 * syllables
    if words and not han:
        english += 0.29 * digits
    else:
        han += digits
    pauses = 0.15 * len(re.findall(r"[,，、:：;；]", text))
    pauses += 0.24 * len(re.findall(r"[。！？!?]|(?<!\d)\.(?!\d)", text))
    # Give a sentence that changes language a little room for the intonation reset.
    pauses += 0.06 * len(re.findall(r"[。！？]\s*(?=[A-Za-z])|[.!?]\s*(?=[\u3400-\u9fff])", text))
    rate = en_rate if words and not han else zh_rate
    duration = english / en_rate + han * 0.221 / zh_rate + (pauses + 0.14) / rate
    return min(19.0, max(1.24 if han else 1.02, duration))



# Optional offline English voices. Only a bundled ID is accepted, never a user path.
BANK = os.environ.get("ZS_VOICE_BANK", os.path.join(HERE, "voices-v1"))
VOICES = ("af_heart", "af_bella", "am_michael", "am_puck", "bf_emma", "bm_george")
ANCHOR = "Let's take a moment to think about this. A simple example can make a difficult idea much easier to understand."
_koko = None


def english_audio(text, voice, rate, pause=0.24):
    global _koko
    if _koko is None:
        sys.path.append(os.path.join(BANK, "packages"))
        from kokoro_onnx import Kokoro
        _koko = Kokoro(os.path.join(BANK, "kokoro-v1.0.int8.onnx"), os.path.join(BANK, "voices-v1.0.bin"))
    return _koko.create(text, voice=voice, speed=max(.65, min(1.45, rate)),
                        lang="en-gb" if voice.startswith("b") else "en-us",
                        sentence_pause=pause, clause_pause=pause * .44)


def pitch_audio(wav, sr, ratio):
    # Preserve vocal tract resonances and duration while adjusting the fundamental frequency.
    if abs(ratio - 1) < .002:
        return wav
    import shutil
    import subprocess
    tool = shutil.which("ffmpeg")
    if tool:
        result = subprocess.run([tool, "-nostdin", "-loglevel", "error", "-f", "f32le", "-ar", str(sr),
            "-ac", "1", "-i", "pipe:0", "-af", f"rubberband=pitch={ratio}:formant=preserved:pitchq=quality",
            "-f", "f32le", "pipe:1"], input=np.asarray(wav, dtype="<f4").tobytes(), capture_output=True,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0), timeout=25)
        if result.returncode == 0 and len(result.stdout) > len(wav) * 3:
            return np.frombuffer(result.stdout, dtype="<f4")
    import librosa
    return librosa.effects.pitch_shift(np.asarray(wav), sr=sr, n_steps=float(12*np.log2(ratio)))



def soften_sibilance(wav, sr):
    """Trim harsh high-frequency sibilance when requested by local voice settings."""
    import shutil
    import subprocess
    tool = shutil.which("ffmpeg")
    if not tool:
        return wav
    try:
        result = subprocess.run(
            [tool, "-nostdin", "-loglevel", "error", "-f", "f32le", "-ar", str(sr), "-ac", "1",
             "-i", "pipe:0", "-af", "highshelf=f=4500:g=-3:t=q:w=0.7", "-f", "f32le", "pipe:1"],
            input=np.asarray(wav, dtype="<f4").tobytes(),
            capture_output=True,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
            timeout=25,
        )
        if result.returncode == 0 and len(result.stdout) > len(wav) * 3:
            out = np.frombuffer(result.stdout, dtype="<f4").astype(np.float32).copy()
            if len(out) > len(wav) * .8:
                return out
    except Exception:
        traceback.print_exc()
    return wav


CAST = os.environ.get("ZS_CAST", os.path.join(HERE, "cast-v2"))
FIT = os.environ.get("ZS_FIT", os.path.join(HERE, "cast-fit-v1"))


def load_cast_map(folder=None):
    target = folder or CAST
    try:
        with open(os.path.join(target, "map.json"), encoding="utf8") as fh:
            data = json.load(fh)
            return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def is_cast_voice(voice):
    if not voice or voice in VOICES or not re.fullmatch(r"[A-Za-z0-9-]+", str(voice)):
        return False
    data = load_cast_map()
    return bool(data.get(voice, {}).get("text")) and os.path.isfile(os.path.join(CAST, voice + ".wav"))


def adapt(adapter, req, text):
    voice = req.get("speaker")
    if is_cast_voice(voice) and req.get("trained", True):
        file = os.path.join(FIT, voice + ".safetensors")
        if os.path.isfile(file):
            try:
                with open(os.path.join(FIT, "settings.json"), encoding="utf8") as fh:
                    options = json.load(fh).get(voice, {})
                strength = min(1.25, max(0., float(options.get("strength", 1.0))))
                # Chinese-only training. Keep more of the base pronunciation for English.
                if re.search("[a-zA-Z]", text):
                    strength *= .45
                adapter.select(file, strength)
                return options
            except Exception:
                traceback.print_exc()
    adapter.select()
    return {}


def render(tts, prepare, req, text, ref_audio, ref_text, speed, options=None):
    voice = req.get("speaker", "")
    english_rate = min(1.5, max(.6, float(req.get("englishSpeed") or 1)))
    pitch = min(2., max(.5, float(req.get("pitch") or 1)))
    latin = bool(re.search("[A-Za-z]", text))
    pure = latin and not re.search(r"[\u3400-\u9fff]", text)
    cast_voice = is_cast_voice(voice)
    if cast_voice:
        folder = CAST
        if req.get("alternate") and os.path.isfile(os.path.join(CAST, "alternate", voice + ".wav")):
            folder = os.path.join(CAST, "alternate")
        ref_audio = os.path.join(folder, voice + ".wav")
        ref_text = load_cast_map(folder)[voice]["text"]
    scale = 100
    if options and cast_voice:
        alternate = bool(req.get("alternate"))
        if alternate:
            options = options.get("alternate", {})
        prompt = os.path.join(FIT, voice + ("-alternate" if alternate else "") + ".wav")
        if options.get("text") and os.path.isfile(prompt):
            ref_audio, ref_text = prompt, options["text"]
            scale = min(130, max(100, int(options.get("scale", 100))))
    if voice in VOICES:
        if pure:
            wav, sr = english_audio(text, voice, english_rate, .25 / speed)
            return pitch_audio(wav, sr, pitch), sr
        ref_audio = os.path.join(BANK, voice + ".wav")
        if not os.path.isfile(ref_audio):
            anchor, sr = english_audio(ANCHOR, voice, 1.)
            sf.write(ref_audio, anchor, sr)
        ref_text = ANCHOR
    fixed = None
    if latin or len(text) < 6 or voice in VOICES:
        prepared, _ = prepare(ref_audio, ref_text, show_info=lambda *_: None)
        # Short English insertions between Chinese clauses need a little more room.
        insert = not pure and latin and len(re.findall("[a-zA-Z]+", text)) <= 3
        duration = estimate_seconds(text, speed, english_rate * (.92 if insert else 1))
        if pure and os.path.isdir(BANK):
            # Use native phrase timing only. No guide samples are mixed into the original voice.
            try:
                guide, hz = english_audio(text, "af_heart", english_rate, .25 / speed)
                duration = max(1.02, min(19., .8 * len(guide) / hz + .2 * duration + .18))
            except Exception:
                traceback.print_exc()
        fixed = sf.info(prepared).duration + duration * scale / 100
    wav, sr, _ = tts.infer(ref_file=ref_audio, ref_text=ref_text, gen_text=text,
        cfg_strength=2.35 if latin else 2.0, fix_duration=fixed, nfe_step=40 if latin else 32,
        speed=speed, seed=int(req.get("seed") or 1234), show_info=lambda *a, **k: None, progress=None)
    if scale != 100:
        from scipy.signal import resample_poly
        wav = resample_poly(wav,100,scale)
    return pitch_audio(wav, sr, pitch), sr

def main():
    t0 = time.time()
    try:
        from f5_tts.api import F5TTS
        from f5_tts.infer.utils_infer import preprocess_ref_audio_text
        device = "cuda" if torch.cuda.is_available() else "cpu"
        from voice_adapter import VoiceAdapter
        tts = F5TTS(model="F5TTS_v1_Base", device=device)
        adapter = VoiceAdapter(tts)
        emit({"event": "ready", "device": device, "loadSec": round(time.time() - t0, 1)})
    except Exception as e:
        emit({"event": "fatal", "error": str(e)[:800]})
        traceback.print_exc()
        return

    for raw in sys.stdin:
        raw = raw.strip().lstrip("\ufeff")
        if not raw:
            continue
        try:
            req = json.loads(raw)
        except Exception:
            continue
        req_id = req.get("id", "")
        try:
            text = str(req.get("text", "")).strip()
            ref_audio = str(req.get("refAudio", ""))
            ref_text = str(req.get("refText", "")).strip()
            out = str(req.get("out", "")) or os.path.join(HERE, "tmp", str(req_id) + ".wav")
            os.makedirs(os.path.dirname(out), exist_ok=True)
            if not text:
                raise ValueError("没有要朗读的文字")
            speaker_id = req.get("speaker", "")
            preset = (speaker_id in VOICES) or is_cast_voice(speaker_id)
            if not preset and not os.path.exists(ref_audio):
                raise FileNotFoundError("参考音频不存在")
            if not preset and not ref_text:
                raise ValueError("缺少参考文本")
            speed = float(req.get("speed") or 1.0)
            speed = min(1.5, max(0.6, speed))
            t1 = time.time()
            cast_entry = load_cast_map().get(speaker_id, {}) if is_cast_voice(speaker_id) else {}
            options = adapt(adapter, req, text)
            style = None
            fixed_voice = bool(cast_entry.get("fixed") or options.get("fixed"))
            if req.get("expressive", True) and not fixed_voice:
                try:
                    import expression
                    style = expression.plan(req)
                    pitch_range = options.get("pitchRange") or cast_entry.get("pitchRange")
                    if abs(float(req.get("pitch") or 1.) - 1) < .01 and isinstance(pitch_range, list) and len(pitch_range) == 2:
                        style["range"] = (float(pitch_range[0]), float(pitch_range[1]))
                    expr_scale = options.get("expressiveScale") or cast_entry.get("expressiveScale")
                    if expr_scale is not None:
                        style["strength"] *= float(expr_scale)
                except Exception:
                    traceback.print_exc()
            wav, sr = render(tts, preprocess_ref_audio_text, req, text, ref_audio, ref_text, speed, options)
            shaped = False
            if style:
                if os.path.join(CAST, "packages") not in sys.path:
                    sys.path.append(os.path.join(CAST, "packages"))
                try:
                    wav = expression.shape(wav, sr, style, bool(req.get("after")))
                    shaped = True
                except Exception:
                    traceback.print_exc()
            if options.get("softenHighFreq") or cast_entry.get("softenHighFreq"):
                wav = soften_sibilance(wav, sr)
            # Leave headroom for the output codec, even for loud reference voices.
            peak = float(np.max(np.abs(wav)))
            if peak > .94:
                wav = wav * (.94 / peak)
            sf.write(out, wav, sr)
            dur = float(len(wav) / sr) if wav is not None else 0.0
            emit({"id": req_id, "ok": True, "adapted": bool(options), "mood":style["mood"] if shaped else None, "wav": out, "sr": int(sr), "dur": round(dur, 2), "sec": round(time.time() - t1, 1)})
        except Exception as e:
            traceback.print_exc()
            emit({"id": req_id, "ok": False, "error": str(e)[:500]})


if __name__ == "__main__":
    main()

# -*- coding: utf-8 -*-
"""Z-study 高精度数学公式 OCR worker（Pix2Text，本地离线）。

由 main.cjs 用 voice-runtime/ocr-venv 的 Python 启动（常驻，模型只加载一次）：
  stdin  逐行 JSON: {"id":"m1","image":"...png"}
  stdout 逐行 JSON: {"event":"ready","loadSec":..} / {"id":"m1","ok":true,"markdown":"..."} / {"id":"m1","ok":false,"error":"..."}

Pix2Text 负责版面分析 + 数学公式检测 + LaTeX 公式识别，输出带 $...$ 的 Markdown；
main.cjs 的 latexToPlain() 再把它转成可朗读的文本。
"""

import json
import os
import sys
import time
import traceback

PROTO = sys.stdout
sys.stdout = sys.stderr
try:
    PROTO.reconfigure(encoding="utf-8")
except Exception:
    pass
try:
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")
except Exception:
    pass

HERE = os.path.dirname(os.path.abspath(__file__))
os.environ.setdefault("HF_HOME", os.path.join(os.path.expanduser("~"), ".cache", "huggingface"))
os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")
os.environ["NO_PROXY"] = "localhost,127.0.0.1"
os.environ["no_proxy"] = "localhost,127.0.0.1"

# 模型已经在 HF 缓存里时，强制离线，避免每次启动都去连 hf-mirror 等几秒
_cache_hub = os.path.join(os.environ["HF_HOME"], "hub")
if os.path.isdir(_cache_hub) and os.path.isdir(os.path.join(_cache_hub, "models--breezedeus--pix2text-mfr-1.5")):
    os.environ.setdefault("HF_HUB_OFFLINE", "1")


def emit(obj):
    PROTO.write(json.dumps(obj, ensure_ascii=False) + "\n")
    PROTO.flush()


def main():
    t0 = time.time()
    try:
        from pix2text import Pix2Text

        device = "cpu"
        if os.getenv("ZSTUDY_MATH_DEVICE") != "cpu":
            try:
                import torch
                import onnxruntime
                if torch.cuda.is_available() and "CUDAExecutionProvider" in onnxruntime.get_available_providers():
                    device = "cuda"
            except (ImportError, OSError, RuntimeError):
                pass
        try:
            p2t = Pix2Text.from_config(device=device, enable_table=False)
        except Exception:
            if device == "cpu":
                raise
            p2t = Pix2Text.from_config(device="cpu", enable_table=False)
        emit({"event": "ready", "loadSec": round(time.time() - t0, 1)})
    except Exception as exc:  # noqa: BLE001
        emit({"event": "fatal", "error": str(exc)[:800]})
        traceback.print_exc()
        return

    out_root = os.path.join(HERE, "tmp", "math-ocr")
    for raw in sys.stdin:
        raw = raw.strip()
        if not raw:
            continue
        try:
            req = json.loads(raw)
        except Exception:
            continue
        req_id = str(req.get("id", ""))
        image = str(req.get("image", ""))
        try:
            if not image or not os.path.exists(image):
                raise FileNotFoundError("image not found")
            out_dir = os.path.join(out_root, req_id or str(int(time.time() * 1000)))
            os.makedirs(out_dir, exist_ok=True)
            t1 = time.time()
            mode = req.get("mode")
            if mode == "formula":
                md = p2t.recognize_formula(image)
            elif mode == "area":
                md = p2t.recognize_text_formula(image)
            else:
                page = p2t.recognize_page(image)
                md = page.to_markdown(out_dir)
            if isinstance(md, list):
                md = "\n".join(str(line) for line in md)
            emit({"id": req_id, "ok": True, "markdown": str(md), "sec": round(time.time() - t1, 1)})
        except Exception as exc:  # noqa: BLE001
            traceback.print_exc()
            emit({"id": req_id, "ok": False, "error": str(exc)[:500]})


if __name__ == "__main__":
    main()

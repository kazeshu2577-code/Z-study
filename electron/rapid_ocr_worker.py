# -*- coding: utf-8 -*-
"""Z-study 数学/中文扫描页增强 OCR worker（RapidOCR，本地离线，ONNXRuntime CPU）。

由 main.cjs 调用： python rapid_ocr_worker.py <image-path>
stdout 仅输出一行 JSON： {"lines": ["...", "..."]}  或 {"error": "..."}
需要 voice-runtime 虚拟环境里装有 rapidocr_onnxruntime。
"""

import json
import os
import sys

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

os.environ["NO_PROXY"] = "localhost,127.0.0.1"
os.environ["no_proxy"] = "localhost,127.0.0.1"


def main():
    img = sys.argv[1] if len(sys.argv) > 1 else ""
    if not img or not os.path.exists(img):
        PROTO.write(json.dumps({"error": "image not found"}, ensure_ascii=False))
        PROTO.flush()
        return
    # 两套环境都支持：voice-runtime\venv 里是 rapidocr_onnxruntime（旧版）；
    # ocr-venv（Pix2Text / RapidOCR 独立安装）里是 rapidocr 3.9 的新 API。
    try:
        from rapidocr_onnxruntime import RapidOCR
        ocr = RapidOCR()
        res, _ = ocr(img)
        lines = []
        if res:
            for r in res:
                try:
                    text = str(r[1]).strip()
                    score = float(r[2]) if len(r) > 2 else 1.0
                except Exception:
                    continue
                if text and score >= 0.45:
                    lines.append(text)
    except ImportError:
        from rapidocr import RapidOCR
        out = RapidOCR()(img)
        txts = list(getattr(out, 'txts', None) or [])
        scores = list(getattr(out, 'scores', None) or [])
        lines = []
        for i, text in enumerate(txts):
            try:
                sc = float(scores[i]) if i < len(scores) else 1.0
            except Exception:
                sc = 1.0
            t = str(text).strip()
            if t and sc >= 0.45:
                lines.append(t)
    PROTO.write(json.dumps({"lines": lines}, ensure_ascii=False))
    PROTO.flush()


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:  # noqa: BLE001
        try:
            PROTO.write(json.dumps({"error": str(exc)[:500]}, ensure_ascii=False))
            PROTO.flush()
        except Exception:
            pass

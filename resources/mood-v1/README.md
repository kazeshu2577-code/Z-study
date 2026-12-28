# 本地语义模型权重（mood-v1）

本目录包含 `Xenova/paraphrase-multilingual-MiniLM-L12-v2` 的分词器与许可文件。
由于 `model_quantized.onnx` 体积为 112.83 MB（超过 GitHub 单文件 100 MB 限制），该模型权重不随 Git 仓库提交，已列入 `.gitignore`。

在新机器克隆本仓库后，如需要本地构建安装包或启用本地语义检索，请执行以下命令下载权重文件到此目录：

```powershell
Invoke-WebRequest `
  -Uri "https://huggingface.co/Xenova/paraphrase-multilingual-MiniLM-L12-v2/resolve/main/onnx/model_quantized.onnx" `
  -OutFile "resources\mood-v1\model_quantized.onnx"
```

校验参考：文件精确大小应为 `118308126` 字节（详见 `electron/runtimeService.cjs`）。

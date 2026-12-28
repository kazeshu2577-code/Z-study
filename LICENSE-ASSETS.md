# 角色形象与美术素材版权说明（LICENSE-ASSETS）

本仓库根目录的 [`LICENSE`](LICENSE)（**GNU General Public License v3.0**）**仅适用于本项目的源代码**，不适用于下列内置角色形象与特定美术素材。

## 1. 「大肥鱼」内置学习陪伴角色素材

适用路径：`public/companion/whale-maid/`（含 27 张透明 WebP 立绘、7 段透明 WebM 动画与 `manifest.json`）。

1. **来源与性质**：该内置陪伴形象基于互联网社区广泛流传的 DeepSeek 非官方拟人二创形象进行二次创作，仅作为本软件内免费、无广告的学习陪伴外观使用。
2. **非官方声明**：本项目为独立个人开源学习工具，与 DeepSeek 官方（深度求索）无任何隶属、合作、赞助或官方授权关系；相关商标、名称及原生创意权益归各自权利人所有。
3. **非商业与禁止独立提取**：上述立绘与动画素材**不适用 GPL-3.0 授权**；不授权任何第三方将其提取用于商业用途、付费产品或独立素材包再分发。
4. **权利人撤下与用户自定义替换**：
   - 如原画师或任何权利人对上述二创素材的使用存在异议，请通过 GitHub Issue 或联系仓库维护者，我们将在核实后第一时间删除或替换。
   - Z-study 原生支持在 **「设置 → 学习陪伴 → 导入角色包」** 中导入用户自己的原创角色包或关闭陪伴显示，代码层面与特定形象解耦。

## 2. 应用图标与内置静态壁纸

适用路径：`build/icon.png`、`src/assets/moon-bridge.png`。

- 仅随本开源项目本体分发，保留各自原始版权与使用限制，禁止单独提取用于商业再分发。

## 3. 第三方开源组件与模型许可

以下组件各自遵循其原始开源许可，许可文件均已随仓完整保留：

- `resources/mood-v1/`（`Xenova/paraphrase-multilingual-MiniLM-L12-v2`）：Apache License 2.0，详见 `resources/mood-v1/LICENSE.txt` 与 `NOTICE.txt`。
- `src/assets/webwallgl.global.min.js`：MIT License，详见 `src/assets/webwallgl.LICENSE.txt`。
- 其余 npm 依赖（React、Electron、PDF.js、EPUB.js、KaTeX、Lucide、JSZip 等）均遵循各自声明的开源协议。

# Z-study · 个人本地优先学习空间

> 一张安静、克制、完全离线可用的电脑书桌 —— 集 **Markdown/LaTeX 笔记、PDF/EPUB 阅读与本地 OCR、FSRS 间隔复习、课程表与后台提醒、AI 学习助手、2.5D/WebM 桌面学习陪伴** 于一体。

![Z-study 主界面预览](docs/screenshots/home.png)

## 核心特性

- **本地优先 · 零账号 · 零广告**：全部笔记、书摘、复习卡与课表保存在本机 SQLite（`%AppData%\Z-study-v1.3.0`），绝不强制登录或静默上传；支持导出 `.qjpack` 全量/增量备份与自选网盘文件夹双向同步。
- **笔记与知识库**：Markdown + KaTeX 数学公式 + 代码高亮 + 大纲跳转 + 全文搜索 + 历史版本回溯 + 虚拟滚动长文优化。
- **电子书与沉浸阅读**：原生 PDF.js / EPUB / TXT / Markdown 阅读，支持扫描版局部/整页本地 OCR、划词翻译、书摘回跳与候选目录识别。
- **科学复习与今日补弱**：基于 **FSRS** 算法生成记忆卡片，支持 AI 辅助生成练习卷、客观题自动判分与薄弱点掌握度看板。
- **课程表与后台提醒**：支持教务课表文本导入、周次冲突检测、托盘常驻与休眠唤醒补发错过提醒。
- **克制的学习陪伴（大肥鱼）**：仅在软件窗口内陪伴，不弹独立 Windows 桌宠窗口、不打扰专注；内置 20 种姿态（27 张透明 WebP + 7 段透明 WebM + 2.5D 弹簧网格 + 专注番茄钟光环），支持用户导入自定义角色包或一键隐藏。
- **崩溃自救与脱敏诊断**：全局 `ErrorBoundary` 兜底不白屏，内置「设置 → 关于 → 导出脱敏诊断日志」，自动剥离 API 密钥与本机用户名路径，不含任何笔记正文与电子书。

---

## 快速安装（Windows）

前往本仓库的 **Releases** 页面下载最新安装包（任选其一）：

- **`Z-study-x.x.x-portable.exe`**：免安装便携版，双击即用；
- **`Z-study-x.x.x-setup.exe`**：标准安装版，支持自定义目录并创建桌面快捷方式。

> **Windows SmartScreen 提示说明**：本项目为个人开源免费软件，未购买商业代码签名证书。首次运行安装包时若 Windows 弹出「Windows 已保护你的电脑」，点击 **「更多信息」→「仍要运行」** 即可。

---

## 从源码构建与开发

### 环境要求
- Windows 10 / 11（64 位）
- Node.js `>= 22`（内置 `node:sqlite`）

### 启动与验证

```powershell
# 1. 安装依赖
npm.cmd install

# 2. （可选，构建安装包或启用本地语义检索时必需）下载本地语义模型权重
Invoke-WebRequest `
  -Uri "https://huggingface.co/Xenova/paraphrase-multilingual-MiniLM-L12-v2/resolve/main/onnx/model_quantized.onnx" `
  -OutFile "resources\mood-v1\model_quantized.onnx"

# 3. 本地构建并启动桌面客户端
npm.cmd run dev

# 4. 运行标准工程门禁（静态红线 + TypeScript + 全量单元测试 + 生产构建）
npm.cmd run verify

# 5. 运行发版级完整验证（额外包含 9 阶段真实 Electron E2E + app.asar 校验）
npm.cmd run verify:full

# 6. 打包 Windows 便携版 / 安装版
npm.cmd run dist
npm.cmd run dist:setup
```

> 参与开发或使用 AI 编程工具协作前，请先阅读根目录 [AGENTS.md](AGENTS.md) 与 [docs/CONTRACT.md](docs/CONTRACT.md)。

---

## 更新记录

- [5.1.0 更新记录](docs/changelog/README-5.1.0.md)
- [4.7.0 更新记录](docs/changelog/README-4.7.0.md)
- [发版检查清单](docs/RELEASE_CHECKLIST.md)

---

## 合规、免责与版权说明

### 1. 源代码开源协议（GPL-3.0）
本项目源代码采用 **[GNU General Public License v3.0](LICENSE)** 协议开源。你可以自由使用、学习、修改与分发，但任何修改后的对外分发版本必须同样以 GPL-3.0 协议开放源代码。

### 2. 内置陪伴角色与美术素材声明
内置「大肥鱼」学习陪伴角色（`public/companion/whale-maid/`）基于互联网社区流传的 DeepSeek 非官方拟人二创形象二次创作，仅用于本软件内的免费学习陪伴展示，**不适用 GPL-3.0 源代码授权，禁止提取用于商业用途**。本项目与 DeepSeek 官方无隶属或授权关系。详细版权条款与权利人撤下说明见 [LICENSE-ASSETS.md](LICENSE-ASSETS.md)。

### 3. 本地声纹克隆功能免责声明
本软件默认仅使用操作系统自带语音朗读，**仓库与安装包均不内置任何人物声音模型或音频样本**。可选的本地 F5-TTS 声纹克隆功能需由用户在本机自行安装运行环境并提供参考音频；使用者须确保所提供的音频为本人声音或已获得权利人明确授权，严禁用于冒充他人、欺诈或任何侵权/违法用途，一切使用后果由使用者自行承担。

# Z-study 工程开发宪章（AGENTS.md）

> 适用于所有参与本仓开发的工程师与 AI Agent（Codex、Gemini / Antigravity、Claude Code 等）。
> 在修改任何代码之前，必须先通读本文件与 `docs/CONTRACT.md`。

---

## 1. 核心红线（任何迭代严禁破坏）

1. **用户数据目录不可改名**
   - 实时数据根目录为 `%AppData%\Z-study-v1.3.0`（含 `study.sqlite`、`data\`、`daily-v3\`、`voice-runtime\`）。
   - 为保证老版本平滑升级，**禁止修改 `USERDATA` 默认目录名**，禁止在升级或测试中修改真实用户目录（所有自动化测试必须通过 `ZS_TEST=clean|1` 隔离到 `build/test-*`）。
2. **本地优先与公开仓库隐私红线（本仓为 Public 开源仓库）**
   - 零强制账号、零遥测、零静默联网；联网操作仅限用户主动触发（AI 问答、划词翻译、安装运行环境）。
   - API 密钥必须通过 Electron `safeStorage` 加密存储，严禁明文落盘或写入同步/备份/诊断包。
   - **严禁将任何个人隐私或敏感资产写入仓库或 Git 历史**：
     - 禁止硬编码本机真实用户路径（如 `C:\Users\<真实用户名>\...`、`/Users/<真实用户名>/...`）；所有测试/调试脚本必须使用相对路径、`os.tmpdir()`、环境变量或 `ZS_TEST=clean` 隔离目录；
     - 禁止提交真实 API 密钥、GitHub/云服务 Token（`sk-`、`ghp_`、`gho_`、`Bearer`、私钥文件、`.env`）、个人邮箱/手机号/QQ 号、真实课表、个人笔记或真实用户截图（截图必须在空白或虚拟示例环境中截取）；
     - 禁止提交任何音频样本（`.wav`/`.mp3`/`.ogg`）、SQLite 数据库（`.sqlite`）、学习备份包（`.qjpack`）、模型权重（`.onnx`/`.safetensors`）或 Python 字节码缓存（`__pycache__/`、`*.pyc`）；
     - 禁止在公开源码或文档中硬编码第三方受版权保护的游戏/动漫角色声线名或音视频提取记录（本地扩展声线一律由用户本机 `cast-v2/map.json` 动态读取）。
   - 构建产物（`portable.exe` / `setup.exe` / `win-unpacked`）绝对不得包含本机学习数据、测试截屏或个人密钥。
3. **兼容无独显轻量模式（`lite`）**
   - 当未启用动态视频壁纸或用户开启轻量图形模式时，主进程会调用 `app.disableHardwareAcceleration()`。
   - 所有 UI、PDF 阅读与大肥鱼学习陪伴渲染（2.5D Canvas 网格 + 透明 WebM 回落）必须在无硬件加速下流畅工作。
4. **大肥鱼陪伴克制原则**
   - 仅在 Z-study 窗口内陪伴，不弹独立 Windows 桌宠窗口。
   - **不添加语音播报与音量控件**（`test/companion46.cjs` 与 `test/companion48.cjs` 会强制校验 `public/whale/hello.ogg` 不存在且设置/菜单无语音控件）。
5. **素材与存储安全**
   - 所有新增图片/视频/壁纸必须走 `electron/storage51.cjs` 的 SHA-256 内容寻址导入，禁止再使用无去重的随机文件名盲拷。
   - 任何路径拼接必须经过 `safeJoin` / `safe()` 边界校验，拒绝路径穿越与 Windows 保留文件名。

---

## 2. 架构、命名与代码风格规范（防止项目屎山化）

1. **严禁再按版本号命名新文件**
   - 历史遗留的版本后缀文件（如 `pages41.cjs`、`review43.ts`、`storage51.cjs`、`Desk51.tsx` 等）已列入 `tools/verify.mjs` 冻结白名单，可维护但**禁止继续新增任何带版本号后缀的源码文件**（如 `*52.ts`、`*60.cjs`）。
   - 新代码一律按业务域命名并归位到对应模块目录（`src/modules/<domain>/`、`src/components/`、`electron/`）。
2. **文件体量控制**
   - 单文件软上限为 **700 行**。若要向已经超过 700 行的历史大文件（如 `electron/main.cjs`、`NotesView.tsx`、`PdfReader.tsx`、`NoteEditor.tsx`）新增独立功能，必须先拆出子模块或 Hook，再接入主文件。
3. **统一可读代码格式**
   - 遵守根目录 `.editorconfig` 与 `.prettierrc.json`（2 空格缩进、单引号、LF 换行、标准断行与清晰命名）。
   - **禁止编写压缩式单行代码**（如多条语句挤在同一行、去掉空格与块换行）。
4. **TypeScript 严格约束**
   - `tsconfig.json` 开启 `strict: true`、`noUnusedLocals: true`、`noUnusedParameters: true`。
   - 避免新增 `any`；跨进程桥接接口必须同步更新 `electron/preload.cjs`、`src/lib/api.ts` 与 `electron/main.cjs`。
5. **错误处理与可诊断性**
   - 禁止静默吞掉关键 I/O、数据库或 IPC 异常；渲染进程致命异常由 `src/components/ErrorBoundary.tsx` 兜底，主进程日志统一走 `electron/diagnostics.cjs`（自动脱敏 + 2 MB 轮转）。
   - 样式优先复用 `src/styles/global.css` 的设计 Token（`--surface`、`--ink`、`--accent`、`--line` 等），确保浅色/深色主题自动适配且不在 125%/150% DPI 下溢出。

---

## 3. 强制交付门禁（所有 AI 与开发者必须执行）

在 Windows PowerShell 中调用 npm 请使用 `npm.cmd`（避免执行策略拦截 `npm.ps1`）。

```powershell
# 常规提交前必跑（静态红线 + TypeScript + 全量单元测试 + 生产构建）
npm.cmd run verify

# 发版 / 大改前必跑（额外执行 9 阶段真实 Electron E2E 冒烟 + app.asar 校验）
npm.cmd run verify:full
```

- **门禁不通过，不得宣称完成，不得打包发版。**
- 新增业务模块或修复关键 bug 时，必须补充对应的最小可复现单元测试（`test/*.cjs`）并挂入 `package.json` 的 `test` 脚本。

---

## 4. Git 提交、推送与发版规则

1. **改动前检查**：每次功能迭代或重构前先检查 `git status`，确保从干净基线出发，按职责拆分为清晰的小提交（Conventional Commits：`feat:` / `fix:` / `refactor:` / `docs:` / `chore:`）。
2. **本地提交与隐私复核**：一个完整的改动完成并通过 `npm.cmd run verify`（含自动隐私泄露扫描）后，核对 `git status` 与 `git diff --stat` 确认无私人路径、临时脚本、截图或敏感文件混入；可以主动提交到本地 Git，或者先请用户验收、等用户确认“这版 OK”后再提交到本地。
3. **远端推送必须先获同意**：每次本地提交完成后，**主动询问用户是否推送到远端（`origin`），得到用户明确同意后再执行 `git push`**；严禁未经同意直接推送、改写远端历史（`--force`）或删改远端标签。
4. **禁止文件夹拷贝式版本管理**：不再通过复制整个项目目录管理版本；发版前在干净提交上打版本标签（例如 `git tag v5.2.0`），并逐项核对 `docs/RELEASE_CHECKLIST.md`。

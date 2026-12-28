# Z-study 架构与开发契约（v5.1.1+）

> 技术栈：Electron 45 + React 19 + TypeScript 5.9（strict）+ Vite 8 + Node SQLite（主库）+ Immer / Zustand
> 本文件记录模块边界、状态流、跨进程桥接与构建测试契约；硬性工程红线见根目录 `AGENTS.md`。

---

## 1. 目录职责与所有权

```text
electron/                  Electron 主进程与本地能力服务
  main.cjs                 应用生命周期、窗口、托盘、IPC 注册总入口
  preload.cjs              受控 contextBridge（window.qj）
  protocol.cjs             qj://lib、qj://media、qj://companion（含 HTTP 206 Range）
  diagnostics.cjs          全局异常捕获、脱敏日志轮转（<= 2MB）、诊断包导出
  archive.cjs / primary.cjs SQLite 主库读写、增量补丁、冲突合并、历史版本
  storage51.cjs / transfer51.cjs / backups.cjs / syncAssets511.cjs
                           SHA-256 素材去重、硬链接合并、.trash51 暂存、轻/增量备份与同步
  assistant.cjs / assistantStream.cjs
                           OpenAI 兼容流式问答（API Key 经 safeStorage 加密）
  ocrService.cjs / voiceService.cjs / mentorWorker.cjs
                           本机 OCR、F5-TTS 声纹克隆、MiniLM 本地语义向量检索
  companionPacks.cjs       内置与自定义大肥鱼/透明 WebM 角色包解析与导入
  scheduler.cjs            提醒调度与系统休眠恢复补偿

src/
  main.tsx                 入口（挂载全局 ErrorBoundary + App）
  App.tsx                  顶层外壳、导航、快捷键、新手引导、大肥鱼挂载
  types.ts                 全应用数据模型契约（Data / Note / Book / Flashcard / ExamPaper / Settings）
  state/store.ts & delta.ts Immer 增量持久化状态层（useApp / updateData / flushPendingSave）
  lib/api.ts               window.qj 强类型桥接声明
  components/              跨模块共享组件（ui.tsx、ErrorBoundary.tsx 等）
  styles/global.css        全局设计 Token 与浅/深色主题变量
  modules/
    home/                  今日学习主页、统计卡片、今日补弱入口
    notes/                 Markdown + KaTeX 笔记、双链、虚拟列表、分块预览
    books/                 PDF / EPUB / TXT 阅读器、智能预处理、沉浸阅读、语音朗读
    learning/              FSRS 间隔重复、数学挖空卡、掌握情况、变式练习、学习计时
    papers/                AI 组卷、答题、自动判分与错题本
    ai/                    AI 学习助手弹窗、一键保存到笔记/复习卡/错题反思
    companion/             大肥鱼 3.0 混合引擎（2.5D 物理网格 + 双 <video> 透明 WebM）
    timetable/             课程表、教务导入、冲突检测
    reminders/             任务与课程提醒
    search/                全局全文与语义检索
    settings/              偏好设置、存储去重与迁移、多端同步、运行环境、关于与诊断
    guide/                 互动式新手引导与使用说明

public/companion/whale-maid/
  manifest.json            内置大肥鱼混合包清单（20 姿态 + 27 WebP + 7 透明 WebM）
tools/
  verify.mjs               工程质量总门禁（npm run verify / verify:full）
  e2e-smoke.mjs            9 阶段真实 Electron E2E 冒烟回归（npm run test:e2e）
  smoke.mjs                单场景 Electron 自检执行器
```

---

## 2. 状态与数据持久化契约

- **单一写入入口**：所有持久化数据修改必须通过 `useApp.getState().updateData(draft => { ... })`。底层通过 Immer 计算增量 `ChangeSet` 并按 `generation` 原子写入 SQLite 主库（`study.sqlite`），同时更新全文索引与提醒调度。
- **精细订阅**：组件应通过 `useApp(s => s.data.xxx)` 仅订阅所需分支，避免整树重渲染。
- **整体替换安全**：导入备份或同步拉取会触发 `replaceData` / `reloadFromDisk`，业务组件不得把持久化集合长期缓存在脱离 store 的本地 state 中。
- **跨模块事件**：仍通过 `window` CustomEvent 协调（`qj:new-note`、`qj:focus-search`、`qj:open-book`、`qj:import-book`、`qj:add-course`、`qj:add-reminder`、`qj:open-manual`、`qj:open-onboarding`、`whale:summon`、`study:finished`）。

---

## 3. 安全与协议边界

1. **渲染进程隔离**：`contextIsolation: true`、`nodeIntegration: false`、`sandbox: true`，所有系统能力仅通过 `preload.cjs` 白名单通道暴露。
2. **自定义协议 `qj://`**：
   - `qj://lib/pdfjs/*`：随应用分发的 pdf.js wasm / cmaps / standard_fonts。
   - `qj://media/assets/*` & `qj://media/books/*`：本机资料库文件，严格校验目录边界并支持 HTTP 206 Range。
   - `qj://companion/<packId>/*`：内置及自定义陪伴角色素材，支持 HTTP 206 Range 透明 WebM 流畅播放。
3. **异常与诊断脱敏**：`electron/diagnostics.cjs` 写入日志与导出诊断包时自动剥离 `sk-*`、`Bearer *`、`apiKey` 与本机用户名路径，严禁打包任何笔记正文、书籍或凭据。

---

## 4. 验证与构建命令（Windows PowerShell 使用 `npm.cmd`）

| 命令 | 用途 |
| :--- | :--- |
| `npm.cmd run verify` | 日常工程门禁：静态红线检查 + TypeScript + 全量单元测试 + Vite 构建 |
| `npm.cmd run verify:full` | 发版级总门禁：`verify` + 9 阶段 Electron E2E 冒烟 + `app.asar` 内容校验 |
| `npm.cmd run typecheck` | TypeScript 严格类型检查（`tsc --noEmit`） |
| `npm.cmd test` | 全量 Node 单元测试（13 组测试套件） |
| `npm.cmd run test:e2e` | 9 阶段真实 Electron 端到端冒烟测试 |
| `npm.cmd run dist:dir` | 构建 `release/win-unpacked` 绿色解包版 |
| `npm.cmd run dist` | 构建免安装分享版 `Z-study-<ver>-portable.exe` |
| `npm.cmd run dist:setup` | 构建 NSIS 标准安装版 `Z-study-<ver>-setup.exe` |

# 心流工坊 · Heartflow

> 住在自己数据里的第二大脑——把记忆、情绪、时间与知识，安放在 53 间可自定的房间里。

信任状：**本地私有 + 超级自定义**。数据不出本机、零云端上报；规则、界面、交互用户可自定，开关默认开、可关、持久化。空间是隐喻，宪法是信任状，本地私有是底线。以上定位为假设，待外部反馈校准。

## 不做的声明

- 不承诺云同步：所有数据留在本机；LAN 扫码配对仅用于本机间局域网临时同步，不是云服务。
- 不承诺公众号原生订阅：公众号无官方 RSS，仅支持通过用户自备桥接服务生成的标准 RSS/Atom 地址，或手动粘贴单篇。
- 不做 L2 微信服务号。

当前项目使用 `Vue 3 + Vite + TypeScript + Pinia + Tauri 2`，蓝图已进入成熟期，现有 96 条路由、53 个房间（口径见 `蓝图23-真码冻结版.md` §二）。核心主链路房间包括：

- 引力场主入口
- 时间长廊
- 逐日心锚
- 情绪花房
- 安全岛

## 当前开发信息

- 前端技术栈：`Vue 3 + Vite + TypeScript + Pinia`
- 桌面壳：`Tauri 2`
- 前端开发端口：`1001`
- 后端预留端口：`2001`
- 当前数据库：主存储为 Tauri 应用私有目录下的本地 JSON 文件（schema v10，开启加密时为密文信封落盘）；桌面端另有 SQLite 承载书架正文、订阅与索引等结构化库层，但不作为主存储（也不在主存储加密范围内）。Web 端保留独立适配层：主库仍为 localStorage 单键（`heartflow:storage`），超过 200 万字符的大书正文自动溢出到 OPFS（优先）或 IndexedDB（兜底），并支持 PWA 安装与离线壳缓存；详见 `project/docs/web-pwa-收口-2026-12-22.md`
- 数据备份方式：桌面端数据位于应用 `app data` 目录下的 `data/`，当前默认包含 `config.json`、`sessions.json`、`crystals.json`、`schema.json`

## 目录约定

- `docs/`、`project/docs/`：项目文档（根级通用文档与前端专项文档）
- `prototype/`：原型与设计稿
- `project/frontend/`：前端主代码目录（**当前唯一前端真源**，Tauri 桌面端 `frontendDist` 指向此处的 `dist`）
- `project/backend/`：后端（Tauri/Rust）主代码目录
- `_archive/legacy_root_src/`：2026-08-07 收敛双前端树时归档的旧根 `src/` 与支撑配置（vite/tsconfig/index.html），含当时未提交的旧改动，确认无用后可删除
- `database/`：数据库脚本与备份目录
- `utils/`：项目工具脚本

## 启动方式

```bash
npm install
npm run dev
```

默认访问：`http://localhost:1001`

Tauri 联调：

```bash
npm run tauri:dev
```

## 当前阶段说明

当前仓库已越过「先打通主链路」的起步阶段：核心主链路已形成完整体验闭环，房间与 view 覆盖基本到位。当前重点转向功能深化（A 阶段）与治理收口，持续完善宪法接线、订阅源等方向的稳定性与一致性。

## 开发与质量

- 测试：`npm run test`（Vitest）
- 类型闸门：`npx vue-tsc --noEmit`（CI 中强制执行，合并前须通过）
- 全链闸门：`npm run guard`，按顺序串起以下检查，任一失败即中止：
  - `vue-tsc --noEmit`（类型）
  - `eslint . --quiet`（静态检查）
  - `check-circular-deps`（循环依赖）
  - `check-room-wiring`（房间接线）
  - `check-kv-registry`（KV 键注册）
  - `check-truth-source`（单一真源：房间/路由/宪法/借鉴计数与 v23 §二对齐）
  - `check-no-bare-utcdates`（裸 UTC 日期）
  - `check-constitution-targets`（宪法目标）
  - `check-doc-sql-executable`（文档 SQL 可执行性）
  - `audit/model_check.mjs`（模型检查）
  - `vitest run --no-file-parallelism`（单测）
  - `vite build --outDir node_modules/.hf-guard-dist`（构建）
  - 环境要求：Node >= 22（`package.json` 已配置 `engines`）；另需 python3（Windows 上可为 `python`，SQL 闸门依赖其标准库 `sqlite3`，缺失即红灯不放行）。
- 提交约定：按特性逐文件 `git add`，不使用 `git add -A`；遵循「本地私有 / 超级自定义」的项目宪法。
- 前端代码真源位于 `project/frontend/`，Tauri 桌面端 `frontendDist` 指向其 `dist`。

## 借鉴落地

- 已从市面产品借鉴并在本地落地 **81 项**（81 项已上盘 + 0 项引擎就绪，计数单一真源见 [`借鉴落地台账.md`](../借鉴分析/借鉴落地台账.md)）：明细与取证见 [`借鉴落地台账.md`](../借鉴分析/借鉴落地台账.md)。
- 所有借鉴件保持本地私有、零云端上报；外部 App 仅作机制参考，不引入其账号体系或数据上传。

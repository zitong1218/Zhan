# 言值 — 问题日志

> 最后更新：2026-07-21

---

## 🛠 项目工具

### TOOL-001 一键启动脚本 `表达力训练助手.bat`

| 项目 | 内容 |
|------|------|
| **创建日期** | 2026-07-19 |
| **文件** | `表达力训练助手.bat`（项目根目录） |
| **功能** | ① 自动检测 Node.js 环境 ② 端口占用检测与自动释放（3001/5173） ③ 同时启动后端 (Express) 和前端 (Vite) ④ 轮询等待服务就绪 ⑤ 自动打开默认浏览器 |
| **使用方法** | 双击运行；或终端执行 `.\表达力训练助手.bat`；或创建桌面快捷方式 |
| **依赖** | Node.js v18+；首次使用需 `cd server && npm install` + `cd client && npm install` |

---

### TOOL-002 线上部署 — 全部 Vercel（最终方案）

| 项目 | 内容 |
|------|------|
| **创建日期** | 2026-07-20 |
| **更新日期** | 2026-07-21 |
| **概述** | 项目全量部署到 Vercel：前端静态托管 + 后端 Serverless Functions + Postgres + Blob。Render/Railway 国内不可访问，最终采用 All-Vercel 方案 |
| **涉及文件** | `lib/db.js`（pg Pool 直连）, `lib/auth.js`（JWT 中间件）, `lib/deepseek.js`（AI 服务）, `api/index.js`（Express 入口）, `api/cron.js`（定时话题生成）, `api/routes/*.js`（6 个路由文件）, `vercel.json`（rewrites + cron）, `package.json`（根目录依赖）, `server/`（保留不动，本地开发用） |
| **部署步骤** | ① GitHub 推送 ② Vercel Import 仓库 ③ 创建 Postgres + Blob 存储 ④ 配置 JWT_SECRET + DEEPSEEK_API_KEY ⑤ 绑定自定义域名 `zephyrtriumph.top` |
| **注意事项** | `@vercel/postgres` 的 createPool/createClient 使用 WebSocket 连接 db.prisma.io，国内网络超时，最终使用标准 `pg.Pool` TCP 直连；cron 为 UTC 12:00（北京时间 20:00）触发

---

## 🔴 已解决问题

### BUG-001 服务器宕机 → 链接被拒绝访问

| 项目 | 内容 |
|------|------|
| **发现日期** | 2026-07-14 |
| **现象** | 浏览器访问 `http://localhost:5173` 和 `http://localhost:3001` 均显示"拒绝访问"，前后端均不可用 |
| **根因** | 两台服务器进程均已停止（无进程监听 3001/5173 端口）。且项目无 ErrorBoundary，任何页面未捕获异常都会导致 React 树崩溃白屏 |
| **候选方案** | A) 仅重启服务器 B) 重启 + 加 ErrorBoundary 防后续白屏 |
| **最终方案** | B — 重启后端 (`node index.js &`) + 前端 (`npx vite --host &`)，同时新建 `ErrorBoundary.jsx` 包裹 `<Routes>`，确保单个页面崩溃不影响全局 |
| **涉及文件** | `client/src/components/ErrorBoundary.jsx`（新建）, `client/src/App.jsx` |

---

### BUG-002 每次训练产生两条数据库记录（一条 0 分 + 一条真实分）

| 项目 | 内容 |
|------|------|
| **发现日期** | 2026-07-14 |
| **现象** | 训练结束后，历史记录页出现两条记录：一条 scores 全为 0、training_mode='rescue'，另一条 scores 正常、training_mode='pressure' |
| **根因** | `/api/training/advice` 调用时 INSERT 了一条占位记录（scores=0, mode=rescue），`/api/training/analyze` 调用时又 INSERT 了一条新记录（scores 有效）。旧版 `/practice` 路由有 UPDATE-or-INSERT 逻辑，新版 `/analyze` 未复用该模式 |
| **候选方案** | A) advice 路由不再 INSERT，改为前端暂存 B) analyze 路由支持 session_id，有则 UPDATE 无则 INSERT C) 把 advice 和 analyze 合并为一个 API |
| **最终方案** | B — 改动最小：advice 仍创建占位记录并返回 `session_id`；前端 Rescue → Training 传递 `session_id`；analyze 收到 `session_id` 时执行 UPDATE 而非 INSERT。同时将 `last_insert_rowid()` 替换为 `SELECT MAX(id)`（sql.js 中 `db.run()` 后 `last_insert_rowid()` 不可靠） |
| **涉及文件** | `server/routes/training.js`, `client/src/pages/Rescue.jsx`, `client/src/pages/Training.jsx` |

---

### BUG-003 救急模式 step=1 出现双份底部导航栏

| 项目 | 内容 |
|------|------|
| **发现日期** | 2026-07-14 |
| **现象** | 进入救急模式步骤 1（场景选择），页面底部出现两个重叠的导航栏 |
| **根因** | `Rescue.jsx` 中 step=1 的 JSX 块内渲染了一个 `<NavBar />`（第 238 行），同时全局底部 `{step !== 3 && <NavBar />}`（第 479 行）又渲染了一个 |
| **候选方案** | A) 删除全局底部的 NavBar，各步骤自行控制 B) 删除 step=1 块内的 NavBar，统一由全局底部控制 |
| **最终方案** | B — 全局底部已用 `step !== 3` 做了统一控制，step=1 块内的 NavBar 是多余的，直接删除 |
| **涉及文件** | `client/src/pages/Rescue.jsx` |

---

### BUG-004 训练结果页 5 张人设卡片显示不全

| 项目 | 内容 |
|------|------|
| **发现日期** | 2026-07-14 |
| **现象** | 训练结束后结果页的 5 张人设卡片（实际派 / 温和派 / 强硬派 / 幽默化解 / 共情派）最右侧卡片被截断或溢出 |
| **根因** | `.persona-card` width=64px, `.persona-row` gap=8px → 5 张卡片 + 4 个间距 = 5×64+4×8 = 352px，容器宽度仅 358px（max-width 480px - padding），仅余 6px。浏览器字体渲染差异即可导致溢出 |
| **候选方案** | A) 容器改为 `flex-wrap` 换行 B) 缩小卡片尺寸 |
| **最终方案** | B — `.persona-card` width 64→56px, `.persona-row` gap 8→6px → 5×56+4×6 = 304px，余量 54px，安全充裕 |
| **涉及文件** | `client/src/styles/global.css` |

---

### BUG-005 训练时间显示不准确（显示 0 / '--'）

| 项目 | 内容 |
|------|------|
| **发现日期** | 2026-07-14 |
| **现象** | 历史记录和结果页中 `practice_duration` 显示为 0 秒或 `'--'`，与实际练习时间不符 |
| **根因** | 非计时逻辑错误 — 是 BUG-002 的连锁反应。advice 占位记录的 `practice_duration = 0`，两条记录中 0 分记录可能排在前面被展示 |
| **候选方案** | 同 BUG-002 |
| **最终方案** | 同 BUG-002 — 修复重复记录后，只有一条真实记录，duration 即为实际练习时长 |
| **涉及文件** | 同 BUG-002 |

---

### BUG-006 无 ErrorBoundary → 页面渲染异常时白屏

| 项目 | 内容 |
|------|------|
| **发现日期** | 2026-07-14（代码审查发现） |
| **现象** | 任一页面发生渲染期异常时，React 整个组件树卸载，用户看到白屏，无任何恢复手段 |
| **根因** | `App.jsx` 中 `<Routes>` 外层无错误边界组件，React 未捕获的渲染异常会导致整棵树卸载 |
| **候选方案** | A) 每个页面独立包裹 ErrorBoundary B) 在 `<Routes>` 外层统一包裹一个 ErrorBoundary |
| **最终方案** | B — 新建 `ErrorBoundary.jsx`（class component, `getDerivedStateFromError` + `componentDidCatch`），包裹在 `<Routes>` 外层。错误时显示友好提示 + "刷新页面"/"返回首页"按钮 |
| **涉及文件** | `client/src/components/ErrorBoundary.jsx`（新建）, `client/src/App.jsx` |

---

### BUG-007 场景列表加载失败时无限转圈

| 项目 | 内容 |
|------|------|
| **发现日期** | 2026-07-14（代码审查发现） |
| **现象** | 网络异常或后端不可用时，救急模式 step=1 场景选择区域永久显示 loading spinner，用户无法操作 |
| **根因** | `Rescue.jsx` 中 `getScenarios()` 的 `.catch()` 块为空，异常被吞掉。`scenarioList` 保持为 `[]`，spinner 显示条件 `scenarioList.length === 0` 永远为 true |
| **候选方案** | A) 加 `scenariosError` state 显示错误 + 重试 B) 超时自动使用本地兜底场景列表 |
| **最终方案** | A — 新增 `scenariosLoading` 和 `scenariosError` 两个 state。catch 中设置错误信息，UI 显示 "⚠️ 场景加载失败" + "🔄 重试" 按钮。加载中/失败/成功三种状态均有明确 UI |
| **涉及文件** | `client/src/pages/Rescue.jsx` |

---

### BUG-008 快速体验刷新后用户名丢失

| 项目 | 内容 |
|------|------|
| **发现日期** | 2026-07-14（代码审查发现） |
| **现象** | 使用"快速体验（免注册）"进入应用后刷新页面，顶部昵称从"体验用户"变为"用户" |
| **根因** | 快速体验使用 `demo_token` 作为 token，但 `demo_token` 不是合法 JWT（无法被 `atob()` 解析）。`useAuth.jsx` 的 catch 块硬编码 `username: '用户'`，丢弃了原始昵称 |
| **候选方案** | A) 在 localStorage 单独存储昵称 B) 把 demo_token 改成合法 JWT 格式 |
| **最终方案** | A — 最简单：`Login.jsx` handleQuickStart 中 `localStorage.setItem('demo_username', '体验用户')`；`useAuth.jsx` catch 块优先读 `localStorage.getItem('demo_username')`，fallback 到 `'用户'` |
| **涉及文件** | `client/src/hooks/useAuth.jsx`, `client/src/pages/Login.jsx` |

---

### BUG-009 useAudioRecorder 清理函数未捕获异常

| 项目 | 内容 |
|------|------|
| **发现日期** | 2026-07-14（代码审查发现） |
| **现象** | 偶尔在控制台看到 `InvalidStateError` 未处理异常，不影响功能但污染日志 |
| **根因** | React StrictMode 在开发环境下会双挂载组件，导致 `useEffect` 的 cleanup 被调用两次。第一次 cleanup 中 `MediaRecorder.stop()` 正常执行后状态变为 `inactive`，第二次 cleanup 再调用 `stop()` 时抛出 `InvalidStateError` |
| **候选方案** | A) 在 cleanup 中 try/catch 包裹 stop() B) 用 ref 标记是否已清理，避免重复 stop |
| **最终方案** | A — try/catch 最简单安全。同时在 `stopRecording` 中也做了 `state === 'inactive'` 的防御检查 |
| **涉及文件** | `client/src/hooks/useAudioRecorder.js` |

---

### BUG-010 Training 页 useEffect 依赖数组不完整

| 项目 | 内容 |
|------|------|
| **发现日期** | 2026-07-14（代码审查发现） |
| **现象** | ESLint 警告 `React Hook useEffect has missing dependencies`，实际场景中因 `endTraining`/`isTraining`/`isAnalyzing` 值稳定而未触发 bug，但属于潜在风险 |
| **根因** | 训练结束时自动触发 `endTraining()` 的 useEffect 依赖数组只写了 `[cd.isFinished]`，但回调体内使用了 `isTraining`、`isAnalyzing`、`endTraining` |
| **候选方案** | A) 补全依赖数组 `[cd.isFinished, isTraining, isAnalyzing, endTraining]` B) 用 useRef 稳定化回调 |
| **最终方案** | A — 依赖数组改为 `[cd.isFinished, isTraining, isAnalyzing, endTraining]`，在这些值实际稳定的场景下不会引起额外重执行 |
| **涉及文件** | `client/src/pages/Training.jsx` |

---

### BUG-011 压力训练页崩溃 — `ctx.roundRect()` 浏览器不兼容

| 项目 | 内容 |
|------|------|
| **发现日期** | 2026-07-15 |
| **现象** | 救急模式 step 2 点击"开始压力模拟训练"后，页面渲染时白屏崩溃，ErrorBoundary 未能拦截（显示为无提示的白屏） |
| **根因** | `AudioVisualizer.jsx` 第 62 行调用 `ctx.roundRect()` — 该 Canvas API 仅 Chrome 99+ / Firefox 112+ / Safari 15.4+ 支持。在不支持的浏览器上抛出 `TypeError: ctx.roundRect is not a function`。关键问题：此调用位于 `requestAnimationFrame` 回调中，React ErrorBoundary 无法捕获 rAF 内的异常 |
| **候选方案** | A) 用 `arcTo()` 手动实现圆角矩形绘制 B) 不做圆角，直接用 `fillRect()` C) 特性检测 + polyfill |
| **最终方案** | A — 实现 `drawRoundRect()` 兼容函数（`moveTo` + `arcTo` 手动绘制），同时给整个 rAF `draw()` 函数体加 try/catch 兜底 |
| **涉及文件** | `client/src/components/AudioVisualizer.jsx` |

---

### BUG-012 进入场景即产生空训练记录

| 项目 | 内容 |
|------|------|
| **发现日期** | 2026-07-15 |
| **现象** | 用户只要在救急模式中点击进入某个场景（step 1→2），即使不参与训练直接退出，练习记录中也会多一条 scores 全为 0/NULL、training_mode='rescue' 的空记录 |
| **根因** | `POST /api/training/advice` 在返回 AI 参谋结果的同时，`INSERT INTO training_sessions` 创建了一条占位记录（scores 为空，training_mode='rescue'）。这是上一轮 BUG-002 修复时引入的设计 — 原意是 advice 创建记录 → analyze 更新同一记录。但副作用是：所有进入过 AI 参谋的用户都会产生数据库记录。History 查询无过滤条件，全部展示 |
| **候选方案** | A) /advice 不写库，/analyze 始终 INSERT B) 加 status 字段（draft/completed），History 只查 completed C) History 查询加 WHERE 过滤空分记录 |
| **最终方案** | A — 最干净。`/advice` 仅返回 AI 参谋数据不写库；`/analyze` 始终 INSERT（删除 UPDATE 分支）；前端 Rescue→Training 的 `session_id` 传递链一并清理 |
| **涉及文件** | `server/routes/training.js`, `client/src/pages/Rescue.jsx`, `client/src/pages/Training.jsx` |

---

### BUG-013 demo_token 非合法 JWT → 快速体验模式下所有 API 调用失败

| 项目 | 内容 |
|------|------|
| **发现日期** | 2026-07-15 |
| **现象** | 使用"快速体验（免注册）"进入应用后，救急模式的 AI 参谋一直转圈、压力训练结束后分析失败，控制台显示所有 `/api/*` 请求返回 401 "登录已过期，请重新登录" |
| **根因** | `Login.jsx` 快速体验存储 `localStorage.setItem('token', 'demo_token')` — 这是一个纯字符串，不是合法 JWT。`authMiddleware` 对所有 token 执行 `jwt.verify()`，`demo_token` 通不过验证，所有需要认证的 API 调用全部返回 401。前端 `api.js` 的 401 处理逻辑会清除 token 并跳转到 `/login`，但该逻辑又被 catch 吞掉部分场景 |
| **候选方案** | A) 在 auth 中间件中识别 `demo_token`，分配访客 userId=0 放行 B) 前端生成一个合法 JWT 作为 demo token C) 后端新增 `/api/auth/guest` 路由，返回合法 JWT |
| **最终方案** | A — 最小改动。在 `authMiddleware` 中 jwt.verify 之前判断 `token === 'demo_token'`，是则设置 `req.userId = 0` 直接放行。所有 API 正常工作，demo 数据与注册用户数据隔离（user_id=0） |
| **涉及文件** | `server/middleware/auth.js` |

### BUG-014 endTraining 在声明前引用 → 训练页 ReferenceError 崩溃

| 项目 | 内容 |
|------|------|
| **发现日期** | 2026-07-17 |
| **现象** | 从救急模式 step 2 点击"开始压力模拟训练"后页面直接崩溃，ErrorBoundary 显示"页面出了点问题"，控制台报 `ReferenceError: Cannot access 'endTraining' before initialization` |
| **根因** | `Training.jsx` 中 `useEffect(..., [cd.isFinished, isTraining, isAnalyzing, endTraining])` 依赖数组引用了 `endTraining`（第 167 行），但 `const endTraining = useCallback(...)` 在第 174 行才声明。`const` 存在 TDZ（暂时性死区），渲染时在依赖数组求值阶段即抛出 ReferenceError，组件根本无法完成首次渲染 |
| **候选方案** | A) 把 `endTraining` 的 `useCallback` 定义移到依赖它的 `useEffect` 之前 B) 用 `useRef` 存储 `endTraining`，依赖数组用 ref 而不是函数本身 |
| **最终方案** | A — 最简单，把 `endTraining` 定义（174-243 行）和 `useEffect`（167-171 行）互换位置即可 |
| **涉及文件** | `client/src/pages/Training.jsx` |

---

### BUG-015 用户中心：等级/综合均分/连续天数前端均未正确显示

| 项目 | 内容 |
|------|------|
| **发现日期** | 2026-07-19 |
| **现象** | 个人中心页三个关键数据显示异常：① XP 进度条始终 0%；② "升 Lv.X 还需 N XP"显示 NaN；③ "总练习"始终 0、"综合均分"始终 `--`、"连续天数"始终 0d |
| **根因** | 三个独立问题叠加：(1) `calcLevel()` 返回值使用驼峰命名（`progress` / `xpForNext`）但前端使用蛇形命名（`xp_progress` / `xp_for_next`），XP 进度条取不到值；(2) `GET /api/user/profile` 端点未查询 `training_sessions` 表，缺少 `total_practices`、`avg_score`、`consecutive_days` 三个字段；(3) `calcLevel()` 返回 `level_name` 但前端读取 `levelName`。讽刺的是：主路径（profile 成功）反而不如降级路径（profile 失败 → 走 stats）——降级路径的字段名和内容都是正确的 |
| **候选方案** | A) 改前端适配后端命名 B) 改后端统一使用蛇形命名 |
| **最终方案** | B — 后端统一蛇形命名更一致：`calcLevel()` 返回值改为 `{ level, level_name, total_xp, xp_for_next, xp_progress }`；profile 端点新增训练统计查询（total_practices / avg_score / consecutive_days）；stats 端点改为 `...levelInfo` 展开替代手动映射。前端仅改 `levelName` → `level_name`（2 处） |
| **涉及文件** | `server/routes/user.js`, `client/src/pages/Profile.jsx` |

---

### BUG-016 Vercel 部署后登录接口 500 — api/cron.js require 路径错误

| 项目 | 内容 |
|------|------|
| **发现日期** | 2026-07-21 |
| **现象** | Vercel 部署后所有 `/api/*` 请求返回 500，日志显示 `Cannot find module '../../lib/db'`，require stack: api/cron.js → api/index.js |
| **根因** | `api/cron.js`（位于 `api/`）中 require 路径写成了 `../../lib/db`，多了一层 `../`。正确路径应为 `../lib/db`。`api/routes/` 下的文件使用 `../../lib/db` 是正确的（多一层目录），但 `api/cron.js` 只有一层 |
| **最终方案** | 将 `api/cron.js` 中 3 个 require 路径各去掉一层 `../`：`../../lib/db` → `../lib/db`，`../../lib/deepseek` → `../lib/deepseek`，`../../server/prompts` → `../server/prompts` |
| **涉及文件** | `api/cron.js` |

---

### BUG-017 Vercel Postgres 连接失败 — invalid_connection_string / WebSocket 404

| 项目 | 内容 |
|------|------|
| **发现日期** | 2026-07-21 |
| **现象** | 修复 BUG-016 后登录仍然 500，错误变为 `invalid_connection_string: This connection string is meant to be used with a direct connection`（createPool）。切换为 createClient 后报 `WebSocket 404 from db.prisma.io` |
| **根因** | `@vercel/postgres` 的 `createPool` 需要池化连接字符串，但 Vercel 注入的 `POSTGRES_URL` 是直连字符串。`createClient` 内部通过 WebSocket 连接 `db.prisma.io`，该域名在国内网络超时返回 404。两次尝试均失败 |
| **最终方案** | 放弃 `@vercel/postgres` 的 createPool/createClient，改用标准 `pg.Pool` TCP 直连（`connectionString: POSTGRES_URL` + `ssl: { rejectUnauthorized: false }`）。添加 `pg` 为直接依赖 |
| **涉及文件** | `lib/db.js`, `package.json` |

---

### BUG-018 语音识别错误提示不友好 — Google 服务国内受限

| 项目 | 内容 |
|------|------|
| **发现日期** | 2026-07-21 |
| **现象** | 使用语音识别时控制台报 `语音识别错误: network`，用户看到原始错误码，不理解含义 |
| **根因** | 浏览器 Web Speech API 依赖 Google 语音识别服务器，国内网络不可达。`useSpeech.js` 中将 `event.error` 原始值（`'network'`）直接设为错误信息，用户无法理解 |
| **最终方案** | 将错误码映射为中文提示：`network` 重试耗尽后 → "语音识别服务不可用（Google 语音服务在国内受限），请使用文本输入"；`not-allowed` → "麦克风权限被拒绝..."；`service-not-allowed` → "语音识别服务被禁用..."；`no-speech` → 空（不算错误） |
| **涉及文件** | `client/src/hooks/useSpeech.js` |

---

### BUG-019 热点挑战无话题 — Cron 未到触发时间 + 缺少手动入口

| 项目 | 内容 |
|------|------|
| **发现日期** | 2026-07-21 |
| **现象** | 进入热点挑战页面显示"当天暂无话题"，无法使用挑战功能 |
| **根因** | Vercel Cron 设定在 UTC 12:00（北京时间 20:00），部署时尚未到触发时间。且 UI 缺少手动生成话题的入口 |
| **最终方案** | 在挑战页空状态区域添加「🔥 生成今日话题」按钮，调用 `POST /api/challenge/generate-topics` 触发 AI 生成话题。同时将空状态提示从"每日 12:00"改为"每日 20:00"（正确时区） |
| **涉及文件** | `client/src/pages/Challenge.jsx` |

---

## 🟡 待解决问题

> 当前无已知待解决问题。新发现问题时在此追加。

---

## 🔧 优化方向

| 编号 | 方向 | 优先级 | 说明 |
|------|------|--------|------|
| OPT-001 | README.md 更新 | 低 | README 仍描述旧项目 "Zhan"，技术栈写 HTML/CSS/JS，需更新为 React + Vite + Express + sql.js + DeepSeek |
| OPT-002 | 错误日志机制 | 中 | 前后端缺少统一的错误日志收集，线上排查问题依赖用户反馈。可接入 Sentry / 本地日志文件 |
| OPT-003 | 移动端适配测试 | 中 | 应用设计为 mobile-first (max-width 480px)，但未在真机或 DevTools 移动模拟器上系统测试各种屏幕尺寸 |
| OPT-004 | 前后端类型安全 | 低 | 当前 API 请求/响应无类型定义，可引入 JSDoc / TypeScript 逐步加强 |

---

## ✨ 功能待增

| 编号 | 功能 | 优先级 | 说明 |
|------|------|--------|------|
| — | *暂无* | — | 有新想法时在此追加 |

---

> **维护规则**：发现 bug 时在"待解决问题"区新增条目，修复后移至"已解决问题"区并补全根因和方案。优化想法和新功能需求随时追加到对应分区。

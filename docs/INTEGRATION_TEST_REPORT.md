# 第六阶段联调验收记录

## V0.6.1 验收（2026-11-20）

分支 studio-integration-v061，既有未提交工作先保存为检查点 847b5d1。只读核验真实 Lumate V07 工作区 dfc9554，未改其源码/配置。以下 V06 记录保留为历史；V061 真实联调结果以本节为准。

`node scripts/verify-v061.mjs`：构建、17 项单元、新增 API/浏览器、社区 API 与 Chrome、教师创作审核发布、导师、杠杆太阳系、登录历史、页面非空、刷新恢复、移动触控、创作 API 最终全部通过。逐条命令和退出码见 `test-artifacts/v061/results.json`，原始输出在 logs 子目录。旧脚本曾误选外部免密影子账号，修正测试账号筛选后通过，未重设真实账号密码。

`tests/integration-v061.mjs` 覆盖对象权限、原会话恢复、任务保留、租约、revision、心跳并发去重、后台及断网、报告只读、过期/取消/下架/停用/撤权和 v1 嵌套时长。`tests/session-restart-v061.mjs` 实际重启 Docker web，确认时间、revision、事件和心跳去重持续存在。`tests/e2e-v061.mjs` 完成独立 Chrome context 中的部分学习→关闭→恢复→竞争拒绝→完成→全新浏览器历史报告→刷新，报告不增加时间或事件。

迁移：专用空库 001–009 通过；升级库从 008 历史用户/课件/报告升级 009、重复执行及 NULL 时长保留通过。测试脚本首次因导入路径中断，修正后通过。

真实双系统：`node tests/e2e-lumate-v061.mjs` 使用真实 Lumate 登录和启动；部分学习后新浏览器恢复同 session，两项分数任务完成，严格接收器成功收到 v1 + 嵌套时长，只保存一份结果，回跳正常；再次新浏览器授权旧报告，时间和事件不变。记录在 `test-artifacts/v061-real/result.json` 及截图。查询、恢复和报告新授权由服务端测试驱动调用，当前 Lumate UI 没有接入，**不能宣称新增用户页面闭环完成**。本轮结果为 recorded_only（未关联新计划任务），不将其称作新计划任务自动完成验收。

限制：本轮未重复调用付费真实 AI；协议单元、预设导师和模板创作回归已执行。真实手机、生产域名/证书、跨设备和多实例压力未测。Lumate 原有六项基线失败未在 Studio 修复。暂不适合进入部署验收；后续见 LUMATE_V07_FOLLOWUP.md。

日期：2026-11-20。环境：本机 Docker Desktop、Node 22、PostgreSQL 17、Chrome/Playwright；服务只绑定 `127.0.0.1`。使用随机测试主体与已有演示课件，不使用真实学生资料。Lumate 主系统只读检查，真实 Lumate 联调未执行。

## 已执行

| 命令或场景 | 实际结果 |
|---|---|
| `npm run build` | TypeScript 通过 |
| `docker compose --env-file .env.docker.local --profile mock up -d --build --wait` | Studio、数据库与 Mock 服务健康 |
| `node tests/e2e-integration-v06.mjs` | 浏览器登录 Mock、查询真实映射资源、跨站进入 Studio、操作分数、完成报告、回跳、HMAC 回传及去重全部通过 |
| `node tests/integration-api-v06.mjs` | 非法客户端、未映射章节/知识点、来源与回跳地址、版本、过期码、两个外部主体隔离、接收端停止和服务重启后重试全部通过 |
| `node tests/e2e-integration-admin-v06.mjs` | 管理员实际登录、四个管理区块可见；重复映射返回同一 ID，取消后可恢复；收窄客户端授权范围后启动请求被拒绝，随后恢复原范围 |
| `npm test` | 14 项规则、课件结构、AI 响应和脱敏单元测试全通过 |
| `docker compose --env-file .env.docker.local exec -T web node build/migrate.js` | 重复运行迁移成功，无再次应用 |
| 隔离空库 `studio_v06_migration_check` | `001_initial.sql` 至 `008_integration_task_completion.sql` 全部应用成功；测试库随后移除，业务库未清理 |
| `e2e-login-ui`、`e2e-lesson-controls`、`e2e-solar-selection`、`e2e-studio-layout` | Docker 本地登录、三课件交互、太阳系桌面/手机、创作布局均通过 |
| 认证限流本地 API 检查 | 同一非法客户端第 1 次返回 401，第 121 次在一分钟窗口返回 429；正常 Mock 闭环随后通过 |
| 临时 `INTEGRATION_MODE=standalone` 容器（4322） | `/health` 200、主页 200、`/api/assets` 返回 3 个数据库课件、集成目录 404；验收后容器已停止 |
| 隔离 Docker 回归库的 `tests/community.mjs`、`tests/e2e-community.mjs` | 社区筛选、收藏、许可改编、版本、合集、审核、举报、下架与历史记录通过；浏览器手机布局通过 |
| 隔离库的 `tests/e2e-full-flow.mjs`、`tests/e2e-tutor.mjs`、`tests/e2e-lessons.mjs` | 教师创作、审核发布、学生学习、Three.js 预览、导师、杠杆和太阳系规则报告通过 |
| 隔离库的 `tests/e2e.mjs`、`tests/e2e-pages.mjs`、`tests/e2e-resume.mjs`、`tests/e2e-mobile.mjs` | 登录与持久化、页面非空、刷新恢复、移动触控通过 |

浏览器截图：`test-artifacts/integration-v06/mock-knowledge.png`、`studio-lesson.png`、`studio-report.png`、`admin.png`。Mock 接收端只保存一份 `event_id`；重复提交返回 `duplicate:true`，错误签名返回 401。重复完成同一 Studio 会话只保留一个待投递结果事件。接收端停止时学习报告保留，投递事件为 `failed`；Studio 与 Mock 重启后转为 `delivered`，投递尝试至少两次。

集成 API 测试也分别创建“未完成规则任务的已提交会话”和“两类分数任务均正确的已完成会话”，确认本地完成状态及外发 `completion_status` 与实际评价一致。

回归中曾发现集成挂件对普通课件会话请求返回 404，使太阳系浏览器控制台报错。修复为本人普通会话返回 `{linked:false}`，独立模式不发出集成上下文请求；重跑太阳系和 Mock 集成流程均通过。旧 `e2e-lessons` 与 `e2e-mobile` 使用过宽的“选择行星”标签定位，和新答案区域重名导致 Playwright 严格模式失败；改为定位稳定的 `#planetSelect` 后均通过。旧社区与创作脚本在独立 Docker 项目、独立 PostgreSQL 数据卷和测试账号中运行，未向用户业务库写入回归作品。测试容器已停止，测试卷保留。

## 范围与剩余风险

上述是 Mock 集成验收，不代表 Lumate 真实单点登录或真实结果接收完成。当前未完成真实 HTTPS/证书、生产密钥托管、OIDC、按客户端 Webhook 密钥、长时间网络故障、多实例压力、真实教材版本与监护权限联调。参见 `LUMATE_REQUIRED_CHANGES.md`。

# Lumate Studio（开发中）

当前实现范围：独立 PostgreSQL 数据库及迁移、管理员初始化、账号登录与服务端会话、角色限制、资源读写与版本、三个种子课件、学习事件去重和规则评价、真实学习反馈。服务端提供 `dist/app.html`，旧的 `dist/index.html` 是未使用的第一阶段原型。当前仍不能作为 V1.0 验收或儿童产品部署。

第三阶段加入学习状态接口、预设或模型教学引导、导师历史与用量记录，以及服务端 AJV 课件结构校验。设置 `AI_API_KEY` 才会尝试调用模型；可选 `AI_BASE_URL`、`AI_MODEL`、`AI_PROVIDER`、`AI_TIMEOUT_MS`。未设置密钥时界面明确显示预设教学提示。不要把真实儿童资料用于开发测试。

第四阶段开发版新增创作工作室：受控模板方案、异步生成任务、结构化作品快照、版本修改与恢复、规则预览、人工审核和发布到原有资源中心。真实 AI 模式仅对教师和管理员显示，且要求服务端配置 `AI_API_KEY`；模板模式明确标记为 `TEMPLATE`。V0.4.1 修复未登录首页与导航，并通过 DeepSeek 三种场景的真实生成、修改和版本持久化测试。作品试玩复用正式课件渲染器，任务支持受控重启恢复。目前只支持分数、杠杆和太阳系三种受控场景。参见 `docs/CREATION_STUDIO.md`。

2026-11-18 前端视觉升级加入原创探索插画、统一设计变量、响应式导航、资源卡片、创作步骤及学习反馈样式；仍从数据库加载资源和学习记录。设计与无障碍说明见 `docs/UI_DESIGN_SPEC.md`，浏览器截图见 `test-artifacts/visual/`。

第五阶段开发版加入真实资源社区、收藏与资源书架、知识主题合集、明确许可下的作品改编、精选、举报和下架。合集与改编作品继续由现有管理员审核发布；公开作品和学习反馈仍复用原资源与学习 API。运行已有数据库时先执行 `npm run build` 和 `node build/migrate.js` 应用 `006_community.sql`，再启动服务。社区截图见 `test-artifacts/community/`；规则、权限及限制见 `docs/COMMUNITY_DESIGN.md`、`docs/COLLECTION_DESIGN.md`、`docs/REMIX_DESIGN.md`。

第六阶段新增 Studio 侧外部平台集成能力：人工知识点映射、受凭证保护的资源目录、90 秒一次性启动码、独立外部主体关联、任务上下文、规则结果事件、HMAC Webhook 与失败重试，以及管理员集成后台。默认 `INTEGRATION_MODE=standalone`，本地学习无需 Lumate。`mock_integration` 已通过本地 Mock 跨服务浏览器验收；**Lumate 主系统未修改，真实双系统单点登录与结果接收尚未完成**。审计、协议和限制见 `docs/LUMATE_INTEGRATION_AUDIT.md`、`docs/INTEGRATION_ARCHITECTURE.md` 与 `docs/INTEGRATION_TEST_REPORT.md`。

## 本地准备

Studio 管理员现在可从导航“AI 设置”管理服务商、模型和 Key，测试连接并保存后立即生效。Key 在后端加密持久化，仅返回掩码；普通用户无权访问。入口 `http://127.0.0.1:4320/#ai-settings`，详见 `docs/AI_SETTINGS.md`。

V0.6.1 新增原会话查询与恢复、服务端活动窗口计时、写入租约/revision、跨浏览器只读报告重新授权。先应用 `009_session_reliability.sql`；集成默认仍关闭。保留 v1 顶层契约，时长作为 `evidence_summary.learning_time` 的可选嵌套证据。真实本地 Lumate V0.7 启动与接收器已验证；恢复和历史报告由测试服务端驱动验证，其用户页面仍需接入，详见 `docs/LUMATE_V07_FOLLOWUP.md`。

隔离回归：`node scripts/verify-v061.mjs`，依赖专用 V061 Compose 项目及 `/private/tmp/lumate-studio-v061.env`。原始输出在 `test-artifacts/v061/logs/`；真实双系统脚本为 `tests/e2e-lumate-v061.mjs`，使用已有 V07 临时 fixture。方案见 `docs/SESSION_RESUME.md`、`docs/TRUSTED_LEARNING_TIME.md`、`docs/REPORT_REAUTHORIZATION.md`、`docs/LUMATE_V07_COMPATIBILITY.md`。

### Docker Desktop（本地开发）

Lumate 与 Studio 已支持一套本地 Docker 联合运行：`./scripts/docker-combined.sh up`。入口为 `http://127.0.0.1:3003/`（Lumate）与 `http://127.0.0.1:4320/`（Studio），复用双方既有数据卷和认证配置。完整说明、演示和数据保留验收见 [联合 Docker 运行说明](docs/DOCKER_COMBINED.md)。

在项目目录执行 `./scripts/docker-local.sh up`。脚本会生成权限为 `600` 的 `.env.docker.local`，其中是随机数据库密码和默认宿主端口 `4320`；该文件被 Git 和 Docker 构建上下文忽略。访问 `http://127.0.0.1:4320/`，健康检查为 `http://127.0.0.1:4320/health`。如端口已被占用，可在该文件中修改 `HOST_PORT` 后重新运行 `up`。当前 Docker 配置只绑定 `127.0.0.1`，不用于公网部署。

本机测试数据库的 `55437` 是 PostgreSQL 端口，不能作为网页地址；Docker 网页容器对应的是 `4320`。

`./scripts/docker-local.sh status` 查看容器，`./scripts/docker-local.sh logs` 查看网页日志，`./scripts/docker-local.sh restart` 重启网页服务，`./scripts/docker-local.sh down` 停止容器。`down` 不删除 PostgreSQL 数据卷；请勿使用 `down -v`。首次启动自动执行迁移并幂等初始化三个演示课件，随后使用 `/api/auth/bootstrap` 建立自己的管理员账户。Docker 默认使用本机可用的 Node 24.22.1 和 PostgreSQL 17 镜像；需要其他镜像时可通过 `STUDIO_NODE_IMAGE`、`STUDIO_POSTGRES_IMAGE` 环境变量指定。镜像内自行编译 TypeScript，无需先在宿主机生成 `build/`。详见 [Docker 本地运行说明](docs/DOCKER_LOCAL.md)。

模拟联调时，在忽略提交的 `.env.docker.local` 中设置 `INTEGRATION_MODE=mock_integration`、至少 32 字符的 `INTEGRATION_WEBHOOK_SECRET`、`MOCK_PASSWORD`、`MOCK_CLIENT_ID`、`MOCK_CLIENT_SECRET`；由 Studio 管理员 API 创建同 ID 客户端，Webhook 指向 `http://mock_lumate:4331/webhooks/studio-learning`，允许回跳 `http://127.0.0.1:4331/knowledge`，人工确认课程、章节和知识点映射。然后执行 `docker compose --env-file .env.docker.local --profile mock up -d --build --wait`，Mock 页面为 `http://127.0.0.1:4331/`。完整配置与测试方法见 `docs/INTEGRATION_TEST_REPORT.md`。密钥只放本地服务端配置，不提交到 Git。关闭集成时改回 `standalone` 并重建网页容器。

联调验证：`node tests/e2e-integration-v06.mjs` 执行真实 Chrome 的 Mock→Studio 学习和签名回传；`node tests/integration-api-v06.mjs` 会停止并重启本地 Mock、重启 Studio，以测试投递恢复，请在本地测试时单独运行。`LOGIN_EMAIL` 与 `LOGIN_PASSWORD` 指向本地管理员测试账号时，`node tests/e2e-integration-admin-v06.mjs` 可验收管理后台。测试不会向 Lumate 主系统发送请求。

需要 Node 22 和 PostgreSQL 16 或 17。复制 `.env.example` 并设置独立数据库连接；不要复用 Lumate 数据库。运行 `npm install`、`npm run build`、`node build/migrate.js`、`node build/seed.js`、`npm start`。前端与 API 同源，默认地址 `http://127.0.0.1:4317`，健康检查 `http://127.0.0.1:4317/health`；使用前检查端口占用。首次通过 `POST /api/auth/bootstrap` 提供邮箱、姓名和至少 12 位密码创建管理员。初始化后端点返回 409。管理员再调用 `POST /api/admin/users` 创建学生账号。不要在公网开放初始化端点。

**请通过对应服务地址在浏览器打开页面（Docker 为 `http://127.0.0.1:4320/`，宿主机运行默认为 `http://127.0.0.1:4317/`），不要直接打开 `dist/app.html` 文件。** 单独的 `file://` 页面无法访问同源 API 与课件模块；误打开文件时页面会引导到本地服务。

## 安全与待办

密码由 scrypt 加盐哈希；会话令牌只保留哈希，Cookie 为 HttpOnly、SameSite Strict；写操作须带登录响应中的 `X-CSRF-Token`。连续失败登录有本机进程限流。仍需管理员账户恢复、课程协议校验、监护关系核验、完整内容政策检查、分布式限流及安全评估。现阶段请勿放入公网或录入真实儿童资料。

架构选择：采用单个 Express TypeScript 服务与 SQL 迁移作为首批增量，降低初始复杂度。与需求推荐的 Next.js、NestJS、Prisma 和 Redis 方案不同，正式 V1.0 应在功能和安全评审时决定是否迁移到这些框架。

## 创作场景扩展（2026-11-20）

本地工作室已支持七类互动：分数、杠杆、太阳系、几何图形、一次函数、串联电路、跨学科单选问答。选择「按描述自动选择」后输入需求即可设计；教师、管理员可选择「AI 帮我设计」生成自定义主题。模板问答仅为基础科学示例。详见 [场景能力与限制](docs/SCENE_CAPABILITIES.md)。

本地 Docker 地址保持 `http://127.0.0.1:4320/`。进入创作工作室，刷新后可见自动选择与七类选项；无需重建账号或数据库。

## 组合图形创作（2026-11-23）

组合图形课件现已支持温度计、数轴、物品搬运、数值卡和说明卡的组合与共享变量。可在创作工作室按描述生成，或把已有 quiz 修改为图形版本。详见 docs/GRAPHIC_COMPOSER.md。

创作课件时可选择是否提供学习引导师；设置随版本保存。启用后导师结合学生回答、当前实验和任务依据引导，课外问题会转回学习范围，含糊问题会先澄清。未配置模型仍明确使用预设教学提示，详见 docs/AI_TUTOR_DESIGN.md。

课件支持按实际内容自动设计封面或上传PNG/JPG/WebP图片，作品工作台可更换并保存新版本。首页读取管理员设置的真实精选列表，支持所有已发布课件类型及查看更多。

教学动画可启用本地 Skills 工作器，配置与边界见 [docs/SKILLS_ANIMATION.md](docs/SKILLS_ANIMATION.md)。现有课件及导师继续复用原接口；Skill 输出仍须通过安全 Schema 与教学内容检查。

## 互动课件专项升级（2026-11-30）

创作工作室选择“互动课件”，用自然语言描述对象和操作；教师/管理员选择 AI 设计。成熟组件继续复用，复杂或新创意通过隔离的 HTML/CSS/SVG 页面生成。项目运行时按阶段读取10个独立 Skills，不需要每份自由课件启动 Codex CLI。教学动画仍使用原流程。

新增逐页生成与浏览器验证、成功页复用、一次受控局部修复、页面/任务编辑及历史版本。数学灵感覆盖8类代表模型；蛋糕、披萨、巧克力、纸片、圆片的封面、任务和画面使用同一语义对象。

本地入口：[Studio](http://127.0.0.1:4320/) 与 [Lumate](http://127.0.0.1:3003/)。真实 AI 样例、复测记录及限制见 [专项测试报告](docs/COURSEWARE_UPGRADE_TEST_REPORT.md)；架构、Skills、开发、安全和成果文档见 [专项汇总](docs/COURSEWARE_UPGRADE_SUMMARY.md)。复杂学科内容仍需人工审核，不承诺任意创意一次生成即达到发布质量。

## 线上同机部署准备

Studio 现提供与 Lumate 相同风格的 `linux.sh`、`docker-compose.deploy.yml` 和 `deploy/.env.production.example`。先运行 `sh linux.sh prepare` 生成私有配置，再填写两个 HTTPS 入口，执行 `sh linux.sh check` 和 `sh linux.sh up`。客户端标识固定为 `school-platform`。现有公网 HTTP Lumate 入口及尚未启用的对接路由不能直接完成配对；先核对 [线上配对说明](docs/ONLINE_LUMATE_PAIRING.md)，不要将本地联合部署文件用于线上。

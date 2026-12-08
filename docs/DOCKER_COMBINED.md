# Lumate 与 Studio 本地 Docker 联合运行

两个产品在 `lumate-studio` Compose 项目中运行。Lumate 镜像以现有本地镜像为依赖基础，复制包含集成代码的 V07 工作树；未修改 Lumate 源码、账号或原课程。两个数据库保持独立，沿用 `lumate-customized_data`、`lumate-customized_uploads` 和 `lumate-studio_studio_db` 数据卷。

## 入口与命令

- Lumate：`http://127.0.0.1:3003/`，使用原 Lumate 账号。
- Studio：`http://127.0.0.1:4320/`，保留独立 Studio 登录；从 Lumate 的已映射课件进入无需再次登录。
- `http://127.0.0.1:3003/studio` 可进入 Studio。
- 两个浏览器入口均为仅本机可访问的 HTTP，不需要安装证书或跳过浏览器安全检查。

浏览器曾因自签名证书遭遇 NET::ERR_CERT_AUTHORITY_INVALID，现已改为回环 HTTP。INTEGRATION_LOCAL_BROWSER_ORIGINS 只显式放行 http://127.0.0.1:3003，默认关闭，不能用于远端 HTTP。容器间 Webhook 仍使用内部 HTTPS 和显式 CA 校验。4443/4444 为内部 TLS 检查的旧端口，不作为用户入口；无需安装证书或点击高级继续。所有宿主端口仅绑定回环地址。

联合运行切换到真实 Lumate 后停止旧 Mock 页面，避免把模拟入口误当真实系统；切换回 Mock 时应使用原 `.env.docker.local` 配置并按独立运行文档启动相应 profile。

在 Studio 目录运行 `./scripts/docker-combined.sh up` 启动/更新并配置客户端；`status` 查看全部容器；`logs [服务名]` 查看日志；`demo` 幂等创建虚构演示账号与课程及人工显式映射；`stop` 停止 Lumate 与网关，保留 Studio 和数据卷。不要同时启动旧的 `lumate-api/lumate-web` 容器写同一 SQLite 卷。

配置在 Git 忽略的 `.local/combined/`，Compose 变量在 compose.env、继承的 Lumate 认证/加密配置在 lumate.env、证书在 tls/。随机集成凭证仅放服务端。LUMATE_SOURCE 指向 `/Users/xian/Documents/Codex/2026-11-20/lumate-v07`，可在 compose.env 更换。当前 Dockerfile 依赖本机已有 `lumate-api:local`、`lumate-web:local` 镜像，不是用于空机器的通用生产发布文件。

首次切换已备份原 SQLite 为 `.local/combined/backups/lumate-before-combined.db`，原 PostgreSQL 为 studio-before-combined.sql。再次更新前可在停写窗口重复备份为新文件，禁止覆盖唯一备份。切回旧服务应先停联合 Lumate，保留所有数据卷；Studio 回退时按 DATABASE.md 处理报告作用域 Cookie，不使用 down -v。

## 数据与集成

### Studio AI 配置

Studio 的服务端配置在 `.local/combined/ai.env`，字段为 AI_API_KEY、AI_PROVIDER、AI_MODEL、AI_BASE_URL、AI_TIMEOUT_MS；修改后运行 `./scripts/docker-combined.sh up`。Compose 使用 env_file 并移除基础配置中的空值覆盖，密钥不会进入镜像构建或浏览器。该文件权限 600，所在目录 700，Git 与 Docker 构建忽略整个 .local 目录。

Studio 已增加仅管理员可用的 AI 设置页（http://127.0.0.1:4320/#ai-settings）。Lumate 自身已有 `/settings/ai` 页面，是否可填个人 Key 取决于管理员账号策略；该页面配置不会自动同步给 Studio。Studio 设置页可测试连接、保留或更换 Key、开关 AI；后端强制管理员及 CSRF，AES-256-GCM 加密保存到 .local/combined/ai-config/settings.enc。加密主密钥在服务器 ai.env 中，不回传前端；保存后立即生效并在重启后加载。

2026-11-20 修复：联合部署时 Studio 未收到 AI_API_KEY；接入有效 DeepSeek 凭证后，又发现 strategy 输出说明句导致 Schema 失败。提示词现明确列出允许的策略词，保留服务端校验。`node tests/e2e-live-tutor.mjs` 真实调用返回 source=model、ai_available=true，浏览器显示实时回答；证据在 test-artifacts/live-tutor/。此结果只验证 Studio 导师，不代表 Lumate 继承的另一份平台 Key 已修复。

原用户、课程及 Studio 学习记录已逐 ID 与备份比对保留。仅新增一名虚构演示学习者、一个演示空间和一条实际学习记录用于验收。演示凭证位于 `.local/combined/demo.json`；不要把该文件提交。已有 23 个 Lumate 学习空间不自动按名称映射，管理员仍需为课程、章节和知识点稳定 ID 明确配置 Studio 映射。

网关在独立 combined 网络固定为 `172.30.61.10`；Studio 仅信任该地址的 HTTPS 协议头，默认独立运行不信任代理。若本机网络与 `172.30.61.0/24` 冲突，需同步调整 Compose 子网、固定地址和 STUDIO_TRUST_PROXY。Webhook 从 Studio 经网关容器的 HTTPS 4443 送到 Lumate API，不依赖宿主机进程。证书 CA 显式供 Node 信任，不关闭 TLS 校验。

## 实际验收

`node tests/e2e-docker-combined.mjs`：Chrome 登录 Lumate，知识点查询课件，安全进入 Studio，完成两项分数任务，TLS/HMAC 回传，Lumate 接收为 completed/task_completed，回跳后刷新仍有结果，运行时错误为空。证据在 `test-artifacts/docker-combined/`。

保留数据核验：原 Lumate 3 个账号、23 个课程均存在；加演示后为 4/24。原 Studio 9 个用户、3 个资源、20 个学习会话均存在；演示后为 10/3/21。详见 data-preservation.json。

当前联合部署接通的是 V07 已实现的启动/学习/结果流程。Lumate 页面仍未接入 V061 的恢复及旧报告重新授权操作，见 LUMATE_V07_FOLLOWUP.md。AI 服务沿用原配置；当前 Lumate 日志中的模型凭证探测返回 401，联合部署不代表 AI 凭证已修复。规则课件、预设提示不依赖模型。尚未进行真实手机及生产证书验收。

入口修复验收：默认 Chrome context（未设置 ignoreHTTPSErrors）完成 HTTP Lumate 登录、Studio 课件、回传和返回；Studio 普通登录桌面/手机通过。构建与18项单元通过，包含本机HTTP来源限制测试。证据在 test-artifacts/local-http/。Lumate 返回页使用一次性页面状态，刷新该返回页可能提示未找到本次记录；持久结果仍可从课程页和结果 API 查看。

# Docker 本地运行

## 启动

1. 启动 Docker Desktop。
2. 在 `lumate-studio` 目录运行 `./scripts/docker-local.sh up`。
3. 打开 `http://127.0.0.1:4320/`；健康检查为 `/health`。

登录页可直接打开 `http://127.0.0.1:4320/?view=login`。如果此前的标签页一直未刷新，请用新标签打开该地址，以加载当前前端脚本。邮箱与密码字段只填写账号字符，不填写 `mailto:` 链接文字。

本机另有 `lumate-studio-test-db` 测试数据库使用 `127.0.0.1:55437`；它是 PostgreSQL 连接端口，不提供网页。Docker Desktop 若显示多个容器，请打开 `lumate-studio-web-1` 对应的 **4320**，不要打开测试数据库的 55437。

首次运行会创建 `.env.docker.local`，保存随机生成的数据库密码与 `HOST_PORT=4320`。文件不会进入 Git 或镜像；请自行保管，不要公开。Docker 的 PostgreSQL 卷独立于宿主机已有的 Lumate 数据库。端口只绑定本机回环地址。若 4320 已占用，修改该文件中的 `HOST_PORT`，然后重新运行 `up`。

本地 Compose 使用普通 HTTP，因此登录 Cookie 在此回环地址关闭 `Secure` 标记，仍保留 `HttpOnly` 与 `SameSite=Strict`。生产环境默认使用 `Secure`；不要把这份本地 Compose 配置直接用于公网。

| 命令 | 作用 |
| --- | --- |
| `./scripts/docker-local.sh up` | 构建镜像，迁移、初始化并等待健康检查 |
| `./scripts/docker-local.sh status` | 查看两个容器状态 |
| `./scripts/docker-local.sh logs` | 查看网页服务最近日志 |
| `./scripts/docker-local.sh logs db` | 查看数据库最近日志 |
| `./scripts/docker-local.sh restart` | 重启网页服务，保留学习数据 |
| `./scripts/docker-local.sh down` | 停止容器，保留数据库卷 |

需要 AI 功能时，在本地进程环境中设置 `AI_API_KEY` 后执行 `up`，不要将密钥提交到代码库。启动脚本不会生成管理员弱密码；首次使用应通过 `/api/auth/bootstrap` 自行创建管理员。不要向本地开发库录入真实儿童资料。

## 常见故障

- `Docker 服务未运行`：先打开 Docker Desktop，再运行脚本。
- 端口绑定失败：修改 `.env.docker.local` 的 `HOST_PORT`，不要停止其他项目服务。
- 镜像下载失败：默认 Node 镜像是 `node:24.22.1-alpine`。首次升级需要从镜像仓库拉取；若网络无法连接，请在有网络的环境拉取后重试，或通过 `STUDIO_NODE_IMAGE` 指向已核验的同版本镜像。正式部署也使用 Node 24.22.1 LTS；安全更新发布后应重新评估并升级镜像。PostgreSQL 默认镜像为 `mirror.gcr.io/library/postgres:17-alpine`。
- 网页容器不健康：运行 `./scripts/docker-local.sh logs`，检查迁移错误；`./scripts/docker-local.sh logs db` 查看 PostgreSQL 状态。
- 已有数据库卷使用旧密码：不要删除卷。恢复该卷原来使用的 `POSTGRES_PASSWORD`，或另建独立的 Compose 项目。

迁移和演示数据初始化在网页容器启动时执行，均采用幂等处理。`down` 不删除数据；不要使用 `down -v` 或手动清库。Docker 构建上下文不包含本机 `.env`、`node_modules`、`build` 与测试产物。

# GitHub 发布与已有课件迁移

新仓库只保存源码、部署样例和测试。Studio 的创作项目、版本、已发布资源、学习记录及封面存于 PostgreSQL；动画视频存于独立数据卷。这些内容不能放入 Git 仓库。

## 已完成的本机备份

2026-12-08 从本机 Studio PostgreSQL 导出自定义格式备份，并将视频数据卷打包。备份存放在本机私有目录 `~/Documents/Codex/lumate-studio-private-backup/2026-12-08/`，不包含在发布仓库。导出时数据库包含 129 个创作项目、171 个作品版本、19 个资源。上线前应重新备份并核对数量，避免备份后新增作品遗漏。

备份包含用户和学习数据，只能通过授权的加密传输渠道交给线上服务器管理员；不要提交 GitHub、复制到公共目录或放入部署镜像。原本机 Docker 数据卷继续保留；不要运行 `docker compose down -v`。

## 线上恢复顺序

1. 先备份线上已有的 Studio 数据库和视频数据卷。若线上 Studio 已有数据，不得直接用本机备份覆盖；需要单独规划合并。
2. 在新服务器部署代码及私有环境配置，确保 Studio 数据库为空，且数据库/视频卷与 Lumate 卷隔离。完成 `sh linux.sh prepare`、配置 HTTPS 地址和密钥、`sh linux.sh check` 后再启动。
3. 通过受控渠道上传 `studio.dump` 与 `studio-videos.tar.gz`，验证 SHA-256；恢复至空的 Studio 数据库和对应视频卷。`pg_restore` 使用与备份兼容的 PostgreSQL 版本。恢复前后分别统计 `creation_projects`、`creation_versions`、`assets`，并抽查旧作品、封面与视频可打开。
4. 确认恢复成功后，才启用 Lumate 配对；客户端标识统一为 `school-platform`。详见 [线上配对前提](ONLINE_LUMATE_PAIRING.md)。

当前线上 Lumate 只提供 `http://47.92.100.245:20808/`，其集成目录接口此前返回 404。Studio 真正配对需要双方可信 HTTPS 入口、Lumate 部署包含集成路由并启用功能、服务端一致的客户端密钥和 Webhook 签名密钥，最后完成真实启动及学习结果回传测试。仅将 Studio 源码上传 GitHub 不代表线上配对成功。

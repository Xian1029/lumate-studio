# 线上更新与数据保留

功能更新只替换 lumate-studio Deployment 的镜像，不删除或重建数据库、PVC、Secret，不重新导入初始化数据库。持久卷存在并不等于备份可用。

## Kubernetes 更新前

1. 运行 `bash scripts/check-k8s-persistence.sh lumate`，核实 PostgreSQL 的 PGDATA 位于已绑定 PVC。脚本只读，不输出密钥；数据库不在 lumate-pg Pod 或采用不同镜像时须人工检查。
2. 比较更新前后 Studio 的 DATABASE_URL 所指向的主机、端口、数据库、schema，保持一致。不要将完整连接串贴到日志。
3. 对实际 Studio 数据库执行 pg_dump 自定义格式备份，并在隔离数据库验证可以恢复。备份存放在集群外；记录用户、作品和作品版本数量。
4. 保留 AI_SETTINGS_ENCRYPTION_KEY、会话及集成密钥。AI 配置加密存入 PostgreSQL system_settings 表；首次升级时保持原 AI_SETTINGS_FILE 可读以便自动导入，迁移验证前不要删除原文件。ANIMATION_VIDEO_DIR 必须挂载持久卷；仅保留 PostgreSQL 不会保留视频文件。
5. 确认数据库 PV 回收策略为 Retain；禁止发布流水线执行删除 PVC、删除 namespace、数据库重置、种子库覆盖或清理生产数据命令。

## 更新

使用现有 Deployment 的 set image 或发布平台“更新镜像”，保留原有 env、Secret 引用、PVC 挂载和数据库服务。等待 rollout 成功后，验证旧账号登录、旧课件打开、历史学习记录和 AI 配置，并比较更新前记录的数量。出现空数据立即停止后续写入，检查连接目标和原 PVC，不要先导入空库。

回滚优先恢复旧应用镜像，不自动回滚数据库；迁移须保持向后兼容。数据库恢复必须先确认备份和业务写入时间，避免覆盖更新后的业务数据。

## Compose

保持原项目名和原 volumes；仅更新 web：`docker compose … up -d --build --no-deps web`。禁止 `down -v`、`volume prune`。换目录或项目名可能创建全新卷，表现为数据消失。不要直接改已有卷名，否则也会连接空卷。

## 已核实的代码行为与限制

Docker 启动执行 migrate 和 seed。migrate 根据 schema_migrations 跳过已执行迁移；seed 对固定示例记录使用 ON CONFLICT DO NOTHING，不清空用户作品。后续 SQL 迁移仍须审核，不能由此推断全部迁移绝无风险。

仓库不能证明线上 PVC、Jenkins 发布步骤和 Secret 配置正确。只有线上备份恢复验证及一次更新前后数据核对完成后，才能确认部署数据保护有效。

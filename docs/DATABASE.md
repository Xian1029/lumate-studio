# 数据库

## V0.6.1：009 迁移与回退

新增 cancelled_at、revision、last_activity_at、last_heartbeat_at、active_seconds、time_source、writer_id、writer_lease_expires_at、heartbeat_visible；原 sessions 增加 grant_scope、report_session_id；新增 learning_heartbeats 幂等表和 integration_access_revocations。旧时长不回填，保持 NULL；用户、课件、事件、报告均保留。

专用空库应用 001–009 通过。`scripts/check-migration-v061.mjs` 在专用升级库构造 008 结构及历史用户/课件/报告，再执行正式迁移及重复执行，验证历史不变。此脚本禁止用于业务库。

回退：先停止写入并备份 Studio PostgreSQL，停止新版实例；事务执行 `UPDATE sessions SET expires_at=LEAST(expires_at,now()) WHERE grant_scope='report';`，使新版只读 Cookie 失效（旧程序不识别其作用域，不能允许降级为全权限）。然后以 standalone 模式启动安全检查点 847b5d1 的完整应用及前端。保留 009 列和表，不删除学习数据或撤销迁移版本记录；旧程序可忽略增量列。恢复新版再开启集成。确需删列必须归档并另行评审。本轮未对业务库执行回退 SQL。

`001_initial.sql` 建立用户、会话、课件、版本、学习及审核基础表。`002_assets.sql` 扩充资源元数据，并为事件增加规则评价结果。课件版本通过 `(asset_id,version)` 唯一键固定；历史学习会话引用具体版本。事件通过 `(session_id,event_key)` 去重。删除资源应保留历史引用，当前尚未开放资源删除 API。

`npm run migrate` 只执行尚未记录的迁移。`npm run seed` 使用固定资源 UUID 和冲突忽略策略，重复执行不覆盖用户数据。

`003_tutor.sql` 新增 `tutor_messages`、`tutor_interventions` 与 `ai_usage_records`。学习状态按需从现有事件生成，不另存可被客户端伪造的完成标记。导师消息按 30 天保留策略由 `npm run retention:cleanup` 清理；部署环境仍需安排每日调度。
# 第四阶段迁移

`004_creation.sql` 扩展 `creation_projects`、`creation_versions` 和 `content_reviews`，新增 `creation_plans`、`creation_jobs`、`creation_messages`、`asset_publication_records`。公开资源仍存于既有 `assets` / `asset_versions`；学习记录仍使用既有会话、事件与评价表。发布记录固定审核版本与资源版本的对应关系。迁移不删除用户或历史学习数据。

## 第五阶段迁移

`006_community.sql` 新增 `asset_favorites`（用户／资源联合主键）、`asset_views`、`asset_permissions`（默认禁止改编和下载）、`content_collections`、`collection_items`、`collection_publications`、`asset_remix_relations`、`community_featured`、`content_reports`、`knowledge_points`、`asset_knowledge_links` 与 `external_knowledge_mappings`。`content_reviews.project_id` 改为可空，并加入 `collection_id` 与“二者恰有一个”约束，使合集复用原审核表。

合集 `revision` 用于并发写入检查；批准时把顺序与资源版本写入 `collection_publications.snapshot`。改编关系固定原资源与版本，删除项目或下架资源不删除历史学习和审核行。知识点表使用稳定 UUID，并通过资源插入／更新触发器同步关联；外部知识点映射表仅为以后与 Lumate 集成预留。迁移在全新隔离库和已有隔离库执行成功，重复运行没有重复变更。

## 第六阶段迁移

`007_integration.sql` 增量扩展现有 `external_knowledge_mappings`，将原单列主键转换为 `mapping_id`，增加课程、章节、状态、确认与更新字段；旧映射保留且默认待确认。新增 `integration_clients`、`external_identity_links`、`integration_launch_codes`、`integration_task_links`、`outbound_integration_events`、`integration_deliveries`。`outbound_integration_events.studio_session_id` 唯一，防止同次学习重复生成完成事件；每次投递按 `(event_id, attempt_number)` 唯一。迁移重复运行无新增变更，未读取或写入 Lumate 数据库。

`008_integration_task_completion.sql` 为任务关联增加 `local_completion_status`，把 Studio 规则结果的“学习中／已提交／已完成”与 Webhook 的待同步／已送达／失败状态分开。旧结果事件按已保存的 `completion_status` 回填，不重算学生评价。第六阶段在独立新建的空测试库验证 `001` 至 `008` 全量迁移通过，测试库随后移除；在已有本地业务库再次运行迁移无重复应用。

# 010_tutor_context.sql（2026-11-20）

可重复的非破坏性迁移：learning_sessions 新增 tutor_epoch integer NOT NULL DEFAULT 0，tutor_messages 新增可空 context JSONB。既有聊天不推测补填对象。只有用户确认清空自己的会话后才删除对应文字；会话行锁和 epoch 检查阻止清空前发出的异步回复重新入库。

011_cover_images.sql新增cover_images，包含owner_id、WebP二进制、mime_type、created_at。主键图片ID由版本JSON引用；不覆盖历史图片，不在删除作品时级联删除，保留旧版本。持久化复用现有PostgreSQL数据卷，未新增外部存储。

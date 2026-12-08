# 第六阶段集成审计（2026-11-18）

本审计只读取了 `/Users/xian/Documents/lumate`；未修改 Lumate 代码、配置或数据库。Studio 工作区在审计前已有第五阶段等未提交改动，本阶段保留这些改动。

| 能力 | Studio 现状 | Lumate 现状 | 集成方案 | 是否阻塞真实集成 |
|---|---|---|---|---|
| 用户身份 | `users` UUID、邮箱密码、`sessions` 哈希令牌与角色；管理员创建用户 | `apps/api/models/user.py` 使用 UUID、用户名密码与 `user_sessions`；`routers/auth.py` 提供登录、管理员建学生、停用与重置 | Studio 建立独立外部主体映射和短期授权码测试协议；正式生产需 Lumate 提供 OIDC 或等效受审协议 | 是 |
| 知识点 | `knowledge_points`、`asset_knowledge_links`；`external_knowledge_mappings` 只有平台、外部 ID、本地 ID 三列且主键限制一对一 | `knowledge_nodes` 属于 `courses`，可连 `course_content_tree`；课程知识图谱有用户鉴权读接口 | 增量迁移扩展上下文、状态与多对多映射；人工确认后查询资源 | 是，缺服务端知识目录契约 |
| 互动资源 | 已发布课件、不可变版本、社区收藏、合集、许可改编、精选和下架；公开查询排除草稿与已下架内容 | 未找到 Studio 资源目录或课件启动接口 | Studio 提供受凭证保护的资源查询与短期启动码 | 是 |
| 学习评价 | `interaction_events` 去重、服务端规则评价、`assessment_results`、反馈与 AI 导师记录 | `practice_results`、`learning_progress`、`concept_mastery` 与报告服务由 Lumate 自己管理 | Studio 从已完成会话和规则证据生成结果事件；Lumate 只接收证据并自行决定长期掌握度 | 是，缺接收接口 |
| 学习计划 | Studio 尚无外部任务衔接 | `learning_plans` 与 `learning_tasks` 为权威计划/任务；旧 `study_plans` 只读兼容 | Studio 保存外部任务引用和同步状态，不直接修改 Lumate 计划 | 是，缺回传处理规则 |

第五阶段代码核验：`src/community-routes.ts` 已实现公开资源、收藏、书架、改编许可、合集、精选、举报和下架；`migrations/006_community.sql` 包含相应表与约束。`docs/TEST_REPORT.md` 记录了 API、Chrome 和隔离数据库测试。审计时未把历史报告当作当前测试结果；第六阶段会重新执行相关回归。已知边界：原管理员资源 CRUD 允许管理员直接发布，正式平台应另行统一审核政策。

Lumate 只读核验的具体文件：`apps/api/services/router_registry.py` 注册认证、课程、进度、学习计划路由；`apps/api/routers/auth.py` 使用 `lumate_session` Cookie，未提供 OIDC 发现、授权或令牌接口；`apps/api/models/course.py` 的 `Course` 是学习空间，`apps/api/models/knowledge_graph.py` 的知识节点属于课程；`apps/api/models/learning_task.py` 的任务有可选 `knowledge_point_id` 和 `action_href`。未找到 Studio 所需的受信任身份断言、跨产品任务启动或结果 Webhook 接收接口。不能把 Lumate 的现有 Cookie 或用户 ID 直接视为 Studio 认证。

安全结论：两个系统必须保持独立数据库与会话。外部主体只能通过稳定 `(provider_id, external_subject)` 链接；同名或同邮箱不得自动合并。Studio 规则评价只提供本次证据，不能覆盖 Lumate 掌握度。真实模式在 Lumate 接口与密钥、回调域、权限范围联合确认前保持关闭。

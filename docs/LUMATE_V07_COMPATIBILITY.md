# Lumate V0.7 兼容性矩阵（2026-11-20）

只读核验实际工作区 `/Users/xian/Documents/Codex/2026-11-20/lumate-v07`，分支 `studio-integration-v07`、提交 `dfc95540341a0e78f574bd37f734931609ea163b`。本轮未修改 Lumate 源码或配置。读取其四份 `STUDIO_*` 文档及 `apps/api/routers/studio_integration.py`；下表基于源码和实际运行验证。

| 能力 | Lumate V0.7 实际协议 | Studio V0.6.1 | 结果 |
|---|---|---|---|
| 身份 | 本地登录后受信任服务端 Basic 认证并签发稳定用户 UUID | 原有客户端及外部主体映射 | 真实浏览器通过 |
| 知识目录 | 外部课程、章节和知识点 query 参数 | 完全保留旧字段 | 真实页面查询通过 |
| 新学习启动 | `/api/integrations/v1/launches`，原九个 camelCase 字段 | 默认 purpose=learning，原返回 entry_path 保留 | 真实浏览器通过 |
| 启动兑换 | 90 秒单次码与 Studio 自身 Cookie | 延续旧行为，新增 resume/report 目的 | 重放、过期及跨浏览器验证通过 |
| 未完成查询 | Lumate 尚无调用 | 新增 `learning-sessions`、最小信息、对象权限 | Studio API/浏览器测试通过；Lumate 需补调用 |
| 恢复 | 原 `/launch` 每次新建 StudioLaunch | 新 purpose=resume + 原 sessionId 与原 externalTaskId | 真实双系统服务端测试驱动通过；现有 Lumate UI 未接入 |
| 规则完成 | `completion_status`、任务和规则证据 | 保持原判定，复用原学习记录 | 真实接收 completed，未覆盖掌握度 |
| HMAC | 时间戳、原始体、事件 ID；Pydantic 顶层 extra=forbid | 保留全部 v1 顶层字段和签名算法 | 真实接收器通过 |
| 有效时间 | evidence_summary 为任意 dict，顶层不允许新增字段 | 仅新增嵌套 learning_time，可选、秒、未知为 null | 真实旧消费者接受，未增加第二条事件 |
| 回跳 | 已登记的 Studio returnTarget | 保留原链接和允许列表 | 真实浏览器通过 |
| 旧报告 | 原页面只有依赖旧 Cookie 的固定报告链接 | 新 purpose=report + 15 分钟限定报告 Cookie | 真实双系统新浏览器协议驱动通过；UI 需补授权调用 |
| 权限撤销 | Lumate 本身验证课程归属 | 新增服务端 access/revoke，并检查本地撤权记录 | Studio 安全测试通过；Lumate 尚未通知撤权 |

**新增请求字段**：`purpose` 可选，缺省 `learning`；`sessionId` 仅 resume/report 必需。所有原字段保留。新查询端点的客户端范围 `sessions:read` 需管理员显式授予已有客户端，不自动扩大旧客户端范围。事件仍为 `event_version=1`，嵌套 `evidence_summary.learning_time` 对现有接收器兼容，不要求旧消费者据此累加学习时间。

旧接口用户可继续新建学习和查看自身合法报告。新协议已具备 Studio 侧能力，但 Lumate 页面不能凭 Studio 升级自动出现“继续学习”和“重新授权报告”操作。测试脚本明确记录测试驱动代替的三项调用：查询、resume 授权、report 授权。尚不能宣称用户直接从当前 Lumate 页面完成新增全部流程。

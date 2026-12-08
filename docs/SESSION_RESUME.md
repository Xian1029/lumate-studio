# 未完成会话查询与恢复（V0.6.1）

Studio 继续使用原 `learning_sessions`、`interaction_events`、不可变课件版本和评价表。没有新的账号或学习引擎。`GET /api/integrations/v1/learning-sessions` 支持客户端、外部课程、原启动任务、知识点、课件、状态、分页查询。返回 `session_id`、课件及版本、任务进度、已完成任务、最近有效活动、7 天有效期、可恢复状态和最小计时信息。

受信任服务端须使用已启用客户端 Basic 凭证及 `sessions:read` 授权范围，外部主体经 `(client_id, external_subject)` 查找已有 Studio 用户；浏览器 Cookie 调用只按自己的 Studio ID 反查，并明确拒绝浏览器自报 `externalUserId`。撤销身份、停用用户或撤销课程授权后不返回其会话。

状态沿用真实生命周期：`learning`、`completed`、`expired`，新增 `cancelled_at` 支持取消。尚未创建会话时查询为空，不造“未开始”的学习记录。过期会话仍可查看只读历史，不可写事件、心跳或重新完成。

恢复在原 `POST /api/integrations/v1/launches` 中增加可选 `purpose=resume` 和 `sessionId`。其余外部上下文必须与原会话的任务、课程、章节、知识点、资源和版本一致。兑换启动码时再次检查账号、课程撤权、映射、发布状态和历史版本是否存在；直接回到原 session，不创建新行、不重评旧事件。前端读取原 context 恢复参数、行星和已验证任务。

事件、心跳、取消、完成均在 PostgreSQL 事务中锁定学习会话。写入者租约按 `X-Learning-Writer` 区分标签页；当前页面使用随机标识，刷新或换设备在旧页释放或租约到期后接管。事件和完成可提交 `expectedRevision`，旧版本返回 409。旧调用方未传写入标识时使用现有登录 CSRF 标识维持兼容，事务串行写入；当前页面始终传独立写入标识。发生竞争时中文提示要求关闭旧页面或稍后重试。

Lumate V0.7 的 `external_task_id` 实际是其每次生成的 **StudioLaunch ID**，不是学习计划任务 ID。恢复必须查询并复用原启动 ID；不能再走原 Lumate `/launch` 后将新 ID 强行绑定旧 session，否则接收器会拒绝结果。详见 `LUMATE_V07_FOLLOWUP.md`。

# Lumate V0.7 后续指令（本轮不修改 Lumate）

请在独立 Lumate 集成分支实施以下调用，保留原数据库与任务规则，并按实际登录用户执行对象级校验：

1. 增加已登录用户的“继续互动学习”接口。核验当前学习空间、章节、知识点及原 StudioLaunch 归属；调用 Studio `GET /api/integrations/v1/learning-sessions?externalUserId=<当前稳定 UUID>&externalCourseId=...&externalTaskId=<原 StudioLaunch ID>&status=learning`。服务端 Basic 客户端需要管理员授予 `sessions:read`。客户端凭证不可发到浏览器。
2. 可恢复时调用原 Studio launches，新增 `purpose=resume` 和 `sessionId`，保留原 `externalTaskId`。不要新建 StudioLaunch 后将新 ID 写到旧会话；Studio 结果严格绑定原授权记录。原历史版本可合法继续时保持相同 assetVersion。
3. 结果列表中的“查看详细报告”改成服务端重新授权操作。验证登录、课程、结果与原启动记录归属、用户及课程仍有效后，调用 Studio launches，新增 `purpose=report`、对应 sessionId，复用原上下文，再将 entry_path 对应 URL 交给浏览器。
4. 用户或课程权限撤销时，调用 Studio `POST /api/integrations/v1/access/revoke`，带当前受信任客户端凭证、登记来源及稳定用户/课程 ID；同时禁止新的启动与报告授权。Studio 无权读取 Lumate 数据库，不能自行发现权限变化。
5. 时长读取 `evidence.evidence_summary.learning_time`，仅在 source 为 lumate_studio、session_id 相符时展示“有效学习时长估计”。active_seconds 为 null 时显示未知。不要再作为原 Lumate 计时记录累计一次。仍按 `(client,event_id)`、`(client,studio_session_id)` 去重，不为补充时间重发新的完成事件。
6. 复测“部分学习→关闭浏览器→重新登录→原页面继续→完成→结果回传”和“全新浏览器从结果列表查看旧报告”。复用 Studio 的 v1 嵌套时间示例，覆盖撤权和断网、旧码、重复码、其他用户及下架课件。

上述是 Lumate 尚需增加的实际产品入口，当前真实联调测试中的服务端驱动仅验证协议可用，不能代替这些用户入口的验收。Lumate 原有 6 项基线失败也需由其工作区单独解决，不能在 Studio 中绕过。

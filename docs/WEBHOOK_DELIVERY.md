# Webhook 投递与故障恢复

Studio 事务内保存结果事件及原始会话，后台轮询领取 `pending`、到期 `failed` 或租约过期 `sending` 事件。领取使用数据库行锁和 `SKIP LOCKED`。每次调用超时 5 秒，租约 15 秒。失败后最多自动尝试 6 次，指数退避并附小幅随机抖动；超过上限转 `dead`，管理员可手动重投。所有尝试写入 `integration_deliveries`，错误只存错误类型或 HTTP 状态，不存密钥或完整学生资料。

请求头：`X-Studio-Event-Id`、`X-Studio-Timestamp`（Unix 秒）、`X-Studio-Signature`（小写 hex HMAC-SHA256）。签名消息为 `${timestamp}.${raw_body}`。Mock 接收端要求时间偏差不超过 300 秒、事件 ID 与正文一致，验证签名后以 `event_id` 幂等保存。正常接收 200；无效签名 401。正式 Lumate 端也必须按原始字节验签，不能重新序列化 JSON 后再验。

服务在外部接收成功、数据库确认前崩溃时，同一事件会重试；接收端必须幂等。外部服务不可用时 Studio 的报告已经持久化，任务显示待同步或同步失败，不冒充成功。管理员可从集成后台查看状态与发起人工重投。

本地故障注入测试曾停止 Mock 接收服务，确认事件进入 `failed` 并保存原报告；重启 Studio 与 Mock 后自动恢复投递为 `delivered`，投递记录至少两次。当前未完成真实网络代理、证书过期、生产级多实例并发与长时间故障压力测试。正式环境必须使用 HTTPS；开发 Mock 仅绑定环回地址。

# 服务端有效学习时长估计

时长为活动窗口估计，不能证明学生持续专注。数据库保存 `last_activity_at`、`last_heartbeat_at`、`active_seconds`、`time_source`；时间戳来自服务端。浏览器上报的 `duration_seconds` 和绝对时间不参与核算。

默认配置：`LEARNING_HEARTBEAT_SECONDS=15`、`LEARNING_MAX_INTERVAL_SECONDS=45`、`LEARNING_IDLE_SECONDS=60`、`LEARNING_LEASE_SECONDS=45`。分别约束心跳频率、最大认可间隔、有效活动窗口和写入租约，均在启动时校验范围。测试环境采用 1/3/3/3 秒来实际演练边界。

只有经过校验的预测、合法参数组或行星选择会刷新最近活动。心跳必须归属于真实登录用户、有效且有权访问的学习会话和当前写入者。前后两次心跳均可见、间隔不超过上限且落在服务端活动窗口内时，累计两次服务端时间之间的交集；不可见、超长断网间隔、空闲、切换写入者、结束或过期不累计。前端失去可见性及关闭页面时尝试发送不可见心跳；未能送达时最多仍受活动窗口与间隔上限约束，不能宣称完全精确识别后台。

数据库行锁避免同时请求双计；心跳键在 `(session_id,heartbeat_key)` 上唯一，相同心跳重试返回原结果。不同标签由写入租约隔离。完成时仅结算最后一个有效窗口，重复完成返回原结果，不再累计。读报告、管理员查看和未持有写权限的页面不计时。

迁移不将旧时间猜为 0。尚未开始按新口径记录的 `active_seconds/time_source` 保持 NULL；首次有效活动才将新口径的观测区间初始化为 0。报告标注未知历史或活动窗口估计，不用总墙钟时间替代有效时间。

外发事件仍为 v1，时长放在既有 `evidence_summary.learning_time`：`source=lumate_studio`、`session_id`、`active_seconds`（整数秒或 null）、`method=server_activity_window_v1|unknown`、`unit=seconds`。事件幂等键与 session 不变；不补发第二条结果来修订已接收的时间。Lumate 接收端实测接受嵌套字段，当前仅保存证据，不重复累计为自身学习时间。

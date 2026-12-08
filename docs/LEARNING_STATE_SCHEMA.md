# 学习状态

`GET /api/learning/sessions/:id/context` 从当前用户的会话、事件、规则评价和提示记录生成状态：`session_id`、`user_id`、`asset_id`、`asset_version`、`knowledge_point_ids`、`learning_objectives`、`current_parameters`、`current_task`、`task_progress`、`recent_meaningful_events`、`predictions`、`assessment_results`、`hint_history`、`misconceptions`、`state_updated_at`、`scene_state`。只返回最近 8 个关键事件摘要给模型，完整鼠标轨迹不入库。`scene_state` 按分数、杠杆和太阳系分别扩展。

浏览器在 `#session/:id` 中刷新时会重读未完成会话与关键参数；重新进入同一课件也会优先继续未完成会话。太阳系视角与播放速度不持久化。

恢复接口读取会话绑定的 `asset_versions` 定义，避免把当前最新课件定义冒充为历史会话版本。仍需为课件标题、目标等可变元数据建立完整的历史快照。

未完成会话自开始起 7 天内允许继续；过期后状态和报告仍可读取，普通事件、导师请求及完成操作均被拒绝。资源页重新开始会创建新会话。

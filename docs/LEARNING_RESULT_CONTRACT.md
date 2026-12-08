# 学习结果契约 v1

Studio 仅在真实学习会话首次结束后，基于数据库中的互动事件和规则评价，在同一事务写入一条 `outbound_integration_events`。`studio_session_id` 唯一。任务可能已提交但规则任务未全部完成，此时 `completion_status=submitted`；仅规则全部完成时为 `completed`。不提供掌握度分数。

示例（仅演示结构，ID 均为测试值）：

```json
{
  "event_id":"d2d8be37-716e-4bdf-95e6-10244d4a1c62",
  "event_version":1,
  "integration_client_id":"mock-lumate",
  "external_user_id":"mock-subject-001",
  "external_course_id":"mock-course-001",
  "external_chapter_id":"mock-chapter-001",
  "external_knowledge_point_id":"mock-knowledge-001",
  "external_task_id":"mock-task-001",
  "studio_session_id":"954dbb04-7cb6-41c3-af68-f610f307cb51",
  "asset_id":"3f5df78d-c1a2-4e86-8575-2f60e9781417",
  "asset_version":1,
  "completion_status":"submitted",
  "completed_tasks":["same_denominator"],
  "assessment_results":[{"task_id":"same_denominator","result":"correct","evidence":{},"evaluator_type":"rule","evaluated_at":"2026-11-20T00:00:00.000Z"}],
  "evidence_summary":{"attempts":1,"correct":1},
  "feedback_summary":"规则仅评价提交的预测；知识理解待验证",
  "evaluated_at":"2026-11-20T00:00:00.000Z"
}
```

Lumate 接收端必须独立校验身份、任务归属、课件映射、版本和事件去重，再决定是否更新自己的学习任务。单次 Studio 任务完成不等于长期知识掌握。`event_id` 是幂等键；相同事件应返回 2xx 且不重复记账。建议响应 `{"accepted":true,"duplicate":false}`，错误使用明确 4xx/5xx。正式字段与 OpenAPI 草案见 `integration-openapi.yaml`。

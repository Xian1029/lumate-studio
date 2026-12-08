# Lumate Studio 集成契约（MVP）

Lumate Studio 是独立部署产品；本契约不假定 Lumate 现有接口或数据模型。

## 身份

未来通过 OIDC 授权码流程接入。外部身份映射保存 `provider`、`external_user_id`、`local_user_id` 与状态；禁止用外部 ID 直接取得用户资料。

## 资源与学习

建议受保护接口：

- `GET /api/integration/v1/knowledge-points/{id}/assets`
- `GET /api/integration/v1/assets/{id}`
- `POST /api/integration/v1/sessions`
- `GET /api/integration/v1/sessions/{id}`

每个课件返回稳定 `asset_id`、不可变 `asset_version`、知识点映射及审核状态。

## 结果回传

完成事件为幂等事件：`event_id` 是去重键。载荷包含 `global_user_id`、`external_user_id`、`course_id`、`knowledge_point_id`、`asset_id`、`asset_version`、`session_id`、`completion_status`、`assessment_result`、`evidence`、`completed_at`。使用 HMAC-SHA256 签名、时间戳和重放窗口验证；接收端可查询状态并按指数退避重试。互动完成率不等同于知识掌握度。

## 待联合确认

OIDC issuer/claims、知识点 ID 与课程版本规范、Webhook URL/密钥轮换、学生最小化数据范围与失败补偿 SLA 均需由 Lumate 方确认后实施。

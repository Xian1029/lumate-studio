# 下一阶段创作契约

生成任务应持有 `job_id`、`status`、`project_id`、`asset_version`、失败原因及重试次数。模型结果必须经过与 `POST /api/assets` 同一 AJV Schema 校验，再作为草稿写入现有 `assets` 与 `asset_versions`；审核通过后才能发布。预览只使用现有受控 `scene` 组件，不执行模型生成的脚本。当前阶段不提供假创作流程。

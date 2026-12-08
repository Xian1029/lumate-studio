-- 同步状态与 Studio 本地规则完成状态分开保存，保留原有任务和投递记录。
ALTER TABLE integration_task_links
  ADD COLUMN IF NOT EXISTS local_completion_status text NOT NULL DEFAULT 'learning'
  CHECK(local_completion_status IN ('learning','submitted','completed'));

UPDATE integration_task_links t
SET local_completion_status=CASE WHEN e.payload->>'completion_status'='completed' THEN 'completed' ELSE 'submitted' END
FROM outbound_integration_events e
WHERE e.studio_session_id=t.studio_session_id AND t.local_completion_status='learning';

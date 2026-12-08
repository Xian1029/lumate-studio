# 学习事件

客户端生成 `eventKey`，服务端根据当前会话推定用户与课件版本。`interaction_events` 的 `(session_id,event_key)` 唯一约束提供去重。支持 `parameter_changed`、`prediction_submitted`、`object_dragged`、`option_selected`。预测事件的 `evaluated_result` 是服务端规则结果。已结束会话拒绝新普通事件。高频拖动只在控件变更结束时提交。

## 扩展引擎事件

四类新引擎继续使用 parameter_changed / option_selected / prediction_submitted。滑块 input 只更新图形，change（结束调节）后聚合保存当前参数；不逐像素写入。问答选择事件保存 questionId 与选项文字，最终评价从可信的 asset_version 中读取题目。规则任务包括 geometry_area、geometry_perimeter、function_value、function_trend、circuit_current、quiz_<questionId>。预览禁写正式学习记录，结束后的普通事件仍被拒绝。

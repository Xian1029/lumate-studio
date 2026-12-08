# 互动课件结构（草案）

课件定义保存于 `asset_versions.definition`，字段为 `scene`、`components`、`parameters`、`constraints`、`interactions`、`learning_tasks`、`validation_rules`、`feedback_rules`。当前种子数据提供这些字段；正式 Schema 校验仍未完成。浏览器按受控 `scene` 类型选择固定组件，不执行课件提交的 JavaScript。

## 新场景与问答字段

类型扩展为 fraction / lever / solar / geometry / function / circuit / quiz；组件补充 geometry_view / function_view / circuit_view / quiz_view。新物理、数学引擎的 parameters 必须使用能力目录键名和安全范围。quiz 定义包含 questions 数组（1–8）：每题 `{id,prompt,choices,answer,explanation}`；id 为最多 30 个字母/数字/下划线且不能重复，choices 为 2–5 个不重复短字符串，answer 必须属于 choices。文本以纯文本呈现，经脚本、外链检查；不执行课件提交的代码。

## 披萨分数操作

`pizza_fraction`组件使用`leftVariable`绑定取出块数（0–12整数），`rightVariable`绑定整张披萨等份数（2–12整数）。披萨切块等面积，支持Pointer Events拖入盘子/放回、点击和键盘取放；读取分子/分母。服务端额外验证取出块数不得大于等份数。学习任务复用number规则读取实际分子与分母，至少取一块的任务不能空操作完成。组件边界不是将所有分数主题锁为比较条；原fraction比较场景保持不变。

# 运行时互动课件 Skills

skills/courseware 下的10个模块由本项目独立编写，包含能力、触发、输入、输出、规则、异常边界及示例，不是只安装在开发者 Codex 中的技能。

src/courseware-skills.ts 在应用运行时按阶段读取：

| 阶段 | 实际加载 |
|---|---|
| 教学方案 | instructional-design、subject-adapter、interactive-design、assessment-generator |
| 当前页面 | courseware-generator、educational-visual-design、courseware-validator；数学/物理/化学增加 simulation-generator |
| 局部修复 | courseware-repair、courseware-validator |
| 二次编辑 | courseware-editor、courseware-validator |

普通教师/管理员使用已保存的服务端 AI 配置直接调用模型，无须每份自由课件启动 Codex CLI。生成代码不获得 Key。成功响应日志记录阶段、耗时、供应商返回 Token 用量和 Skills 内容哈希；不记录密钥或完整供应商错误响应。供应商未返回用量时记为空，不估算冒充实测。

扩展学科可修改 subject-adapter 的原理与审核要求；扩展数学边界可添加 math-models / courseware-math 的确定性计算。新增 SDK 事件必须同时更新协议、隔离桥和真实浏览器测试，不能仅添加提示词。技能缓存按进程生效，修改后重启应用。

新规则包括：当前比较/正负零用可计算任务，固定状态题需限制实际输入；拼角使用当前角度的真实相邻扇形；杠杆区分质量、力和力矩；概率变更分布后分批统计并限制采样上限。它们是通用规则，不按验收题目标题特判。

转盘需要真实旋转时，使用受控 `Studio.animate` 桥和独立盘面角，不要将扇区扫角复用为盘面旋转角。SVG扇区以`data-wheel-sector`或`data-wheel-color`标稳定结果键，固定指针在盘外；停止后的屏幕指针位置必须命中与展示读数相同的扇区。重复/清零/减少动态效果流程也必须可靠，不可只更新概率统计。

教学动画仍使用原 skills/teaching-animation 与 creation-skills；本轮课件 Skills 不覆盖它们。

## 圆形等分的单份边界（2026-11-30）

方案设计、页面生成、数学模拟、浏览器验收与局部修复均补充了1份整体、2份、最大份数、零份剩余及重置规则。总等份数是正整数，未指定限制时包含1；已吃/已取数量与总份数分开，不得用下限2回避绘图错误。

SDK 提供 `Studio.math.sectorPath(cx,cy,r,start,end)`，角度为弧度。整圈使用两个半圆弧且没有半径线，零跨度返回空路径。模板等分食物同样复用这个确定性方法；新模板允许1–12等份，服务端仍限制取出数不超过总份数。

生成与二次编辑的浏览器验收会独立操作可识别的等份/人数控件到1、2、声明上限，检查填充扇形路径是否退化。原有课件渲染桥仅兼容修正明确的“大弧标志1、同起终点、圆形、中心—半径闭合扇形”；零跨度标志0、半圆、椭圆、其他路径不被改写。此兼容不更改已保存作品与历史版本，也不用于重写教学动画路径。语义判断仍需人工教学审核，不能将路径检查等同于所有生成内容均正确。

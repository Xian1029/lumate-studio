# 互动课件开源实现核实（2026-12-03）

本次读取五个指定仓库的当前源码快照，独立实现改造，没有复制其代码、提示词或素材到产品。仓库许可只覆盖其自身代码；依赖和素材仍需分别核对。

| 项目与快照 | 许可证 | 实际源码核实 | 本项目采用的思路与边界 |
|---|---|---|---|
| [OpenMAIC](https://github.com/THU-MAIC/OpenMAIC) `b21eb04` | 根 `LICENSE` 为 MIT | `lib/server/generation/run/store.ts` 以租约、检查点、事件日志保存生成过程；`lib/playback/engine.ts` 使用显式播放状态；`lib/server/agent-runtime/course-edit/apply.ts` 有场景元素级修改与校验 | 借鉴分阶段持久化、失败停留在当前步骤、编辑范围检查。现有 Studio `creation_module_steps` 和作品版本保留，未引入其运行时 |
| [ChalkAI](https://github.com/bijonai/ChalkAI) `89987c0` | 根 `LICENSE` 为 MIT | `workflow/index.ts` 分 planner、coder；`workflow/prompts/planner.ts` 将教学内容规划与画面代码分开；`packages/renderer-runtime/src/renderer.ts` 用 reactive context 驱动 DOM | 借鉴先教学规划后实现、状态统一驱动渲染。本项目仍使用隔离 Worker 与 Studio SDK；其 `reviewer.ts` 当前仅占位，不能作为已验证质量机制 |
| [Scenie](https://github.com/igoakulov/scenie) `1e7b0e9` | 根 `LICENSE` 为 MIT | `src/validate/scene.ts` 分层检查元数据、宿主参数、场景模块及运行；`src/validate/params.ts` 检查参数类型与边界；`viewer/src/host/SceneHost.ts` 管理场景生命周期 | 借鉴参数契约及运行前分层校验。其 3D 场景宿主和 Three.js 模型不适合直接替换课程播放器 |
| [OpenEdu](https://github.com/thu-nmrc/OpenEdu) `3205092` | 根 `LICENSE` 为 MIT | `src/core/ai-brain/blueprint-weaver.ts` 先生成结构化蓝图；`src/core/ai-brain/block-hydrator.ts` 逐块填充；`src/core/flow-controller/event-executor.ts` 用依赖注入执行事件，`state-machine.ts` 控制流程 | 借鉴蓝图到页面逐步生成、操作与副作用分离。其多模态时间线适用于教学流程，不取代 Studio 的学生自由操作 |
| [Lumi AI Editor](https://github.com/Lumieducation/Lumi-AI-Editor) `cdceef8` | `LICENSE.md` 为 MIT | `src/state/lumi-editor/lumiEditorSlice.ts` 用 reducer 保存内容结构；`src/state/chat/thunks.ts` 编辑请求带入当前作品状态；`src/state/lumi-editor/validation.ts` 验证内容类型 | 借鉴编辑时送入当前结构、局部更新后校验，保留版本与未选模块。其公开实现以工作单和 H5P 编辑为主，不能据此推断支持任意互动模拟 |

本次代码调整采用独立设计：由原始请求与已确认方案构造执行约束；平台侧检查控件、可信状态读数与可见模型的共同变化；按错误类型分流到局部修复或重新生成，最多三次候选，传输故障立即停止；将首轮与最终结果写入结构化日志和模块步骤。技术上无法从有限样本证明“任意题材必定成功”，因此失败仍保留草稿与原版本并返回明确原因。

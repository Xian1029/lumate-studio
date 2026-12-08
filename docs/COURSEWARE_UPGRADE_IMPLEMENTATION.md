# 实际开发记录

实施时间：2026-11-27 至 2026-11-30；分支 upgrade/courseware-runtime-20261127。未创建提交，保留已有工作区修改。

| 范围 | 实际文件与行为 |
|---|---|
| 协议与路由 | src/courseware-runtime.ts、scene-catalog.ts；自由课件可选协议，教学动画独立，防止旧动画兼容修复把自由页改回模板 |
| 模型与 Skills | courseware-ai.ts、courseware-skills.ts、skills/courseware；先蓝图后逐页、一次受控修复、指定页/任务编辑 |
| 隔离运行 | courseware-sandbox.ts、dist/courseware-player.js；Worker、受控 SVG/HTML、输入/点击/拖拽、分页、重置、真实状态与服务端判题 |
| 质量检查 | courseware-validation.ts、courseware-math.ts、asset-schema.ts；语法、结构、真实浏览器、三种窄宽、顶点角度及拼角真实路径 |
| 阶段持久化 | migrations/013_courseware_steps.sql；新增阶段表与索引，成功页可复用，不重建已有业务表 |
| 教学与编辑 | graphic-engine、rules、task-contract、edit-contract、modification-effect；连续参数、ready条件、安全算式、变更范围和文案保护 |
| 语义对象 | fraction-objects、pizza-course、pizza-fraction、cover-art；食物/纸片身份贯穿画面、任务与封面 |
| 工作台 | creation-ui、work-edit-ui、creation-progress、theme；数学灵感、教学路线、逐页阶段、模块编辑及统一控件 |
| 封面 | cover-ui、cover-routes、cover-art；多次重新生成后保存所选方案，保留旧版本并拒绝过期并发提交 |
| 本地交付 | Dockerfile、package；镜像包含运行时 Skills 与 Chromium，保留既有卷和端口 |

11月30日追加修复：SVG 被动文字不拦截小球拖拽；方向键发送完整拖动阶段；本页历史不被误当数值参数；仅删除确实未使用的首行 DOM 挂载声明；动态比较不接受固定答案；任务编辑清理无效空字段、校验算式并受控修复一次。JSON 属性顺序不再误判评分变化。

真实 AI 私有合成样例通过正常编辑 API 修正过领域问题，保留旧版本。没有用手写演示替代真实模型输出，也没有批量改写已有用户课件。旧等分作品可在展示时补全对象身份；数学目标不同的作品仍应以新版本重新设计任务。

教学动画核心引擎、Skills、播放器和时间轴未在本专项中替换。兼容性通过原单元测试和水循环、植物、几何变换、小车控件回归证明；原几何默认模板的占位文案问题单独记录，不冒充已经修复。

最终追加：自由页按实际内容测高并观察尺寸变化，消除100vh最小高度反馈；移动端容器可收缩，清除重复边距；关键纯色控件和反馈按原色相校正对比度。正式学习恢复允许自由课件有限小数，零次采样任务上下文返回等待状态，避免除零；原整数场景仍使用原限制。临时学生端到端验证了保存、刷新恢复及报告。

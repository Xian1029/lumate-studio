# AI 教学动画视频链路

本模块由 `ANIMATION_VIDEO_ENABLED=1` 控制。原有互动课件、旧教学动画播放器、数据库记录及 Lumate 集成接口不依赖此开关。

## 生成与修改

1. 创作者输入中文教学创意。现有获授权的 AI 模型生成受约束的 JSON 分镜：学科、场景、对象、关键帧和讲解。最多尝试三次，失败时保留原始创意及错误原因。
2. 平台归一化百分比尺寸和关键帧，再独立校验运动、分镜时序、坐标和数据类型。视觉规划要求列出可辨认主体的结构部件；受控组合图形的部件统一用局部包围盒左上角定位，圆和椭圆由宽高计算中心，开放路径按线条绘制、闭合路径才填色，避免花瓣错位和枝干被填成三角形。路径与组合主体缺少明确尺寸时拒绝生成。浅色图形在白色舞台上自动补足对比度，关键帧文字随数值状态更新。已有版本的像素尺寸不重复换算；局部修改按对象字段范围合入，避免改动未指定内容。连接对象由两端位置实时计算，适用于需要保持接触的通用运动关系。另有生成侧空间检查，阻止两个不同标注的相近主体在画面中完全重叠。模型输出的 HTML、JavaScript、Python、外链与任意命令均不执行。
3. `sharp` 将每帧 SVG 转成图像，固定参数的 `ffmpeg` 编码 H.264 1080P MP4。本机可信 Skills 工作器使用系统中文语音生成每幕讲解；按真实语音长度延展分镜，生成烧录字幕和 SRT，合成 AAC 音频。语音缺失或合成失败时任务失败，禁止导出无声视频；旧无声任务只允许手动重试。
4. 任务状态保存在 `animation_video_jobs`，支持排队、进度、取消、重试、刷新后恢复与所有者隔离。编辑基于成功版本建立新任务；失败不会覆盖原视频。

## 接口

全部 `/api/animation` 接口沿用 Studio 的登录、角色和 CSRF 防护：`GET /capabilities`、`GET|POST /jobs`、`GET /jobs/:id`、`GET /jobs/:id/frame?t=`、`GET /jobs/:id/video`、`POST /jobs/:id/edit`、`POST /jobs/:id/cancel`、`POST /jobs/:id/retry`。视频仅提供任务所有者下载。

## 本地部署与回滚

使用现有联合部署命令 `ANIMATION_VIDEO_ENABLED=1 ./scripts/docker-combined.sh up`。需要本机 `scripts/skills-worker.mjs` 提供授权 `/tts` 接口；数据库 migration 017 自动建立任务表。视频文件位于独立 `studio_videos` Docker 卷。关闭开关并重新启动服务即可回到旧动画界面，现有课件和数据不变；回滚代码前先保留卷与任务表以便后续恢复。不要删除既有数据库卷。

## 参考项目与许可证

只参考设计思路，没有复制源码：MathLens（README 标注 CC BY-NC 4.0）、LectureForge（MIT）、text2animate（MIT）、Manim（MIT）、givemotion（MIT）。前两者的分镜与生成反馈、text2animate 的编辑队列、Manim 的对象时间轴、givemotion 的逐帧渲染与检查机制用于架构核对。数学使用 `vector_math` 布局策略，其余学科使用 `svg_scene`；目前两者都由受约束的 SVG/Sharp/ffmpeg 执行，不运行 AI 生成的 Manim 或其他程序。

## 已知边界

声明式基本矢量对象适用于概念动画和示意实验，但复杂写实场景、精密化学结构或严格几何证明仍需人工审阅。平台会检查结构、可见运动、音视频格式和基础画面边界；科学知识与美术质量的完全自动证明尚未实现。部分真实案例仍会在三次修复后失败，或导出后画面不达标；此版本未满足 30 例 95% 的发布门槛，见 `qa-artifacts/animation-upgrade-20261203/report.md`。当前渲染在 Studio 容器内执行固定程序，未拆分为独立的无网络渲染容器；AI 生成代码从不执行。

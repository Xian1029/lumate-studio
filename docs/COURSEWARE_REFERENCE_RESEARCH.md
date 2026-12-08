# 互动课件参考调研（2026-11-27）

本轮实际打开官方仓库并浅克隆到临时目录；未把第三方提示词、Skill、模板或素材复制到产品。以下是公开实现的研究记录，不代表其宣传效果已在本机复现。

| 来源 | 实际检查 | 许可事实与本次处理 |
|---|---|---|
| [TeachAny](https://github.com/weponusa/teachany) | README、根SKILL路由、teachany/SKILL、互动引擎文档、模板与验证脚本；快照452bf51 | LICENSE 明列非商业AGPL与商业授权条件，课件数据另有约束。只研究教学目标、学科表达与集中引擎理念；独立实现，无移植 |
| [Interactive Explainers](https://github.com/obahareth/skills-public/tree/main/interactive-explainers) | README、完整SKILL、交互原则、单文件HTML模板 | SKILL头部声明MIT；该快照未发现单独LICENSE文件。研究输入—状态—可见输出、分页和浏览器验证，不复制代码 |
| [DSH Interactive Courseware](https://github.com/liangdabiao/dsh-interactive-courseware) | README、完整SKILL、player/page模板、deck.js、pack.py、浮力与勾股案例结构 | LICENSE为MIT，含版权保留条件。借鉴蓝图与逐页验证的通用组织方式，独立实现播放器 |
| [Content-to-Course](https://github.com/canoe-tool/content-to-course) | README、完整SKILL、design-system、interactive-elements、examples说明 | LICENSE为MIT。例子目录主要是结果说明，未据此声称复现成功率；借鉴分模块生成和即时反馈 |
| 本地现有依赖 | three 0.187.0、playwright 1.65.1、gsap 3.14.2的package与许可证字段 | Three为MIT；Playwright为Apache-2.0；GSAP声明Standard no charge license，不能标为MIT。本轮没有复制或新增其动画实现 |

GitHub网页对Interactive Explainers一度返回缓存失败，后续git浅克隆成功，不把网页失败写成项目不可访问。临时研究目录原位于/tmp/lumate-reference-*-20261127，11月30日环境重启后已不在，当前可复核依据为官方仓库链接与记录的快照：Interactive Explainers 22092c1、DSH a1cdf72、Content-to-Course c32e979。TeachAny展示站链接已从官方README核对，未宣称验收其全部在线课件。

PhET、GeoGebra未作为本轮依赖或嵌入资源。自由引擎默认使用离线SVG和原生JavaScript，不引入未知许可的模型、外链字体或素材。许可证记录仅说明检查到的条款；没有推定获得TeachAny商业授权。

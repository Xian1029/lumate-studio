# V0.4.1 首页主体缺失根因

## 2026-11-18 用户截图的实际根因

用户当前标签地址是 `file:///.../dist/app.html`。这个文件是由 Express 服务提供的前端入口，并非可脱离服务运行的静态网页：模块使用绝对路径导入 `/vendor/three.js`，创作模块在 `/creation-ui.js`，所有数据请求位于 `/api`。直接以 `file://` 打开时，这些绝对路径无法指向 Lumate Studio 服务，模块初始化中断；浏览器仍显示静态导航和页脚，`#view` 为空。此前的 HTTP 浏览器测试未覆盖这个入口，因此没有发现用户实际操作方式。

修复：`dist/app.html` 在模块脚本前识别 `file:`，先显示明确说明，再转到 `http://127.0.0.1:4317/`。新增 `tests/e2e-file-entry.mjs`，实际从文件路径打开并断言转向成功、首页至少出现三个数据库资源卡片。证据为 `test-artifacts/file-entry-after.png`。服务若未启动，需先按 README 启动；单独打开 HTML 不能代替后端。

## 2026-11-17 HTTP 入口修复

修复前以提交 `50bf681` 的 HTML 在本机 Chrome 复现：页面返回 200，模块脚本与内联 CSS 正常加载，`#view` 可见且有正常尺寸；未登录时主区域只有登录表单。没有 React、Suspense 或路由组件。根因在 `dist/app.html`：`init()` 收到 `/api/auth/me` 的 `{authenticated:false}` 后立即调用 `showLogin()`，全局导航处理器又对所有页面统一执行 `if(!me) return showLogin()`，导致公开首页及资源页无法进入。异步首页请求也可能在导航后继续写入旧页面。

修复后未登录用户进入产品介绍和数据库资源；登录仅在需要认证的动作触发。首页请求检查当前页面后再写入，加载失败显示重试操作。增加显式登录与管理员审核入口。浏览器检查中修复后没有控制台错误、关键请求失败或 CSS 可见性问题。原先的 404 为浏览器默认 favicon 请求，已添加内联 favicon。

证据：`test-artifacts/v041-before.png`、`test-artifacts/v041-after.png`。修复前截图展示原行为的登录表单；用户报告的完全空白在该隔离测试环境未能逐像素复现，因此不将其归因于 CSS 或 React。

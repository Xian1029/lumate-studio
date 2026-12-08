# V0.4.1 浏览器验收

本机 Chrome + Playwright 在隔离 PostgreSQL 17 测试库上执行。`tests/page-smoke.mjs` 保存原提交和修复后首页截图；`tests/e2e-pages.mjs` 检查访客、学生、管理员的首页、资源、学习记录、个人中心、创作工作室及管理员审核队列，断言主内容尺寸、文字、数据库资源与无未捕获异常。截图在 `test-artifacts/`。

`tests/e2e-full-flow.mjs` 完成教师创作、试玩、六关修改、审核提交、管理员审批、学生进入公开作品、服务端评价和学习报告；还验证太阳系创作预览出现 Three.js Canvas、暂停、调速、选行星、提交答案且不新增学习会话。`tests/e2e-creation.mjs` 验证作品编辑基础流程。旧学习浏览器测试已更新公开首页的登录入口并全部通过。

页面烟雾测试还注入资源 API 503 并清除 Cookie 模拟会话失效，确认页面显示中文错误与登录入口。对应截图为 `test-artifacts/api-error-state.png` 和 `test-artifacts/session-expired.png`。

真实手机尚未测试；`tests/e2e-mobile.mjs` 仅为 390px 触屏浏览器模拟。Docker 完整构建依赖基础镜像源，见测试报告。

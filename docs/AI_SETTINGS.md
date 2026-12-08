# 管理员 AI 设置

入口：Studio 管理员登录后点击导航“AI 设置”，或访问 `http://127.0.0.1:4320/#ai-settings`。普通用户不可见入口，后端拒绝非管理员请求。

支持 DeepSeek/OpenAI、模型名称、启用开关、等待时间、连接测试及保存。Key 输入留空保留原值，更换服务商时需输入该服务商的新 Key。测试连接不保存；启用保存前会在服务端验证凭证。保存后清空输入框，只显示尾号掩码，不在浏览器存储保存 Key。修改立即影响 Studio 导师与 AI 创作，不自动修改 Lumate 配置。

接口：GET/PUT `/api/admin/ai-settings`、POST `/api/admin/ai-settings/test`；均需要管理员，写入沿用 CSRF 校验。保存需要 expectedRevision，旧版本或并发保存返回409。每管理员每分钟最多10次测试/保存。provider 固定为允许的两家 HTTPS 域名，不接受浏览器自定义地址。错误不回显服务商原始响应、请求头或 Key。

本地单实例配置用 AES-256-GCM 加密，原子替换文件、权限600。`AI_SETTINGS_FILE=/app/ai-config/settings.enc` 挂载到 `.local/combined/ai-config/`，主加密密钥由准备脚本随机生成，保存在服务端 ai.env 的 AI_SETTINGS_ENCRYPTION_KEY。环境 Key 仅作首次来源，保存文件优先，禁用状态也持久化。备份与恢复需保留加密文件和主密钥；解密失败阻止启动，不静默降级。

独立部署未启用安全存储时，页面说明无法保存，后端拒绝写入。多实例需共享配置存储和分布式并发控制后另行验收。

验收：`tests/e2e-ai-settings.mjs` 检查实际管理员页面、连接测试、保存、留空保留、启用/关闭、刷新、手机布局、匿名/学生拒绝、CSRF、版本冲突及密文。重启后配置保留；`tests/e2e-live-tutor.mjs` 确认真实模型 source=model。证据在 test-artifacts/ai-settings/ 和 test-artifacts/live-tutor/。

# 第六阶段集成架构

## V0.6.1 当前增量

已只读核验 Lumate 独立 V0.7 分支 dfc9554，其身份签发和严格结果接收接口实际存在。下文 V0.6 缺接口的描述是历史状态。当前真实本地启动、签名回传通过；新恢复和历史报告协议由服务端测试驱动验证，Lumate 用户页面尚未接入。

Studio 复用原学习会话和启动码，在 launches 增加 resume/report 目的；查询按稳定身份映射限权，恢复保持原任务及课件版本。`session-reliability.ts` 用事务行锁、租约与心跳幂等键计时；009 迁移保存状态。报告授权限定单个 session、只读 15 分钟。结果保持 v1，时长在既有 evidence_summary 内。独立与 Mock 模式保留。

## 状态边界

Studio 侧已实现独立运行、Mock 集成模式及受显式开关保护的真实集成配置入口。Mock 环境已经通过浏览器跨服务学习闭环；Lumate 主系统尚无身份签发和结果接收接口，因此真实双系统集成尚未完成。两个系统没有共享数据库、会话或长期令牌。本阶段未修改 Lumate。

```mermaid
sequenceDiagram
  participant L as Mock Lumate 服务端
  participant S as Studio
  participant B as 浏览器
  L->>S: Basic 客户端凭证查询已确认映射课件
  L->>S: 服务端签发启动请求（外部主体、任务、课程、章节、知识点）
  S-->>L: 90 秒一次性启动码
  L-->>B: 303 跳转到 Studio 启动页
  B->>S: 同源表单兑换启动码
  S-->>B: Studio 独立会话及学习会话
  B->>S: 互动事件、规则评价、完成学习
  S->>S: 事务内写入结果与待投递事件
  S->>L: HMAC Webhook，失败后台重试
  L-->>S: 按 event_id 幂等确认
```

`INTEGRATION_MODE=standalone` 为默认值，集成 API 返回 404，本地登录、资源、学习、创作不依赖外部服务。`mock_integration` 启用本地测试平台。`lumate_integration` 还要求 `INTEGRATION_REAL_APPROVED=true`，但这只是防误开配置，不能代表 Lumate 已准备就绪。真实启用前须完成双方接口、权限与安全评审。

## 模块

- `src/integration.ts`：客户端认证与范围、映射管理、资源目录、授权码兑换、事件构造、可靠投递。
- `migrations/007_integration.sql` 与 `008_integration_task_completion.sql`：增量扩展旧映射表，保存客户端、外部身份、启动码、任务引用、本地完成状态、结果事件和每次投递。不会清空原表。
- `scripts/mock-lumate.mjs`：隔离 Mock 登录、知识点页与签名接收服务，收据持久化到独立 Docker 卷。
- `dist/integration-ui.js`：管理员映射、客户端开关、身份撤销、同步状态与人工重投；课件和报告展示外部任务与安全回跳。

Studio 的外部登录只创建最小权限 `student` 影子账号；不按邮箱或姓名合并。映射身份是 `(provider_id, external_subject)`。真实账号关联、监护关系、教师授权需要在正式身份方案中另行完成。管理员仅在 Studio 有管理权，不获得 Lumate 权限。

## 限制

当前客户端凭证为 Basic 加随机密钥，仅用于受信任服务端到服务端请求；真实环境要求 HTTPS、密钥管理、来源网络限制和评审后的身份提供者。客户端凭证轮换会立即使旧密钥失效。客户端认证按 IP 与客户端 ID 做每分钟 120 次的进程内限流；多实例部署需换成共享限流。结果签名目前使用 Studio 服务端统一 Webhook 密钥，正式多租户部署应改为按客户端单独密钥并配置轮换窗口。后台单进程扫描持久化队列，多实例可依靠数据库 `SKIP LOCKED` 抢占；多实例部署仍须做压力与故障注入验证。

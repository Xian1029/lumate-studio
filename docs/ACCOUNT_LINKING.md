# Studio 与 Lumate 账号关联

联合 Docker 部署时，Lumate Studio 后端通过 Docker 内网调用 Lumate 的账号接口。STUDIO_CLIENT_ID 与 STUDIO_CLIENT_SECRET 仅配置在服务端环境中，浏览器不会接触服务凭据。

## 管理员创建用户

管理员登录 Studio 后打开“账号管理”，填写姓名、邮箱、初始密码、角色和可选年级。勾选“同步创建 Lumate 账号”后，仅支持学生和教师身份；两个系统使用相同邮箱和初始密码。Studio 以 external_identity_links 保存 Lumate UUID 与 Studio 用户 UUID 的关联。独立运行模式下账号只创建在 Studio。

账号创建界面区分“用户账号”和“管理账号”。用户账号再选择学生、教师或家长身份；管理账号使用既有admin角色，不显示教学身份选项，不支持将多种角色叠加。列表分列显示账号类型和用户身份。该分类为界面表达，不增加数据库字段，原有账号角色和权限保持不变。

年级采用小学一年级至高三的可选下拉：学生为“所在年级”，教师为“任教年级”。家长及管理账号隐藏并禁用年级控件，提交时不携带隐藏年级。家长与孩子的绑定、孩子报告查看尚未开放，家长当前仅能查看自身记录；不能将家长身份视为访问其他学生数据的授权。

同步创建的 Lumate 用户首次登录后按 Lumate 现有策略要求修改密码。Studio 个人中心的改密表单会先验证当前 Studio 密码，再更新已关联的 Lumate 密码；若 Lumate 更新失败，Studio 密码保持不变。成功改密会撤销 Lumate 旧会话以及 Studio 当前会话以外的其他会话。

## 管理员重置密码

账号列表提供“重置密码”操作，弹窗要求输入12至128位新密码并再次确认。无需目标账号的旧密码，仅管理员可以调用；当前登录账号必须使用个人中心改密入口。重置保持原角色、年级与启停状态，撤销目标账号全部旧Studio会话；有关联时复用既有Lumate密码更新接口，同时撤销Lumate旧会话。密码只发送到服务端，列表、响应和审计日志不显示明文。

本地更新、会话撤销与审计记录放在同一事务；Lumate确认失败时回滚Studio事务。两服务没有分布式事务：若网络中断发生在远端已经更新之后，远端状态可能需核对后重试，不能宣称两端必然同时成功。审计仅记录`user.password.reset`、操作者和目标账号。

## API

- GET /api/admin/users：管理员读取 Studio 账号和关联状态。
- POST /api/admin/users：管理员创建 Studio 账号，可传 createLumateAccount: true 请求同步创建 Lumate。
- POST /api/auth/change-password：已登录用户提交 currentPassword 与至少 12 位的 newPassword。
- POST /api/admin/users/{id}/reset-password：管理员提交 newPassword（12至128位），返回 reset、lumateSynced、sessionsRevoked；受登录、管理员权限与CSRF保护。
- POST /api/integrations/studio/provision-account：仅供已配置 Basic 凭据的 Studio 服务调用。
- POST /api/integrations/studio/provision-account/{user_id}/password：仅供已配置的 Studio 服务更新已关联 Lumate 账号密码。

账号创建/密码更新都写入 Studio 审计日志。Lumate 端不接受浏览器直接调用上述服务接口。

2026-11-30 联合Docker验收：173项原有测试通过；实际浏览器完成四种临时账号创建、年级联动、重置确认与真实两端登录验证，确认旧密码和旧会话失效、权限与CSRF保护、同步失败时本地事务回滚、停用状态保留。只操作临时测试账号，未修改真实用户密码。证据见`output/playwright/account-management-20261130/`。

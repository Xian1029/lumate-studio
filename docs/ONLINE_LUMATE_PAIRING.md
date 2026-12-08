# Studio 与线上 Lumate 同机部署准备

本配置只部署 Studio 的新数据库和 Web 服务，不接管线上 Lumate 的容器、数据库或上传文件。客户端标识固定为 `school-platform`。本机 `compose.integrated.yaml` 和 `deploy/register-combined.mjs` 含 `127.0.0.1` 等本地地址，不能用于线上。

## 当前已核实的前提

- 用户提供的 Lumate 入口是 `http://47.92.100.245:20808/`。2026-12-08 只读检查：首页和 `/api/health` 返回 200；`/api/integrations/studio/catalog/users` 返回 404。
- Studio 的真实集成只接受 HTTPS 页面来源和回跳地址。公网 HTTP IP 地址不能填入客户端登记表单；不能通过关闭 TLS 校验来规避。
- 当前本地 Lumate 集成分支有对接路由，但 `origin/main` 不含该路由。线上 404 也可能是服务端功能开关关闭。上线前应核对服务器实际代码版本和 `STUDIO_INTEGRATION_ENABLED`，不能仅部署 Studio。
- 需要两个有效 HTTPS 浏览器来源，例如 `https://learn.example.com` 和 `https://studio.example.com`，同一台服务器可由反向代理按域名转发。把两个域名都指向服务器，证书须被浏览器和两个容器信任。现有 Lumate 的 20808 端口可继续作为内部或过渡入口，但配对时使用 HTTPS 来源。

## Studio 准备与启动

在服务器上取得已审核的 Studio 源码后，在 `lumate-studio` 目录执行：

```sh
sh linux.sh prepare
chmod 600 deploy/.env.production
# 编辑 deploy/.env.production，替换所有示例 HTTPS 地址。
sh linux.sh check
sh linux.sh up
```

`prepare` 只创建 Studio 私有配置并生成随机数据库密码、客户端密钥、Webhook 签名密钥及 AI 设置加密密钥；不会部署。请将实际配置中的客户端密钥和 Webhook 签名密钥经安全渠道写入 Lumate 服务端，不能放在前端或提交仓库。`up` 仅操作 `lumate-studio-production` Compose 项目，等待健康检查，并幂等登记 `school-platform` 客户端。若同名客户端已有不同密钥，脚本停止，不会自动轮换。`stop` 只停止 Studio 容器，不删除数据卷。禁止使用 `down -v`。

Studio 容器只在主机 `127.0.0.1:4320` 监听。需要在同机反向代理中把 `STUDIO_PUBLIC_URL` 的 HTTPS 请求转给该端口，保留原始 `Host` 并传递 `X-Forwarded-Proto: https`。示例见 `deploy/nginx-studio.conf.example`，其中域名和证书路径必须替换。`STUDIO_TRUST_PROXY=1` 只适用于当前单层可信代理加回环端口拓扑；若实际代理链不同，应按代理来源配置并复核启动流程。必须先使 HTTPS 入口可用，再让用户访问。

## Lumate 服务端配对值

Studio 的 `deploy/.env.production` 与 Lumate 服务端私有配置须满足下表。**仅修改 Lumate 的配置文件而不更新包含集成路由的 API/Web 代码，不能消除当前 404。**

| Lumate 服务端变量 | 值或来源 |
| --- | --- |
| `STUDIO_INTEGRATION_ENABLED` | `true`，在集成代码已部署、双方地址与密钥就绪后启用 |
| `STUDIO_API_URL` | `STUDIO_PUBLIC_URL` 的 HTTPS 地址，供 Lumate API 容器访问 Studio API |
| `STUDIO_PUBLIC_URL` | 同一 HTTPS 地址，供浏览器打开 Studio |
| `STUDIO_CLIENT_ID` | `school-platform` |
| `STUDIO_CLIENT_SECRET` | Studio 私有配置中的 `LUMATE_STUDIO_CLIENT_SECRET` |
| `STUDIO_ORIGIN` | Studio 私有配置中的 `LUMATE_PAGE_ORIGIN`，即 Lumate 浏览器 HTTPS 来源 |
| `STUDIO_RETURN_URL` | Studio 私有配置中的 `LUMATE_RETURN_URL` |
| `STUDIO_WEBHOOK_SECRET` | Studio 私有配置中的 `INTEGRATION_WEBHOOK_SECRET` |

Studio 私有配置的 `LUMATE_API_BASE_URL` 是 Studio 容器访问 Lumate API 的可信 HTTPS 地址；`LUMATE_WEBHOOK_URL` 是精确的 `POST /api/integrations/studio/v1/learning-results` 接收地址。两个服务都通过公网 HTTPS 回环访问时，应确认服务器网络和代理允许容器访问对应域名。

Lumate 当前生产 Compose 文件未透传上述 `STUDIO_*` 变量，更新 Lumate 时应在它自己的部署配置中显式透传，默认仍保持集成关闭；完成备份、代码版本核对和联调后再开启。不要用本地联合部署脚本覆盖现有线上数据卷。

## 上线前核验顺序

1. 备份现有 Lumate 数据卷、数据库与密钥配置，保留回滚用的当前镜像或代码版本。
2. 配好两个 HTTPS 入口和代理；验证浏览器可打开，并在 Studio 容器内验证 Lumate API/Webhook 地址可达。
3. 部署含对接路由的 Lumate API/Web 代码和私有配置。未带凭据访问课程目录应得到认证错误，而非 404；具体路由行为以部署版本为准。
4. 部署 Studio 并登记 `school-platform`；检查 Studio 管理页“外部集成”的目录连接状态。
5. 使用测试账号完成“课程目录 → 知识点映射 → 从 Lumate 启动课件 → 完成任务 → HMAC 学习结果回传 → 返回 Lumate 查看报告”的真实流程，并核对双方数据。未完成此步骤不能声称配对成功。

当前仓库已准备 Studio 侧部署文件；尚未获得服务器 SSH 登录方式、HTTPS 域名和证书，也未修改线上 Lumate，因此本文件不是上线完成记录。

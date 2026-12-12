# Studio 课件启动来源校验

Studio 的启动码兑换请求由浏览器提交。`Origin` 必须与 `STUDIO_PUBLIC_URL` 的来源（协议、域名和端口）完全相同。Studio 部署在 HTTPS 网关后时，容器内请求可能是 HTTP；校验不应依赖容器所见的 `req.protocol`。

Kubernetes 中检查公开地址（不打印密钥）：

```sh
kubectl -n lumate exec deployment/lumate-studio -- printenv STUDIO_PUBLIC_URL
```

本环境应为 `https://lumate-studio.zanggekeji.cn`。修改配置后重新构建 Studio 镜像、更新 Deployment，并等待 `kubectl -n lumate rollout status deployment/lumate-studio` 成功。只修改仓库文件或服务器上的 `.env` 不会改变已有 Pod。

验证时从 Lumate 点击“打开互动课件”，在浏览器网络面板核对 `/api/integrations/v1/launches/exchange` 请求的 `Origin` 是上述公开来源；应跳转至课件而不是返回 `403 启动来源无效`。若浏览器没有发送 `Origin`，请求仍会被拒绝。不要关闭来源校验，也不要把 `STUDIO_TRUST_PROXY` 设置为 `true` 来信任任意客户端提供的转发头。

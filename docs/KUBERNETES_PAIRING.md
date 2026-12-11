# Kubernetes 上连接 Lumate 与 Studio

适用于 `lumate` 命名空间中分别运行 `lumate-api` 和 `lumate-studio` Deployment 的环境。这里只修改服务配置，不覆盖数据库、存储卷或现有课件。客户端标识是 `school-platform`；它不是密钥。

## 先确认镜像与接口

Studio 的 Dockerfile 使用 `node:24.23.0-alpine`。必须重新构建并部署镜像，修改仓库文件不会改变已运行的 Pod。核对实际镜像及运行时 Node 版本：

```sh
kubectl -n lumate get deployment lumate-studio -o jsonpath='{.spec.template.spec.containers[*].image}{"\n"}'
kubectl -n lumate exec deployment/lumate-studio -- node --version
```

若 Studio 正在反复启动失败，先检查 Deployment 模板中配置的镜像；Pod 无法启动时不能使用 `kubectl exec`。Lumate 必须部署包含 `/api/integrations/studio` 路由的 API 镜像，并设置 `STUDIO_INTEGRATION_ENABLED=true`。未带凭据请求目录接口应返回认证错误；返回 404 表示接口仍未启用或镜像不含此路由，不能靠 Studio 环境变量修复。

## 创建双方共用的 Secret

下列操作在服务器终端执行。两个随机值分别用于客户端认证和学习结果签名，不能互换。不要在命令行参数、工单、截图或 Git 仓库中暴露值。

```sh
umask 077
secret_dir=$(mktemp -d)
openssl rand -hex 32 > "$secret_dir/client"
openssl rand -hex 32 > "$secret_dir/webhook"
kubectl -n lumate create secret generic studio-integration \
  --from-file=client="$secret_dir/client" \
  --from-file=webhook="$secret_dir/webhook"
rm -f "$secret_dir/client" "$secret_dir/webhook"
rmdir "$secret_dir"
```

如果 Secret 已存在，不要直接重新生成。先确认它是否已经被两端或数据库中登记的客户端使用；轮换客户端密钥必须同步更新 Studio、Lumate 和客户端登记记录。此前公开过的密钥应按此流程轮换。

## Studio Deployment 的容器 `env`

将以下条目合并进现有 `lumate-studio` 容器的 `env`，保留原有数据库、AI、存储等配置。`env` 必须是 Deployment 容器字段，不能只写入服务器上的 `.env` 文件。已存在的同名变量应修改原条目，不能留两个同名条目。

```yaml
- name: INTEGRATION_MODE
  value: lumate_integration
- name: INTEGRATION_REAL_APPROVED
  value: "true"
- name: LUMATE_API_BASE_URL
  value: https://lumate.zanggekeji.cn
- name: LUMATE_STUDIO_CLIENT_ID
  value: school-platform
- name: LUMATE_STUDIO_CLIENT_SECRET
  valueFrom:
    secretKeyRef:
      name: studio-integration
      key: client
- name: INTEGRATION_WEBHOOK_SECRET
  valueFrom:
    secretKeyRef:
      name: studio-integration
      key: webhook
- name: STUDIO_PUBLIC_URL
  value: https://lumate-studio.zanggekeji.cn
- name: INTEGRATION_CLIENT_ORIGIN
  value: https://lumate.zanggekeji.cn
- name: INTEGRATION_CLIENT_WEBHOOK_URL
  value: https://lumate.zanggekeji.cn/api/integrations/studio/v1/learning-results
- name: INTEGRATION_CLIENT_RETURN_URL
  value: https://lumate.zanggekeji.cn/studio-return
```

`INTEGRATION_WEBHOOK_SECRET` 中是 `WEBHOOK`，不是 `WEBJOOK`。如使用 Helm、Kustomize 或 GitOps，应修改其配置源，再由原流程发布；临时 `kubectl edit` 可能被控制器覆盖。

### 管理页“登记新的外部平台客户端”

若使用该表单，填入：平台名称 `Lumate`、客户端标识 `school-platform`、页面来源 `https://lumate.zanggekeji.cn`、学习结果回调地址 `https://lumate.zanggekeji.cn/api/integrations/studio/v1/learning-results`、允许回跳地址 `https://lumate.zanggekeji.cn/studio-return`。这些路径须先由线上 Lumate 版本实际提供。

**不要在已用 Kubernetes Secret 生成客户端密钥后再点击“生成配对密钥”。** 该按钮会在 Studio 数据库中另建客户端并生成另一把随机密钥，不能复用已有 `LUMATE_STUDIO_CLIENT_SECRET`。使用 Secret 方式时，应在 Studio 容器内执行 `node deploy/register-production-client.mjs` 登记同一密钥；脚本不会打印密钥，遇到同名客户端持有不同密钥会停止。如果先用管理页生成了密钥，必须将其安全写入双方运行配置，不能再使用不同的 Secret 值。

## Lumate API Deployment 的容器 `env`

```yaml
- name: STUDIO_INTEGRATION_ENABLED
  value: "true"
- name: STUDIO_CLIENT_ID
  value: school-platform
- name: STUDIO_CLIENT_SECRET
  valueFrom:
    secretKeyRef:
      name: studio-integration
      key: client
- name: STUDIO_WEBHOOK_SECRET
  valueFrom:
    secretKeyRef:
      name: studio-integration
      key: webhook
- name: STUDIO_API_URL
  value: http://lumate-studio:4317
- name: STUDIO_PUBLIC_URL
  value: https://lumate-studio.zanggekeji.cn
- name: STUDIO_ORIGIN
  value: https://lumate.zanggekeji.cn
- name: STUDIO_RETURN_URL
  value: https://lumate.zanggekeji.cn/studio-return
```

Lumate 端变量的具体含义和实际 Web 路由须以部署的 Lumate 集成版本为准。这里的 `STUDIO_ORIGIN` 按当前配对约定填写 Lumate 浏览器来源；若部署版本另有要求，应先按该版本源码核对。服务内部可通过 `http://lumate-studio:4317` 访问 Studio；浏览器跳转必须使用 HTTPS 公网地址。

## 不打印密钥的检查

查看 Deployment 是否引用了 Webhook Secret，不输出其值：

```sh
kubectl -n lumate get deployment lumate-studio -o json |
  jq -r '[.spec.template.spec.containers[].env[]? |
    select(.name=="INTEGRATION_WEBHOOK_SECRET") |
    if .valueFrom.secretKeyRef
    then "Secret: " + .valueFrom.secretKeyRef.name + "/" + .valueFrom.secretKeyRef.key
    else "直接配置，字符数: " + ((.value // "") | length | tostring)
    end] | if length == 0 then "未配置" else .[] end'
kubectl -n lumate get secret studio-integration -o json |
  jq -r '"webhook 字符数: " + ((.data.webhook // "") | @base64d | length | tostring)'
kubectl -n lumate rollout status deployment/lumate-studio
kubectl -n lumate logs deployment/lumate-studio --tail=50
```

若检查结果为“未配置”或长度小于 32，Studio 在 `lumate_integration` 模式下会拒绝启动。不得删除这一检查或用短密钥绕过。检查通过后再验证 Studio 状态接口、Lumate 目录接口、客户端登记、课程映射与完整学习结果回传。只有端到端验证成功才算配对完成。

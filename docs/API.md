# 当前 API

## 管理员 AI 设置

`GET /api/admin/ai-settings` 返回服务商、模型、启用状态、等待时间、配置版本和 Key 掩码，不返回完整 Key。`POST /api/admin/ai-settings/test` 验证连接；`PUT /api/admin/ai-settings` 验证后加密保存并立即生效。正文为 provider、model、apiKey（留空保留）、enabled、timeoutMs；保存须带 expectedRevision。均仅管理员可访问，写入需要原 CSRF。每管理员每分钟最多10次连接测试/保存。`GET /api/ai/status` 仅向登录用户返回导师是否配置。详见 AI_SETTINGS.md。

- `GET /health`：数据库健康检查。
- `POST /api/auth/bootstrap`：仅空用户库可初始化管理员；需强密码。
- `POST /api/auth/login`、`POST /api/auth/logout`、`GET /api/auth/me`：会话管理。
- `POST /api/admin/users`：管理员创建用户。
- `GET /api/admin/users?page=1&pageSize=20`：管理员分页查询用户；默认每页 20 条，最多 100 条，返回 `items/page/pageSize/total/totalPages`。
- `PATCH /api/admin/users/:id/status`：启用或停用账号；停用会撤销两端登录会话。
- `DELETE /api/admin/users/:id`：永久删除无历史关联数据的账号；存在学习、作品或审核记录时返回 409，需改为停用。不能操作当前管理员或删除/停用最后一位启用中的管理员。
- `GET /api/assets`、`GET /api/assets/:id`：公开已发布课件，列表支持 `search`、`subject`、`grade`、`type`、`page`。
- `POST /api/assets`、`PATCH /api/assets/:id`、`DELETE /api/assets/:id`：管理员或教师创建；仅作者或管理员更新、软删除；修改时增加版本。教师创建默认为草稿，管理员可直接发布。
- `POST /api/learning/sessions`：登录用户创建会话，体为 `{assetId}`。
- `POST /api/learning/sessions/:id/events`：提交 `{eventKey,type,payload}`；预测事件返回服务端评价。
- `POST /api/learning/sessions/:id/complete`：完成会话并汇总评价。
- `GET /api/learning/sessions`、`GET /api/learning/sessions/:id`、`GET /api/learning/sessions/:id/report`：仅本人可查看。

登录后的写请求需 `X-CSRF-Token`。资源管理的草稿列表和审核流尚未实现。

第三阶段新增 `GET /api/learning/sessions/:id/context`、`GET /api/learning/sessions/:id/tutor/history`，以及 `POST /api/learning/sessions/:id/tutor/messages`（`{question}`）、`/hints`、`/summary`。均验证会话归属。资源写入改用服务端 AJV Schema 校验；草稿列表与审核流仍未实现。
# 第四阶段创作接口增量

所有写接口要求登录 Cookie 与 `X-CSRF-Token`。创作 API 位于 `/api/creation`：`POST /projects` 创建方案，`GET /projects` 列表，`GET /projects/:id` 详情，`PATCH /projects/:id/plan` 保存方案新版本，`POST /projects/:id/generate` 返回 202 和任务 ID，`GET /jobs/:id` 查询状态，`POST /jobs/:id/cancel` 取消，`POST /projects/:id/preview/evaluate` 执行现有规则评价，`POST /projects/:id/modify` 修改，`POST /projects/:id/restore` 恢复为新版本，`POST /projects/:id/copy` 复制，`DELETE /projects/:id` 软删除，`POST /projects/:id/submit-review` 提交审核。管理员使用 `GET /reviews` 和 `POST /reviews/:id/decision` 审批；后者 body 为 `{"decision":"approved"}` 或 `{"decision":"rejected","note":"至少五字原因"}`。

生成与修改须传 `expectedPlanVersion` 或 `expectedVersion`，避免旧页面覆盖新版本。预览只返回规则评价，不产生学习会话。审核通过返回公开 `asset_id`、`asset_version`；之后使用既有学习 API。

V0.4.1 任务记录增加 `user_id`、`input_version`、`worker_id` 和 `lease_expires_at`。状态 `INTERRUPTED` 表示外部 AI 请求结果不确定，不能自动重试。公开资源 API 无须登录；私人创作和学习记录继续要求登录。

## 第五阶段社区接口

- `GET /api/community/assets`：公开资源，查询 `search`、`subject`、`grade`、`type`、`difficulty`、`featured=1`、`sort=newest|popular|featured`、`page`；每页 12 件。`learning_count` 为真实学习会话数。
- `GET /api/community/assets/:id`、`GET /api/community/assets/:id/related`：公开详情、许可、收藏状态、稳定知识点和有依据的相关资源。`POST /api/community/assets/:id/view` 记录本人最近查看。
- `POST /api/favorites`（`{assetId}`）、`DELETE /api/favorites/:assetId`、`GET /api/favorites`：登录后收藏、取消与查看；重复收藏幂等。`GET /api/community/bookshelf` 分别返回收藏、学习、创作和最近查看。
- `GET /api/collections`（`mine=1` 查看本人）、`POST /api/collections`、`GET /api/collections/:id`、`PATCH /api/collections/:id`：合集读取和编辑。`POST /api/collections/:id/items`、`DELETE /api/collections/:id/items/:assetId?expectedRevision=N`、`PATCH /api/collections/:id/order` 管理内容及顺序。写入须传 `expectedRevision`。
- `POST /api/collections/:id/submit-review`、`GET /api/admin/collections/reviews`、`POST /api/admin/collections/:id/review`：提交与审批合集；审核体为 `{decision:"approved"}` 或 `{decision:"rejected",note:"至少五字"}`。`POST /api/admin/collections/:id/takedown` 下架。
- `GET /api/collections/recommendations`：教师／管理员按 `subject`、`grade`、`topic` 获取规则候选，返回真实资源 ID、`source=RULE`、`ai_enabled=false`。
- `GET /api/assets/:id/remix-info`、`POST /api/assets/:id/remix`：查询许可与创建独立改编项目。`GET /api/creation/projects/:id` 额外返回 `remix_source`。`PATCH /api/assets/:id/permissions` 仅由原作者或平台资源管理员设置 `{allowRemix,allowDownload,attributionRequired,contentLicense}`。
- `POST /api/admin/community/featured`、`POST /api/admin/assets/:id/takedown`：管理员精选与下架。`POST /api/community/reports`、`GET /api/admin/community/reports`、`POST /api/admin/community/reports/:id/resolve`：举报与处理。`GET /api/community/knowledge/:id/assets` 查询知识点的公开资源。

所有写入沿用 HttpOnly Cookie 和 `X-CSRF-Token`。公开列表只返回已发布、未下架资源；私人项目和未发布合集按归属控制。详细许可矩阵见 `docs/CONTENT_PERMISSIONS.md`。

## 第六阶段集成 API

### V0.6.1 增量契约

- `GET /api/integrations/v1/learning-sessions`：Basic + `sessions:read` 按受信任 externalUserId 映射查询。Cookie 调用只查本人，须带 integrationClientId，禁止自报 externalUserId。可选 externalCourseId、externalTaskId、externalKnowledgePointId、assetId、status、page、limit；返回 items/total/page/limit。状态 learning/completed/expired/cancelled。
- 原 `POST /api/integrations/v1/launches` 新增可选 purpose（learning/resume/report，默认 learning）；resume/report 必需 sessionId，原上下文必须匹配旧会话，entry_path 返回不变。
- `POST /api/learning/sessions/:id/heartbeat`：本人、CSRF、X-Learning-Writer，正文 heartbeatKey 与 visible；忽略 duration_seconds。返回 active_seconds/time_source/revision/heartbeat_interval_seconds/duplicate。
- 事件和完成支持 expectedRevision，冲突 409。当前 UI 每标签页传独立 X-Learning-Writer，旧调用方缺省复用登录 CSRF 标识。`POST /api/learning/sessions/:id/cancel` 取消有效会话，`GET /api/learning/time-config` 返回计时配置。
- `POST /api/integrations/v1/access/revoke`：Basic + launch:create + 登记的 X-Integration-Origin，正文 externalUserId/externalCourseId；阻止新授权、旧会话写入及只读报告访问。
- 原报告新增 active_seconds（浮点或 null）、time_source。purpose=report 的 Cookie 限定单份报告、15 分钟有效，不可写入或枚举历史。

Schema 见 `integration-v061.schema.json`。v1 时间示例：`evidence_summary.learning_time={source:"lumate_studio",session_id:"原会话 UUID",active_seconds:12,method:"server_activity_window_v1",unit:"seconds"}`；未知历史时间为 null，不新增事件顶层字段。

- `GET /api/integrations/v1/status`：返回 `standalone`、`mock_integration` 或 `lumate_integration`；真实接通状态当前为 `false`。
- `GET /api/integrations/v1/assets`：客户端 Basic 认证与 `assets:read` 范围，按外部课程、章节和知识点读取人工确认的已发布资源；`GET /api/integrations/v1/assets/:id` 读取已发布资源摘要。
- `POST /api/integrations/v1/launches`：受信任服务端 Basic 认证与 `launch:create` 范围，验证资源、映射、版本和允许列表回跳地址后返回 90 秒一次性码。
- `GET /integrations/v1/enter?code=...`：同源启动页；`POST /api/integrations/v1/launches/exchange`：兑换码、创建 Studio 会话并 303 跳转到学习会话；重复或过期返回 410。
- `GET /api/integrations/v1/sessions/:id`：仅本人可查看外部任务、本地规则完成状态与同步状态；普通 Studio 会话返回 `{linked:false}`。
- `GET/POST /api/admin/integrations/clients`、`POST /api/admin/integrations/clients/:id/rotate`、`PATCH /api/admin/integrations/clients/:id`：仅管理员，创建密钥只回显一次；列表只有尾号。创建和更新可设置 `scopes`（`assets:read`、`launch:create`、`results:receive`），更新还可设置 `enabled`。
- `GET/POST /api/admin/integrations/knowledge`、`PATCH /api/admin/integrations/knowledge/:id`：仅管理员，人工映射、确认和取消。
- `GET /api/admin/integrations/deliveries`、`POST /api/admin/integrations/deliveries/:id/retry`、`GET /api/admin/integrations/identities`、`POST /api/admin/integrations/identities/:id/revoke`：仅管理员，投递和身份关联管理。

完整请求字段、签名与 Lumate 待实现接收接口见 `integration-openapi.yaml`、`LEARNING_RESULT_CONTRACT.md` 和 `WEBHOOK_DELIVERY.md`。独立模式下除状态外集成 API 不启用。


## 扩展场景（2026-11-20）

`GET /api/creation/capabilities`（已登录）返回 `{scenes, aiAvailable, aiAllowed}`；每个 scene 含 type、label、description、parameters、components、tasks、taskIds、limitations。`POST /api/creation/projects` 的 type 支持 auto（或省略）、fraction、lever、solar、geometry、function、circuit、quiz；服务端自动识别后保存实际类型。source 仍使用 TEMPLATE / REAL_AI，角色规则不变。

现有学习 events 和 preview/evaluate 复用：geometry 传 width,height,shape(0矩形/1直角三角形),task(area/perimeter),answer(数字)；function 传 slope,intercept,x,task(value/trend),answer(数字或递增/递减/不变)；circuit 传 voltage,resistance1,resistance2,closed(0/1),answer(数字 A)；quiz 传 questionId,answer(选项原文)。正确答案与任务数由服务端课件版本取得，客户端完成标记无效。所有原有字段保持兼容。
# 导师上下文与清空增量（2026-11-20）

- hints/messages/summary 返回新增 context；太阳系请求可选传 expectedPlanet，与服务端当前行星不同则返回 409，不调用模型。
- GET /api/learning/sessions/:id/tutor/history 返回消息 context（旧消息可为空）及 conversation_epoch。
- DELETE /api/learning/sessions/:id/tutor/history 需要会话归属和 CSRF，返回 cleared、deleted_messages、conversation_epoch。401 未登录、403 缺少 CSRF、404 他人会话。只删除该会话聊天文字，保留操作、规则评价、额度和审计。
- 生成中的回复发现 epoch 改变后返回 409，不写入旧文字；report 增加 tutor_epoch 以准确展示清空状态。原有业务字段保持兼容。

## 组合图形创作（2026-11-23）

type 新增 interactive；definition 新增 board。preview/evaluate 与学习 prediction_submitted 复用原路径，载荷为该课件变量值、taskId 和 answer。答案为正数/负数/0、数值或大于/等于/小于。需先满足 requireSign 的任务在状态未达到时返回 pending。现有创作 modify 可将明确的图形需求转换为 interactive 新版本，不改资源归属或跳过审核。

## 任务边界、统一弹层与新手引导（2026-11-23）

新增 POST /api/creation/brief（登录和CSRF），输入prompt/type，返回scene、label、questions、summary，不调用模型、不写入作品。图形任务新增可选 target:{min,max}（闭区间）；保存时验证范围和目标可达性，区间外评价为pending。PATCH原有plan接口用于保存目标范围；真实AI制作若更改已确认的范围或任务规则则拒绝，不静默改变要求。

## 导师可选与课内对话补充（2026-11-23）

- POST /api/creation/projects：可选 tutorEnabled:boolean，默认true。方案与生成课件分别保存 plan.tutorEnabled 和 definition.tutor.enabled。
- PATCH /api/creation/projects/:id/plan：方案内可设置 tutorEnabled，仍需 expectedVersion。
- POST /api/creation/projects/:id/modify：可传 tutorEnabled:boolean，配合 instruction、expectedVersion，通过原有作者权限、并发及新版本流程保存。
- POST /api/learning/sessions/:id/tutor/{hints,messages,summary}：关闭导师的课件版本返回403。messages仍使用question；可选 taskId、questionId仅能引用当前版本的图形任务/问答题，不存在返回400。
- 返回增加 scope=related|off_topic|clarify。off_topic/clarify 表示本地范围提示，不产生模型请求；source仍为preset。范围提醒记录到历史和用量审计，后续模型上下文排除它们。错误/额度/身份边界保持原约定。

## 课件封面
POST /api/creation/cover-images：登录及CSRF，Content-Type为image/png、image/jpeg或image/webp，直接提交图片二进制，最大4MB；返回imageId。方案或modify可传cover:{mode:"auto"}或{mode:"upload",imageId}。不能使用他人未授权图片引用。GET /api/creation/projects/:id/cover（可选version）仅作者/管理员读取草稿；GET /api/assets/:id/cover仅公开当前有效发布封面。读取均no-store，下架后404。图片持久化表cover_images见迁移011。

知识点匹配说明：资源类型与knowledgePointIds不同。组合图形作品在生成时依据真实分类任务补具体概念；外部assets查询、launch和exchange继续要求同一平台/课程/章节/知识点的verified映射。没有放宽为标题或描述模糊匹配。

Lumate章节互动资源结果按asset_id去重，并新增knowledge_points:[{id,name}]与同源cover_url；knowledge_point_id保留供旧启动字段使用。多知识点命中不再产生多张卡片。新增Lumate GET /api/integrations/studio/covers/:asset_id只读转发Studio公开封面，维持严格CSP，不提供草稿访问。

Lumate GET /api/integrations/studio/return-context/:launch_id：仅当前启动记录所属登录用户可读，返回launchId/courseId/chapterId，其他启动ID404；用于无本地状态时恢复原章节。GET /api/integrations/studio/results支持可选launch_id过滤，仍限定当前用户及course_id。返回路径使用/course/:course?node=:chapter，结果在原页面后台刷新。Studio结果投递在学习事务提交后即时唤醒，持久化队列、签名、重试和幂等协议保持不变。

Lumate GET /api/integrations/studio/results支持可选knowledge_point_id，以StudioLaunch.knowledge_point_id精确过滤。知识图谱仅使用此只读结果接口，不查询或启动互动资源；课程章节页仍保留正常互动入口。

Lumate GET /api/integrations/studio/launch-status/:launch_id：限定当前启动记录所属用户，经服务端认证查询Studio会话，返回真实state/local_status/progress及允许继续的会话地址。用于区分未结束与结果投递中。Studio学习返回操作必须先完成既有complete接口；未做完仍可submitted，但不能被标记规则任务completed。

结果知识点筛选补充：同章节图形分类的已签名规则证据可关联其确实验证的正数、负数、零节点。响应通过matched_knowledge_point_id、matched_task_ids说明当前节点的具体依据，evidence仍为原始不变回传。不会因整课completed、相似标题或相同任务名自动赋予知识点结果，更不会修改掌握度。

管理员密码重置（2026-11-30）：`POST /api/admin/users/{id}/reset-password`，仅admin会话且需CSRF头，JSON为`{newPassword:string}`（12至128位）。成功返回`{id,reset:true,lumateSynced:boolean,sessionsRevoked:true}`，不返回密码。当前登录账号需走个人中心改密；保持目标角色与启停状态。受关联的Lumate密码接口确认约束，同步未确认则502并回滚本地事务；成功记录`user.password.reset`并撤销旧会话。

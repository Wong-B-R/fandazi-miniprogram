# 饭搭子 · 前端真实接口联调版

基于 demo/week2-integrated 的 2f0f380，保留五个页面，接通配套后端。

## 运行

1. 启动后端，确认 http://127.0.0.1:18080/api/hello 可访问。
2. 在微信开发者工具导入本目录（包含 app.json、project.config.json）。
3. config/index.js 默认 useMock=false、baseURL=http://127.0.0.1:18080、localDevUserId=2。
4. 可将 localDevUserId 改为 1 后重新编译，用另一账号加入、退出，再切回发起人取消。缓存令牌与服务器和本地账号绑定。

本版使用本机预置账号完成 HTTP 联调，不能把预置认证状态称为真实校园认证。真机不能使用电脑的 127.0.0.1，另需可访问地址和合法域名。

## 改动

- 两套入口共用 api/request.js，统一 Bearer token、OK、HTTP 错误和 data.errors[]。
- 表单字段转换为 stallName/capacity/paymentMethod，HOST_PAY 转为 OWNER_PAY。
- ID 保持十进制字符串；人数读取 memberCount，不虚构成员 ID；详情使用真实 members。
- 广场接服务端分页、食堂字典和当前参加标识；关键词搜索逐页取正式列表后在前端过滤。
- 适配 owner、付款、口味、leftAt、角色和退出/取消历史。窗口选填、最多 32 个 Unicode 码点；迟退提示统一为本周不扣分。

当前 profile 不返回信用明细，因此不伪造远程信用展示。账户页尚未新增完整资料编辑/邮件认证表单；后端对应接口已经实现并通过回归。useMock=true 仍可使用原模拟模式。

## 验证

需要 Node 20+，本次使用 Node 24.14.0。

```powershell
node tests/week2-integration.cjs
node tests/backend-integration.cjs
```

第一条为原有 9 组模拟流程；第二条为 8 组真实 HTTP 页面控制器联调，结果保存 .test-output/backend-integration.json。第二条会在本地联调库创建并取消测试饭局，保留历史。

wx 存储、导航和提示通过 Node shim 执行，HTTP 响应来自真实后端；本轮不宣称微信渲染、真机或真实微信登录验收通过。旧 docs 只供溯源，接口以配套后端 contracts 中的导出为准。

## 配套仓库与审阅

配套后端：https://github.com/Wong-B-R/fandazi-server/tree/integration/contract-frontend-20261203

本分支为独立整合候选版，未合并到 main。旧待办已归档至 docs/历史记录，当前范围见 docs/当前交付说明.md。

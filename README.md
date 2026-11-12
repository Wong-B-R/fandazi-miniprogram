# 饭搭子 · 微信小程序

校园约饭小程序前端骨架。后端仓库：https://github.com/Wong-B-R/fandazi-server

## 怎么打开

1. 安装 [微信开发者工具](https://developers.weixin.qq.com/miniprogram/dev/devtools/download.html)
2. 导入项目，目录选本仓库
3. AppID 已写在 `project.config.json`（可改成你们自己的测试号）
4. 右上角「详情 → 本地设置」勾选：**不校验合法域名、web-view（业务域名）、TLS 版本以及 HTTPS 证书**
5. 先启动后端，再在首页点「测试后端连通」

## 页面分工（第 1 周）

| 页面 | 谁做 | 做什么 |
|---|---|---|
| `pages/login` | 组员1 | 微信登录 |
| `pages/profile` | 组员1 | 昵称、学院、年级、口味标签 |
| `pages/spin` | 组员2 | 随机转盘 |
| `pages/party` | 组员3 | 第 1 周先调通 `wx.request`，第 2 周做饭局 |
| `pages/index` | 联调 | 入口和连通测试 |

接口统一走 `utils/request.js`，不要在页面里直接写 `wx.request`。
后端地址在 `config.js`，默认 `http://127.0.0.1:8080`。

## 不要提交

- 个人密钥、本地覆盖配置

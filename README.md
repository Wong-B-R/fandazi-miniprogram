# 饭搭子联调版 · 2026-12-17

## 润琪从这里开始

1. 下载 [后端 2dcb90e](https://github.com/Wong-B-R/fandazi-server/archive/2dcb90e362d68bc472a2749be372d0e6a0fe6201.zip)，解压到新目录。准备 JDK 17、MySQL 8。在 MySQL 新建空库 fandazi_unified，字符集 utf8mb4。选中该库，依次执行 sql/collection-assistant.sql 和 sql/local-seed-meeting.sql 各一次。不要在现有业务库上操作。空库不用 upgrade 脚本。
2. 在后端有 pom.xml 的目录打开 PowerShell，依次执行下面的命令。将 3306 改为你自己的 MySQL 端口。新建的 JWT 密钥至少 32 个随机字符，同一联调库重启时复用，保护好密钥。前端和后端均用 18087，覆盖旧文档的 8080。

```powershell
$env:SERVER_PORT='18087'
$env:SERVER_ADDRESS='127.0.0.1'
$env:SPRING_PROFILES_ACTIVE='local'
$env:SPRING_DATASOURCE_URL='jdbc:mysql://127.0.0.1:3306/fandazi_unified?serverTimezone=Asia/Shanghai&useUnicode=true&characterEncoding=utf8'
$env:SPRING_DATASOURCE_USERNAME=Read-Host 'MySQL username'
$env:SPRING_DATASOURCE_PASSWORD=[Net.NetworkCredential]::new('',(Read-Host 'MySQL password' -AsSecureString)).Password
$env:JWT_SECRET=[Net.NetworkCredential]::new('',(Read-Host 'JWT secret' -AsSecureString)).Password
$env:FOOD_ADMIN_PASSWORD=[Net.NetworkCredential]::new('',(Read-Host 'Local admin password' -AsSecureString)).Password
.\mvnw.cmd spring-boot:run
```

3. 终端保持开启。浏览器打开 http://127.0.0.1:18087/admin.html ，用 admin 和上一步设置的管理密码登录，核对食堂、菜品已加载。若提示数据库错误，先检查端口、账号权限和两份 SQL。
4. 微信开发者工具导入[前端 ZIP](https://github.com/Wong-B-R/fandazi-miniprogram/archive/refs/heads/feat/connected-1217.zip) 解压后直接含 project.config.json 和 app.json 的根目录（项目名 fandazi-connected）。选择普通编译。仅开发者工具本机联调允许不校验合法域名。若切换了数据库或密钥，请退出旧账号后登录。入口底部应有“本机联调账号”，首页是暖色三栏导航。若看到“组员3”就是旧目录。前端地址在 shared/api.js。
5. 第一次没有饭局正常。用小林发起明天 12:10 的饭局，记录集合牌。在“我的”退出，换王沐晨加入，点出发和到达，发快捷消息和位置，再换回小林确认人数、群聊、置顶和进度。集合和聊天约 5 秒轮询，广场用刷新按钮。第二场 13:24 应被拦截，13:25 可提交。
6. 账号 4 用虚构证件图提交认证，浏览器管理页刷新后审核，再回小程序查状态。用已认证账号提交两条独立评价，在管理页处理，公开详情仅显示通过的评价。图片限 JPG/PNG、每张 2 MB，最多 1600 万像素。登录验证码 123456 为本地模拟。

## 验证范围

本机通过微信开发者工具验证两个账号先后登录、发起、加入、出发与到达。另用 Node 调用小程序数据层对接真实 Spring Boot 和隔离 MySQL，验证迟到、位置、置顶、已读、提醒设置、退出、取消、模拟手机号登录、证件上传与驳回、带图评价重试与审核通过。尚未覆盖真机、两台设备同时在线、实际到点弹窗和所有异常场景。

联调账号仅供可信本机使用，禁止把 local 服务暴露到公网。手机的 127.0.0.1 指向手机自己。不要上传真实证件。此包不含数据库密码、管理员密码、测试数据文件或登录令牌。

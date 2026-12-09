# <img src="public/favicon.svg" width="42" height="42" align="absmiddle" alt=""> ForestMate 森伴

森伴是一款支持个人和多人使用的专注计时应用。开始专注前，可以先创建任务，设置时长，再选择树种和种植位置。完成专注后，选定的地块上会长出一株植物。每周的森林都会保留下来。在「我的森林」中选择某一周，点击植物，就能查看对应的任务、专注日期和实际时长。

多人专注在自习室中进行。房主创建共享任务，成员通过房间码加入，各自选择任务并开始计时。每完成一次共享专注，个人森林和房间森林都会种下一株植物。房间详情按周展示各项任务的专注时长和成员排行，方便回顾一周的学习情况。

## 四张地图

每张地图都有对应的树种。初始地图是林间空地，其余地图可在商店中解锁。

<table>
  <tr>
    <td width="50%" align="center"><img src="public/cover-meadow.png" alt="林间空地"><br>林间空地</td>
    <td width="50%" align="center"><img src="public/cover-garden.png" alt="溪谷林苑"><br>溪谷林苑</td>
  </tr>
  <tr>
    <td width="50%" align="center"><img src="public/cover-winter.png" alt="雪境湖畔"><br>雪境湖畔</td>
    <td width="50%" align="center"><img src="public/cover-violet.png" alt="雾隐海岸"><br>雾隐海岸</td>
  </tr>
</table>

## 本地运行（Windows）

1. 克隆仓库，或下载项目压缩包并解压。
2. 安装 JDK 21、Node.js（建议 22.12 或更高版本，含 npm）和 PostgreSQL 17。将 PostgreSQL 的 `bin` 目录加入 `Path`，确保启动脚本能找到 `pg_ctl.exe`、`initdb.exe` 和 `psql.exe`。
3. 双击项目根目录的 **启动森林.bat**。首次启动需要联网下载构建工具和依赖。服务就绪后，浏览器会自动打开[森伴登录页](http://127.0.0.1:8087/)。
4. 首次使用请点击「注册」，创建账号后登录。以后从同一目录启动，已有的任务和专注记录会继续保留。

## 局域网使用

同一局域网内，只需一台电脑启动森伴。其他成员在手机或电脑的浏览器中打开启动窗口列出的 `Same network` 地址，登录自己的账号后，输入房间码即可加入自习室。也可以在项目目录的 `.forestmate/lan-address.txt` 中找到这个地址。

`127.0.0.1` 仅供运行森伴的电脑使用。如果其他设备无法访问局域网地址，请检查系统代理是否绕过局域网，并确认当前网络允许设备互访。

账号、任务和森林记录保存在运行森伴的电脑上。数据库位于项目目录的 `.forestmate/pgdata`。`.forestmate/` 中还存有数据库口令，请勿上传。单独克隆仓库并启动时，会创建一份空数据库。

## 技术栈

前端使用 React、Three.js 和 Vite，后端使用 Java 21 和 Spring Boot，数据库使用 PostgreSQL。

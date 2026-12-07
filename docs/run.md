# 运行与交付

## 本机开发

在仓库根目录执行 `npm start`。默认监听 8080，浏览器访问 http://127.0.0.1:8080/ 。可设置 PORT 和 HOST，默认 HOST 为 0.0.0.0。PowerShell 中可先运行 `$env:HOST='127.0.0.1'` 限制为本机访问。服务不需要配置凭据。

执行 `npm test` 运行规则测试和临时端口上的 HTTP 接口测试。测试环境需要允许本机回环连接。

## Docker

```sh
docker build --platform linux/amd64 -t warehouse-patrol:local .
docker run --rm --name warehouse-patrol -p 127.0.0.1:8081:8080 warehouse-patrol:local
```

打开 http://127.0.0.1:8081/ ，选择仓区并完成一次手动移动。访问 /api/health 应得到 `{"ok":true}`。运行环境变量可留空。生产进程以镜像内的 node 用户运行，容器端口为 8080，无外置数据库或持久卷依赖。基础镜像从 AWS 公共镜像库的 Docker Official Images 镜像路径拉取。

## CI 与发布

GitHub Actions 在 push 和 pull_request 时执行测试、构建 amd64 镜像、启动容器并检查健康接口与首页。版本标签 v* 触发独立的发布工作流，在测试通过后构建并推送至本仓库对应的 GHCR 包。Dependabot 每周检查 Docker 基础镜像和 GitHub Actions 更新。

课程公网报名时，先确认 GHCR 包对外公开，从实际发布结果记录完整摘要。在本机按摘要拉取并运行镜像，验证两种驾驶模式、受阻接管和返航。报名表使用容器端口 8080、验证路径 / 和 /api/health、必需环境变量“无”。工作组提供公网地址后重新体验，再将真实链接加到根 README 开头。

[课程部署说明](https://github.com/Yhimhas/patrol-sim/blob/main/docs/05_学员部署操作流程.md)

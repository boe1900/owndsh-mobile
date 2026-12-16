# engine/
> L2 | 父级: ../CLAUDE.md

成员清单
package.json: 锁定 DSH、企业插件与所需 peer。
package-lock.json: 两端共用的 npm 依赖图与完整性校验。
owndsh-plugin-0.2.3-local.0.tgz: 仅用于本地联调的外部插件包，归档本身不进入引擎。
bootstrap.mjs: 叠加宿主配置后启动官方 Web profile，校验服务、chat 预设、浏览器入口、Cookie 和本机 API。
mobile.patch.yml: 官方配置覆盖，只声明环境限制、默认 chat 和宿主依赖。
host.mjs: 注册 owndshHost，交接浏览器、原始回调、排他发布和子进程能力。
host.test.mjs: 真实 IPC 验证订阅顺序、原始回调、取消、超时和代次。
native-request.mjs: 浏览器交接和回调订阅的私有文件传输。
native-request.test.mjs: 覆盖传输期限、元数据、发布确认和撤销。
native-storage.mjs: 加载原生锁及平台运行库，返回平台配置，启动实测锁争用和排他发布冲突。
native-builtin.cjs: 用 Node 内置模块解析支持官方加载器。
runtime-config.mjs: 校验代次、路径、存储绑定和可选的固定回调。
runtime-config.test.mjs: 验证运行时参数边界。
remote-worker.test.mjs: 回环验证预装插件的两个 Worker 可协商 WebRTC 并双向收发。

本目录不承载功能扩展。插件在外部开发，本仓库只锁定并打包依赖。
[PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md

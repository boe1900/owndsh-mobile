# platforms/android/runtime/
> L2 | 父级: ../CLAUDE.md

成员清单
index.mjs: 安装仅对指定 DSH 和 Sharp 模块生效的解析规则，返回排他发布函数和平台配置。
publish.mjs: 为临时文件发布提供会消耗源文件的 renameat2 语义。
attachment-fs.mjs: 在目标目录创建私有副本并排他发布，保留 DSH 管理的源文件。
attachment-path.mjs: 仅为附件服务设置目录同步的私有边界。
platform.patch.yml: 启用官方附件界面，限制图像处理的并发和内存占用。
package.json: 锁定与上游 Sharp 对应的官方 WASM 实现。
package-lock.json: 独立的 Android 宿主依赖图和完整性校验。
attachments.test.mjs: 使用 DSH 真实附件服务校验发布、别名、格式、压缩和历史回读。

仅补足平台原语。升级 DSH 后须复核目标模块的导入、源文件所有权和持久化边界。严禁全局替换 Node 的文件或路径接口。
[PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md

# OwnDsh Mobile - 共享 DSH 核心的 Android/iOS 员工客户端

Java 17 + Swift/UIKit + Android WebView/WKWebView + NSH 0.6.1 + digidem Node Mobile 24.20.0-0 + DSH 0.3.0-rc.2 + owndsh-plugin 0.2.3-local.0

<directory>
.github/ - Android测试APK发行与iOS无签名双目标构建、真实Simulator验收和30天证据产物
platforms/ - 分平台的宿主基础设施。Android 管理 Activity、Service、JNI、文档选择和 runtime，iOS 管理 UIKit、WKWebView 和 EngineOwner
engine/ - 锁定 npm 载荷，通过 Cordis 提供 owndshHost。使用官方 chat 预设，企业插件持有登录、安装身份和远程协议
shell/ - NSH 全屏只读加载遮罩，仅接收无凭据阶段与 runtime.status，主页面提交后隐藏
scripts/ - 供应商归档校验、独立目标载荷、Android APK/iOS archive构建与运行验收入口
licenses/ - NSH、Node Mobile 与 NDK 法律声明，npm 包 LICENSE 随 engine.zip 保留
</directory>

<config>
AGENTS.md - 协作规范与 GEB 文档维护协议
README.md - 独立仓库构建、设备验收和能力边界
lifecycle-design.md - 生命周期所有权、上游方案取舍和远端页面恢复边界
architecture.md - 共享核心与 Android/iOS 适配的目标结构、所有权、协议及验收契约
versions.json - appVersion 基础版本与原生工具链、运行时版本、下载 URL 和 SHA256 的唯一锁定入口
.gitignore - 隔离构建缓存、依赖、运行状态、凭据和签名密钥
.gitattributes - 文本文件换行约定，第三方法律文本保留原始字节与空白
</config>

本仓库只承载 DSH 运行环境与打包。新增功能必须在独立仓库实现为 DSH 插件，使用官方插件安装机制。禁止在此实现业务工具、专属预设、插件源码替换或交互入口。

本仓库独立于 OwnDsh 服务端和桌面仓库构建。Android 首版目标为 Android 9+ arm64，固定工具下载与构建脚本当前仅覆盖 macOS arm64。iOS15+ arm64设备与Simulator由提交的Xcode工程构建；Swift持有一次Node入口和恢复，Node主线程串行替换DSH Worker。没有provisioning时只生成无签名设备archive，不能直接安装。

Android 启动图标沿用 OwnDsh 黑底白鲸，res 提供自适应、单色与密度回退资源。main 提交和手动 Actions 运行复用同一锁定构建入口；测试签名由仓库加密 secret 提供，APK 的 ABI、16K 对齐和证书验证成功后才上传和发布。测试版使用唯一 tag 指向构建源码，不移动既有 tag。

应用版本由 appVersion 与构建/重试编号在 build.py 中统一生成，注入 APK 并校验实际 manifest；文件名、SHA256、artifact 与 Release 消费同一 build-info.json，不在 workflow 复制版本公式。versionCode 按构建编号 × 1000 + 重试编号递增，保持同签名更新兼容。

Service 是唯一 Node owner，每进程只调用一次 node::Start。Activity 持有绑定、页面与唯一恢复计时器，以绑定、generation 和页面代次拒绝迟到结果。Android 浏览器授权优先 Custom Tabs，交接前取得最长10分钟的 started/dataSync 资格以保留引擎所有权；这些资格不保证 OPPO 后台执行。企业登录通过固定 com.owndsh.mobile://oauth/callback 先唤醒 Activity，再经同代/state/live 的单次私有 IPC 交付 Node，PKCE/令牌仍由原插件持有。插件通过 owndshHost 接收 Android 原始回调，iOS/MCP 保持 loopback。返回应用或引擎终结释放浏览器资格，START_NOT_STICKY 禁止系统重启授权引擎；普通后台仅靠绑定存活，前台故障退避恢复，后台不循环重启。

DSH 占满系统栏安全区域，页面与引擎分别恢复。网页恢复保留同源目标与有限返回历史，NSH 仅在主文档提交前遮罩。远程工作区从预装插件的账号菜单进入，直连使用插件自带的 werift Worker，原生层不增加 Console 入口或第二套 Remote 协议。

iOS 企业登录由 ASWebAuthenticationSession 承载，原 loopback 交付授权码，完成页 owndsh://open 只结束系统授权容器。普通浏览与其他 OAuth 留在 Safari 容器。

两端共用 engine、shell 与核心 npm 锁文件。仅 Android 在构建目录附加 platforms/android/runtime 及其独立锁定的 Sharp WASM 依赖，文件与图像通过官方 DSH 附件服务处理。原生存储配置明确传入flock二进制与发布原语；Android为renameat2，iOS为link，两端ready均须通过真实争用/释放/不覆盖检查。NSH静态链接，NodeMobile/OwnDshFlock动态嵌入。

[PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md

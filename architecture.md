# OwnDsh Mobile 双端架构

## 宿主和插件

本仓库负责在 Android 和 iOS 运行官方 DSH Web 应用。所有新增业务功能在独立仓库开发为 DSH 插件，由 DSH 官方机制安装。需要预装时只引入发布制品和版本锁。禁止在 Mobile 里实现手机专用业务插件、工具、提示词或远程协议。

| 组件 | 职责 |
| --- | --- |
| Android 宿主基础设施 | Service、WebView、系统文档选择、浏览器与回调、私有文件原语、Sharp WASM |
| iOS 宿主基础设施 | EngineOwner、Worker、WKWebView、浏览器与回调、私有文件原语 |
| engine | 启动官方 profile、提供宿主能力并校验就绪 |
| shell | 显示启动和恢复状态，页面提交后隐藏 |
| DSH | 工作区、会话、模型运行、WebUI 和插件加载 |
| owndsh-plugin | 企业授权、安装身份、模型接入、技能和远程工作区 |

## Android 文档与图片

WebView 的文件请求通过 ACTION_OPEN_DOCUMENT 交给系统。只接受前台当前页面发起的选择。回调重新检查绑定、文档 URL 和临时读取权限。导航、渲染器替换、解绑和销毁会取消选择。应用不申请存储全盘访问权限，不保存文档授权，不接管上传。

本地由官方 DSH 负责校验、图片归一化、预览、历史引用及模型请求。平台只补充 Sharp 官方 WASM 后端、应用私有目录同步边界和排他发布。附件模块仍需要原始文件，因此单独把副本同步到目标目录，再排他发布，冲突由 DSH 校验。远程附件使用插件既有传输和被控端的处理能力。iOS 不加载 Android 运行库。

设备验收时，在本地和远程分别选择图片及文本，检查预览、发送和重开会话。再检查取消、拒绝访问、重复选择、选择时页面被重建和大图内存峰值。宿主机上的浏览器与模拟系统调用仅覆盖其中一部分。

## 共享运行时契约

两端使用同一核心 npm 锁文件，分别在各自的 build 目录执行干净安装。存在独立锁文件的 platforms/<平台>/runtime 会单独安装到当前载荷的 platform 目录。打包移除桌面原生二进制、开发文件与测试，保留可执行依赖源码原貌。

运行时保留原有私有 home、workspace 和 profile 目录。只加载官方 base、web-app 和外部企业插件。直接使用官方 chat 预设。关闭依赖未提供的桌面终端、外部应用和 Office 的入口。Android 追加平台配置启用官方附件界面。预设不改写被控端工作区。

`engine/host.mjs` 通过 Cordis 提供 `owndshHost`。宿主交接系统浏览器，按需接收原始回调 URI，提供排他文件发布并声明子进程不可用。插件创建和复用安装身份，校验授权事务并选择远程传输路径。

原生宿主生成运行参数，每代持有独立的 generation 和 runDirectory。文件 IPC 仅支持 browser 和 authorization-callback，期限分别为 30 秒和至多 5 分钟。发布使用私有文件和原子重命名。取消与超时撤销请求，旧代响应无效。NSH 只接收无凭据状态。

启动通过 Cordis 的 Context.root 检查服务，校验 chat 预设与安装身份。官方 webserver/entry-url 生成同源地址，交换 Cookie 后验证 WebUI、匿名本机 API 401 和已认证 API 200。凭据只交给当代 WebView。

## 生命周期所有权

Android 的 Service 独占 Node，Activity 独占页面与恢复任务。普通运行只由 Activity 绑定持有 Service；浏览器窗口另有 started 所有权，使 UI 进程被回收后仍可绑定原引擎。started/dataSync 不保证 OPPO 后台执行，企业登录由固定 scheme 先唤醒 Activity 再交码。返回应用释放 started 所有权，由新 Activity 绑定持有同代引擎。onStartCommand 返回 START_NOT_STICKY，不启动 Node 或恢复中断事务。失败后等待旧 Service 进程死亡，再建立下一代；保留绑定、Cookie 与页面代次检查。

iOS 的原生 EngineOwner 在进程内只调用一次 node_start。长期 Node 主线程只负责 Worker 调度；真正 DSH 使用共享 bootstrap 在 Worker 中运行。EngineOwner 独占代次、前后台状态与恢复计时器，supervisor 仅串行执行带递增 revision 的 run/stop 命令并报告 Worker exit，不叠加第二套退避。

每代 Worker 使用独立运行目录。新代必须等旧 Worker 真正退出后才能开始，避免端口、文件锁和旧 ready 事件重叠。主线程设置工作目录，Worker 不调用不受支持的 process.chdir。

恢复沿用有界退避与健康窗口。进入后台暂停恢复，健康 Worker 允许随系统挂起；回到前台检查状态，按需恢复。iOS 不模拟 Android Service，不申请无限后台运行。Worker JS 退出可恢复，进程级 native 崩溃不属于 Worker 隔离能力。

## 存储接缝

JSONL、lease、inode、fsync 和权限仍由 DSH 持有。Android 保留 renameat2(RENAME_NOREPLACE) 原子发布，iOS 使用同一私有卷的 POSIX link，目标已存在必须返回 EEXIST 且目标字节不变。

两端使用锁定上游的 flock C 实现。Android 加载 APK 共享库，iOS 将其构建为随包签名的 framework，并传入明确的可执行文件路径。通过 Node registerHooks 将缺少桌面二进制的模块接到移动端原生绑定。Android 只对引擎自带的 JSONL、fs-local 和 skill-filesystem 三处临时文件发布替换 link。renameat2 会消耗临时文件，禁止全局替换 fs.link。升级 DSH 要复核这些调用仍只用于排他发布。

验证必须包括两个文件描述符之间的锁争用、关闭后的重新获取，以及 Worker terminate 后的真实锁释放。

## 界面与登录

两端构建同一 shell/ NSH bundle。原生宿主仅提供 runtime.status 和 runtime.state。正常状态由完整 DSH WebUI 占满安全区域，无启动、重试或 Console 按钮。

Android 的原生 browser 请求优先使用默认浏览器的 Custom Tabs，复用浏览器账号状态；默认浏览器未声明 CustomTabsService 时回退普通 ACTION_VIEW。展示 extras 不创建真实服务 session 或保活绑定，不能单独阻止 Android 后台限网。Service 在交接前先 startService 自身，再取得 dataSync 前台资格并持有单个浏览器窗口，最长10分钟；任一步失败都清理已取得的资格并拒绝交接。pending 请求全部失败/取消且没有已打开浏览器时撤销保护，成功交接后30秒原生传输租约结束不会撤销保护。返回应用、引擎停止/失败/销毁或系统FGS超时统一 stopForeground 和 stopSelf。普通 WebView 外链不取得此窗口，普通后台无 started 所有权或常驻前台服务。

Android 企业登录时，插件先调用 `owndshHost.redirect.receive` 订阅回调。手机端原子发布 `authorization-callback` 请求（仅额外 state），再允许打开浏览器。固定 scheme 先唤醒 MainActivity，单槽内存只等当前绑定就绪，随后私有 AUTH_CALLBACK 消息携带 uri/generation。Service 接收时先扫描已发布文件，再以同代/live/state 匹配并单次写入 `{uri}` 响应。两端均拒绝未知/重复字段、非固定 URI、userinfo/port/fragment 和过大输入；只允许 code+state 或 access_denied+state。企业插件校验原始 URI 与 state 后完成令牌交换，取消/超时删除租约；无活动、旧代和重放不可复活认证。原生不拥有 verifier/令牌，不把回调保留在启动 Intent、实例保存状态、WebView 或日志。服务端/Console 必须只为既有 dsh-desktop 精确放行该 URI，兑换仍绑定原 redirectUri、installation 和 S256。

iOS 使用 UIKit 的 NshAppView 和 WKWebView，不重写 SwiftUI 业务界面。当前代 Cookie 经 WKHTTPCookieStore 写入完成后才导航。就绪 origin 必须为当前 http://127.0.0.1 随机端口；同源页面留在 WebView，外部 HTTP(S) 链接交给系统浏览器容器，其余 scheme 拒绝。所有异步回调检查代次与页面身份。

远程工作区由预装插件提供设备发现、握手、加密传输和恢复。移动载荷不包含桌面原生 wrtc，宿主声明 `supportsSubprocess: false` 后，插件在控制端和被控端均选择 werift Worker，并保留中继路径。iOS 的 DSH Worker 可以创建独立的 WebRTC Worker。

WebKit 内容进程退出只恢复页面。业务请求失败、远程工作区离线交给 DSH 处理，不触发原生重载。保存同源相对目标，避免记录旧端口或认证参数。

Cookie 写入与首次主文档共享60秒预算，后续每次主文档导航使用独立60秒期限；导航票据使旧计时器无法中断新页面。前台探测成功并复用已提交页面时重新开始健康窗口，不强制重建页面。HTTP中断后边缘返回可恢复前一同源目标。

iOS 沿用企业插件的 HTTP loopback PKCE 回调。iOS 仅对原生 browser 请求中的 `/enterprise/auth/v1/authorize` 使用非临时 ASWebAuthenticationSession；收到完成页既有 `owndsh://open` 后结束系统授权容器，授权码继续只交给原 loopback。普通网页和其他 OAuth 地址由 SFSafariViewController 承载。容器启动成功即确认原生交接，不占用整个登录过程；真实设备上的企业登录、取消和返回需单独验收。

## 构建与验证

直接使用 NSH 0.6.1 NativeShell.xcframework 和 digidem Node Mobile 24.20.0-0 NodeMobile.xcframework，不复制 Fish Pocket 或 DshGo 源码。

锁定制品支持 arm64 iOS 设备和 arm64 Simulator。NSH 最低 iOS 15，NodeMobile 最低 iOS 14，因此应用最低 iOS 15。NSH Swift 接口由 Swift 6.3.3 生成，云端使用 macOS 26 与 Xcode 26.6，避免旧编译器导入失败。

iOS CI 首先验证 framework 加载、Node/Worker、文件锁与 NSH bundle，然后验证完整 WebUI、认证门禁和故障恢复。提交的scripts/build-ios.py生成无签名设备archive与adhoc Simulator app；scripts/verify-ios.py只创建专用Simulator，验证真实WebUI/认证门、主文档提交后root文本与控件实际渲染、Worker故障恢复和锁释放，上传无凭据报告与截图。渲染指标不含页面内容，仅在专用Debug启动参数下采集。没有 Apple 签名配置时不把制品描述为可直接安装的 IPA。

Android 继续执行 NSH、JVM 恢复/浏览器租约/严格回调测试、Node 真实私有文件授权回归、完整 APK 构建及版本/ABI/16K/签名校验。系统唤醒、OEM 冻结、重建 Activity 与同代引擎交付必须在已授权真机验证；编译不能代替设备验收。

[PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md

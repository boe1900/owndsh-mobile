# platforms/android/
> L2 | 父级: ../CLAUDE.md

成员清单
AndroidManifest.xml: Android 9+、API35 debug 应用与私有 engine；固定 com.owndsh.mobile://oauth/callback 与普通 owndsh://open 入口、dataSync 资格、系统权限和浏览器查询。
res/: 黑底白鲸启动图标与网页登录通知前景，自适应与 Android 13 单色配置共用安全边距，五种密度位图保留旧版回退。
runtime/: Android 的文件原语、目录同步边界、Sharp WASM、官方环境配置及回归测试。
src/com/owndsh/mobile/MainActivity.java: 持有 NSH、WebView、绑定和恢复任务，核验发起文档选择的页面与企业回调的绑定。
src/com/owndsh/mobile/AttachmentPicker.java: 只交付系统文档选择器授权的 URI，导航、引擎失效或销毁时取消。
src/com/owndsh/mobile/EngineService.java: 管理 Node 和浏览器窗口，并按同代、state、期限和租约应答私有授权。
src/com/owndsh/mobile/AuthorizationCallback.java: 纯 Java 固定 URI/参数解析与 Activity 单次内存交付槽；不拥有 PKCE、令牌或登录事务。
src/com/owndsh/mobile/BrowserWindowLease.java: 纯pending/已打开状态，其他浏览器请求失败或原请求文件清理不能释放成功窗口，取消后的迟到交接不复活租约。
src/com/owndsh/mobile/RecoveryPolicy.java: 无 Android 的有界恢复退避，短暂 ready 不清债，主页面持续健康60秒才复位。
RecoveryPolicyTest.java: 本地 JVM 行为回归，覆盖持续崩溃限速、健康窗口、中断加载与恢复负债。
BrowserWindowLeaseTest.java: 本地JVM回归多请求失败、成功窗口延续、取消及迟到结果；OS后台联网资格由设备验收。
AuthorizationCallbackTest.java: 本地 JVM 验证固定 URI、编码后重复键、大小/字符边界与单槽交付；Binder、代次与系统唤醒须设备验收。
src/com/owndsh/mobile/NodeBridge.java: 加载锁定 libnode 与自有 JNI，暴露单次阻塞入口。
cpp/node_bridge.cpp: 在专用线程调用 node::Start，保持 argv 生命周期并接入 Android 日志。静态原子禁止重复启动。
cpp/file_publish.c: Node-API 包装 renameat2(RENAME_NOREPLACE)，保留上游原子且不覆盖目标的文件发布语义。

Custom Tabs 不建立浏览器服务 session 或保活绑定。Service 交接前取得有界 started/dataSync 资格，允许 UI 进程被回收后继续绑定同代引擎；这些资格不保证 OPPO 后台执行。企业登录由固定 scheme 先唤醒 Activity，再交付授权码；Node 先原子发布五分钟以内的请求，Service 接收回调时先扫描请求，避免极快回调丢失。同代/live/state 和单次应答共同拒绝无活动、过期、取消与重放结果。原生不持有 verifier/令牌，回调不保留在启动 Intent、实例保存状态、日志或 WebView。返回应用或引擎终结释放 started/dataSync 资格；普通后台无 started 所有权，既有窗口仍为10分钟上限。页面与引擎分别恢复，业务 fetch 与远程断线不触发原生重载。
[PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md

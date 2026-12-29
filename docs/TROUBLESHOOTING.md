# 故障排查

先找到页面或终端中最接近的现象，再按顺序操作。不要为了解决单个问题关闭系统安全功能或结束无法确认归属的进程。

## 中文输入与候选词

先根据现象选择对应处理方法。这两类故障发生在不同层，不能用同一种方式处理。

### 候选词出现，但确认时被打断或发送

这是网页组合事件问题。`v23` 起页面独立跟踪 `compositionstart` / `compositionend`，并兼容 `keyCode 229`：

1. 确认页面左上角显示 `v25` 或更高版本。
2. 已安装 PWA 时，留意“发现内容更新”提示并点击“立即刷新”。
3. 仍显示旧资源时访问 `/?refresh=34-r2`，再强制刷新。
4. 在消息框完成候选词选择；普通 `Enter` 应换行，不会发送。
5. 只有 `⌘ + Enter`（macOS）或 `Ctrl + Enter`（Windows/Linux）才发送。

如果普通浏览器窗口中也会复现，暂时关闭会改写输入框的扩展后再试。

### Edge PWA 输入拼音但没有候选窗

如果按键和拼音已经进入输入框，但系统候选窗完全不出现，这通常不是网页、Service Worker 或缓存中的 JavaScript 故障。

macOS 上由 Edge/Chrome 安装的 PWA 会通过单独生成的原生 App Shim 运行。候选窗由 macOS 输入法和当前原生文本输入上下文绘制，网页只能接收组合事件，不能命令系统显示候选窗。第三方输入法、浏览器更新或 PWA 进程生命周期可能使 App Shim 的输入上下文失效；此时普通 Edge 标签页可以正常输入，只有已安装的 PWA 没有候选窗。

### 避开 Edge App Shim 的方案

已确认重装 Edge PWA 后候选窗可以恢复，但 Edge 更新并重启后会再次失效。这说明重装只刷新了 App Shim 的原生文本输入上下文，并没有消除 Edge 更新对它的影响。

需要长期稳定使用 WeType 等第三方输入法时：

1. 在 Edge PWA 设置中找到“macOS 中文输入法稳定方案”，点击“复制地址”。
2. 打开 Safari，粘贴地址并访问。
3. 选择 Safari 的“文件 → 添加到程序坞”。
4. 以后从新生成的 AI Shakedown Console 图标启动。

Safari Web App 仍是独立窗口、支持当前项目的 manifest 与 Service Worker，但它不依赖 Edge App Shim，因此 Edge 更新不会再次破坏它的文本输入上下文。它适合使用云端 API；如果需要本机 Codex、Gemini CLI 等桥接，请保留一个 Edge/Chrome 普通标签页，因为 Safari/WebKit 会阻止线上 HTTPS 页面访问 `http://127.0.0.1`。

Safari Web App 与 Safari、Edge 使用独立的网站数据，首次打开时需要重新填写云端连接配置或导入完整聊天备份；不要通过公开聊天或截图传递 API Key。

### 临时恢复 Edge PWA

如果暂时不能迁移，按以下顺序恢复：

1. 完全退出 AI Shakedown Console PWA，并完全退出 Edge，再重新打开验证。
2. 在 macOS 输入法菜单临时切换到系统自带“简体拼音”。如果系统拼音正常而第三方输入法异常，优先更新或重启第三方输入法。
3. 打开 `edge://apps`，卸载 AI Shakedown Console。**不要选择清除浏览数据/站点数据的选项**。
4. 完全退出并重新启动 Edge，再从线上站点安装 PWA。
5. 如果仍未恢复，更新 Edge 和输入法；临时使用普通浏览器标签页。

不清除浏览数据时，当前站点的配置和对话通常会保留；清除站点数据会删除浏览器内保存的内容。不要手工删除 Edge 用户目录或 `Web Applications` 目录作为第一步。

#### 为什么重新安装会恢复

重新安装不只是刷新网页缓存。它会重新生成 PWA 的原生 App Shim、应用身份和特设签名（ad hoc code signing），重新登记到 macOS，并建立新的浏览器进程与文本输入上下文。已确认的案例中，重新安装后候选窗恢复，而网页资源和 Service Worker 前后完全一致；重建后的 App Shim 仍与 Edge 主程序存在补丁版本差异，因此版本数字不同也不是这次故障的原因。Edge 下一次更新重启后问题再次出现，进一步证明这属于 App Shim 生命周期问题。

维护者判断原则：只有问题也能在普通浏览器标签页复现，或页面已经收到 `compositionstart` / `compositionend` 却处理错误时，才应修改前端输入逻辑并发布新版本。

技术背景可参考 [Chromium App Shim 说明](https://chromium.googlesource.com/chromium/src/+/lkgr/chrome/app_shim/README.md)、[Chromium macOS Web App 集成目录](https://chromium.googlesource.com/chromium/src/+/HEAD/chrome/browser/web_applications/os_integration/mac/) 和 [Microsoft Edge 的 macOS PWA 特设签名策略](https://learn.microsoft.com/zh-cn/deployedge/microsoft-edge-policies/adhoccodesigningforpwasenabled)。

## 本机桥接与启动器

### macOS 提示没有正确的访问权限

不要双击 `.command`，打开终端执行：

```bash
bash "$HOME/Downloads/ai-shakedown-codex-macos.command"
```

如果文件名含 `(1)` 或空格，在终端输入 `bash `，把文件拖入终端，再按回车。

### macOS 阻止访问下载文件夹

打开“系统设置 → 隐私与安全性 → 文件与文件夹 → 终端”，允许访问“下载”。不需要开启完整磁盘访问。

### Windows 改过下载目录后找不到脚本

当前版本下载的是 `ai-shakedown-<工具>-windows.cmd`。请直接从 Edge/Chrome 下载列表打开，或在资源管理器中双击；启动器用 `%~f0` 获取自身实际路径，不依赖 `Downloads`，也不要求文件名保持不变。

如果页面仍显示 `$HOME\Downloads\...ps1`，说明浏览器或 PWA 仍在使用旧资源。确认页面版本，刷新内容更新后重新下载，不要继续运行旧 `.ps1`。

### Windows 双击后 PowerShell 无法运行

新版 `.cmd` 会显式调用系统自带的 `powershell.exe -NoProfile -ExecutionPolicy Bypass`，把末尾的明文载荷写成带 UTF-8 BOM 的唯一临时 `.ps1`，执行完自动清理。失败时窗口不会立即消失：

1. 记录最上方 PowerShell 错误和错误码；
2. 检查是否缺少 Node.js 18+、CLI 或登录；
3. 检查状态目录中的 `<tool>.error.log`；
4. 单位电脑若被 AppLocker、WDAC 或安全软件拦截，不要降低系统安全策略，把启动器和错误交给管理员审核。

### 启动失败：没有找到 Node.js

启动器要求 Node.js 18+，并会依次检查：

- 当前 `PATH` 中的 `node`；
- Codex 桌面版常见的内置运行时目录；
- 常见系统安装位置。

处理方式：

1. 如果已安装 Codex 桌面版，先更新到当前版本后重新运行脚本。
2. 在终端运行 `node --version`；如果命令不存在，安装 Node.js 18 或更高版本。
3. 安装后关闭并重新打开终端，再运行下载脚本。

### 找不到 CLI 或尚未登录

在同一个终端运行对应命令：`codex`、`agy`、`gemini`、`claude` 或 `opencode`。

- 命令不存在：先按对应工具官方文档安装。
- 命令存在但要求登录：完成登录后退出，再重新运行下载脚本。
- GUI 能用但终端找不到：确认 CLI 安装目录已经加入 `PATH`。

### 端口被占用

正常情况下无需处理。启动器会自动寻找最多 100 个后续空闲端口，不会结束无关程序。

如果仍失败：

1. 在网页点击“停止后台连接”；
2. 关闭不需要的本地开发服务；
3. 重新下载并运行脚本；
4. 检查状态目录中的日志。

### 连接成功后还要一直开着终端吗

不需要。macOS/Linux 显示后台启动成功后即可关闭终端；Windows `.cmd` 成功后会自动关闭窗口。需要停止时使用网页中的“停止后台连接”。

### 下载新版后仍连接旧代码

1. 在网页点击“停止后台连接”。
2. 删除下载目录中重复的旧启动脚本，重新下载固定文件名。
3. 运行新脚本，它会重新下载当前版本桥接。
4. 保持原页面或 PWA 打开；它会自动发现桥接和实际端口，无需等待新窗口。

### 运行脚本后弹出重复网页窗口

`v25` 起，页面会在限定的 100 个候选端口内自动发现带正确令牌的桥接。桥接会等待现有页面连接，不再重复开窗；只有原页面已经关闭时，才会尝试唤起已安装应用，找不到应用时才打开默认浏览器。

如果新脚本仍重复开窗，说明运行的可能是旧下载文件：停止后台连接，删除重复脚本，再从显示 `v25` 或更高版本的页面重新下载。

### `unknown variant readOnly`

这是旧桥接使用了无效沙盒值。有效值为 `read-only`、`workspace-write` 和 `danger-full-access`。当前版本固定使用 `read-only`。

停止旧桥接并重新下载、运行当前启动脚本即可。

### 页面无法访问 `127.0.0.1`

#### Safari 或 Safari Web App

当前 Safari/WebKit 会阻止线上 HTTPS 页面用 `fetch` 访问 `http://127.0.0.1`。即使启动脚本已经成功运行、macOS 本地网络权限已允许，网页仍会显示连接失败；这不是令牌、端口或 CLI 登录故障。

- 本机 CLI：复制站点网址，在 Edge 或 Chrome 的普通标签页中打开并重新下载、运行脚本。
- 中文输入法优先：Safari Web App 可继续使用云端 API；本机 CLI 暂时放在普通 Chromium 标签页。
- 不要安装自签名根证书、关闭浏览器安全策略或把本机桥接暴露到局域网。后续桌面应用会作为同时解决输入法和本机桥接的方案。

Safari Web App 本身也与 Safari 标签页隔离浏览历史、Cookie 和网站数据。可参考 [Apple 的 Safari Web App 说明](https://support.apple.com/104996) 与仍处于开放状态的 [WebKit loopback mixed-content issue](https://bugs.webkit.org/show_bug.cgi?id=171934)。

#### Edge / Chrome

部分 Chromium 版本会询问本地网络访问权限，请允许当前站点访问本机服务。还应确认：

- 当前页面与下载启动器时的站点 Origin 相同；
- 当前标签页仍保留下载脚本时写入的临时配对信息；
- 防火墙或安全软件没有阻止 Node 监听回环地址；
- 桥接日志中没有立即退出的错误。

## API 连接

### “检查连接”失败但聊天可能可用

查看“检查连接”下方的文字、附件和模型列表分项。文字和图片各发一次简短请求，可能产生费用。列表接口返回 404、405 或 501 时单独提示，文字和附件验证结果保留。没有列表接口的配置可留空该路径。

如显示“文字可用 · 附件未确认”，仍可发送文字，已配置的模型列表会继续检查。HTTP 500 无法证明模型不支持图片。可在请求检查器查看图片请求的响应，向服务商提供请求 ID，避免分享密钥。认证、配额、网络或网关错误会让整个检查失败。只有上游以 400/415/422 明确表示不接受图片时，页面才会显示“文字可用 · 不支持附件”并保留纯文本聊天。

### 没有附件按钮

附件按钮只对最近一次真实图片检查成功的配置显示。依次确认：

1. 当前状态是否为“文字可用 · 支持附件”；
2. 修改过协议、Base URL、请求路径或模型后是否重新点击了“检查连接”；
3. 模型本身是否支持视觉输入，而不是仅模型系列名称相似；
4. 本机 Codex、Antigravity、Gemini CLI、Claude Code 和 OpenCode 桥接当前不接收附件，因此不会显示按钮。

### 选了文件但没有加入消息

- 每条消息最多 6 个附件，合计不超过 12 MiB；图片 5 MiB、文本 1 MiB、PDF 10 MiB。
- 不支持的二进制文件会被拒绝。
- 扫描版 PDF 没有文字层，当前不做 OCR；请先转换为可选择文字的 PDF 或纯文本。
- 浏览器禁用 IndexedDB、站点存储空间不足或隐私策略阻止存储时，附件无法持久保存。

### 附件刷新后丢失或提示数据已丢失

附件内容位于当前 Origin 的 IndexedDB。切换域名/端口、清除站点数据、无痕会话结束或浏览器自动回收站点存储，都会让旧消息的附件引用失效。重新选择文件即可；不要依赖浏览器站点存储作为原文件备份。

### CORS 错误

可选方案：

1. 让上游允许当前页面 Origin；
2. 在 Cloudflare Pages 部署中开启同域代理，并把上游 Origin 加入 `ALLOWED_UPSTREAMS`；
3. 使用你控制的 OpenAI-compatible 网关。

不要通过禁用浏览器安全策略或发布无白名单开放代理来绕过 CORS。

### HTTPS 页面无法连接 HTTP 地址

浏览器会阻止 HTTPS 页面的混合内容。Chromium 允许项目以受令牌和 Origin 保护的方式访问回环地址，但 Safari 当前仍会阻止这条链路。Ollama、LM Studio 等任意本机 HTTP 服务适合在本地 HTTP 页面测试，或通过受控 HTTPS 网关接入；不要关闭浏览器安全策略。

### Worker 返回“尚未配置 ALLOWED_UPSTREAMS”

在 Cloudflare Pages 项目的“设置 → 变量和密钥”添加普通文本变量 `ALLOWED_UPSTREAMS`，值为允许的 Origin，多个值用英文逗号分隔。保存后创建新的部署。

### Worker 拒绝上游

白名单比较完整 Origin，包括协议、主机和非默认端口。例如：

```text
https://api.example.com,https://gateway.example.com:8443
```

不要填写路径。确认 Base URL 的 Origin 与白名单完全一致。

### API Key 正确但仍 401/403

检查：

- 认证方式是 Bearer、`x-api-key`、查询参数还是自定义头；
- Base URL 和路径是否重复包含 `/v1`；
- Key 是否有模型或项目权限；
- 自定义请求头 JSON 是否覆盖了认证头；
- 同域代理请求检查器中显示的上游是否正确。

### `Unsupported parameter: top_p` 或 `temperature`

在“生成参数”中关闭对应字段。关闭后按钮显示“关闭”，输入框会禁用，请求检查器中不应再出现 `top_p`、`temperature`、`top_k` 或 `max_tokens`。把值改成 `0` 仍然是在发送该字段，不能替代关闭。

经 New API 把 Chat Completions 转为 Responses 时，部分推理模型只接受 Responses 参数；优先关闭 Temperature、Top P 和 Top K，Max Tokens 是否关闭按上游兼容性决定。

如果停发参数后出现 `bad_response_body` 或 `invalid character ... looking for beginning of value`，这是 New API 在解析上游 Responses 流时失败，不是参数开关或 API Key 错误。先关闭“流式响应”复测；非流式成功则应升级或修复 New API 的流式 Chat→Responses 转换。

## PWA 与缓存

### iPhone 输入框自动放大或底部小横条遮挡

旧样式的聊天输入框为 14px，System 编辑器为 12px；iOS 可能在聚焦时自动放大这类小字号控件。这与 PWA 是否安装成功无关。`v31` 把窄屏及触摸设备输入控件改为至少 16px，保留手动缩放，不使用禁止缩放或拦截手势来掩盖问题。

同一修订启用 `viewport-fit=cover`，按 `safe-area-inset-*` 为底部 Home 指示条、顶部状态栏和横屏刘海预留空间。聊天区的安全区在输入区内部消化，侧栏与弹窗单独处理，不应出现双重留白。设备不报告安全区时回退为 0；键盘高度不由安全区值推算。

1. v34-r2 部署包为 `AI-Shakedown-Console-cf-pages-worker-v34-r2.zip`。样式 URL 为 `style.css?v=34-r2`，shell/runtime 缓存为 `v34-r2`。部署后请在操作完成时刷新。
2. 从主屏幕重新打开，第一次点击聊天框，再测试 System、搜索和设置输入框；观察是否仍自动放大。
3. 关闭键盘后检查输入框、发送按钮和弹窗底部按钮是否避开小横条，并横屏复测。再单独检查键盘弹出、切换输入框和收起后的布局恢复。
4. 仍异常时记录 iOS 版本、机型、横竖屏、是否显示键盘和截图，并比较同网址的 Safari 标签页。桌面尺寸模拟不能确认 iOS 实机的缩放与键盘行为。

不要先删除主屏幕应用或清除站点数据，这可能丢失本地聊天和凭据。技术背景见 [WebKit 安全区说明](https://webkit.org/blog/7929/designing-websites-for-iphone-x/)。

### 手机点击“下载 APK”却打开乱码页面

APK 本质是 ZIP 二进制。若服务器没有返回 Android MIME 和附件下载头，部分移动浏览器会把它当页面显示为乱码。部署 v31-r1 后确认线上 APK 响应包含 `Content-Type: application/vnd.android.package-archive` 和 `Content-Disposition: attachment`；不要把乱码内容复制或另存为文本。

### 部署后仍显示旧版本

1. 确认部署包内 `index.html`、`script.js` 和 Service Worker 都是同一版本。
2. 打开 `/?refresh=34-r2` 绕过旧入口缓存。
3. 已安装 PWA 时等待更新提示并点击“立即刷新”。
4. 仍无更新时，在浏览器站点设置中清除该站点缓存后重新打开。

清除站点数据也会删除浏览器内保存的配置和对话；操作前自行确认是否需要保留。

### 没有“安装为桌面应用”按钮

- 必须通过 HTTPS 或 localhost 访问。
- 浏览器需要支持 `beforeinstallprompt`；Safari 使用系统菜单，不一定显示页面按钮。
- 已安装、无安装资格或浏览器策略禁用时，页面不会显示按钮。

### 离线打开后无法调用模型

这是预期行为。离线缓存只保证应用外壳和已缓存静态内容可用；远程 API 仍需网络，本机 AI 仍需桥接运行。

## 对话、配置与导入

### 刷新后数据不见了

确认没有使用无痕窗口、浏览器没有禁止站点存储、站点 Origin 没有变化，并且没有点击“清除全部本地数据”。`http://localhost:4173` 与线上 HTTPS 地址属于不同存储空间。

### 导入文件被跳过

可能原因：

- 文件超过 20 MiB；
- 总文件超过 60 MiB 或 200 个；
- 文件不是支持的 JSON/JSONL 结构；
- 文件名看起来像凭据、密钥或敏感配置；
- 记录中没有可识别的用户/助手消息。

### 完整备份无法导入

设置中的“导入备份”只接受由“导出全部”生成的完整备份 JSON。常见情况：

- 文件超过 512 MiB；
- 文件被编辑、截断，或 `format` / `formatVersion` 不受支持；
- 浏览器禁用 IndexedDB，无法恢复附件；
- 目标站点空间不足，无法保存新增对话或附件；
- 页面提示“这份备份已经导入过”：这是重复保护，现有记录不会再复制一份。

完整备份的图片和文本附件都在 JSON 内；普通的“导出当前对话”JSON 只含附件引用，不能用于完整跨设备恢复。导入失败不会覆盖目标电脑已有对话，本次已写入的附件也会回滚清理。

### Token 或费用一直为 0

只有上游返回 usage 时才累计 Token。费用还需要在设置中手动填写当前模型的输入/输出单价。

## 仍未解决

复制设置中的请求检查信息并先删除业务敏感内容，再提交 GitHub Issue。不要公开 API Key、Bearer Token、本机路径中的个人信息或完整机密对话。

[返回文档中心](./README.md) · [安全策略](../SECURITY.md) · [返回项目首页](../README.md)

## APK 点击“立即刷新”后出现 net::ERR_FAILED

该错误是通用导航失败，不能只凭名称认定网络、证书或 Service Worker 中某一层损坏。v33-r2 修复了可复现的缓存读取拒绝、资源缓存写入失败丢弃响应、强制刷新错误时忽略完好外壳等路径，并在更新前核对草稿保存。

使用新 APK 顶部“站点与备份 → 重新加载当前站点”明确重试。旧 APK 的内置地址仍是 Pages，网页更新不能更换它，需覆盖安装同签名 v33-r2。新 APK 默认使用自定义域名；旧数据在“查看旧地址数据”中保留，可保存完整备份后回正式域名追加导入。不要为解决这个错误卸载固定签名线 APK、清除 WebView 数据或忽略证书验证。

若提示“另一窗口已更新会话，已阻止覆盖”，先复制当前未保存草稿，再重新打开页面以加载最新会话；不要反复点击刷新试图覆盖另一窗口数据。

# tests/

用 [Playwright](https://playwright.dev/) 驱动真实浏览器（Edge / Chrome 的 headless 模式）对 chat鸡䴙䴘 做端到端验证。

测试只依赖 `playwright-core`（不下载浏览器），使用本机已安装的 Microsoft Edge 或 Google Chrome；被测站点由 `scripts/serve.py` 提供（带 HTTP Range，播放器才能拖动进度条）。

## 运行

```bash
cd tests
npm install
npm test
```

脚本会自己启动 `scripts/serve.py`（默认端口 8137），跑完自动关闭。

可选环境变量：

| 变量 | 作用 |
| --- | --- |
| `TEST_URL` | 不启动本地服务器，直接测试这个地址（例如已部署的 GitHub Pages） |
| `TEST_PORT` | 本地测试服务器端口（默认 `8137`） |
| `BROWSER_CHANNEL` | `msedge`（默认）或 `chrome`；也可以用 `BROWSER_PATH` 指定浏览器可执行文件 |
| `TEST_SHOTS` | 截图输出目录；不设置则不截图 |
| `PYTHON` | 启动本地服务器的 Python 命令（默认 `python`） |

示例：

```bash
TEST_URL="https://<user>.github.io/chat-ji-piti/" BROWSER_CHANNEL=chrome npm test
```

## 覆盖内容

- **桌面端（1440×900）**：输入框回车发送 → “思考”占位 → 鸟鸣卡片自动播放；进度推进；暂停/继续；`End` 键跳转 → 结束态 → 重播；“换一只鸟”换段并自动播放；复制翻译与署名；连发两条不立即重复；刷新后从 `?c=` 恢复会话且卡片回到 idle；新对话；“删除 + 撤销”；鸟鸣图鉴的试听、暂停、搜索、空结果、关闭后停止并还原焦点；“关于”对话框与计数、非 GitHub Pages 环境下隐藏仓库链接；无横向溢出。
- **移动端（390×844 / 320×568，触屏）**：侧栏默认在画布外且 `inert`；菜单打开后焦点进入关闭按钮、主区域 `inert`；从侧栏打开图鉴；点击建议发送并自动播放；卡片不超出视口。
- **异常与降级**：`HTMLMediaElement.play()` 抛 `NotAllowedError` → 出现 blocked 提示，点击播放键恢复；“思考”期间刷新 → 用户消息标记为过期提示，不残留 thinking 节点；`prefers-reduced-motion: reduce` 关闭装饰动画；`file://` 直接打开通过 `dataset/manifest.js` 正常工作（自托管字体在 `file://` 下会因浏览器 CORS 限制回退为系统字体，这是预期行为）；`404.html` 正常渲染且首页链接正确。
- 全程监听 `console.error`、`pageerror` 与失败请求，任何一条都会让测试失败。

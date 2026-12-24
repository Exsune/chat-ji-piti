# chat鸡䴙䴘

> 一个一本正经的恶搞 AI 聊天页：无论你问什么，它只回你一段真实鸟叫。

**chat鸡䴙䴘**（读作 “chat 鸡䴙䴘”，谐音 GPT）把界面做成严肃 AI 助手的样子——深色侧栏、模型徽标、正在思考的占位、逐字排开的“回复”——但它一个字都不会写。每次发送消息，它会从内置的 **25 种鸟、71 段真实鸟鸣** 里随机挑一段放给你听，再配上一句写死在代码里的“鸟语翻译”。纯静态站点，无后端、无大模型、无构建步骤，可以直接托管在 GitHub Pages 项目页（子路径）下。

## 功能

- **像 AI 聊天一样发问**：输入框支持 `Enter` 发送、`Shift+Enter` 换行，自动增高，1600 字后显示字数提示；4 条“试试这样问”示例可一键发送。
- **回复永远是鸟叫**：发送后先显示旋转的“正在清嗓子…”占位（1.15–1.85 秒），随后生成一张鸟鸣卡片：物种中文名、英文名、学名、48 根由片段 ID 决定的波形柱、播放/暂停/重播按钮、进度时间、鸟语翻译，以及录音作者、CC 许可和 iNaturalist 观察记录链接。
- **自带一个共享播放器**：同一时间只播放一段声音；支持暂停/继续、拖动或键盘方向键在波形上寻址（`Home` / `End` 跳到首尾）。浏览器拦截自动播放时不会静默失败，而是提示“点一下播放键”，并附带键盘焦点样式。
- **换一只鸟 / 复制**：每张卡片都能换一段不重复的鸟鸣并自动播放；一键复制“物种 + 鸟语翻译 + 录音署名 + 观察链接”。连发多条时不会紧接着重复上一段。
- **本地对话记录**：历史记录存在 `localStorage`（键名 `ji-piti.conversations.v1`），删除用带“撤销”的 Toast 代替确认弹窗；刷新页面时通过 `?c=<对话 ID>` 恢复到当前对话，卡片回到待播放状态；思考途中刷新会标记为“上次这只鸟没来得及开口”。
- **鸟鸣图鉴**：列出 25 种鸟的简介、分类链接和片段数量，可按中文名、英文名或学名筛选，逐种试听；关闭时自动停止试听并把焦点还给入口按钮。
- **关于对话框**：说明玩法、数据来源与许可；只有在 `*.github.io` 上才自动显示“在 GitHub 查看源码”链接。
- **移动端适配**：≤ 960 px 时侧栏变成抽屉，带遮罩、`inert`、焦点转移、`Esc` 关闭；390 px 与 320 px 宽度下无横向溢出。
- **可访问性与降级**：跳转链接、语义化标题层级、`:focus-visible` 焦点环、`aria-live` 播报、`inert` 背景、`prefers-reduced-motion` 关闭装饰动画；`file://` 直接打开也能通过 `dataset/manifest.js` 播放。

## 本地预览

站点是纯静态文件，但**建议用自带的本地服务器**（支持 HTTP Range，播放器才能拖动进度条）：

```bash
python scripts/serve.py            # http://127.0.0.1:8000/
python scripts/serve.py --port 8123
```

- 只需要 Python 3.9+ 标准库，无需安装任何依赖。
- 用手机在同一 Wi-Fi 下测试：`python scripts/serve.py --bind 0.0.0.0 --port 8000`。
- 也可以用 `python -m http.server`、`npx serve` 等任意静态服务器；不过 Python 自带的 `http.server` 不支持 Range，播放/暂停正常，但拖动波形或方向键寻址可能变成从头播放。
- 直接双击 `index.html`（`file://`）也能用：脚本与音频都会加载，只是浏览器会因 CORS 拒绝本地字体，自动回退到系统字体。

## 发布到 GitHub Pages

仓库不需要任何 workflow 或构建产物，上传的文件就是网站本身。

```bash
git init -b main
git add .
git commit -m "Initial commit: chat鸡䴙䴘 static site"
git remote add origin https://github.com/<你的用户名>/<仓库名>.git
git push -u origin main
```

然后到仓库 **Settings → Pages**：

1. **Source** 选 `Deploy from a branch`；
2. **Branch** 选 `main`，目录选 `/ (root)`，保存；
3. 等一两分钟，访问 `https://<你的用户名>.github.io/<仓库名>/`。

已包含的站点文件：`.nojekyll`（让 Pages 原样发布，不用 Jekyll 处理）、`404.html`（找不到页面时回到站点首页）、`site.webmanifest`、`assets/`、`dataset/`。所有链接都是相对路径，因此放在 `/<仓库名>/` 子路径下也能正常工作。

- `404.html` 会按“项目页”假设从地址第一段推断站点根路径；如果部署成 `https://<用户名>.github.io/` 用户主页，404 页的“回到首页”链接可能不准确。
- `index.html` / `about-dialog` 中的“查看源码”链接只在 `*.github.io` 域名下自动出现，并指向当前仓库；本地或自定义域名下保持隐藏。
- 修改代码或数据后重新执行 `git add` / `git commit` / `git push` 即可更新，Pages 通常一两分钟生效。

## 目录结构

```text
.
├─ index.html                 # 单页应用：侧栏、聊天区、输入框、图鉴与关于对话框、SVG 图标
├─ 404.html                   # 独立样式的 404 页（内联 CSS/JS/SVG）
├─ site.webmanifest           # Web App Manifest（图标、主题色、名称）
├─ LICENSE                    # 代码为 MIT；音频、字体、skills 除外（见文末）
├─ .nojekyll / .gitignore
├─ assets/
│  ├─ css/style.css           # 全部样式：设计变量、布局、响应式、reduced-motion
│  ├─ js/app.js               # 全部交互逻辑（原生 JS，IIFE，无依赖）
│  ├─ img/grebe-mark.svg      # 品牌小䴙䴘头像
│  ├─ img/favicon.svg         # 站点图标
│  └─ fonts/                  # 自托管 Instrument Sans / Fraunces（OFL 1.1，附许可文本）
├─ dataset/
│  ├─ README.md               # 数据集说明、manifest 结构、重建方法
│  ├─ CREDITS.md              # 逐段录音署名与许可（CC BY / CC BY-SA 要求）
│  ├─ manifest.json           # 物种、片段、翻译、署名、许可
│  ├─ manifest.js             # 同一份 manifest 的 JS 包装（供 file:// 使用）
│  └─ audio/<slug>/<nn>-<soundId>.mp3   # 71 段真实鸟鸣（MP3 · mono · 44.1 kHz · 64 kbps）
├─ scripts/
│  ├─ build_dataset.py        # 从 iNaturalist 抓取、剪辑、响度归一、转码并生成清单
│  └─ serve.py                # 支持 Range 的本地预览服务器
├─ tests/
│  ├─ README.md / package.json
│  ├─ helpers.mjs / smoke.mjs # Playwright 端到端冒烟测试
├─ skills/                    # 构建时参考的三个 Agent Skill（见 skills/README.md）
└─ DESIGN.md                  # 设计方向、决策记录与规范审查
```

## 数据集

- **来源**：全部录音来自 [iNaturalist](https://www.inaturalist.org/) 上观鸟者上传、社区鉴定为“研究级（Research Grade）”的观察记录，仅选用 **CC0 1.0（10 段）/ CC BY 4.0（56 段）/ CC BY-SA 4.0（5 段）** 许可的音频。
- **规模**：25 种鸟、71 段，合计约 6.63 MiB；单段 3.5–16.0 秒，平均 12.2 秒。
- **处理**：由 `scripts/build_dataset.py` 自动挑选鸟叫最密集的一段，经高通滤波、响度归一（`-18 LUFS`）、淡入淡出、单声道 44.1 kHz 64 kbps MP3 转码，并重新解码校验时长。
- 物种名单、每段录音的作者、观察记录、许可与原始链接见 [`dataset/CREDITS.md`](dataset/CREDITS.md)；清单结构与重建方法见 [`dataset/README.md`](dataset/README.md)。

需要 Python 3.10+ 和 `ffmpeg` 才能重建（脚本只用标准库）：

```bash
python scripts/build_dataset.py --ffmpeg /path/to/ffmpeg
```

## 测试

端到端测试使用 `playwright-core` 驱动本机 Edge / Chrome headless，并由脚本自动启动 `scripts/serve.py`：

```bash
cd tests
npm install
npm test
```

脚本覆盖桌面端主流程（发送、思考、播放/暂停/寻址、换一只鸟、复制、刷新恢复、新对话、删除撤销、图鉴、关于）、移动端（390×844 / 320×568 抽屉、图鉴、回复适配）、自动播放被拦截、思考中刷新、`prefers-reduced-motion`、`file://` 与 `404.html`。可用环境变量与覆盖范围见 [`tests/README.md`](tests/README.md)。本次实现的测试记录摘要见 [`DESIGN.md`](DESIGN.md)。

## 已知限制

- 它真的不会回答任何问题；所有“回复”都是从本地数据集随机抽一段声音。“鸟语翻译”是写死的段子，不是鸟鸣的真实含义，也不构成观鸟或科研建议。
- 对话记录只保存在当前浏览器；清除站点数据、更换浏览器或无痕窗口都不会保留历史。
- 页面不上传、也不向任何服务器发送你输入的内容，不调用任何大模型；除本地音频与静态资源外没有网络请求。
- 浏览器要求“先有一次用户操作”才能播放声音：极少数会拦截异步自动播放的浏览器会显示“点一下播放键”的提示，属于正常降级。
- 本地用 `python -m http.server` 时拖动进度条可能不可用（不支持 Range）；改用 `scripts/serve.py` 或部署到 GitHub Pages 即可。

## 许可与署名

- **代码**（`index.html`、`404.html`、`assets/css/`、`assets/js/`、`scripts/`、`tests/` 等）：[MIT](LICENSE)。
- **鸟鸣录音**（`dataset/audio/`）：不适用 MIT，继续遵循各自的 **CC0 / CC BY 4.0 / CC BY-SA 4.0** 许可；原始录音版权属于各自的录音者。使用、转载或再分发时请保留 [`dataset/CREDITS.md`](dataset/CREDITS.md) 或其中的署名信息，并注明片段经过剪辑、响度归一与转码。
- **字体**（`assets/fonts/`）：Instrument Sans 与 Fraunces，**SIL Open Font License 1.1**，许可文本见同目录 `OFL-InstrumentSans.txt`、`OFL-Fraunces.txt`。
- **Agent Skills**（`skills/`）：保留各自上游的许可证（见 `skills/README.md` 与各目录下的 `LICENSE*`）。

如你是某段录音的作者，希望更正署名或将其从本项目移除，请提交 Issue。

## 声明

本项目是开源的恶搞 / 角色扮演页面，与 OpenAI 没有任何关系；“chat鸡䴙䴘”“鸡䴙䴘 4o 鸣叫版”等名称仅为谐音玩笑，不代表任何真实产品或模型。界面视觉为原创手写，未使用图片生成工具，也没有使用 OpenAI 的商标或版权素材。

# skills/

本项目在构建过程中下载并调用了下面三个与网页开发、界面设计和前端测试相关的 Agent Skill。
它们只在开发阶段作为工作指南使用，网站运行时**不依赖**这些文件。

| Skill | 来源 | 固定版本 | 在本项目中的用途 |
| --- | --- | --- | --- |
| `frontend-design` | [anthropics/skills · skills/frontend-design](https://github.com/anthropics/skills/tree/719bc4d770751e89b8937629f83a2f87bcdef070/skills/frontend-design) | `719bc4d` | 制定视觉方向（配色、字体、版式、动效原则），避免模板化的 AI 生成设计；完成两轮设计评审。 |
| `web-design-guidelines` | [vercel-labs/agent-skills · skills/web-design-guidelines](https://github.com/vercel-labs/agent-skills/tree/18e8440f8e9eebe072fe1617bf19af957e942a97/skills/web-design-guidelines) | `18e8440` | 按 Web Interface Guidelines 对 HTML / CSS / JS 做可访问性、焦点状态、表单、动效、触控与文案审查。 |
| `webapp-testing` | [anthropics/skills · skills/webapp-testing](https://github.com/anthropics/skills/tree/719bc4d770751e89b8937629f83a2f87bcdef070/skills/webapp-testing) | `719bc4d` | 用 Playwright 驱动本地静态服务器做端到端验证（发送消息、音频回复、播放器、历史记录、移动端侧栏、对话框）。 |

## 下载方式

三个 Skill 均通过 GitHub 源码压缩包获取，只保留对应 Skill 目录及其许可证文件：

```bash
# anthropics/skills → frontend-design, webapp-testing
curl -L https://codeload.github.com/anthropics/skills/tar.gz/refs/heads/main -o anthropic-skills.tar.gz
tar -xzf anthropic-skills.tar.gz skills-main/skills/frontend-design skills-main/skills/webapp-testing

# vercel-labs/agent-skills → web-design-guidelines
curl -L https://codeload.github.com/vercel-labs/agent-skills/tar.gz/refs/heads/main -o vercel-agent-skills.tar.gz
tar -xzf vercel-agent-skills.tar.gz agent-skills-main/skills/web-design-guidelines
```

## 使用记录

1. **frontend-design**：先产出一份精简设计计划（色彩、字体、版式、设计原则），再对照常见 AI 模板化套路做二次评审，最后才写代码；完成后对照桌面端与移动端截图做视觉自评并修正。完整记录见 [`../DESIGN.md`](../DESIGN.md) 第 1–5 节。
2. **web-design-guidelines**：在页面完成后按 `references/command.md` 逐条检查 `index.html`、`404.html`、`assets/css/style.css`、`assets/js/app.js`，修复发现的问题，并记录有意保留的偏差（详见 `../DESIGN.md` 的「Web Interface Guidelines 审查」一节）。
3. **webapp-testing**：按该 Skill 的「先侦察、再操作」流程，先静态检查页面结构与元素，再用 Playwright 驱动本机 Edge/Chrome headless 验证核心流程与移动端布局；测试脚本位于 [`../tests/`](../tests)，由脚本自动启动支持 Range 的 `scripts/serve.py`，通过 `npm test` 运行。

各 Skill 的许可证见各自目录下的 `LICENSE.txt` / `LICENSE`。`web-design-guidelines` 中的规则文件 `references/command.md` 来自 [vercel-labs/web-interface-guidelines](https://github.com/vercel-labs/web-interface-guidelines)（快照版本见其 SKILL.md）。

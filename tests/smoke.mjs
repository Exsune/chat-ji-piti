#!/usr/bin/env node
// tests/smoke.mjs — end-to-end smoke checks for chat鸡䴙䴘.
// Usage: npm install && npm test  (see tests/README.md for environment variables)
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { BASE, ROOT, ensureServer, launchBrowser, openPage, ready, makeRecorder } from "./helpers.mjs";

const SHOTS = process.env.TEST_SHOTS || "";
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const shot = async (page, name) => {
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name) });
};

const results = [];
let failed = 0;

async function suite(name, fn) {
  const rec = makeRecorder();
  try {
    const note = await fn(rec);
    console.log(`\n${name}`);
    console.log(rec.lines.join("\n"));
    if (note) console.log(`  · ${note}`);
  } catch (err) {
    failed += 1;
    console.log(`\n${name}`);
    console.log(rec.lines.join("\n"));
    console.log(`  ✗ ${err && err.stack ? err.stack.split("\n").slice(0, 6).join("\n    ") : err}`);
  }
  results.push(rec.lines.length);
}

async function assertNoErrors(errors, where) {
  const relevant = errors.filter((line) => !line.includes("favicon"));
  assert.deepEqual(relevant, [], `${where} 出现浏览器错误：\n${relevant.join("\n")}`);
}

async function overflow(page) {
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
}

// ---------------------------------------------------------------------------
// A. Desktop: send → reply → player → history → dialogs
// ---------------------------------------------------------------------------
async function desktop(browser) {
  return async (rec) => {
    const { context, page, errors } = await openPage(browser);
    await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: new URL(BASE).origin });

    await page.goto(BASE, { waitUntil: "networkidle" });
    await ready(page);
    assert.equal(await page.locator("#dataset-status-text").textContent(), "25 种鸟 · 71 段真实鸣叫已就绪");
    assert.equal(await page.locator("#hero-title").textContent(), "有什么可以帮您？");
    assert.equal(await page.locator(".suggestion").count(), 4);
    assert.equal(await page.locator("#history-empty").isVisible(), true);
    rec.ok("首页加载：25 种鸟 / 71 段鸣叫，4 条建议", "hero + empty history");

    // Send with Enter
    await page.locator("#composer-input").fill("你好，鸡䴙䴘");
    await page.locator("#composer-input").press("Enter");
    await page.waitForSelector(".msg-thinking");
    assert.equal(await page.locator(".msg-user .user-bubble").last().textContent(), "你好，鸡䴙䴘");
    assert.equal(await page.locator("#composer-input").inputValue(), "");
    assert.equal(await page.locator("#send-btn").isDisabled(), true);
    await shot(page, "01-thinking.png");
    await page.waitForSelector(".bird-card", { timeout: 6000 });
    await page.waitForSelector('.bird-card[data-state="playing"]', { timeout: 6000 });
    await page.waitForTimeout(500);
    const clip1 = await page.locator(".bird-card").getAttribute("data-clip-id");
    const bird1 = await page.locator(".bird-name").textContent();
    assert.ok(Number(await page.locator(".waveform").getAttribute("aria-valuenow")) > 0, "播放进度应推进");
    assert.match(page.url(), /[?&]c=c-/);
    assert.equal(await page.locator(".history-item").count(), 1);
    rec.ok("回车发送 → 思考占位 → 鸟鸣卡片自动播放", `${bird1} (${clip1})`);

    // Pause / resume
    await page.locator(".play-btn").click();
    await page.waitForSelector('.bird-card[data-state="paused"]');
    const pausedAt = await page.locator(".waveform").getAttribute("aria-valuenow");
    await page.waitForTimeout(350);
    assert.equal(await page.locator(".waveform").getAttribute("aria-valuenow"), pausedAt);
    await page.locator(".play-btn").click();
    await page.waitForSelector('.bird-card[data-state="playing"]');
    rec.ok("暂停冻结进度，继续播放恢复");

    // Keyboard seek to end → ended → replay
    await page.locator(".waveform").focus();
    await page.keyboard.press("End");
    await page.waitForSelector('.bird-card[data-state="ended"]', { timeout: 6000 });
    assert.equal(await page.locator(".waveform").getAttribute("aria-valuenow"), "100");
    assert.match(await page.locator(".play-btn").getAttribute("aria-label"), /^重新播放/);
    await page.locator(".play-btn").click();
    await page.waitForSelector('.bird-card[data-state="playing"]', { timeout: 6000 });
    rec.ok("End 键跳到结尾 → 结束态 → 重播");

    // Regenerate
    await page.locator('.bird-card [data-action="regenerate"]').click();
    await page.waitForFunction(
      (oldId) => {
        const card = document.querySelector(".bird-card");
        return card && card.dataset.clipId !== oldId && card.dataset.state === "playing";
      },
      clip1,
      { timeout: 6000 }
    );
    const clip2 = await page.locator(".bird-card").getAttribute("data-clip-id");
    const bird2 = await page.locator(".bird-name").textContent();
    assert.notEqual(clip2, clip1);
    rec.ok("换一只鸟：换段并自动播放", `${bird1} → ${bird2}`);

    // Copy
    await page.locator('.bird-card [data-action="copy"]').click();
    await page.waitForFunction(() => document.querySelector('.bird-card [data-action="copy"] span')?.textContent === "已复制");
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    assert.ok(copied.includes("鸟语翻译：") && copied.includes("录音：") && copied.includes(bird2), copied);
    rec.ok("复制：剪贴板含鸟语翻译、录音署名与物种");

    // Second message does not repeat previous clip
    await page.locator("#composer-input").fill("再叫一声听听");
    await page.locator("#composer-input").press("Enter");
    await page.waitForSelector(".msg-thinking");
    await page.waitForFunction(() => document.querySelectorAll(".bird-card").length === 2, null, { timeout: 6000 });
    await page.waitForFunction(() => document.querySelectorAll(".bird-card")[1]?.dataset.state === "playing");
    const clip3 = await page.locator(".bird-card").nth(1).getAttribute("data-clip-id");
    assert.notEqual(clip3, clip2, "第二条回复不应与上一段相同");
    const beforeReload = await page.locator(".bird-card").evaluateAll((els) => els.map((el) => el.dataset.clipId));
    rec.ok("连发两条：第二条不重复上一段");
    await shot(page, "02-chat.png");

    // Reload restores the conversation from ?c=, cards come back idle
    await page.reload({ waitUntil: "networkidle" });
    await ready(page);
    await page.waitForFunction(() => document.querySelectorAll(".bird-card").length === 2);
    assert.equal(await page.locator("#hero").isVisible(), false);
    assert.equal(await page.locator(".bird-card").first().getAttribute("data-state"), "idle");
    assert.deepEqual(await page.locator(".bird-card").evaluateAll((els) => els.map((el) => el.dataset.clipId)), beforeReload);
    rec.ok("刷新：?c= 恢复会话与卡片，播放器回到 idle");

    // New chat → hero
    await page.locator("#new-chat-btn").click();
    await page.waitForFunction(() => !document.querySelector("#hero").hidden);
    assert.doesNotMatch(page.url(), /[?&]c=/);
    assert.equal(await page.locator(".bird-card").count(), 0);
    await page.locator("#composer-input").fill("第二个对话：周末去哪儿玩？");
    await page.locator("#composer-input").press("Enter");
    await page.waitForSelector('.bird-card[data-state="playing"]', { timeout: 6000 });
    await page.waitForFunction(() => document.querySelectorAll(".history-item").length === 2);
    rec.ok("新对话：清空当前会话并新建第二条历史");

    // Delete + undo
    const activeItem = page.locator(".history-item.is-active");
    await activeItem.hover();
    await activeItem.locator(".history-delete").click();
    await page.waitForSelector("#toast.is-visible");
    assert.match(await page.locator("#toast-msg").textContent(), /^已删除/);
    assert.equal(await page.locator(".history-item").count(), 1);
    assert.equal(await page.locator("#hero").isVisible(), true);
    assert.equal(await page.locator("#toast-action").textContent(), "撤销");
    await page.locator("#toast-action").click();
    await page.waitForFunction(() => document.querySelectorAll(".history-item").length === 2);
    await page.waitForSelector(".bird-card");
    assert.equal(await page.locator(".history-item.is-active").count(), 1);
    rec.ok("删除当前对话 → 撤销提示 → 恢复并重新激活");

    // Gallery
    await page.locator("#open-gallery").click();
    await page.waitForSelector("#gallery-dialog[open]");
    assert.equal(await page.locator(".gallery-row").count(), 25);
    assert.equal(await page.evaluate(() => document.activeElement?.id), "gallery-search");
    const row1 = page.locator(".gallery-row").first();
    await row1.locator(".gallery-play").click();
    await page.waitForFunction(() => document.querySelector(".gallery-row")?.dataset.state === "playing", null, { timeout: 6000 });
    assert.match(await page.locator("#gallery-player-note").textContent(), /^正在试听：/);
    await shot(page, "03-gallery.png");
    await row1.locator(".gallery-play").click();
    await page.waitForFunction(() => document.querySelector(".gallery-row")?.dataset.state === "paused");
    assert.match(await page.locator("#gallery-player-note").textContent(), /^已暂停：/);
    const pauseIcons = await row1.evaluate((row) => ({
      play: getComputedStyle(row.querySelector(".icon-play")).display,
      pause: getComputedStyle(row.querySelector(".icon-pause")).display,
    }));
    assert.notEqual(pauseIcons.play, "none");
    assert.equal(pauseIcons.pause, "none");
    await row1.locator(".gallery-play").click();
    await page.waitForFunction(() => document.querySelector(".gallery-row")?.dataset.state === "playing");
    rec.ok("图鉴：试听 / 暂停 / 继续，状态提示与图标同步");

    await page.locator("#gallery-search").fill("鸫");
    assert.equal(await page.locator(".gallery-row:visible").count(), 1);
    assert.equal(await page.locator("#gallery-result").textContent(), "找到 1 种");
    await page.locator("#gallery-search").fill("zzzz");
    assert.equal(await page.locator(".gallery-row:visible").count(), 0);
    assert.equal(await page.locator("#gallery-empty").isVisible(), true);
    await page.locator("#gallery-search").fill("");
    assert.equal(await page.locator(".gallery-row:visible").count(), 25);
    rec.ok("图鉴搜索：按中文名筛选、空结果提示、清空还原");

    await page.locator("#gallery-dialog .sheet-close").click();
    await page.waitForFunction(() => !document.querySelector("#gallery-dialog").open);
    assert.equal(await page.locator(".gallery-row.is-previewing").count(), 0);
    assert.equal(await page.evaluate(() => document.activeElement?.id), "open-gallery");
    rec.ok("关闭图鉴：停止试听并把焦点还给入口按钮");

    // About
    await page.locator("#open-about").click();
    await page.waitForSelector("#about-dialog[open]");
    assert.equal(await page.locator("#about-species-count").textContent(), "25");
    assert.equal(await page.locator("#about-clip-count").textContent(), "71");
    assert.equal(await page.locator("#about-repo-link").isHidden(), true);
    await shot(page, "04-about.png");
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.querySelector("#about-dialog").open);
    rec.ok("关于：计数正确、非 GitHub Pages 隐藏仓库链接、Esc 关闭");

    assert.equal(await overflow(page), 0);
    rec.ok("桌面端无横向溢出");
    await assertNoErrors(errors, "桌面端");
    await context.close();
    return "1440×900 · Edge/Chrome headless";
  };
}

// ---------------------------------------------------------------------------
// B. Mobile: off-canvas sidebar, gallery over sidebar, reply, 320px fit
// ---------------------------------------------------------------------------
async function mobile(browser) {
  return async (rec) => {
    const { context, page, errors } = await openPage(browser, {
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 2,
    });
    await page.goto(BASE, { waitUntil: "networkidle" });
    await ready(page);
    await page.waitForTimeout(600);
    await shot(page, "05-mobile-home.png");
    assert.equal(await overflow(page), 0);
    assert.equal(await page.evaluate(() => document.getElementById("sidebar").inert), true);
    assert.equal(await page.locator("#sidebar").evaluate((el) => el.getBoundingClientRect().right <= 0), true);
    rec.ok("390px 首页无溢出；侧栏默认在画布外且 inert");

    await page.locator("#menu-btn").tap();
    await page.waitForSelector("#sidebar.is-open");
    await page.waitForTimeout(380);
    assert.equal(await page.evaluate(() => document.activeElement?.id), "sidebar-close");
    assert.equal(await page.evaluate(() => document.getElementById("main").inert), true);
    assert.equal(await page.locator("#menu-btn").getAttribute("aria-expanded"), "true");
    await shot(page, "06-mobile-sidebar.png");
    rec.ok("打开侧栏：焦点进入关闭按钮，主区域 inert");

    await page.locator("#open-gallery").tap();
    await page.waitForSelector("#gallery-dialog[open]");
    await page.waitForTimeout(450);
    assert.equal(await page.locator(".gallery-row").count(), 25);
    assert.equal(await page.locator("#sidebar.is-open").count(), 0);
    assert.equal(await page.evaluate(() => document.getElementById("main").inert), false);
    await shot(page, "07-mobile-gallery.png");
    await page.locator(".gallery-row").first().locator(".gallery-play").tap();
    await page.waitForFunction(() => document.querySelector(".gallery-row")?.dataset.state === "playing", null, { timeout: 6000 });
    await page.locator("#gallery-dialog .sheet-close").tap();
    await page.waitForFunction(() => !document.querySelector("#gallery-dialog").open);
    assert.equal(await page.evaluate(() => document.activeElement?.id), "menu-btn");
    assert.equal(await page.locator(".gallery-row.is-previewing").count(), 0);
    rec.ok("从侧栏打开图鉴：侧栏收起、可试听、关闭后焦点回到菜单键");

    await page.locator(".suggestion").last().tap();
    await page.waitForSelector(".bird-card", { timeout: 6000 });
    await page.waitForSelector('.bird-card[data-state="playing"]', { timeout: 6000 });
    await page.waitForTimeout(500);
    await shot(page, "08-mobile-reply.png");
    assert.equal(await overflow(page), 0);
    const box = await page.locator(".bird-card").boundingBox();
    assert.ok(box.x >= 0 && box.x + box.width <= 390, JSON.stringify(box));
    rec.ok("点击建议 → 卡片自动播放，卡片不超出视口");

    await page.setViewportSize({ width: 320, height: 568 });
    await page.waitForTimeout(300);
    await shot(page, "09-mobile-reply-320.png");
    assert.equal(await overflow(page), 0);
    const boxSmall = await page.locator(".bird-card").boundingBox();
    assert.ok(boxSmall.x >= 0 && boxSmall.x + boxSmall.width <= 320, JSON.stringify(boxSmall));
    rec.ok("320px 窄屏无溢出，卡片适配");

    await assertNoErrors(errors, "移动端");
    await context.close();
  };
}

// ---------------------------------------------------------------------------
// C. Resilience: blocked autoplay, reload mid-thinking, reduced motion, file://
// ---------------------------------------------------------------------------
async function resilience(browser) {
  return async (rec) => {
    // 1. Autoplay rejected → blocked hint → click plays
    {
      const { context, page, errors } = await openPage(browser);
      await page.addInitScript(() => {
        const orig = HTMLMediaElement.prototype.play;
        let rejectNextMp3 = true;
        HTMLMediaElement.prototype.play = function () {
          const src = this.src || "";
          if (rejectNextMp3 && /\.mp3(\?|$)/.test(src)) {
            rejectNextMp3 = false;
            return Promise.reject(new DOMException("blocked by test", "NotAllowedError"));
          }
          return orig.apply(this, arguments);
        };
      });
      await page.goto(BASE, { waitUntil: "networkidle" });
      await ready(page);
      await page.locator(".suggestion").first().click();
      await page.waitForSelector('.bird-card[data-state="blocked"]', { timeout: 6000 });
      assert.equal(await page.locator(".player-note").isVisible(), true);
      assert.match(await page.locator(".player-note").textContent(), /浏览器拦住了自动播放/);
      assert.match(await page.locator(".play-btn").getAttribute("aria-label"), /^点击播放/);
      await shot(page, "10-blocked.png");
      await page.locator(".play-btn").click();
      await page.waitForSelector('.bird-card[data-state="playing"]', { timeout: 6000 });
      assert.equal(await page.locator(".player-note").isHidden(), true);
      rec.ok("自动播放被拦 → blocked 提示 → 点播放键恢复");
      await assertNoErrors(errors, "blocked 场景");
      await context.close();
    }

    // 2. Reload while "thinking" → stale note, no stuck thinking UI
    {
      const { context, page, errors } = await openPage(browser);
      await page.goto(BASE, { waitUntil: "networkidle" });
      await ready(page);
      await page.locator("#composer-input").fill("刷新打断测试");
      await page.locator("#composer-input").press("Enter");
      await page.waitForSelector(".msg-thinking");
      await page.reload({ waitUntil: "networkidle" });
      await ready(page);
      await page.waitForSelector(".msg-user");
      assert.equal(await page.locator(".msg-thinking").count(), 0);
      assert.equal(await page.locator(".bird-card").count(), 0);
      assert.equal(await page.locator(".msg-note").isVisible(), true);
      assert.match(await page.locator(".msg-note").textContent(), /没来得及开口/);
      await page.locator("#composer-input").fill("再问一次");
      assert.equal(await page.locator("#send-btn").isEnabled(), true);
      rec.ok("思考期间刷新：过期提示、无残留 thinking、输入框可用");
      await assertNoErrors(errors, "刷新打断场景");
      await context.close();
    }

    // 3. prefers-reduced-motion
    {
      const { context, page } = await openPage(browser, { reducedMotion: "reduce" });
      await page.goto(BASE, { waitUntil: "networkidle" });
      await ready(page);
      const anim = await page.evaluate(() => ({
        grebe: getComputedStyle(document.querySelector(".grebe-art")).animationName,
        bar: getComputedStyle(document.querySelector(".bubble-bar")).animationName,
        dot: getComputedStyle(document.querySelector(".status-dot")).animationName,
      }));
      assert.deepEqual(anim, { grebe: "none", bar: "none", dot: "none" });
      rec.ok("prefers-reduced-motion 关闭装饰动画");
      await context.close();
    }

    // 4. file:// direct open works via dataset/manifest.js
    {
      const { context, page, errors } = await openPage(browser);
      await page.goto(pathToFileURL(path.join(ROOT, "index.html")).href, { waitUntil: "load" });
      await ready(page);
      assert.equal(await page.locator("#dataset-status-text").textContent(), "25 种鸟 · 71 段真实鸣叫已就绪");
      await page.locator(".suggestion").nth(1).click();
      await page.waitForSelector('.bird-card[data-state="playing"]', { timeout: 6000 });
      await page.waitForTimeout(400);
      assert.ok(Number(await page.locator(".waveform").getAttribute("aria-valuenow")) > 0);
      rec.ok("file:// 直接打开：经 manifest.js 载入并播放");
      // Browsers refuse CORS font loads from file://, so the self-hosted fonts fall
      // back to system fonts there. Everything else must stay error-free.
      const other = errors.filter((line) => !/fonts\//.test(line) && !/ERR_FAILED/.test(line));
      assert.deepEqual(other, [], `file:// 场景出现非字体错误：\n${other.join("\n")}`);
      rec.ok("file:// 下仅字体回退（浏览器 CORS 限制），无其他报错");
      await context.close();
    }

    // 5. 404.html
    {
      const { context, page, errors } = await openPage(browser);
      await page.goto(new URL("404.html", BASE).href, { waitUntil: "load" });
      assert.equal(await page.locator("h1").isVisible(), true);
      if (!process.env.TEST_URL) {
        assert.equal(await page.locator("#home-link").getAttribute("href"), "/");
        assert.equal(await page.locator("#repo-link").isHidden(), true);
      }
      await shot(page, "11-404.png");
      rec.ok("404.html 正常渲染");
      await assertNoErrors(errors, "404 场景");
      await context.close();
    }
  };
}

// ---------------------------------------------------------------------------
const server = await ensureServer();
const browser = await launchBrowser();
const started = Date.now();
try {
  await suite("A. 桌面端主流程（1440×900）", await desktop(browser));
  await suite("B. 移动端（390×844 / 320×568）", await mobile(browser));
  await suite("C. 异常、降级与边缘场景", await resilience(browser));
} finally {
  await browser.close();
  if (server) server.kill();
}

const seconds = ((Date.now() - started) / 1000).toFixed(1);
if (failed) {
  console.log(`\n✗ ${failed} 个测试套件失败（${seconds}s）。`);
  process.exitCode = 1;
} else {
  console.log(`\n全部通过（${seconds}s）。`);
}

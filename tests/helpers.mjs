// Shared plumbing for tests/smoke.mjs: start the preview server, launch a local
// Edge/Chrome through playwright-core, and collect page errors.
import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const PORT = Number(process.env.TEST_PORT || 8137);
export const BASE = process.env.TEST_URL || `http://127.0.0.1:${PORT}/`;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function ensureServer() {
  if (process.env.TEST_URL) return null;
  const child = spawn(
    process.env.PYTHON || "python",
    [path.join(ROOT, "scripts", "serve.py"), "--port", String(PORT)],
    { cwd: ROOT, stdio: ["ignore", "ignore", "pipe"], windowsHide: true }
  );
  let stderr = "";
  let exited = false;
  child.stderr.on("data", (chunk) => {
    stderr += chunk.toString("utf8");
  });
  child.on("exit", () => {
    exited = true;
  });
  const deadline = Date.now() + 12000;
  while (Date.now() < deadline) {
    if (exited) throw new Error(`本地预览服务器启动失败：\n${stderr.trim()}`);
    try {
      const res = await fetch(BASE, { method: "HEAD" });
      if (res.ok) return child;
    } catch (err) {
      /* not listening yet */
    }
    await sleep(200);
  }
  child.kill();
  throw new Error(`本地预览服务器没有在 ${BASE} 启动，请确认已安装 Python 3.9+ 且端口 ${PORT} 未被占用。${stderr ? "\n" + stderr.trim() : ""}`);
}

export async function launchBrowser() {
  const attempts = process.env.BROWSER_PATH
    ? [{ executablePath: process.env.BROWSER_PATH }]
    : [{ channel: process.env.BROWSER_CHANNEL || "msedge" }, { channel: "chrome" }];
  let lastError = null;
  for (const options of attempts) {
    try {
      return await chromium.launch({ ...options, headless: true });
    } catch (err) {
      lastError = err;
    }
  }
  throw new Error(
    "找不到可用的 Edge / Chrome。请安装其中之一，或设置 BROWSER_PATH / BROWSER_CHANNEL。\n" +
      (lastError && lastError.message ? lastError.message : "")
  );
}

export async function openPage(browser, options = {}) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    ...options,
  });
  const page = await context.newPage();
  const errors = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(`console: ${msg.text()}`);
  });
  page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));
  page.on("requestfailed", (req) => {
    errors.push(`requestfailed: ${req.url()} ${req.failure() ? req.failure().errorText : ""}`);
  });
  return { context, page, errors };
}

export async function ready(page) {
  await page.waitForSelector('html[data-ready="true"]', { timeout: 10000 });
}

export function makeRecorder() {
  const lines = [];
  return {
    lines,
    ok(name, extra) {
      lines.push(`  ✓ ${name}${extra ? " — " + extra : ""}`);
    },
    print() {
      console.log(lines.join("\n"));
    },
  };
}

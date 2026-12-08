// Echo Show 5 (2nd gen) simulation: the dashboard in demo mode inside a 960×480 iframe (as View Assist shows it),
// touch input, the CPU throttled 10× (a MediaTek MT8163 vs a desktop chip, roughly). Measures frame rate and
// main-thread load with and without Christmas mode, then swipes through every view by touch.
// Usage: npm run perf:echo [-- --throttle 10 --seconds 8 --headed]
import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { chromium } from "playwright";

const { values: args } = parseArgs({
  options: {
    throttle: { type: "string", default: "10" },
    seconds: { type: "string", default: "8" },
    port: { type: "string", default: "8077" },
    headed: { type: "boolean", default: false },
  },
});
const THROTTLE = Number(args.throttle),
  SECONDS = Number(args.seconds),
  PORT = Number(args.port);
const MIN_FPS = 20,
  MAX_BUSY = 60; // % main thread: a saturated thread still shows 30 fps here but drops touches on the Echo
const DRIFT = 0.15; // px down per px sideways: fingers never swipe straight
const ORIGIN = `http://localhost:${PORT}`;

// A throwaway dashboard: no token, so the page runs on core/demo.js
const data = mkdtempSync(join(tmpdir(), "perf-echo-"));
mkdirSync(join(data, "dashboards", "echo"), { recursive: true });
const server = spawn("python3", ["server/server.py", "--port", `${PORT}`, "--data", data], { stdio: "ignore" });
const cleanup = () => {
  server.kill();
  rmSync(data, { recursive: true, force: true });
};
process.on("exit", cleanup);
for (let i = 0; ; i++) {
  try {
    await fetch(ORIGIN + "/echo/index.html");
    break;
  } catch {
    if (i > 50) throw new Error("server did not start");
    await new Promise((r) => setTimeout(r, 100));
  }
}

const browser = await chromium.launch({ headless: !args.headed });
const context = await browser.newContext({ viewport: { width: 960, height: 480 }, hasTouch: true, isMobile: true });
const page = await context.newPage();
// Host page on the same origin, so the iframe shares the throttled renderer process
await page.route(ORIGIN + "/view-assist.html", (route) =>
  route.fulfill({
    contentType: "text/html",
    body: `<style>html,body{margin:0;background:#000}iframe{border:0;width:960px;height:480px;display:block}</style>
      <iframe id="dash"></iframe>`,
  }),
);
const cdp = await context.newCDPSession(page);
await cdp.send("Performance.enable");

async function open(date, settle = 2500) {
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 }); // load fast, measure slow
  await page.goto(ORIGIN + "/view-assist.html");
  await page.evaluate((src) => (document.getElementById("dash").src = src), `/echo/index.html?date=${date}`);
  const frame = await (await page.waitForSelector("#dash")).contentFrame();
  await frame.waitForFunction(
    () => !document.documentElement.classList.contains("loading") && /v=/.test(location.search),
  );
  await page.waitForTimeout(settle); // fonts, first renders, bulbs switching on
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: THROTTLE });
  return () => page.frames().find((f) => f.url().includes("/echo/index.html"));
}

const taskSeconds = async () =>
  (await cdp.send("Performance.getMetrics")).metrics.find((m) => m.name === "TaskDuration").value;

// Frame times from requestAnimationFrame, plus how busy the main thread was
async function measure(frame) {
  const busyBefore = await taskSeconds(),
    start = Date.now();
  const deltas = await frame().evaluate(
    (ms) =>
      new Promise((resolve) => {
        const times = [];
        const end = performance.now() + ms;
        requestAnimationFrame(function tick(t) {
          times.push(t);
          if (t < end) requestAnimationFrame(tick);
          else resolve(times.slice(1).map((t, i) => t - times[i]));
        });
      }),
    SECONDS * 1000,
  );
  const busy = (await taskSeconds()) - busyBefore,
    wall = (Date.now() - start) / 1000;
  deltas.sort((a, b) => a - b);
  const median = deltas[Math.floor(deltas.length / 2)],
    p95 = deltas[Math.floor(deltas.length * 0.95)];
  return {
    fps: Math.round(1000 / median),
    p95: Math.round(p95),
    long: Math.round((100 * deltas.filter((d) => d > 50).length) / deltas.length),
    busy: Math.round((100 * busy) / wall),
  };
}

// One touch drag from right to left (or back), ~250 ms like a quick finger
async function swipe(direction) {
  const [from, to] = direction > 0 ? [760, 200] : [200, 760];
  const y = 200,
    steps = 12;
  const touch = (type, x) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: type === "touchEnd" ? [] : [{ x, y: y + DRIFT * Math.abs(x - from) }],
    });
  await touch("touchStart", from);
  for (let i = 1; i <= steps; i++) {
    await touch("touchMove", from + ((to - from) * i) / steps);
    await page.waitForTimeout(20);
  }
  await touch("touchEnd");
  await page.waitForTimeout(1200);
}

const report = (name, r) =>
  console.log(
    `${name.padEnd(10)} ${String(r.fps).padStart(3)} fps median  p95 ${String(r.p95).padStart(4)} ms  ` +
      `long frames ${String(r.long).padStart(3)}%  main thread busy ${String(r.busy).padStart(3)}%`,
  );

console.log(`Echo Show 5 sim: 960×480 iframe, touch, CPU ${THROTTLE}× slower, ${SECONDS} s per run\n`);
let failed = false;

report("plain", await measure(await open("15-06-2026")));
// Christmas Eve: snow, fairy lights and the ring round the clock; measured after the 30 s the snow caps take to grow
const frame = await open("24-12-2026", 31000);
const christmas = await measure(frame);
report("christmas", christmas);
if (christmas.fps < MIN_FPS || christmas.busy > MAX_BUSY) failed = true;

// Swipe through every view and back, under the same load
const order = await frame().evaluate(() =>
  [...document.querySelectorAll("#track > .view:not([hidden])")].map((v) => v.dataset.view),
);
const current = () => frame().evaluate(() => document.body.dataset.view);
const seen = [await current()];
for (let i = 1; i < order.length; i++) {
  await swipe(1);
  seen.push(await current());
}
for (let i = order.length - 2; i >= 0; i--) {
  await swipe(-1);
  seen.push(await current());
}
const expected = [...order, ...order.slice(0, -1).reverse()];
const swipeOk = seen.join() === expected.join();
if (!swipeOk) failed = true;
console.log(
  `\nswipe      ${swipeOk ? "ok" : "FAILED"}: ${seen.join(" → ")}${swipeOk ? "" : `\n  expected   ${expected.join(" → ")}`}`,
);
console.log(
  failed
    ? `\nFAIL (need ≥ ${MIN_FPS} fps and ≤ ${MAX_BUSY}% busy with Christmas on and swipes to every view)`
    : "\nPASS",
);

await browser.close();
process.exit(failed ? 1 : 0);

// Echo Show 5 (2nd gen) simulation: the dashboard in demo mode inside a 960×480 iframe (as View Assist shows it),
// touch input, the CPU throttled 10× (a MediaTek MT8163 vs a desktop chip, roughly). Measures frame rate and
// main-thread load with and without Christmas mode, then swipes through every view by touch.
// Usage: npm run perf:echo [-- --throttle 10 --seconds 8 --headed]
import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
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

// Throwaway dashboards: no token, so the page runs on core/demo.js; "snow" has it really snowing
const data = mkdtempSync(join(tmpdir(), "perf-echo-"));
mkdirSync(join(data, "dashboards", "echo"), { recursive: true });
mkdirSync(join(data, "dashboards", "snow"), { recursive: true });
writeFileSync(join(data, "dashboards", "snow", "settings.json"), JSON.stringify({ "DEMO.WEATHER": "snowy" }));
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
// The Echo plays the music on a Home Assistant speaker; here the stream is cut off and the in-page music box plays
await context.route(/antenne\.de/, (route) => route.abort());
const cdp = await context.newCDPSession(page);
await cdp.send("Performance.enable");

async function open(date, settle = 2500, dashboard = "echo") {
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 }); // load fast, measure slow
  await page.goto(ORIGIN + "/view-assist.html");
  await page.evaluate((src) => (document.getElementById("dash").src = src), `/${dashboard}/index.html?date=${date}`);
  const frame = await (await page.waitForSelector("#dash")).contentFrame();
  await frame.waitForFunction(
    () => !document.documentElement.classList.contains("loading") && /v=/.test(location.search),
  );
  await page.waitForTimeout(settle); // fonts, first renders, bulbs switching on
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: THROTTLE });
  return () => page.frames().find((f) => f.url().includes(`/${dashboard}/index.html`));
}

const metrics = async () =>
  Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((m) => [m.name, m.value]));

// Watches without requestAnimationFrame: asking for frames would itself make Chrome restyle every running animation.
// Main-thread frames ≈ style recalcs (each animated frame does one); long frames from the Long Animation Frames API.
async function measure(frame) {
  const before = await metrics(),
    start = Date.now();
  const long = await frame().evaluate(
    (ms) =>
      new Promise((resolve) => {
        const durations = [];
        const observer = new PerformanceObserver((list) =>
          list.getEntries().forEach((e) => durations.push(e.duration)),
        );
        observer.observe({ type: "long-animation-frame" });
        setTimeout(() => (observer.disconnect(), resolve(durations)), ms);
      }),
    SECONDS * 1000,
  );
  const after = await metrics(),
    wall = (Date.now() - start) / 1000;
  const frames = after.RecalcStyleCount - before.RecalcStyleCount;
  return {
    fps: Math.round(frames / wall),
    longest: Math.round(Math.max(0, ...long)),
    long: Math.round(long.length / wall),
    busy: Math.round((100 * (after.TaskDuration - before.TaskDuration)) / wall),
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
    `${name.padEnd(10)} ${String(r.fps).padStart(3)} main-thread fps  main thread busy ${String(r.busy).padStart(3)}%  ` +
      `frames over 50 ms ${r.long}/s (longest ${r.longest} ms)`,
  );

console.log(`Echo Show 5 sim: 960×480 iframe, touch, CPU ${THROTTLE}× slower, ${SECONDS} s per run\n`);
let failed = false;
report("plain", await measure(await open("15-06-2026")));
// Christmas scenarios, measured after the 30 s the snow caps take to grow
const winter = (name, result) => {
  report(name, result);
  if (result.fps < MIN_FPS || result.busy > MAX_BUSY) failed = true;
};
// Real snow: crystals instead of dots, and more of them
winter("real snow", await measure(await open("10-12-2026", 31000, "snow")));
// Music: hold the snowman until it plays; fairy lights come on and the sleigh flies trailing sparkles after 3 s
const musicFrame = await open("10-12-2026", 31000);
await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
// He wanders, and taps go through him while he walks: wait till he stands
await musicFrame().waitForFunction(() => !document.getElementById("snowman").classList.contains("walking"));
const box = await musicFrame().evaluate(() => {
  const r = document.getElementById("snowman").getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
});
await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [box] });
await page.waitForTimeout(1500);
await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
if (!(await musicFrame().evaluate(() => document.documentElement.classList.contains("music-on"))))
  throw new Error("holding the snowman didn't start the music");
await page.waitForTimeout(3000);
await cdp.send("Emulation.setCPUThrottlingRate", { rate: THROTTLE });
winter("music", await measure(musicFrame));
// Christmas Eve: fairy lights and the ring round the clock all day
const frame = await open("24-12-2026", 31000);
winter("christmas", await measure(frame));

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
    ? `\nFAIL (need ≥ ${MIN_FPS} fps and ≤ ${MAX_BUSY}% busy in every Christmas scenario and swipes to every view)`
    : "\nPASS",
);

await browser.close();
process.exit(failed ? 1 : 0);

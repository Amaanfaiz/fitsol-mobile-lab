// Phone-sized (375 x 812) screenshots of the web build, with an overflow check.
// React Native Web scrolls inside an inner element, so long screens get a second, scrolled shot.
// Uses the Chrome DevTools Protocol directly (no extra packages), like the web lab's script.
//
// 1. npm run web                      (http://localhost:8081, demo mode)
// 2. msedge --headless=new --remote-debugging-port=9333 --user-data-dir=<temp dir> about:blank
// 3. node scripts/screenshots.mjs 9333 http://localhost:8081 docs/screenshots/<YYYY-MM-DD>
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [port, base, outDir] = process.argv.slice(2);
const scrollEnd = `[...document.querySelectorAll('*')].filter(e => e.scrollHeight > e.clientHeight + 10 && getComputedStyle(e).overflowY !== 'visible').forEach(e => { e.scrollTop = e.scrollHeight; })`;
const clickBook = `[...document.querySelectorAll('[role=button]')].find(b => b.textContent === 'Book appointment').click()`;
const shots = [
  { name: "services", path: "/" },
  { name: "book", path: "/book/svc-laptop" },
  { name: "book-errors", path: "/book/svc-laptop", action: clickBook },
  { name: "book-errors-details", path: "/book/svc-laptop", action: `${clickBook}; setTimeout(() => ${scrollEnd}, 300)` },
  {
    name: "confirmation",
    path: "/confirmation?id=bk-demo-101&service=Laptop+health+check&date=2026-12-10&time=11%3A00&name=Jordan+Test&email=jordan%40example.com",
  },
];
const size = { w: 375, h: 812 };

mkdirSync(outDir, { recursive: true });
const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" })).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r, { once: true }));
let id = 0;
const pending = new Map();
const waiters = [];
ws.addEventListener("message", (e) => {
  const msg = JSON.parse(e.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(msg.error.message));
    else resolve(msg.result);
  } else if (msg.method) {
    for (const w of [...waiters]) if (w.method === msg.method) { waiters.splice(waiters.indexOf(w), 1); w.resolve(msg.params); }
  }
});
const send = (method, params = {}) =>
  new Promise((resolve, reject) => { const i = ++id; pending.set(i, { resolve, reject }); ws.send(JSON.stringify({ id: i, method, params })); });
const once = (method) => new Promise((resolve) => waiters.push({ method, resolve }));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const evaluate = async (expression) => (await send("Runtime.evaluate", { expression, returnByValue: true })).result.value;

await send("Page.enable");
await send("Emulation.setDeviceMetricsOverride", { width: size.w, height: size.h, deviceScaleFactor: 1, mobile: true });
for (const shot of shots) {
  const loaded = once("Page.loadEventFired");
  await send("Page.navigate", { url: base + shot.path });
  await loaded;
  await sleep(1500); // demo backend delay + fonts
  if (shot.action) {
    await evaluate(shot.action);
    await sleep(800);
  }
  const m = JSON.parse(await evaluate("JSON.stringify({sw: document.documentElement.scrollWidth, iw: innerWidth})"));
  const { data } = await send("Page.captureScreenshot", { format: "png" });
  const file = join(outDir, `${shot.name}-${size.w}.png`);
  writeFileSync(file, Buffer.from(data, "base64"));
  console.log(`${shot.name}-${size.w}.png  scrollWidth=${m.sw} innerWidth=${m.iw} overflow=${m.sw > m.iw}`);
}
await send("Target.closeTarget", { targetId: target.id }).catch(() => {});
ws.close();

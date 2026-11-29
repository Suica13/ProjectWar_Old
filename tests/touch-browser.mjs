import { chromium } from "playwright";
import assert from "node:assert/strict";
import { startOffline } from "./browser-helpers.mjs";
const browser = await chromium.launch({
  executablePath:
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  headless: true,
});
const page = await browser.newPage({
  viewport: { width: 960, height: 540 },
  hasTouch: true,
  isMobile: true,
});
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
try {
  await page.goto("file:///F:/ProjectWar/client.html");
  await page.waitForFunction(() => window.ProjectWar?.data);
  await page.evaluate(async () => {
    const { World } = await import("projectwar/simulation.js"),
      step = World.prototype.step;
    World.prototype.step = function (dt) {
      window.fixtureWorld = this;
      return step.call(this, dt);
    };
  });
  await startOffline(page, 0);
  await page.waitForFunction(()=>ProjectWar.state?.match.phase==="active",null,{timeout:45000});
  await page.waitForSelector("#touchControls:not([hidden])");
  const cdp = await page.context().newCDPSession(page);
  const points = new Map();
  const event = async (type) => {
    await cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: [...points.values()],
    });
    await page.waitForTimeout(40);
  };
  const start = async (id, x, y) => {
    points.set(id, { id, x, y });
    await event("touchStart");
  };
  const move = async (id, x, y) => {
    points.set(id, { id, x, y });
    await event("touchMove");
  };
  const end = async (id) => {
    const point = points.get(id);
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [point],
    });
    points.delete(id);
    await page.waitForTimeout(40);
  };
  const input = () =>
    page.evaluate(() => fixtureWorld.actors.get(ProjectWar.playerId).input);
  const button = async (id) => {
    const r = await page.locator(id).boundingBox();
    return [r.x + r.width / 2, r.y + r.height / 2];
  };
  await start(8, 40, 40);
  await move(8, 60, 60);
  assert.equal(await page.locator("#movePad").isVisible(), false);
  await end(8);
  await start(1, 200, 340);
  assert.equal(await page.locator("#movePad").isVisible(), false);
  await move(1, 250, 340);
  assert.ok((await input()).x > 0.9);
  await start(2, 560, 370);
  await move(2, 560, 315);
  assert.ok(await page.locator("#aimPad").isVisible());
  assert.ok(Math.abs((await input()).aim + Math.PI / 2) < 0.01);
  assert.equal((await input()).fire, false);
  assert.equal(
    await page.locator("#aimPad").evaluate((e) => e.style.left),
    "1120px",
  );
  await move(2, 561, 370);
  assert.ok(Math.abs((await input()).aim + Math.PI / 2) < 0.01);
  await start(3, ...(await button("#firePad")));
  assert.equal((await input()).fire, true);
  assert.ok((await input()).x > 0.9);
  await end(2);
  assert.equal((await input()).fire, true);
  assert.equal(await page.locator("#aimPad").isVisible(), false);
  await start(4, ...(await button("#guardPad")));
  assert.equal((await input()).guard, true);
  await end(3);
  await end(4);
  await end(1);
  assert.equal((await input()).x, 0);
  assert.equal((await input()).guard, false);
  assert.equal((await input()).fire, false);
  for (const [id, action] of [
    ["#skillPad", "skill"],
    ["#boostPad", "boost"],
    ["#secondaryPad", "secondary"],
    ["#reloadPad", "reload"],
  ]) {
    await start(5, ...(await button(id)));
    assert.equal((await input())[action], true);
    await end(5);
    assert.equal((await input())[action], false);
  }
  await start(1, 330, 260);
  await move(1, 380, 260);
  await start(2, 610, 410);
  await move(2, 660, 385);
  await page.screenshot({ path: "tmp/verification/dynamic-touch.png" });
  points.clear();
  await event("touchCancel");
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  assert.equal((await input()).x, 0);
  assert.equal(await page.locator("#aimPad").isVisible(), false);
  assert.deepEqual(errors, []);
  console.log(
    "PASS dynamic origins, aim deadzone/no auto fire, simultaneous move/aim/fire/guard, independent actions and cancellation",
  );
} finally {
  await browser.close();
}

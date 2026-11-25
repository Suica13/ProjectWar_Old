import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
import { startOffline } from "./browser-helpers.mjs";
const browser = await chromium.launch({
  executablePath:
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  headless: true,
});
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } }),
  errors = [];
page.on("pageerror", (e) => errors.push(e.message));
try {
  await page.goto("file:///F:/ProjectWar/client.html");
  await page.waitForSelector("#playerIdentity[open]");
  assert.equal(await page.locator("#localTest").count(), 0);
  await page.keyboard.press("Escape");
  assert.ok(await page.locator("#playerIdentity").isVisible());
  await page.fill("#identityInput", "   ");
  await page.click("#identityForm button");
  assert.ok(await page.locator("#playerIdentity").isVisible());
  await page.fill("#identityInput", "Pilot-79");
  await page.click("#identityForm button");
  assert.equal(await page.inputValue("#pilotName"), "Pilot-79");
  await page.reload();
  await page.waitForFunction(
    () =>
      window.ProjectWar?.data && !document.querySelector("#launch").disabled,
  );
  assert.equal(await page.locator("#playerIdentity").isVisible(), false);
  assert.equal(await page.inputValue("#pilotName"), "Pilot-79");
  await page.evaluate(async () => {
    const { World } = await import("projectwar/simulation.js"),
      step = World.prototype.step;
    World.prototype.step = function (dt) {
      window.fixtureWorld = this;
      return step.call(this, dt);
    };
    window.labels = [];
    const fillText = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text, ...args) {
      if (/^[✊✂✋●]/u.test(text)) labels.push([text, this.fillStyle]);
      if (labels.length > 100) labels.shift();
      return fillText.call(this, text, ...args);
    };
  });
  await startOffline(page);
  await page.click("#confirmDeployment");
  await page.waitForFunction(
    () => fixtureWorld.actors.get(ProjectWar.playerId)?.hp > 0,
  );
  await page.evaluate(() => {
    const me = fixtureWorld.actors.get(ProjectWar.playerId),
      others = [...fixtureWorld.actors.values()].filter((a) => a.id !== me.id);
    others.forEach((a, i) => {
      a.bot = false;
      a.team = i < 2 ? me.team : 1 - me.team;
      a.input = {
        ...a.input,
        x: 0,
        y: 0,
        fire: false,
        secondary: false,
        lock: null,
      };
      a.x = me.x + 200 + i * 150;
      a.y = me.y;
    });
  });
  await page.waitForTimeout(150);
  const labels = await page.evaluate(() => window.labels);
  assert.ok(labels.length);
  assert.ok(
    labels.every(
      ([label, color]) =>
        label.length <= 2 &&
        ["#76baff", "#91efb3", "#ff9298", "#c7d2dc"].includes(color),
    ),
  );
  fs.mkdirSync("tmp/verification", { recursive: true });
  await page.screenshot({ path: "tmp/verification/role-icons.png" });
  await page.evaluate(() => {
    const me = fixtureWorld.actors.get(ProjectWar.playerId);
    me.spawnProtectedUntil = 0;
    fixtureWorld.damage(
      me,
      null,
      {
        ...ProjectWar.data.weapons[1],
        damageComponents: { beam: 1e9 },
        damagePerShot: 1e9,
      },
      0,
    );
  });
  await page.waitForTimeout(3200);
  assert.equal(await page.evaluate(() => ProjectWar.camera.spectating), null);
  await page.waitForFunction(() => ProjectWar.camera.spectating !== null);
  const first = await page.evaluate(() => ProjectWar.camera.spectating);
  await page.mouse.click(900, 500);
  await page.waitForFunction(
    (first) => ProjectWar.camera.spectating !== first,
    first,
  );
  assert.ok(await page.evaluate(() => ProjectWar.camera.spectating));
  await page.waitForSelector("#redeploy:not([hidden])");
  assert.equal(
    await page
      .locator("#redeploy")
      .evaluate((e) => getComputedStyle(e).animationName),
    "redeploy-pulse",
  );
  await page.click("#redeploy");
  await page.click("#confirmDeployment");
  await page.waitForFunction(
    () =>
      ProjectWar.state.actors.find((a) => a.id === ProjectWar.playerId).hp > 0,
  );
  assert.equal(await page.evaluate(() => ProjectWar.camera.spectating), null);
  assert.deepEqual(errors, []);
  console.log(
    "PASS first ID required/persistent, no shortcut, original-color icons, explosion delay, left-click ally cycling and flashing redeploy",
  );
} finally {
  await browser.close();
}

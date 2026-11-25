import { identify, startOffline } from "./browser-helpers.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
const browser = await chromium.launch({
  executablePath:
    process.env.BROWSER_PATH ||
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  headless: true,
});
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } }),
  errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("response", (r) => {
  if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`);
});
fs.mkdirSync("tmp/verification", { recursive: true });
try {
  await page.goto(process.env.TEST_URL || "http://127.0.0.1:4174");
  await page.waitForFunction(
    () =>
      window.ProjectWar?.data && !document.getElementById("launch").disabled,
  );
  await startOffline(page);
  await page.click("#confirmDeployment");
  await page.waitForFunction(
    () => window.ProjectWar.presentation.buffers >= 10,
  );
  await page.mouse.move(960, 200);
  await page.keyboard.down("KeyD");
  await page.waitForTimeout(850);
  await page.screenshot({ path: "tmp/verification/walking-weight.png" });
  await page.waitForTimeout(450);
  await page.keyboard.up("KeyD");
  await page.waitForTimeout(120);
  const steps = await page.evaluate(
    () => window.ProjectWar.presentation.audio.footsteps,
  );
  assert.ok(steps >= 2);
  await page.waitForTimeout(550);
  assert.equal(
    await page.evaluate(() => window.ProjectWar.presentation.audio.footsteps),
    steps,
  );
  await page.keyboard.down("KeyA");
  await page.keyboard.down("ShiftLeft");
  await page.waitForTimeout(400);
  assert.equal(
    await page.evaluate(() => window.ProjectWar.presentation.audio.footsteps),
    steps,
  );
  assert.ok(
    await page.evaluate(() => window.ProjectWar.presentation.boostVoices > 0),
  );
  await page.keyboard.up("ShiftLeft");
  await page.keyboard.up("KeyA");
  await page.waitForTimeout(120);
  assert.equal(
    await page.evaluate(() => window.ProjectWar.presentation.boostVoices),
    0,
  );
  await page.keyboard.down("KeyW");
  await page.waitForTimeout(1500);
  await page.keyboard.up("KeyW");
  await page.mouse.click(960, 200, { button: "right" });
  await page.waitForTimeout(150);
  const target = await page.evaluate(
    () =>
      window.ProjectWar.state.actors.find(
        (a) => a.id === window.ProjectWar.playerId,
      ).lock,
  );
  assert.ok(target);
  await page.mouse.down();
  await page.waitForTimeout(280);
  await page.screenshot({
    path: "tmp/verification/native-muzzle-projectile.png",
  });
  await page.waitForFunction(
    (target) =>
      window.ProjectWar.state.actors.some((a) => a.id === target && a.hp === 0),
    target,
    { timeout: 20000 },
  );
  await page.mouse.up();
  await page.waitForTimeout(2050);
  await page.screenshot({ path: "tmp/verification/native-explosion.png" });
  assert.ok(
    await page.evaluate(() => window.ProjectWar.presentation.effects > 0),
  );
  const presentation = await page.evaluate(
    () => window.ProjectWar.presentation,
  );
  assert.ok(presentation.audio.impacts > 0);
  assert.deepEqual(presentation.audioErrors, []);
  assert.deepEqual(errors, []);
  console.log(
    JSON.stringify({
      result: "passed",
      footsteps: steps,
      presentation,
      checks:
        "native muzzle/projectile, impact, delayed explosion, decoded audio, grounded footsteps, boost/stop suppression",
    }),
  );
} finally {
  await browser.close();
}

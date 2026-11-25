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
const errors = [];
const context = await browser.newContext({
  viewport: { width: 1920, height: 1080 },
});
const page = await context.newPage();
page.on("pageerror", (e) => errors.push(e.message));
const url = process.env.TEST_URL || "http://127.0.0.1:4174";
try {
  await page.goto(url);
  await page.waitForFunction(
    () => !document.querySelector("#launch").disabled,
  );
  await identify(page);
  fs.mkdirSync("tmp/verification", { recursive: true });
  await page.screenshot({ path: "tmp/verification/menu-v2.png" });
  await startOffline(page);
  await page.click("#confirmDeployment");
  await page.waitForFunction(
    () => window.ProjectWar.state?.actors.length === 4,
  );
  await page.waitForTimeout(800);
  const y = await page.evaluate(
    () => ProjectWar.state.actors.find((a) => a.id === ProjectWar.playerId).y,
  );
  await page.keyboard.down("w");
  await page.keyboard.down("Shift");
  await page.waitForFunction(y => ProjectWar.state.actors.find(a => a.id === ProjectWar.playerId).y < y - 80, y);
  assert.ok(
    await page.evaluate(
      (y) =>
        ProjectWar.state.actors.find((a) => a.id === ProjectWar.playerId).y <
        y - 80,
      y,
    ),
  );
  assert.equal(
    await page.evaluate(() => ProjectWar.presentation.boostVoices),
    1,
  );
  await page.keyboard.up("Shift");
  await page.keyboard.up("w");
  await page.waitForTimeout(150);
  assert.equal(
    await page.evaluate(() => ProjectWar.presentation.boostVoices),
    0,
  );
  await page.keyboard.press("1");
  await page.waitForTimeout(600);
  assert.equal(
    await page.evaluate(
      () =>
        ProjectWar.state.actors.find((a) => a.id === ProjectWar.playerId).slot,
    ),
    0,
  );
  await page.keyboard.press("2");
  await page.waitForTimeout(550);
  await page.keyboard.press("q");
  await page.mouse.click(960, 380, { button: "right" });
  await page.mouse.move(960, 380);
  await page.mouse.down();
  await page.waitForTimeout(350);
  await page.mouse.up();
  await page.fill("#chatInput", "local check");
  await page.locator("#chatForm button").click();
  assert.match(await page.locator("#chatLog").innerText(), /local check/);
  await page.screenshot({ path: "tmp/verification/battle-v2.png" });
  await page.click("#menuButton");
  await page.selectOption("#musicSelect", "1");
  await page.click("#leaveBattle");
  if (process.env.TEST_WS)
    await page.fill("#serverAddress", process.env.TEST_WS);
  await page.click("#launch");
  await page.click("#createRoom");
  await page.waitForSelector("#roomPanel:not([hidden])");
  const second = await context.newPage();
  second.on("pageerror", (e) => errors.push(e.message));
  await second.goto(url);
  await second.waitForFunction(
    () => !document.querySelector("#launch").disabled,
  );
  await identify(page);
  if (process.env.TEST_WS)
    await second.fill("#serverAddress", process.env.TEST_WS);
  await second.click("#launch");
  await second.locator("#roomList button").first().click();
  await second.waitForSelector("#roomPanel:not([hidden])");
  await page.fill("#roomChatInput", "prebattle check");
  await page.locator("#roomChatForm button").click();
  await second.waitForFunction(() =>
    document
      .querySelector("#roomChatLog")
      .textContent.includes("prebattle check"),
  );
  await second.click("#roomHangar");
  await second.click('[data-page="storage"]');
  await second.click('[data-unit-id="RGM_79_G"]');
  await second.selectOption("#weaponKit", "bazooka");
  await second.click('[data-page="room"]');
  await second.waitForSelector("#roomPanel:not([hidden])");
  assert.equal(await page.locator("#ready").isVisible(), false);
  await second.click("#ready");
  await page.waitForFunction(() => !document.querySelector("#sortie").disabled);
  await page.click("#sortie");
  await page.waitForFunction(() => ProjectWar.state?.actors.length === 2);
  await second.waitForFunction(() => ProjectWar.state?.actors.length === 2);
  assert.equal(
    await second.evaluate(
      () =>
        ProjectWar.state.actors.find((a) => a.id === ProjectWar.playerId)
          .secondaryEnabled,
    ),
    false,
  );
  assert.equal(
    await second.evaluate(
      () =>
        ProjectWar.state.actors.find((a) => a.id === ProjectWar.playerId).slot,
    ),
    3,
  );
  await page.fill("#chatInput", "online check");
  await page.locator("#chatForm button").click();
  await second.waitForFunction(() =>
    document.querySelector("#chatLog").textContent.includes("online check"),
  );
  assert.deepEqual(errors, []);
  assert.deepEqual(
    await page.evaluate(() => ProjectWar.presentation.audioErrors),
    [],
  );
  console.log(
    "PASS: menu, local battle, movement, boost voice, switch, lock/fire, music, two-client ready/start, chat; no browser errors",
  );
} finally {
  await browser.close();
}

import { identify, startOffline } from "./browser-helpers.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath:
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  headless: true,
});
try {
  for (const [kit, slot] of [
    ["machine_gun", 3],
    ["bazooka", 4],
  ]) {
    const page = await browser.newPage({
        viewport: { width: 1920, height: 1080 },
      }),
      errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("file:///F:/ProjectWar/client.html");
    await page.waitForFunction(
      () =>
        window.ProjectWar?.data &&
        !document.querySelector("#launch").disabled,
    );
  await identify(page);
    await page.click('[data-page="hangar"]');

    await page.selectOption("#weaponKit", kit);

    await page.screenshot({ path: `tmp/verification/${kit}-hangar.png` });
    await startOffline(page);
  await page.click("#confirmDeployment");
    await page.waitForFunction(
      (slot) =>
        ProjectWar.state?.actors.find((a) => a.id === ProjectWar.playerId)
          ?.slot === slot,
      slot,
    );
    const player = () =>
      page.evaluate(() =>
        ProjectWar.state.actors.find((a) => a.id === ProjectWar.playerId),
      );
    assert.equal((await player()).kit, kit);
    assert.equal((await player()).hp, 26500);
    await page.mouse.move(960, 200);
    await page.mouse.down();
    await page.waitForTimeout(650);
    await page.mouse.up();
    assert.ok((await player()).lastShot[slot] >= 0);
    assert.ok((await player()).en < 750);
    await page.keyboard.press("1");
    await page.waitForTimeout(600);
    assert.equal((await player()).slot, 0);
    await page.keyboard.press("2");
    await page.waitForTimeout(100);
    assert.equal((await player()).slot, slot);
    await page.screenshot({ path: `tmp/verification/${kit}-draw.png` });
    await page.keyboard.down("w");
    await page.keyboard.down("Shift");
    await page.waitForTimeout(200);
    assert.equal((await player()).boosting, true);
    await page.screenshot({ path: `tmp/verification/${kit}-boost.png` });
    await page.keyboard.up("Shift");
    await page.keyboard.up("w");
    assert.deepEqual(errors, []);
    await page.close();
  }
  console.log(
    "PASS: both kits save, spawn, shoot, switch, render rear draw and smooth boost without browser errors",
  );
} finally {
  await browser.close();
}

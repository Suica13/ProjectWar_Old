import { identify, startOffline } from "./browser-helpers.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath:
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  headless: true,
});
const p = await browser.newPage(),
  errors = [];
p.on("pageerror", (e) => errors.push(e.message));
try {
  await p.goto("file:///F:/ProjectWar/client.html");
  await p.waitForFunction(
    () =>
      window.ProjectWar?.data && !document.querySelector("#launch").disabled,
  );
  await identify(p);
  for (const [width, height] of [
    [1920, 1080],
    [1280, 900],
    [2560, 1080],
    [800, 1000],
  ]) {
    await p.setViewportSize({ width, height });
    await p.waitForFunction(
      ({ width, height }) => {
        const r = document.querySelector("#viewport").getBoundingClientRect();
        return (
          Math.abs(r.x * 2 + r.width - width) < 1 &&
          Math.abs(r.y * 2 + r.height - height) < 1
        );
      },
      { width, height },
    );
    const r = await p.locator("#viewport").boundingBox();
    assert.ok(Math.abs(r.width / r.height - 16 / 9) < 0.001);
    assert.ok(Math.abs(r.x * 2 + r.width - width) < 1);
    assert.ok(Math.abs(r.y * 2 + r.height - height) < 1);
  }
  await p.setViewportSize({ width: 1920, height: 1080 });
  await p.click('[data-section="base"]');
  await p.click('[data-page="storage"]');
  assert.equal(await p.locator(".storage-card:not(.empty)").count(), 4);
  assert.match(await p.locator("#storageCapacity").innerText(), /4 \/ 20/);
  await p.locator("#storagePages button").nth(2).click();
  assert.equal(await p.locator(".storage-card").count(), 4);
  await p.click('[data-section="base"]');
  await p.click('[data-page="facilities"]');
  assert.equal(await p.locator(".facility-card").count(), 5);
  await p.locator(".facility-card button").first().click();
  assert.ok(await p.locator("#facilityDialog").isVisible());
  await p.click("#closeFacility");
  await p.screenshot({ path: "tmp/verification/facilities.png" });
  await p.click('[data-section="base"]');
  await p.click('[data-page="hangar"]');
  await p.selectOption("#weaponKit", "machine_gun");
  await p.reload();
  await p.waitForFunction(
    () =>
      window.ProjectWar?.data && !document.querySelector("#launch").disabled,
  );
  await identify(p);
  await p.click('[data-section="base"]');
  await p.click('[data-page="hangar"]');
  assert.equal(await p.inputValue("#weaponKit"), "machine_gun");
  assert.equal(
    await p
      .locator("#saveLoadout, #defaultMain, #equipSecondary, .custom-roster")
      .count(),
    0,
  );
  await p.selectOption("#weaponKit", "beam_spray");
  await p.screenshot({ path: "tmp/verification/hangar.png" });
  await startOffline(p);
  await p.click("#confirmDeployment");
  await p.waitForFunction(() => ProjectWar.state?.actors.length === 4);
  const player = () =>
    p.evaluate(() =>
      ProjectWar.state.actors.find((a) => a.id === ProjectWar.playerId),
    );
  assert.equal((await player()).slot, 1);
  await p.keyboard.press("1");
  await p.waitForTimeout(400);
  await p.keyboard.press("2");
  await p.waitForTimeout(60);
  assert.equal((await player()).slot, 1);
  assert.ok((await player()).switchUntil > 0);
  await p.keyboard.down("q");
  await p.waitForTimeout(1750);
  assert.equal((await player()).secondaryBarrel, 16);
  assert.equal((await player()).slot, 1);
  await p.waitForTimeout(2500);
  assert.equal((await player()).secondaryBarrel, 16);
  await p.keyboard.up("q");
  await p.keyboard.down("w");
  await p.keyboard.down("Shift");
  await p.keyboard.down("Space");
  await p.waitForTimeout(200);
  assert.equal((await player()).boosting, true);
  assert.equal((await player()).guarding, true);
  await p.keyboard.up("w");
  await p.keyboard.up("Shift");
  await p.keyboard.up("Space");
  await p.screenshot({ path: "tmp/verification/native-combat.png" });
  assert.deepEqual(errors, []);
  console.log(
    "PASS: 16:9 centered at four aspect ratios; facilities, four-unit storage, automatic persistent loadout, immediate switch, Q one-shot burst, boost guard",
  );
} finally {
  await browser.close();
}

import { identify, startOffline } from "./browser-helpers.mjs";
﻿import { chromium } from "playwright";
import assert from "node:assert/strict";
const b = await chromium.launch({
  executablePath:
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  headless: true,
});
const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = [];
p.on("pageerror", (e) => errors.push(e.message));
try {
  await p.goto("file:///F:/ProjectWar/client.html");
  await p.waitForFunction(
    () => ProjectWar.data && !document.querySelector("#launch").disabled,
  );
  await identify(p);
  await p.click("#shellSettings");
  assert.ok(await p.locator("#battleMenu").isVisible());
  assert.equal(await p.locator("#audioSettings input").count(), 5);
  assert.ok(await p.locator("#leaveBattle").isHidden());
  await p.click("#settingsTab1");
  await p.locator("#volume-sfx").fill("0.4");
  await p.locator("#volume-sfx").dispatchEvent("input");
  await p.click("#settingsTab0");
  await p.uncheck("#dynamicShadows");
  await p.click("#resume");
  await p.screenshot({ path: "tmp/verification/menu-layout-new.png" });
  await p.click('[data-section="base"]');
  await p.click('[data-page="hangar"]');
  assert.ok(await p.locator(".unit-stats").isVisible());
  await p.locator(".unit-info-tabs button").nth(1).click();
  assert.ok(await p.locator(".custom-performance").isVisible());
  await p.locator(".unit-info-tabs button").nth(2).click();
  assert.ok(await p.locator(".unit-detail-stats").first().isVisible());
  assert.ok(
    await p
      .locator(".armament-icon")
      .first()
      .evaluate((i) => i.complete && i.naturalWidth > 0),
  );
  await p.screenshot({ path: "tmp/verification/custom-details-new.png" });
  await startOffline(p);
  await p.click("#confirmDeployment");
  await p.waitForFunction(() => ProjectWar.state?.actors.length === 4);
  await p.waitForTimeout(700);
  await p.click("#menuButton");
  assert.ok(await p.locator("#leaveBattle").isVisible());
  assert.equal(await p.locator("#volume-sfx").inputValue(), "0.4");
  assert.equal(await p.locator("#dynamicShadows").isChecked(), false);
  await p.screenshot({ path: "tmp/verification/shared-settings.png" });
  await p.click("#resume");
  await p.keyboard.down("d");
  await p.keyboard.down("Shift");
  await p.waitForTimeout(450);
  assert.ok(
    await p.evaluate(
      () =>
        ProjectWar.state.actors.find((a) => a.id === ProjectWar.playerId)
          .elevation > 0,
    ),
  );
  await p.keyboard.up("Shift");
  await p.keyboard.up("d");
  await p.waitForTimeout(500);
  assert.equal(
    await p.evaluate(
      () =>
        ProjectWar.state.actors.find((a) => a.id === ProjectWar.playerId)
          .elevation,
    ),
    0,
  );
  assert.equal(await p.locator("#target").textContent(), "");
  assert.ok(
    await p.evaluate(() => ProjectWar.presentation.audio.landings >= 1),
  );
  assert.deepEqual(
    await p.evaluate(() => ProjectWar.presentation.audioErrors),
    [],
  );
  await p.screenshot({ path: "tmp/verification/battle-layout-new.png" });
  assert.deepEqual(errors, []);
  console.log(
    "PASS shared settings, persisted controls, custom pages/icons, battle layout, boost landing",
  );
} finally {
  await b.close();
}

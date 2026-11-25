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
  for (const [id, hp] of [
    ["RX_78_1", 33000],
    ["MS_14A", 26625],
  ]) {
    await p.goto("file:///F:/ProjectWar/client.html");
    await p.waitForFunction(
      () =>
        window.ProjectWar?.data &&
        !document.querySelector("#launch").disabled,
    );
  await identify(p);
    await p.click('[data-section="base"]');
    await p.click('[data-page="storage"]');
    assert.equal(await p.locator("[data-unit-id]").count(), 6);
    await p.click(`[data-unit-id="${id}"]`);
    await p.selectOption("#weaponKit", "beam_rifle");
    await p.screenshot({ path: `tmp/verification/${id}-custom.png` });
    await startOffline(p);
  await p.click("#confirmDeployment");
    await p.waitForFunction(() => ProjectWar.state?.actors.length === 4);
    await p.click("#confirmDeployment");
    await p.waitForTimeout(600);
    let a = await p.evaluate(() =>
      ProjectWar.state.actors.find((a) => a.id === ProjectWar.playerId),
    );
    assert.equal(a.hp, hp);
    assert.equal(a.unitId, id);
    assert.ok(a.y < 2000);
    await p.mouse.move(1100, 700);
    await p.mouse.down();
    await p.waitForTimeout(700);
    await p.mouse.up();
    a = await p.evaluate(() =>
      ProjectWar.state.actors.find((a) => a.id === ProjectWar.playerId),
    );
    assert.ok(a.lastShot[a.primarySlot] > 0);
    await p.screenshot({ path: `tmp/verification/${id}-city.png` });
    await p.keyboard.press("1");
    await p.waitForTimeout(550);
    await p.mouse.click(1100, 700);
    await p.waitForTimeout(300);
    await p.screenshot({ path: `tmp/verification/${id}-melee.png` });
    assert.deepEqual(errors, []);
  }
  console.log(
    "PASS six-unit storage, RX-78-1 and MS-14A customization, city spawn, beam fire and melee rendering",
  );
} finally {
  await b.close();
}

import { identify, startOffline } from "./browser-helpers.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
const b = await chromium.launch({
  executablePath:
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  headless: true,
});
const p = await b.newPage({ viewport: { width: 1920, height: 1080 } }),
  errors = [];
p.on("pageerror", (e) => errors.push(e.message));
try {
  await p.addInitScript(() => {
    const NativeAudio = window.Audio;
    window.testAudio = [];
    window.Audio = function (...args) {
      const audio = new NativeAudio(...args);
      window.testAudio.push(audio);
      return audio;
    };
  });
  await p.goto("file:///F:/ProjectWar/client.html");
  await p.waitForFunction(
    () =>
      window.ProjectWar?.data && !document.querySelector("#launch").disabled,
  );
  await identify(p);
  await p.screenshot({ path: "tmp/verification/menu-feedback.png" });
  await p.click('[data-section="base"]');
  await p.waitForFunction(() => window.testAudio.some(a => a.loop && !a.paused && a.currentTime > 0));
  await p.click('[data-page="facilities"]');
  for (let n = 0; n < 10; n++) {
    await p.locator(".facility-card button").nth(n).click();
    assert.ok(await p.locator("#facilityDialog").isVisible());
    await p.click("#closeFacility");
  }
  await p.locator(".facility-card button").nth(2).click();
  await p.screenshot({ path: "tmp/verification/facility-panel.png" });
  await p.keyboard.press("Escape");
  await p.click('[data-section="base"]');
  await p.click('[data-page="hangar"]');
  await p.selectOption("#weaponKit", "machine_gun");
  await startOffline(p);
  await p.click("#confirmDeployment");
  await p.waitForFunction(() => ProjectWar.state?.actors.length === 4);
  assert.equal(await p.locator("#teamAValue").textContent(), "5000 / 5000");
  const zoom = await p.evaluate(() => ProjectWar.camera.zoom);
  await p.mouse.move(960, 500);
  await p.mouse.wheel(0, 300);
  await p.waitForFunction((z) => ProjectWar.camera.zoom < z, zoom);
  await p.mouse.move(1500, 600);
  await p.mouse.down();
  await p.waitForTimeout(1600);
  assert.ok(
    await p
      .locator('[data-slot="1"]')
      .evaluate((el) => el.classList.contains("cooling")),
  );
  await p.mouse.move(1400, 500, { steps: 10 });
  await p.mouse.up();
  const energy = await p.evaluate(
    () => ProjectWar.state.actors.find((a) => a.id === ProjectWar.playerId).en,
  );
  assert.equal(energy, 750);
  assert.equal(await p.evaluate(() => getSelection().toString()), "");
  assert.match(await p.locator("#ammoBeam").textContent(), /^\d+\/30$/);
  assert.ok(
    await p
      .locator("#primaryIcon")
      .evaluate((i) => i.complete && i.naturalWidth > 0),
  );
  await p.keyboard.press("r");
  await p.waitForFunction(
    () =>
      ProjectWar.state.actors.find((a) => a.id === ProjectWar.playerId).reload >
      0,
  );
  assert.equal(
    await p.evaluate(
      () =>
        ProjectWar.state.actors.find((a) => a.id === ProjectWar.playerId).en,
    ),
    690,
  );
  assert.ok(
    await p
      .locator('[data-slot="1"]')
      .evaluate((el) => el.classList.contains("reloading")),
  );
  assert.equal(await p.locator("#reload").count(), 0);
  await p.waitForTimeout(900);
  await p.screenshot({ path: "tmp/verification/reload-card.png" });
  await p.waitForTimeout(3000);
  assert.ok(
    (await p.evaluate(
      () =>
        ProjectWar.state.actors.find((a) => a.id === ProjectWar.playerId).en,
    )) === 690,
  );
  await p.screenshot({ path: "tmp/verification/en-hud.png" });
  assert.deepEqual(errors, []);
  console.log(
    "facility panels, reload EN consumption without recovery, HUD icons and selection prevention passed",
  );
} finally {
  await b.close();
}

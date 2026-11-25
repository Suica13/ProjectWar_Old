import { identify, startOffline } from "./browser-helpers.mjs";
﻿import { chromium } from "playwright";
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
  await p.goto("file:///F:/ProjectWar/client.html");
  await p.waitForFunction(
    () =>
      window.ProjectWar?.data && !document.querySelector("#launch").disabled,
  );
  await identify(p);
  await p.evaluate(async () => {
    const { World } = await import("projectwar/simulation.js"),
      { SortieUI } = await import("projectwar/sortie-ui.js"),
      { loadBattleMap } = await import("projectwar/battle-map.js");
    for (const id of [
      "sortieOverlay",
      "resultsOverlay",
      "redeploy",
      "killFeed",
      "resultCutin",
      "killToast",
    ])
      document.getElementById(id).remove();
    document.getElementById("start").hidden = true;
    const d = ProjectWar.data,
      w = new World(d, false, d.battleMap),
      a = w.add("Tester");
    w.awaitDeployment(a);
    const ui = new SortieUI(
      d,
      { profile: { unit: "RGM_79", kit: "beam_spray" } },
      await loadBattleMap(d.battleMap),
      (loadout, spawn) => {
        w.deploy(a.id, loadout, spawn);
        ui.update(w.snapshot(), a);
      },
      () => {},
    );
    window.fixture = {
      w,
      a,
      ui,
      tick: (n) => {
        for (let i = 0; i < n * 60; i++) w.step(1 / 60);
        ui.update(w.snapshot(), a);
      },
    };
    ui.open();
    ui.update(w.snapshot(), a);
  });
  await p.click('#sortieCards [data-unit="RX_78_1"]');
  await p.click("#confirmDeployment");
  assert.equal(await p.evaluate(() => fixture.a.unitId), "RX_78_1");
  await p.evaluate(() => {
    const { w, a, ui } = fixture;
    a.spawnProtectedUntil = 0;
    a.hp = 1;
    w.damage(a, null, ProjectWar.data.weapons[1], 0);
    ui.update(w.snapshot(), a);
  });
  assert.match(await p.locator("#death").textContent(), /10/);
  assert.equal(await p.locator("#redeploy").isVisible(), false);
  await p.evaluate(() => fixture.tick(10.1));
  await p.click("#redeploy");
  await p.evaluate(() => {
    fixture.w.points[0].owner = 0;
    fixture.ui.update(fixture.w.snapshot(), fixture.a);
  });
  const point = await p.evaluate(() =>
    fixture.ui.markers.find((p) => p.id === "point-0"),
  );
  const box = await p.locator("#deploymentMap").boundingBox();
  await p.mouse.click(
    box.x + (point.px * box.width) / 1100,
    box.y + (point.py * box.height) / 820,
  );
  assert.equal(await p.evaluate(() => fixture.ui.spawnId), "point-0");
  await p.click("#confirmDeployment");
  assert.equal(await p.evaluate(() => fixture.a.deaths), 1);
  await p.evaluate(() => {
    fixture.w.match.remaining = 0.01;
    fixture.tick(0.1);
  });
  assert.equal(await p.locator("#resultsOverlay").isVisible(), false);
  assert.equal(await p.locator("#resultCutin").isVisible(), true);
  await p.evaluate(() => fixture.tick(3.1));
  assert.equal(await p.locator("#resultsOverlay").isVisible(), true);
  await p.screenshot({ path: "tmp/verification/results.png" });
  await p.evaluate(() => fixture.tick(30.1));
  assert.match(await p.locator("#returnCountdown").textContent(), /^0 /);
  assert.deepEqual(errors, []);
  console.log(
    "PASS deployment cards, capture selection, death countdown, manual respawn and scoreboard UI",
  );
} finally {
  await b.close();
}

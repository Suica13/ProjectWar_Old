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
await p.addInitScript(() => {
  const Native = window.Audio;
  window.createdAudio = [];
  window.Audio = function (...args) {
    const audio = new Native(...args);
    createdAudio.push(audio);
    return audio;
  };
});
try {
  await p.goto("file:///F:/ProjectWar/client.html");
  await p.waitForFunction(
    () =>
      window.ProjectWar?.data && !document.querySelector("#launch").disabled,
  );
  await identify(p);
  await p.click('[data-section="base"]');
  await p.click('[data-page="storage"]');
  await p.click('[data-unit-id="RGM_79_G"]');
  await p.selectOption("#weaponKit", "cannon");
  assert.equal(
    await p.evaluate(() => {
      const a = createdAudio[0],
        old = a.src;
      a.onended();
      return old !== a.src && !a.loop;
    }),
    true,
  );
  await startOffline(p);
  await p.waitForSelector("#sortieOverlay:not([hidden])");
  await p.screenshot({ path: "tmp/verification/sortie-polish.png" });
  await p.click("#confirmDeployment");
  await p.waitForTimeout(650);
  assert.equal(
    await p.evaluate(() => {
      const a = createdAudio[0],
        old = a.src;
      a.onended();
      return old !== a.src && !a.loop;
    }),
    true,
  );
  const boxes = await p.evaluate(() => {
    const r = (id) => {
      const b = document.getElementById(id).getBoundingClientRect();
      return { bottom: b.bottom, top: b.top, height: b.height };
    };
    return {
      chat: r("chat"),
      form: r("chatForm"),
      color: getComputedStyle(document.getElementById("teamAValue")).color,
    };
  });
  assert.ok(boxes.chat.bottom - boxes.form.bottom < 22);
  assert.equal(boxes.color, "rgb(255, 255, 255)");
  await p.mouse.move(1100, 700);
  await p.mouse.down();
  await p.waitForFunction(() =>
    ProjectWar.state.projectiles.some(
      (p) => p.unitId === "RGM_79_G" && p.slot === 5,
    ),
  );
  await p.screenshot({ path: "tmp/verification/cannon-polish.png" });
  await p.mouse.up();
  assert.deepEqual(errors, []);
  console.log(
    "PASS random menu/battle tracks, redeployment layout, bottom chat input, white score and visible cannon projectile",
  );
} finally {
  await b.close();
}

import { identify, startOffline } from "./browser-helpers.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath:
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  headless: true,
});
const p = await browser.newPage({ viewport: { width: 1920, height: 1080 } }),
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
      step = World.prototype.step;
    World.prototype.step = function (dt) {
      window.fixtureWorld = this;
      return step.call(this, dt);
    };
  });
  await startOffline(p);
  await p.click("#confirmDeployment");
  await p.waitForFunction(
    () => fixtureWorld.actors.get(ProjectWar.playerId)?.hp > 0,
  );
  assert.ok(
    await p.evaluate(
      () =>
        fixtureWorld.actors.get(ProjectWar.playerId).spawnProtectedUntil >
        fixtureWorld.time,
    ),
  );
  await p.waitForTimeout(200);
  await p.mouse.move(1100, 700);
  await p.mouse.down();
  await p.waitForTimeout(250);
  await p.mouse.up();
  await p.waitForFunction(
    () =>
      fixtureWorld.actors.get(ProjectWar.playerId).spawnProtectedUntil === 0,
  );
  await p.keyboard.down("d");
  await p.keyboard.down("Shift");
  await p.waitForTimeout(180);
  await p.keyboard.up("Shift");
  await p.keyboard.up("d");
  await p.waitForFunction(() =>
    document.querySelector(".heat.meter.boost").classList.contains("faded"),
  );
  await p.screenshot({ path: "tmp/verification/reticle-boost-cd.png" });
  await p.evaluate(() => {
    const w = fixtureWorld,
      me = w.actors.get(ProjectWar.playerId),
      others = [...w.actors.values()].filter((a) => a.id !== me.id);
    const text = CanvasRenderingContext2D.prototype.fillText;
    window.headLabels = [];
    CanvasRenderingContext2D.prototype.fillText = function (value, ...args) {
      if (String(value).includes("LABEL_"))
        headLabels.push({ text: String(value), color: this.fillStyle });
      return text.call(this, value, ...args);
    };
    others.forEach((a, i) => {
      w.equip(a, { unit: ["RGM_79", "RX_78_1", "MS_09"][i] });
      a.bot = false;
      a.team = i === 0 ? 0 : 1;
      a.name = "LABEL_" + i;
      a.x = me.x + (i - 1) * 220;
      a.y = me.y + 230;
      a.input = { ...a.input, fire: false, x: 0, y: 0 };
    });
  });
  await p.waitForTimeout(200);
  const labels = await p.evaluate(() => headLabels);
  assert.ok(labels.some((x) => x.text === "LABEL_0" && x.color === "#72c7ff"));
  assert.ok(labels.some((x) => x.text === "LABEL_1" && x.color === "#ff7d86"));
  assert.ok(labels.some((x) => x.text === "LABEL_2" && x.color === "#ff7d86"));
  await p.screenshot({ path: "tmp/verification/team-role-labels.png" });
  await p.evaluate(() => {
    const w = fixtureWorld,
      a = w.actors.get(ProjectWar.playerId),
      b = [...w.actors.values()].find((b) => b.team !== a.team);
    b.hp = 1;
    b.spawnProtectedUntil = 0;
    w.damage(b, a, ProjectWar.data.weapons[1], 0);
  });
  await p.waitForSelector("#killToast:not([hidden])");
  assert.match(await p.locator("#killToast").textContent(), /250/);
  await p.waitForTimeout(300);
  await p.screenshot({ path: "tmp/verification/kill-toast.png" });
  await p.evaluate(() => {
    fixtureWorld.match.gauge = [3200, 1500];
    fixtureWorld.match.remaining = 0.001;
  });
  await p.waitForSelector("#resultCutin:not([hidden])");
  assert.equal(await p.locator("#resultsOverlay").isVisible(), false);
  await p.waitForTimeout(700);
  await p.screenshot({ path: "tmp/verification/victory-cutin.png" });
  await p.waitForSelector("#resultsOverlay:not([hidden])");
  assert.equal(await p.locator("#resultTeams .result-team").count(), 2);
  assert.match(await p.locator("#resultTeams").textContent(), /3200 \/ 5000/);
  assert.ok(await p.locator("#returnLobby").isVisible());
  await p.screenshot({ path: "tmp/verification/victory-results.png" });
  await p.click("#returnLobby");
  await p.waitForFunction(() => ProjectWar.state === null);
  assert.ok(await p.locator("#openBattle").isVisible());
  await startOffline(p);
  await p.click("#confirmDeployment");
  await p.evaluate(() => {
    fixtureWorld.match.gauge = [0, 2000];
  });
  await p.waitForSelector("#resultCutin:not([hidden])");
  assert.equal(
    await p.locator("#resultCutin").getAttribute("data-result"),
    "loss",
  );
  await p.waitForTimeout(700);
  await p.screenshot({ path: "tmp/verification/defeat-cutin.png" });
  assert.deepEqual(errors, []);
  console.log(
    "PASS protection cancellation, boost CD, reticle, kill toast, victory/defeat cutin, result strength bars and host early lobby return",
  );
} finally {
  await browser.close();
}

import { identify, startOffline } from "./browser-helpers.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath:
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  headless: true,
});
try {
  const page = await browser.newPage({
      viewport: { width: 1920, height: 1080 },
    }),
    errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const boot = async () => {
    await page.goto("file:///F:/ProjectWar/client.html");
    await page.waitForFunction(
      () =>
        window.ProjectWar?.data &&
        !document.querySelector("#launch").disabled,
    );
  await identify(page);
  };
  const player = () =>
    page.evaluate(() =>
      ProjectWar.state.actors.find((a) => a.id === ProjectWar.playerId),
    );
  for (const [unit, kit, hp, slot] of [
    ["MS_06F", "bazooka", 19000, 3],
    ["RGM_79_G", "missile_launcher", 31500, 6],
    ["MS_09", "machine_gun", 31500, 3],
  ]) {
    await boot();
    await page.click('[data-section="base"]');
    await page.click('[data-page="storage"]');
    assert.equal(await page.locator(".storage-card:not(.empty)").count(), 6);
    await page.click(`[data-unit-id="${unit}"]`);
    await page.selectOption("#weaponKit", kit);
    assert.equal(
      await page
        .locator(
          "#defaultMain,#equipSecondary,#saveLoadout,#hangarRoom,.custom-roster",
        )
        .count(),
      0,
    );
    assert.ok((await page.locator("#armamentList article").count()) >= 3);
    assert.ok(
      await page
        .locator(".unit-stage")
        .evaluate((e) =>
          getComputedStyle(e).backgroundImage.includes("data:image/webp"),
        ),
    );
    const still = await page
      .locator("#hangarPreview")
      .evaluate((c) => c.toDataURL());
    await page.waitForTimeout(200);
    assert.equal(
      await page.locator("#hangarPreview").evaluate((c) => c.toDataURL()),
      still,
    );
    await page.screenshot({ path: `tmp/verification/${unit}-customize.png` });
    await boot();
    await page.click('[data-section="base"]');
    await page.click('[data-page="hangar"]');
    assert.equal(await page.inputValue("#weaponKit"), kit);
    await startOffline(page);
  await page.click("#confirmDeployment");
    await page.waitForFunction(() => ProjectWar.state?.actors.length === 4);
    assert.equal((await player()).unitId, unit);
    assert.equal((await player()).hp, hp);
    assert.equal((await player()).slot, slot);
    await page.mouse.move(960, 200);
    await page.mouse.down();
    await page.waitForTimeout(800);
    await page.mouse.up();
    assert.ok((await player()).lastShot[slot] >= 0);
    await page.keyboard.press("1");
    await page.waitForTimeout(500);
    assert.equal((await player()).slot, 0);
    await page.mouse.down();
    await page.waitForTimeout(80);
    await page.mouse.up();
    assert.equal((await player()).attack?.slot, 0);
    await page.waitForTimeout(1500);
    await page.keyboard.press("2");
    await page.waitForTimeout(600);
    await page.keyboard.press("q");
    await page.waitForTimeout(200);
    assert.equal((await player()).secondaryEnabled, unit === "MS_09");
    await page.keyboard.press("e");
    await page.waitForTimeout(100);
    assert.equal((await player()).attack?.skill, true);
    await page.screenshot({ path: `tmp/verification/${unit}-battle.png` });
    assert.deepEqual(errors, []);
  }
  await boot();
  await page.click('[data-section="base"]');
  await page.click('[data-page="storage"]');
  await page.click('[data-unit-id="MS_06F"]');
  assert.equal(await page.inputValue("#weaponKit"), "bazooka");
  console.log(
    "PASS: three new units customize, auto-save per-model kits, remain static, fire, melee, Q, skill and render without errors",
  );
} finally {
  await browser.close();
}

export async function identify(page) {
  await page.waitForFunction(
    () =>
      window.ProjectWar?.data && !document.querySelector("#launch").disabled,
  );
  if (await page.locator("#playerIdentity").isVisible()) {
    await page.fill("#identityInput", "TestPilot");
    await page.click("#identityForm button");
  }
}
export async function startOffline(page, bots = 3) {
  await identify(page);
  await page.click('[data-section="lobby"]');
  await page.click("#openBattle");
  await page.click("#createOfflineRoom");
  await page.click("#confirmCreateRoom");
  for (let i = 0; i < bots; i++) await page.click("#addEnemyAI");
  await page.click("#sortie");
}

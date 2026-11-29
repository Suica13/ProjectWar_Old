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

export async function startTraining(page,mapId){await page.click('#openTraining');await page.waitForSelector('#trainingMapPicker[open]');await page.locator(mapId?'#trainingMapPicker [data-map="'+mapId+'"]':'#trainingMapPicker [data-map]').first().click();await page.waitForSelector('#sortieOverlay:not([hidden])');await page.click('#confirmDeployment');await page.waitForFunction(()=>ProjectWar.state?.actors.find(a=>a.id===ProjectWar.playerId)?.hp>0);}

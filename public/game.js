import {MapSurfaces} from './map-surfaces.js';
import {presentationSnapshot} from './actor-interest.js';
import {setHidden,setDisabled} from './ui-state.js';
import {BattlePerformance} from './battle-performance.js';
import {threadedWorld} from './worker-world.js';
import {paddedView,inPresentationView,circleInView,graphicsProfile,adjustedRenderQuality,PresentationCadence} from './graphics-quality.js';
import {isRepairing} from './repair-state.js';
import {formationEligibility} from './formation-rules.js';
import {smoothAltitudeZoom,localCameraActor} from './altitude-camera.js';
import {FlightAirflow,drawFlightClouds,aboveClouds} from './flight-airflow.js';
const flightAirflow=new FlightAirflow();
import {factionRules,allowedInFactionBattle} from './faction-rules.js';
import {aiUnitCandidates} from './ai.js';
import {updateClashHUD,drawClashSparks} from './melee-clash-ui.js';
import {translate,installLocalization} from './i18n.js';
import {serverMessage} from './player-labels.js';
import {phaseSpec,phaseActive,cloakSpec} from './phase-shift.js';
import {updateShipPanel} from './ship-fire-control-ui.js';
import {organizeSettings} from './settings-panel.js';
import {drawWeaponAimRings} from './weapon-aim-rings.js';
import {MeleeTrails} from './melee-trails.js';
const meleeTrails=new MeleeTrails();
import {drawShieldBoxes} from './shield-hitbox.js';
import {renderInterest} from './render-interest.js';
import {drawTreeCanopies,aboveTreeCanopy} from './map-chunks.js';
import {pvpMapById} from './pvp-map-catalog.js';
import {drawEnvironmentActor,drawEnvironmentShadows,clearActorComposites} from './actor-composite.js';
import {isSubmerged,waterAt} from './water-map.js';
import {WaterEnvironment} from './water-environment.js';
const waterEnvironment=new WaterEnvironment();
import {mountAvatar,savedAvatar} from './player-avatar.js';
import {NEWCITY_MAP} from './newcity-map.js';
import './developer-handoff.js';
import {trainingMapPicker} from './training-map-picker.js';
import {BattleGL} from './battle-gl.js';
import {TrainingEditor} from './training-editor.js';
import {TrainingWorld,TrainingPanel} from './training.js';
import {isDeveloperBuild} from './unit-editor.js';
let trainingPanel,trainingEditor;
import {installRotationLock} from './rotation-lock.js';
import {isSniper,drawSniperScope,SCOPE_FOLLOW,scopePanTarget} from './sniper-scope.js';
let scopeSlot=null;
import {drawArtilleryWarnings} from './artillery.js';
import {TacticalMap} from './tactical-map.js';
let tacticalMap,artilleryRequest=null;
import {AbilityPresentation} from "./ability-presentation.js";
import {systemAbility,flightAbility,transformAbility} from "./unit-abilities.js";
import {drawDeathTransition} from "./death-transition.js";
import { ENTRY_STYLES, LANDING_SETTLE, presentEntry } from "./entry-animation.js";
import { weaponEnergyBlocked,weaponNeedsReload,hasFiniteMagazine,secondarySlots } from "./catalog.js";
import { roomCapacity, teamCapacity, mapFitsPlayers } from "./room-limits.js";
import { restoreState, restoreFlightState } from "./state-stream.js";
import {drawMapMarker,mapMarkers,drawBaseZone,baseZoneRadius} from "./map-markers.js";
import { inLockView, MIN_ZOOM, boundedViewAim, drawLockFrame, drawMotionFeedback } from "./combat-view.js";
import { SnapshotTimeline, LocalMotion } from "./network-motion.js";
import { ProjectileTrails } from "./projectile-trails.js";
import { TouchControls } from "./touch-controls.js";
import {UnitLabels} from './unit-labels.js';
const unitLabels=new UnitLabels();
import { Spectator } from "./spectator.js";
import { loadBattleMap, drawBattleMap, scaledMap, warmBattleMap } from "./battle-map.js";
import { settings, volume, saveSettings } from "./settings.js";
import { unitData, mainSlots, weaponSlotNumber, formationLoadouts } from "./catalog.js";
import {
  World,
  weaponTuning,
  lockAimPoint,
  TUNING,
  wrap,
} from "./simulation.js";
import { aimingPosition, muzzlePosition, drawActor, loadImages } from "./skeleton.js";
import { loadEffects, CombatEffects, drawProjectile, drawSpawnProtection } from "./effects.js";
import { BattleAudio } from "./audio.js";
import { assetUrl, loadUnitData, serverAddress } from "./assets.js";
import { BaseUI, primarySlot } from "./base-ui.js";
import { SortieUI } from "./sortie-ui.js";
import { LobbyUI } from "./lobby-ui.js";
import { randomBot,adaptBotLoadout } from "./ai.js";
import { serverEndpoint } from "./assets.js";
let lobbyUI,
  botSerial = 0,
  pingAt = 0,
  onlinePlayers = 0,
  serverPing = null;
let sortieUI;
function softwareGraphics() {
  const probe = document.createElement("canvas").getContext("webgl");
  if (!probe) return true;
  try {
    const info = probe.getExtension("WEBGL_debug_renderer_info");
    return !!info && /swiftshader|llvmpipe|softpipe|software rasterizer|basic render/i.test(probe.getParameter(info.UNMASKED_RENDERER_WEBGL));
  } finally {
    probe.getExtension("WEBGL_lose_context")?.loseContext();
  }
}
const softwareRenderer = softwareGraphics();
const $ = (id) => document.getElementById(id),
  canvas = $("game"),
  displayContext = canvas.getContext("2d",{alpha:true,willReadFrequently:softwareRenderer}),
  view = $("viewport");
const deathCanvas=document.createElement('canvas');deathCanvas.width=1920;deathCanvas.height=1080;deathCanvas.className='death-transition';deathCanvas.hidden=true;view.append(deathCanvas);const deathContext=deathCanvas.getContext('2d');
const abilityPresentation=new AbilityPresentation(view);
const battlePerformance=new BattlePerformance(view);
let ctx = displayContext, rasterCanvas, rasterTried = false, rasterBaseline = 0;
const gpuCanvas=document.createElement('canvas');gpuCanvas.id='battleGL';gpuCanvas.setAttribute('aria-hidden','true');canvas.before(gpuCanvas);
let battleGL=null,graphicsError=null;
let onscreenActors=0;
const forceCanvas=new URLSearchParams(location.search).get('renderer')==='canvas';
let availableGL=null;
function selectWorldRenderer(){
  if(!forceCanvas&&settings.worldRenderer==='webgl'&&!availableGL&&!graphicsError){
    try{
      availableGL=new BattleGL(gpuCanvas,{mobile:matchMedia('(pointer:coarse)').matches,
        onLost:()=>{gpuCanvas.hidden=true;},
        onRestored:()=>{gpuCanvas.hidden=availableGL!==battleGL;}});
    }catch(error){graphicsError=error.message;}
  }
  battleGL=!forceCanvas&&settings.worldRenderer==='webgl'?availableGL:null;
  if(battleGL)battleGL.trimSprites=settings.trimSprites;
  gpuCanvas.hidden=!battleGL||battleGL.lost;
}
selectWorldRenderer();

let sampleStart = 0, sampleFrames = 0, slowFrames = 0;
let W = 1920, H = 1080;
const anchor = { x: 960, y: 640 };
let scale = 1;
let mapCanvas=null,defaultBattleMap;
const mapSurfaces=new MapSurfaces(loadBattleMap);
async function applyRoomMap(mapId){const map=pvpMapById(mapId)||NEWCITY_MAP;if(!map)return;
 if(mapCanvas&&data.battleMap===map&&$('roomMapPreview').dataset.mapId===map.id)return;
 const canvas=await mapSurfaces.get(map);
 setBattleMap(map,canvas);
 const preview=$('roomMapPreview');preview.dataset.mapId=map.id;const ctx=preview.getContext('2d'),ratio=Math.min(preview.width/canvas.width,preview.height/canvas.height);ctx.fillStyle='#0b1c25';ctx.fillRect(0,0,preview.width,preview.height);ctx.drawImage(canvas,(preview.width-canvas.width*ratio)/2,(preview.height-canvas.height*ratio)/2,canvas.width*ratio,canvas.height*ratio);$('roomMapName').textContent=map.name||'默认城市';$('roomFooterSummary').textContent='阵营战 / '+(map.name||'默认城市');
}

function setBattleMap(map,canvas){waterEnvironment.clear();audio?.setUnderwater(false);data.battleMap=map;mapCanvas=canvas;radarTerrain=null;if(tacticalMap){tacticalMap.terrain=canvas;tacticalMap.close();}if(sortieUI)sortieUI.mapCanvas=canvas;}
let cameraZoom = 0.5, cameraBaseZoom = 0.5, cameraHeightFactor = 1;
const cameraPan = { x: 0, y: 0 };
const pointerAim = { x: 960, y: 380 };
let mousePointer=null,touchAimAngle=null,pointerRect=null;
addEventListener("scroll",()=>{pointerRect=null;},true);
globalThis.visualViewport?.addEventListener("resize",()=>{pointerRect=null;});
globalThis.visualViewport?.addEventListener("scroll",()=>{pointerRect=null;});
function syncMousePointer(){
  if(!mousePointer)return;
  const rect=pointerRect??=canvas.getBoundingClientRect();if(!rect.width||!rect.height){pointerRect=null;return;}
  pointerAim.x=Math.max(0,Math.min(W,(mousePointer.x-rect.left)*W/rect.width));
  pointerAim.y=Math.max(0,Math.min(H,(mousePointer.y-rect.top)*H/rect.height));
}
const spectator = new Spectator();
let cameraAnchor = null;
const cursor = { x: 960, y: 380 };
let renderQuality = 1, qualityAt = 0;
function resizeSurface() {
  const ratio = Math.min(1, scale * (devicePixelRatio || 1)) * renderQuality;
  const width = Math.max(1, Math.round(W * ratio)), height = Math.max(1, Math.round(H * ratio));
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  if (ctx !== displayContext && (rasterCanvas.width !== width || rasterCanvas.height !== height)) {
    rasterCanvas.width = width;
    rasterCanvas.height = height;
  }
  // Keep the HUD and pointer mapping at the existing resolution. Only the
  // WebGL framebuffer uses the optional high-density display limit.
  const worldRatio=settings.limitWorldPixels?Math.min(ratio,scale*renderQuality):ratio;
  const worldWidth=Math.max(1,Math.round(W*worldRatio)),worldHeight=Math.max(1,Math.round(H*worldRatio));
  if(gpuCanvas.width!==worldWidth||gpuCanvas.height!==worldHeight){
    gpuCanvas.width=worldWidth;gpuCanvas.height=worldHeight;
  }
  ctx.setTransform(width / W, 0, 0, height / H, 0, 0);
}
function useRasterSurface(enable) {
  if (enable && !rasterCanvas) {
    rasterCanvas = document.createElement("canvas");
    rasterCanvas.className = "battle-raster";
    rasterCanvas.setAttribute("aria-hidden","true");
    canvas.after(rasterCanvas);
  }
  if (rasterCanvas) rasterCanvas.hidden = !enable;
  canvas.style.opacity = enable ? "0" : "";
  ctx = enable ? rasterCanvas.getContext("2d",{alpha:false,willReadFrequently:true}) : displayContext;
  resizeSurface();
}
function resize() {
  pointerRect=null;
  const width = document.documentElement.clientWidth;
  const height = document.documentElement.clientHeight;
  const desktopMenu = matchMedia("(hover:hover) and (pointer:fine)").matches && !document.getElementById("start").hidden;
  scale = desktopMenu ? 1 : Math.min(width / 1920, height / 1080);
  W=width/scale;H=height/scale;
  view.style.width=`${W}px`;view.style.height=`${H}px`;
  canvas.dataset.logicalWidth=String(W);canvas.dataset.logicalHeight=String(H);
  anchor.x=W/2;anchor.y=H*(640/1080);
  resizeSurface();
  view.style.transform = `scale(${scale})`;
  view.style.position = "fixed";
  view.style.margin = "0";
  view.style.transformOrigin = "0 0";
  view.style.left = `${(width - W * scale) / 2}px`;
  view.style.top = `${(height - H * scale) / 2}px`;
}
new MutationObserver(resize).observe(document.getElementById("start"), {attributes:true,attributeFilter:["hidden"]});
addEventListener("resize", resize);
resize();
let data,
  base,
  images,
  effectImages,
  effects,
  projectileTrails,
  audio,
  state = null,
  received = 0,
  id = null,
  ws = null,
  started = false,
  slot = 1,
  aim = -Math.PI / 2,
  lock = null,
  mouseDown = false,
  retry = null;
const keys = new Set();
const timeline = new SnapshotTimeline();
let localMotion = null, hudAt = 0, lastHudState, lastEffectsState;
let visualTime = 0,
  lastFrame = performance.now(),
  fps = 60;
function resetInput() {
  scopeSlot=null;
  clearPads();
  keys.clear();
  mouseDown = false;
  audio?.silence();
}
let localWorld = null,
  localAccumulator = 0,
  room = null;
const music = new Audio();
music.volume = 0.25;
let musicTrack = null;
let musicMode = null;
function randomTrack(tracks) {
  const choices = tracks.filter((track) => track !== musicTrack);
  return choices[Math.floor(Math.random() * choices.length)] || tracks[0];
}
function playMusic(index) {
  const select = $("musicSelect");
  select.replaceChildren(
    ...data.music.map((track, i) => {
      const option = document.createElement("option");
      option.value = i;
      option.textContent = track.split("/").pop().replace(".mp3", "");
      return option;
    }),
  );
  musicTrack = index == null ? randomTrack(data.music) : data.music[index];
  musicMode = "battle";
  select.value = String(data.music.indexOf(musicTrack));
  music.loop = false;
  music.src = assetUrl(musicTrack);
  music.play().catch(() => {});
}
function playMenuMusic(next = false) {
  if (!data?.menuMusic || started) return;
  if (musicMode !== "menu" || next) {
    const tracks = Array.isArray(data.menuMusic)
      ? data.menuMusic
      : [data.menuMusic];
    musicTrack = randomTrack(tracks);
    musicMode = "menu";
    music.src = assetUrl(musicTrack);
  }
  music.loop = false;
  music.play().catch(() => {});
}
document.addEventListener("pointerdown", () => {
  if (!started && music.paused) playMenuMusic();
});
music.onended = () => (started ? playMusic() : playMenuMusic(true));
$("musicSelect").onchange = () => playMusic(Number($("musicSelect").value));
function openSettings() {
  if(performanceScenario)performanceScenario=null;
  frameCapture.open(started,!started&&!room&&!ws&&!!images);
  resetInput();
  send();
  $("leaveBattle").hidden = !started;
  $("musicSelect").disabled = !started;
  $("battleMenu").showModal();
}
$("shellSettings").onclick = openSettings;
for (const [key, label] of Object.entries({
  master: "\u603b\u97f3\u91cf",
  music: "\u97f3\u4e50",
  sfx: "\u6218\u6597\u97f3\u6548",
  footsteps: "\u811a\u6b65\u4e0e\u843d\u5730",
  propulsion: "\u63a8\u8fdb\u5668",
})) {
  const row = document.createElement("label");
  const text = document.createElement("span");
  text.textContent = label;
  const input = document.createElement("input");
  input.type = "range";
  input.min = 0;
  input.max = 1;
  input.step = 0.01;
  input.value = settings[key];
  input.id = `volume-${key}`;
  input.oninput = () => {
    settings[key] = Number(input.value);
    saveSettings();
    music.volume = volume("music");
  };
  row.append(text, input);
  $("audioSettings").append(row);
}
const entryRow=document.createElement("label"),entryLabel=document.createElement("span"),entrySelect=document.createElement("select");
entryLabel.textContent="\u5165\u573a\u6f14\u51fa";entrySelect.id="entryStyle";
for(const [key,value] of Object.entries(ENTRY_STYLES)){const option=document.createElement("option");option.value=key;option.textContent=value.name;entrySelect.append(option);}
entrySelect.value=settings.entryStyle;entrySelect.onchange=()=>{settings.entryStyle=entrySelect.value;saveSettings();};entryRow.append(entryLabel,entrySelect);$("audioSettings").after(entryRow);
music.volume = volume("music");
const particleRow=document.createElement('label'),particleLabel=document.createElement('span'),particleSwitch=document.createElement('input');
particleLabel.textContent='\u7c92\u5b50\u7279\u6548';particleSwitch.type='checkbox';particleSwitch.id='particleEffects';particleSwitch.checked=settings.particles;
particleSwitch.onchange=()=>{settings.particles=particleSwitch.checked;saveSettings();if(!settings.particles)effects?.particles.clear();};
particleRow.append(particleLabel,particleSwitch);$('dynamicShadows').closest('label').after(particleRow);
const debugRow=document.createElement('label'),debugLabel=document.createElement('span'),debugSwitch=document.createElement('input');
 debugLabel.textContent='调试 · 盾牌实际防御判定盒';debugSwitch.type='checkbox';debugSwitch.id='debugHitboxes';debugSwitch.checked=settings.debug;debugSwitch.onchange=()=>{settings.debug=debugSwitch.checked;saveSettings();};debugRow.append(debugLabel,debugSwitch);particleRow.after(debugRow);
installRotationLock($("battleMenu"));
$("dynamicShadows").checked = settings.shadows;
$("dynamicShadows").onchange = (e) => {
  settings.shadows = e.target.checked;
  saveSettings();
};
const frameCapture=organizeSettings($("battleMenu"),()=>started&&state?{
  recordedAt:new Date().toISOString(),build:document.querySelector('meta[name="application-version"]')?.content,map:data.battleMap?.id,quality:settings.graphicsQuality,
  simulation:localWorld?.training?'training':localWorld?.remote?'worker':localWorld?'main':'network',
  backend:battleGL&&!battleGL.lost?'webgl':'canvas2d',trimSprites:settings.trimSprites,userAgent:navigator.userAgent,
  initialSurface:battleGL&&!battleGL.lost?[gpuCanvas.width,gpuCanvas.height]:[canvas.width,canvas.height],
  hudSurface:[canvas.width,canvas.height],devicePixelRatio:window.devicePixelRatio,limitWorldPixels:settings.limitWorldPixels,
  shadows:settings.shadows,particles:settings.particles
}:null,resizeSurface,()=>{
  const previous=battleGL;
  selectWorldRenderer();
  if(previous!==battleGL){
    useRasterSurface(false);rasterTried=false;rasterBaseline=0;sampleStart=0;
  }
},startPerformanceScenario);
installLocalization();
const blocked = () =>
  (localWorld ? state?.actors.find(a=>a.id===id)?.entryActive : localMotion?.settleEntry(id,performance.now(),timeline.presentationTime(performance.now()))?.entryActive) ||
  (state?.match.phase && state.match.phase!=="active") ||
  trainingPanel?.dialog.open || trainingEditor?.open ||
  reconnecting ||
  !started ||
  !sortieUI?.panel.hidden ||
  state?.match.ended ||
  state?.actors.find((a) => a.id === id)?.hp <= 0 ||
  $("inspector").open ||
  $("battleMenu").open ||
  document.activeElement?.tagName === "INPUT";
const touchScreen = matchMedia("(any-pointer: coarse)");
const touchControls = new TouchControls({
  canvas,
  layer: $("touchControls"),
  blocked,
  onChange: () => send(),
  onAim: (angle) => {
    mousePointer=null;touchAimAngle=angle;
    aim = angle;
    pointerAim.x = anchor.x + 300 * Math.cos(aim);
    pointerAim.y = anchor.y + 300 * Math.sin(aim);
  },
  onLock: () => toggleLock(),
  onAction: action => {
    const me=state?.actors.find(a=>a.id===id);if(!me)return;
    if(action==='cycleMain'){const slots=mainSlots(unitData(data,me),me.kit);if(slots.length)slot=slots[(slots.indexOf(slot)+1)%slots.length];}
    if(action==='training'&&localWorld?.training){resetInput();trainingPanel.toggle();}
    if(action==='map'){resetInput();tacticalMap.show(null);tacticalMap.update(state,me);}
    if(action==='zoomIn'||action==='zoomOut'){cameraBaseZoom=Math.max(MIN_ZOOM,Math.min(1.25,cameraBaseZoom*(action==='zoomIn'?1.2:1/1.2)));cameraZoom=cameraBaseZoom*cameraHeightFactor;}
  },
});
const touch = touchControls.input;
function clearPads() {
  touchControls.clear();
}
function transmit(msg) {
  if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
}
let lastEdge = "", lastInputAt = -Infinity;
function send() {
  const author=state?.actors.find(a=>a.id===id);
  const self=author&&!localWorld?localMotion?.render(author,performance.now())||author:author;
  if(touch.secondary&&!blocked()&&!tacticalMap?.open){const model=unitData(data,self),weapon=model.weapons[self?.secondarySlot];if(data.battleMap?.environment!=='space'&&weapon?.mortar&&self.ammo[self.secondarySlot]>0){touch.secondary=false;tacticalMap.show({slot:self.secondarySlot,...weapon.mortar});tacticalMap.update(state,self);}}
  if((mouseDown||touch.fire)&&self&&!blocked()&&!tacticalMap?.open){const weapon=unitData(data,self).weapons[slot];if(data.battleMap?.environment!=='space'&&weapon?.mortar&&self.ammo[slot]>0){mouseDown=false;touch.fire=false;tacticalMap.show({slot,...weapon.mortar});tacticalMap.update(state,self);}}
  const active = !blocked()&&!tacticalMap?.open;
  const input = {
    type: "input",
    vehicleKeyboard:!touch.x&&!touch.y,
    view:cameraAnchor?{x:cameraAnchor.x+cameraPan.x,y:cameraAnchor.y+cameraPan.y,width:W/cameraZoom,height:H/cameraZoom}:null,
    artillery:artilleryRequest,
    boostSystem:active&&(touch.boostSystem||keys.has("KeyH")),
    x: active
      ? touch.x || Number(keys.has("KeyD")) - Number(keys.has("KeyA"))
      : 0,
    y: active
      ? touch.y || Number(keys.has("KeyS")) - Number(keys.has("KeyW"))
      : 0,
    aim,
    aimX: (self?.x||0)+(cursor.x-anchor.x)/cameraZoom+cameraPan.x,
    aimY: (self?.y||0)+(cursor.y-anchor.y)/cameraZoom+cameraPan.y,
    aimZoom:cameraZoom,
    slot,
    fire: active && (mouseDown || touch.fire),
    scoped:active&&scopeSlot===slot,
    boost:
      active &&
      (touch.boost || keys.has("ShiftLeft") || keys.has("ShiftRight")),
    guard: active && (touch.guard || keys.has("Space")),
    reload: active && (touch.reload || keys.has("KeyR")),
    secondary: active && (touch.secondary || keys.has("KeyQ")),
    cycleSecondary:active&&(touch.cycleSecondary||keys.has("Tab")),
    transform:active&&(touch.transform||keys.has("KeyT")),
    skill: false,
    system: active && (touch.system || keys.has("KeyF")),
    flight: active && (touch.flight || keys.has("KeyG")),
    lock,
    viewX: cameraPan.x, viewY: cameraPan.y,
  };
  if (localWorld) localWorld.input(id, input);
  else if (started) {
    if (ws?.readyState !== WebSocket.OPEN) return;
    const now = performance.now();
    const edge = [input.artillery?.nonce,input.boostSystem,input.x,input.y,input.slot,input.fire,input.scoped,input.boost,input.guard,input.reload,input.secondary,input.cycleSecondary,input.transform,input.skill,input.system,input.flight,input.lock].join("|");
    input.seq = localMotion?.input(id, input, now);
    if (edge === lastEdge && (now - lastInputAt < 32 || ws.bufferedAmount > 4096)) return;
    lastEdge = edge;
    lastInputAt = now;
    input.pilot=localMotion?.packet(id);
    transmit(input);
  }
}
function resetBattlePresentation() {
  performanceScenario=null;
  frameCapture.end('battle-reset');battlePerformance.reset();unitLabels.clear();clearActorComposites();
  acceptedDeployment=null;
  waterEnvironment.clear();audio?.setUnderwater(false);
  tacticalMap?.close();artilleryRequest=null;abilityPresentation.clear();
  view.classList.remove("battle-hud-ready");
  useRasterSurface(false);battleGL?.clear();
  for (const surface of [canvas, rasterCanvas].filter(Boolean)) {
    const brush = surface.getContext("2d");
    brush.save(); brush.setTransform(1,0,0,1,0,0);
    brush.fillStyle = "#000"; brush.fillRect(0,0,surface.width,surface.height); brush.restore();
  }
  $("notice").textContent = "";
  $("death").hidden = true;
  deathCanvas.hidden=true;deathContext.clearRect(0,0,1920,1080);effects?.clearMotion();
  effects?.events.clear(); effects?.smoke.clear(); effects?.seen.clear();
  projectileTrails?.clear(); meleeTrails.clear(); audio.silence();
  sortieUI?.close();
  lastHudState = lastEffectsState = undefined; hudAt = 0;
  spectator.target = spectator.death = cameraAnchor = null;
  cameraZoom=cameraBaseZoom=.5;cameraHeightFactor=1;
  cameraPan.x = cameraPan.y = 0;
  lock = null; resetInput();
}
function begin(resuming = false) {
  resetBattlePresentation();
  if (!resuming) {
    state = null; pendingFrame = null; timeline.reset();
    localMotion?.reset(); visualTime = 0;
  }
  started = true;
  document.getSelection()?.removeAllRanges();
  $("start").hidden = true;
  audio.unlock().catch(console.error);
  playMusic();
  useRasterSurface(false);
  rasterTried = false; rasterBaseline = 0; sampleStart = 0;
  sortieUI.selected = base.profile.unit;
  meleeTrails.clear();
  sortieUI.close();
  sortieUI.selectedIndex = undefined;
}
let acceptedDeployment=null;
let radarContacts=new Map();
function acceptState(msg) {
  const after=msg.actors?.find(a=>a.id===id);
  const epoch=after?.hp>0&&after.deployedAt!=null?after.id+':'+after.unitId+':'+after.deployedAt:null;
  if(epoch&&epoch!==acceptedDeployment){acceptedDeployment=epoch;slot=after.slot;resetInput();}
  state = msg;
  received = performance.now();
  if (!localWorld) {
    radarContacts.clear();
    for(const actor of msg.actors)if(actor.contactOnly)radarContacts.set(actor.id,actor);
    const detail=presentationSnapshot(msg);
    timeline.push(detail, received);
    localMotion ??= new LocalMotion(data);
    localMotion.accept(detail, id, received);
  }
  if (lock && !state.actors.some((a) => a.id === lock && a.hp > 0)) lock = null;
}
let chatUntil = 0;
function refreshChat() {
  const editing = document.activeElement === $("chatInput");
  $("chat").classList.toggle("chat-editing", editing);
  $("chat").classList.toggle("chat-visible", started && (editing || performance.now() < chatUntil));
}
function chat(name, message) {
  const line = document.createElement("div");
  line.translate=false;
  if(name==='系统'){
    const label=document.createElement('span');label.textContent='系统';label.translate=true;
    const match=message.match(/^(.*) (加入了房间|退出了房间)$/);
    if(match){const who=document.createElement('span');who.textContent=match[1];who.translate=false;const action=document.createElement('span');action.textContent=' '+match[2];action.translate=true;line.translate=true;line.append(label,': ',who,action);}
    else line.textContent=`${translate(name)}: ${message}`;
  }else line.textContent = `${name}: ${message}`;
  $("chatLog").append(line);
  if (started) { chatUntil = performance.now() + 5300; audio?.notifyChat(); refreshChat(); }
  while ($("chatLog").children.length > 60) $("chatLog").firstChild.remove();
  $("chatLog").scrollTop = 99999;
  if ($("roomChatLog")) {
    $("roomChatLog").append(line.cloneNode(true));
    while ($("roomChatLog").children.length > 60)
      $("roomChatLog").firstChild.remove();
    $("roomChatLog").scrollTop = 99999;
  }
}
let reconnecting=false, resumeToken=null, reconnectTimer=null, reconnectSince=0, reconnectAttempt=0, lastPacket=0;
const reconnectPanel=document.createElement("div");
reconnectPanel.id="reconnectPanel";reconnectPanel.hidden=true;
reconnectPanel.innerHTML='<span></span><button type="button">\u8fd4\u56de\u5927\u5385</button>';
document.body.append(reconnectPanel);
reconnectPanel.querySelector("button").onclick=()=>leave();
function retryConnection(endpoint,presetName){
  if(!reconnecting){reconnecting=true;reconnectSince=Date.now();reconnectAttempt=0;resetInput();audio.silence();}
  if(Date.now()-reconnectSince>=60000){leave();$("menuNotice").textContent="\u91cd\u8fde\u8d85\u65f6\uff0c\u8bf7\u91cd\u65b0\u8fdb\u5165\u670d\u52a1\u5668";return;}
  reconnectPanel.hidden=false;
  reconnectPanel.querySelector("span").textContent="\u8fde\u63a5\u4e2d\u65ad\uff0c\u6b63\u5728\u91cd\u8fde\u2026";
  clearTimeout(reconnectTimer);
  reconnectTimer=setTimeout(()=>connect(endpoint,presetName,true),Math.min(5000,500*2**reconnectAttempt++));
}
function connect(address = $("serverAddress").value, presetName = null, retry = false) {
  let endpoint;
  try {
    endpoint = serverEndpoint(address);
  } catch (e) {
    $("serverStatus").textContent = e.message;
    return;
  }
  if(!retry){clearTimeout(reconnectTimer);reconnecting=false;resumeToken=null;reconnectPanel.hidden=true;}
  if (ws) {
    ws.onclose = null;
    ws.close();
  }
  $("menuNotice").textContent = "正在连接…";
  try {
    const target=new URL(endpoint);
    target.searchParams.set("stream","2");
    target.searchParams.set("actors","contacts");target.searchParams.set("contactHz","5");
    if(retry && resumeToken)target.searchParams.set("resume",resumeToken);
    ws = new WebSocket(target);
    const peer=ws;
    setTimeout(()=>{if(peer.readyState===WebSocket.CONNECTING)peer.close();},8000);
    $("serverStatus").textContent = "连接中…";
  } catch (e) {
    $("serverStatus").textContent = e.message;
    return;
  }
  ws.onopen = () => {
    lastPacket=performance.now();
    if(retry && resumeToken)return;
    transmit({ type: "list_rooms" });
    $("createRoom").disabled = $("refreshRooms").disabled = false;
    $("baseStatus").textContent =
      "已连接 · " + (presetName || new URL(endpoint).host);
    lobbyUI.connected(presetName || new URL(endpoint).host);
    base.go("lobby");
    room = null;
  if(base){base.roomRules=null;base.roomTeam=0;}
    $("roomPanel").hidden = true;
    $("roomEmpty").hidden = false;
    pingAt = performance.now();
    transmit({ type: "ping", sentAt:pingAt });
    localStorage.setItem("projectwar-server-address", $("serverAddress").value);
    $("menuNotice").textContent = "选择房间加入，或创建新房间";
  };
  let wireState = null;
  const connection = ws;
  let packetQueue=Promise.resolve();
  ws.onmessage = (e) => {packetQueue=packetQueue.then(async()=>{
    if (connection !== ws) return;
    lastPacket=performance.now();
    const m = JSON.parse(e.data);
    if(m.type === "resume_failed"){leave();$("menuNotice").textContent="\u91cd\u8fde\u5931\u8d25\uff1a\u539f\u4f1a\u8bdd\u5df2\u7ed3\u675f";return;}
    if(m.type === "resumed"){
      reconnecting=false;reconnectPanel.hidden=true;clearTimeout(reconnectTimer);resetInput();
      if(m.playing){
        if(!started)begin(true);
        started=true;$("start").hidden=true;
        const actor=state?.actors.find(a=>a.id===id);slot=actor?.slot??1;
        sortieUI.resume(state, actor);
      }else if(started)returnToRoom("room");
      else if(room)base.go("room");
    }
    if (m.type === "welcome") {
      id = m.id;resumeToken=m.token;
      timeline.reset();localMotion?.reset();
      if(!m.resumed){reconnecting=false;reconnectPanel.hidden=true;}
      effects.events.clear();
  effects.smoke.clear();
      projectileTrails?.clear(); meleeTrails.clear();
      effects.seen.clear();
      audio.silence();
    }
    if (m.type === "room") {
      const enteringRoom = !room || room.name !== m.name;
      room = m;
      await applyRoomMap(m.mapId);
      if (enteringRoom) base.go("room");
      const roomLabel=document.createElement('span');roomLabel.translate=false;roomLabel.textContent=m.name;$("menuNotice").replaceChildren(roomLabel);
      renderRoom(m);
    }
    if (m.type === "rooms") {
      base.rooms(m.rooms);
      onlinePlayers = m.onlinePlayers ?? 0;
      updateServerMetrics();
    }
    if (m.type === "pong") {
      serverPing = Math.round(performance.now() - (Number.isFinite(m.sentAt) ? m.sentAt : pingAt));
      updateServerMetrics();
    }
    if (m.type === "started") {
      wireState = null; pendingFrame = null;
      slot =
        base.profile.main === 0
          ? 0
          : (state?.actors.find((a) => a.id === id)?.primarySlot ??
            primarySlot(base.profile));
      begin();
    }
    if ((started || reconnecting) && (m.type === "state_full" || m.type === "state_patch")) {
      wireState = m.type === "state_full" ? m.state : (m.delta.flight ? restoreFlightState : restoreState)(wireState, m.delta);
      pendingFrame = { state: wireState, frame: m.frame, connection };
    }
    if (m.type === "state" && (started || reconnecting)) acceptState(m);
    if (m.type === "deployment" && m.ok) {
      slot = primarySlot({
        unit: sortieUI.selected,
        kit: sortieUI.kit(sortieUI.selected),
      });
      if(state?.match.phase!=="selection")sortieUI.panel.hidden = true;
    }
    if(m.type === "kicked"){
      room=null;$("roomPanel").hidden=true;$("roomEmpty").hidden=false;base.go("lobby");
      $("menuNotice").textContent="\u4f60\u5df2\u88ab\u623f\u4e3b\u79fb\u51fa\u623f\u95f4";transmit({type:"list_rooms"});
    }
    if (m.type === "returned") { wireState = null; returnToRoom(m.destination || "room"); }
    if (m.type === "chat") chat(m.name, m.text);
    if (m.type === "error") $("menuNotice").textContent = serverMessage(m.message);
  }).catch(error=>{console.error(error);$("menuNotice").textContent=error.message;});};
  ws.onclose = () => retryConnection(endpoint,presetName);
  ws.onerror = () =>
    ($("serverStatus").textContent = "连接失败，请检查服务器地址");
}
function leave(close = true) {
  if(lobbyUI){lobbyUI.members=null;lobbyUI.memberRoom=null;}
  trainingEditor?.close();trainingPanel?.close();
  if(defaultBattleMap&&mapCanvas)setBattleMap(defaultBattleMap,null);
  resetBattlePresentation();
  clearTimeout(reconnectTimer);reconnecting=false;resumeToken=null;reconnectPanel.hidden=true;
  if(close)transmit({type:"leave"});
  lobbyUI?.disconnected();
  sortieUI?.close();
  resetInput();
  started = false;
  useRasterSurface(false);
  localWorld?.terminate?.();localWorld = null;
  state = null;
  pendingFrame = null;
  timeline.reset();
  visualTime = 0;
  localMotion?.reset();
  lock = null;
  slot = 1;
  aim = -Math.PI / 2;
  room = null;
  if(base){base.roomRules=null;base.roomTeam=0;}
  music.pause();
  playMenuMusic();
  effects.events.clear();
  effects.smoke.clear();
  projectileTrails?.clear(); meleeTrails.clear();
  effects.seen.clear();
  $("start").hidden = false;
  $("death").hidden = true;
  $("roomPanel").hidden = true;
  $("roomEmpty").hidden = false;
  $("createRoom").disabled = $("refreshRooms").disabled = true;
  $("baseStatus").textContent = "离线 · 待命";
  base?.go("lobby");
  $("launch").hidden = false;
  $("battleMenu").close();
  $("notice").textContent = "";
  if (close && ws) {
    ws.onclose = null;
    ws.close();
  }
  ws = null;
}
$("launch").onclick = () => {
  audio.unlock();
  connect();
};
$("ready").onclick = () => {
  if (room?.host === id) return;
  const me=room?.players.find(p=>p.id===id);
  if(!me||(!me.ready&&!formationEligibility(data,formationLoadouts(data,me.loadout||{}),room.rules,me.team).available.length))return;
  if (room?.local) {
    const p = room.players.find((p) => p.id === id);
    p.ready = !p.ready;
    p.loadout = { ...base.profile };
    renderRoom(room);
  } else transmit({ type: "ready" });
};
function battleProfile({unit, kit, inventory, formation, formationKits, loadouts}) {
  return {unit, kit, inventory, formation, formationKits, loadouts};
}
function joinRoom(name, create = false) {
  transmit({
    type: "join",
    room: name,
    name: $("pilotName").value,
    avatar:savedAvatar(),
    create,
    loadout: battleProfile(base.profile),
  });
}
$("createRoom").onclick = () => joinRoom($("roomName").value, true);
$("refreshRooms").onclick = () => transmit({ type: "list_rooms" });
$("roomPanel").insertAdjacentHTML(
  "beforeend",
  '<section class="room-chat"><h3>房间通讯</h3><div id="roomChatLog"></div><form id="roomChatForm"><input id="roomChatInput" maxlength="180" placeholder="输入房间消息"><button>发送</button></form></section>',
);
$("roomChatForm").onsubmit = (e) => {
  e.preventDefault();
  const text = $("roomChatInput").value.trim();
  if (text) {
    if (room?.local) chat($("pilotName").value, text);
    else transmit({ type: "chat", text });
  }
  $("roomChatInput").value = "";
};
$("sortie").onclick = () =>
  room?.local ? startLocal() : transmit({ type: "start" });
$("leaveRoom").onclick = () => {
  transmit({ type: "leave" });
  room = null;
  if(base){base.roomRules=null;base.roomTeam=0;}
  $("roomPanel").hidden = true;
  $("roomEmpty").hidden = false;
  base.go("lobby");
  transmit({ type: "list_rooms" });
};
$("leaveBattle").onclick = () => leave();
function renderRoom(m) {
  $("roomPanel").hidden = false;
  $("roomEmpty").hidden = true;
  if(base){base.roomRules=m.rules;base.roomTeam=m.players.find(p=>p.id===id)?.team??0;if(!$("formationCards").closest("[hidden]"))base.formation();}
  lobbyUI?.room(m, id);
  const unavailable=p=>!formationEligibility(data,formationLoadouts(data,p.loadout||{}),m.rules,p.team).available.length;
  const localPlayer=m.players.find(p=>p.id===id);
  $("ready").disabled=!localPlayer||(!localPlayer.ready&&unavailable(localPlayer));
  $("sortie").disabled =
    m.players.some(p=>!p.bot&&unavailable(p)) ||
    m.host !== id ||
    !m.players.every((p) => !p.disconnected && (p.id === m.host || p.ready)) ||
    m.playing;
  $("ready").hidden = m.host === id;
  $("sortie").hidden = m.host !== id;
  const isReady=!!m.players.find((p)=>p.id===id)?.ready;
  $("ready").classList.toggle('is-ready',isReady);
  $("ready").setAttribute('aria-pressed',String(isReady));
  $("ready").textContent=isReady?'✓ 已准备 · 点击取消':'准备';
}
function updateServerMetrics() {
  $("serverMetrics").textContent =
    `在线玩家 ${onlinePlayers}　延迟 ${serverPing == null ? "—" : serverPing + " ms"}`;
}
async function createOfflineRoom(name, botCount = 0) {
  leave();
  id = "local-pilot";
  room = {
    local: true,
    rules:factionRules(),
    mapId: NEWCITY_MAP.id,
    name,
    host: id,
    playing: false,
    players: [
      {
        id,
        name: $("pilotName").value || id,
        avatar:savedAvatar(),
        team: 0,
        ready: false,
        loadout: { ...base.profile },
      },
    ],
  };
  for (let i = 0; i < botCount; i++)
    room.players.push(randomBot(data, ++botSerial,1,Math.random,data.battleMap,factionRules(room.rules)));
  await applyRoomMap(NEWCITY_MAP.id);
  renderRoom(room);
  base.go("room");
}
function startLocal() {
  if (!room?.local || !room.players.every((p) => p.id === room.host || p.ready))
    return;
  if(!mapFitsPlayers(room.players,room.mapId))return;
  const rules=factionRules(room.rules);
  if(room.players.some(p=>!p.bot&&!formationEligibility(data,formationLoadouts(data,p.loadout),rules,p.team).available.length)){chat('系统','编组中没有符合房间规则的可用单位');return;}
  if(room.players.some(p=>p.bot&&!aiUnitCandidates(data,data.battleMap,rules,p.team).length)){chat('系统','当前子模式没有可用的AI单位');return;}
  localWorld = new World(data, false, data.battleMap);
  localWorld.match.factionRules=rules;
  for (const p of room.players) {
    if(p.bot)adaptBotLoadout(data,p,data.battleMap,rules);
    const a = localWorld.add(p.id, !!p.bot);
    a.team = p.team;
    localWorld.equip(a, p.loadout);
    a.name = p.name;
    localWorld.awaitDeployment(a);
    if (p.bot) localWorld.deploy(a.id, p.loadout);
  }
  localWorld.beginIntro();
  slot = localWorld.actors.get(id).slot;
  room.playing = true;
  const simulation=localWorld;
  simulation.muzzle = (a, s) => muzzlePosition(data, a, s, simulation.time, TUNING.scale);
  localWorld=threadedWorld(simulation);
  localAccumulator = 0;
  begin();
  acceptState(localWorld.snapshot({local:true,borrowed:true}));
}
let performanceScenario=null;
document.addEventListener('visibilitychange',()=>{
 if(document.hidden&&performanceScenario){frameCapture.end('backgrounded');leave();}
});
async function startPerformanceScenario(scenario){
 if(started||room||ws||!images)return;
 const dialog=$('battleMenu'),map=NEWCITY_MAP;
 const [{createPerformanceWorld},terrain]=await Promise.all([import('./performance-scenario.js'),mapSurfaces.get(map)]);
 await warmBattleMap(battleGL,map,terrain);
 if(started||room||ws||!dialog.open)return;
 const pilot='benchmark-pilot',simulation=createPerformanceWorld(data,map,scenario,pilot);
 dialog.close();setBattleMap(map,terrain);id=pilot;
 simulation.muzzle=(a,s)=>muzzlePosition(data,a,s,simulation.time,TUNING.scale);
 localAccumulator=0;slot=simulation.actors.get(id).slot;localWorld=threadedWorld(simulation);
 begin();acceptState(localWorld.snapshot({local:true,borrowed:true}));
 cameraZoom=cameraBaseZoom=MIN_ZOOM;
 performanceScenario={id:scenario,warmUntil:performance.now()+5000,recording:false};
}
async function startTraining(map=defaultBattleMap){
 const canvas=await mapSurfaces.get(map);
 await warmBattleMap(battleGL,map,canvas);
 leave();setBattleMap(map,canvas);id='training-pilot';
 const simulation=new TrainingWorld(data,id,{unit:base.profile.unit,kit:base.profile.kit},$('pilotName').value||'驾驶员');
 simulation.actors.get(id).deploymentRoster=formationLoadouts(data,base.profile);
 simulation.muzzle=(a,s)=>muzzlePosition(data,a,s,simulation.time,TUNING.scale);
 localAccumulator=0;slot=simulation.actors.get(id).slot;cameraZoom=cameraBaseZoom=.5;cameraHeightFactor=1;
 // The live unit editor mutates the authoritative catalog synchronously.
 localWorld=isDeveloperBuild()?simulation:threadedWorld(simulation);
 begin();acceptState(localWorld.snapshot({local:true,borrowed:true}));
}
function returnToRoom(destination = "room") {
  resetBattlePresentation();
  resetInput();
  started = false;
  useRasterSurface(false);
  localWorld?.terminate?.();localWorld = null;
  state = null;
  pendingFrame = null;
  timeline.reset();
  visualTime = 0;
  localMotion?.reset();
  meleeTrails.clear();
  sortieUI.close();
  $("death").hidden = true;
  $("start").hidden = false;
  $("battleMenu").close();
  base.go(destination);
  playMenuMusic();
  if (room?.local) {
    room.playing = false;
    room.players.find((p) => p.id === id).ready = false;
    renderRoom(room);
  }
}
$("menuButton").onclick = openSettings;
$("resume").onclick = () => $("battleMenu").close();
$("chatInput").onblur = refreshChat;
$("chatInput").onfocus = () => {
  refreshChat();
  resetInput();
  send();
};
$("chatForm").onsubmit = (e) => {
  e.preventDefault();
  const value = $("chatInput").value.trim();
  if (value) {
    if (localWorld) chat($("pilotName").value, value);
    else transmit({ type: "chat", text: value });
  }
  $("chatInput").value = "";
  $("chatInput").blur();
};
canvas.addEventListener("mousedown", (e) => {
  const me = state?.actors.find((a) => a.id === id);
  if (
    e.button === 0 &&
    started &&
    me?.hp <= 0 &&
    sortieUI?.panel.hidden &&
    !$("battleMenu").open
  ) {
    e.preventDefault();
    spectator.view(data, me, state.actors, visualTime, true);
    mouseDown = false;
    return;
  }
  if (blocked()) return;
  e.preventDefault();
  if (e.button === 0) {
    mouseDown = true;
  }
  if (e.button === 2) toggleLock();
  send();
});
addEventListener("mouseup", (e) => {
  if (e.button === 0) mouseDown = false;
  send();
});
document.addEventListener("selectstart", (e) => {
  if (started && !e.target.closest?.("input, textarea")) e.preventDefault();
});
canvas.addEventListener("dragstart", (e) => e.preventDefault());
canvas.addEventListener(
  "wheel",
  (e) => {
    if (!started || blocked()) return;
    e.preventDefault();
    cameraBaseZoom = Math.max(
      MIN_ZOOM,
      Math.min(1.25, cameraBaseZoom * Math.exp(-e.deltaY * 0.001)),
    );
    cameraZoom=cameraBaseZoom*cameraHeightFactor;
  },
  { passive: false },
);
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
addEventListener(
  "pointermove",
  (e) => {
    if(e.pointerType!=='mouse')return;
    touchAimAngle=null;mousePointer={x:e.clientX,y:e.clientY};syncMousePointer();
    if(blocked())return;
    if(Math.hypot(pointerAim.x-anchor.x,pointerAim.y-anchor.y)>5)
      aim=Math.atan2(pointerAim.y-anchor.y+cameraPan.y*cameraZoom,pointerAim.x-anchor.x+cameraPan.x*cameraZoom);
  },
  { capture: true },
);
addEventListener("keydown", (e) => {
  if(isDeveloperBuild()&&started&&localWorld?.training&&e.code==='KeyO'&&!e.repeat&&!['INPUT','TEXTAREA'].includes(document.activeElement?.tagName)){
   e.preventDefault();resetInput();if(trainingEditor?.open)trainingEditor.close();else trainingPanel.toggle();send();return;
  }

  if(started&&document.activeElement?.tagName!=='INPUT'&&['KeyM','Escape'].includes(e.code)&&tacticalMap?.open){e.preventDefault();tacticalMap.close();resetInput();send();return;}
  if(!blocked()&&!e.repeat&&['KeyM','KeyB','KeyQ'].includes(e.code)){
   const me=state.actors.find(a=>a.id===id),model=unitData(data,me),s=e.code==='KeyQ'?me.secondarySlot:secondarySlots(model,me.kit).find(s=>model.weapons[s].mortar),w=model.weapons[s];
   if(e.code==='KeyM'||data.battleMap?.environment!=='space'&&w?.mortar&&me.ammo[s]>0){e.preventDefault();resetInput();tacticalMap.show(e.code==='KeyM'?null:{slot:s,...w.mortar});tacticalMap.update(state,me);send();return;}
  }
  if (
    e.code === "Enter" &&
    started &&
    document.activeElement !== $("chatInput")
  ) {
    e.preventDefault();
    if ($( "battleMenu").open || $("inspector").open || document.activeElement?.tagName === "INPUT") return;
    $("chat").classList.add("chat-visible", "chat-editing");
    $("chatInput").focus();
    return;
  }
  if (e.code === "Escape" && document.activeElement === $("chatInput")) { $("chatInput").blur(); return; }
  if (blocked()) return;
  if (["Space", "Tab", "ArrowUp", "ArrowDown"].includes(e.code))
    e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code);
  if (/^Digit[1-5]$/.test(e.code)) {
    const actor=state?.actors.find(a=>a.id===id);
    const equipped=mainSlots(unitData(data,actor||base.profile.unit),actor?.kit||base.profile.kit);
    const model=unitData(data,actor||base.profile.unit),kit=actor?.kit||base.profile.kit;
    const selected=equipped.find(s=>weaponSlotNumber(model,kit,s)===Number(e.code.slice(-1)));
    if(selected!=null)slot=selected;
  }
  send();
});
addEventListener("keyup", (e) => {
  keys.delete(e.code);
  send();
});
addEventListener("blur", () => {
  resetInput();
  send();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    resetInput();
    send();
  }
});
document.querySelectorAll("[data-slot]").forEach(
  (b) =>
    (b.onclick = () => {
      if(blocked())return;
      const me=state?.actors.find(a=>a.id===id);
      const equipped=mainSlots(unitData(data,me||base.profile.unit),me?.kit||base.profile.kit);
      slot=equipped[(equipped.indexOf(me?.slot??slot)+1)%equipped.length];
      send();
    }),
);
function toggleLock() {
  const me = state?.actors.find((a) => a.id === id);
  if (!me) return;
  if(isSniper(unitData(data,me).weapons[me.slot])){scopeSlot=scopeSlot===me.slot?null:me.slot;lock=null;return;}
  scopeSlot=null;
  if (lock) {
    lock = null;
    aim = Math.atan2(cursor.y - anchor.y + cameraPan.y * cameraZoom, cursor.x - anchor.x + cameraPan.x * cameraZoom);
    return;
  }
  const candidates = state.actors
    .filter(
      (a) =>
        a.id !== id &&
        a.team !== me.team &&
        a.hp > 0 && !a.opticalCloaked &&
        inLockView(me, a, cameraPan),
    )
    .map((a) => ({
      a,
      score:
        Math.hypot(screen(a, me).x - cursor.x, screen(a, me).y - cursor.y),
    }))
    .sort((a, b) => a.score - b.score);
  lock = candidates[0]?.a.id || null;
  if (lock) audio.play(data.audio.lock, me, me, 0.4);
}
$("secondaryButton").onclick = () => {
  if(blocked())return;const me=state.actors.find(a=>a.id===id),weapon=unitData(data,me).weapons[me.secondarySlot];
  if(data.battleMap?.environment!=='space'&&weapon?.mortar&&me.ammo[me.secondarySlot]>0){resetInput();tacticalMap.show({slot:me.secondarySlot,...weapon.mortar});tacticalMap.update(state,me);send();return;}
  keys.add("KeyQ");
  send();
  keys.delete("KeyQ");
  send();
};
$("inspect").onclick = () => {
  resetInput();
  send();
  $("battleMenu").close();
  $("inspector").showModal();
};
$("closeInspect").onclick = () => $("inspector").close();
function text(t, x, y, size = 16, color = "#aec8d1", align = "center", localize = true) {
  ctx.font = `${size}px "Segoe UI","Microsoft YaHei",sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.fillText(localize?translate(t):t, x, y);
}
function screen(a, me) {
  return {
    x: anchor.x + (a.x - me.x - cameraPan.x) * cameraZoom,
    y: anchor.y + (a.y - me.y - cameraPan.y) * cameraZoom,
  };
}
const hudNodes=new Map();
function hudElement(selector){let node=hudNodes.get(selector);if(!node){node=document.querySelector(selector);hudNodes.set(selector,node);}return node;}
const hudSlotButtons=[...document.querySelectorAll('[data-slot]')];
function hudText(node,value){const text=translate(value);if(node.textContent!==text)node.textContent=text;}
// Remember authored labels independently of their current localized DOM text.
const ammoLabels = new WeakMap();
function updateAmmoLabel(node,mode,title){
  const previous=ammoLabels.get(node);
  if(previous?.mode!==mode)node.dataset.mode=mode;
  if(previous?.title!==title)node.title=title;
  if(!previous||previous.mode!==mode||previous.title!==title)ammoLabels.set(node,{mode,title});
}
function setActionProgress(button,progress){
  const value=String(Math.max(0,Math.min(1,progress)));
  if(button.dataset.actionProgress===value)return;
  button.style.setProperty("--action-fill",Number(value)*100+"%");
  button.dataset.actionProgress=value;
}
function updateHud(me) {
  updateClashHUD(view,data,state.match.ended?null:me,state.actors,state.time);
  const model = unitData(data, me);
  updateShipPanel(model,me,me.renderTime??state.time);
  const sub=me.secondarySlot??2;
  const secondaryCount=secondarySlots(model,me.kit).length;
  const hasSecondary=secondaryCount>0&&!!model.weapons[sub];
  setHidden($('skillPad'), true);
  setDisabled($('boostPad'), model.unit.boostCapacity===0);
  setHidden($('secondaryPad'), !hasSecondary);
  setHidden($('trainingPad'), !localWorld?.training);
  setHidden($('trainingControls'), !localWorld?.training||!started);
  setHidden($('boostSystemPad'), !model.unit.abilities?.some(s=>['fullboost','overboost'].includes(s.type)));
  hudText($('lockPad'), isSniper(model.weapons[me.slot])?'瞄准':'锁定');
  hudText($('cycleSecondaryPad'), '切副武器');
  setHidden($('cycleMainPad'), mainSlots(model,me.kit).length<2);

  setHidden($('transformPad'), !transformAbility(model.unit));setHidden($('cycleSecondaryPad'), secondaryCount<2);
  setHidden($('systemPad'), !systemAbility(model.unit)&&!cloakSpec(model.unit)&&model.unit.vehicleController?.type!=='ship');hudText($('systemPad'), model.unit.vehicleController?.type==='ship'?'瞄准模式':cloakSpec(model.unit)?'隐身':'系统');setHidden($('flightPad'), !flightAbility(model.unit));
  const shownPrimary=me.slot>0?me.slot:me.primarySlot??1;
  const keyIndex=weaponSlotNumber(model,me.kit,shownPrimary);
  hudText(hudElement('[data-slot="1"] kbd'), String(keyIndex));
  setWeaponName($("meleeWeaponName"), model.weapons[0].name);
  setHidden($("secondaryButton"), false);
  setDisabled($("secondaryButton"), !hasSecondary);
  $("secondaryButton").classList.toggle("empty-slot",!hasSecondary);
  hudText($("secondaryButton").querySelector('kbd'), secondaryCount>1?'Q / Tab':'Q');
  setWeaponName($("secondaryWeaponName"), hasSecondary?model.weapons[sub].name:"未装备副武器");
  for (const [key, max, label] of [
    ["hp", model.unit.stats.hp, "hp"],
  ]) {
    hudText($(`${label}Text`), `${Math.max(0,Math.ceil(me[key]))}/${Math.round(max)}`);
    $(`${label}Bar`).style.width = `${max ? Math.max(0,Math.min(100,(100 * me[key]) / max)) : 0}%`;
  }
  setHidden($('repairBadge'), !isRepairing(me,state.time));
  const ps=phaseSpec(model.unit);setHidden($('psTrack'), !ps);$('hpText').closest('.meter').classList.toggle('has-ps',!!ps);if(ps){$('psFill').style.width=`${Math.max(0,100*me.psHp/ps.hp)}%`;hudText($('psText'), `PS ${Math.ceil(me.psHp)} / ${ps.hp}${phaseActive(model.unit,me)?'':me.opticalCloaked?' 暂停':' 关闭'}`);$('psTrack').classList.toggle('inactive',!phaseActive(model.unit,me));}
  $("hpText").closest(".meter").classList.toggle("low", me.hp / model.unit.stats.hp < 0.25);
  hudElement(".unit-energy").classList.toggle("low", me.en / model.unit.stats.en < 0.25);
  hudElement(".heat.meter.boost").classList.toggle("faded", !me.boosting && !me.overheated && me.heat <= 0);
  $("enBar").style.width = `${me.heat / Math.max(1,model.unit.boostCapacity ?? 100) * 100}%`;
  $("enBar").style.background = me.overheated ? "#ff785b" : me.heat / Math.max(1,model.unit.boostCapacity ?? 100) >= 0.75 ? "#e7c875" : "#58bfff";
  const match = state.match;
  if (match) {
    const secs = Math.ceil(match.remaining);
    hudText($("matchTime"), `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`);
    for (const [key, team] of [
      ["A", 0],
      ["B", 1],
    ]) {
      hudText($(`team${key}Value`), `${Math.round(match.gauge[team])} / ${Math.round(match.maxGauge?.[team]??5000)}`);
      $(`team${key}Bar`).style.width =
        `${Math.max(0, Math.min(100, match.gauge[team] / (match.maxGauge?.[team]??5000)*100))}%`;
    }
  }
  setWeaponName($("primaryWeaponName"), model.weapons[shownPrimary].name);
  const energyPercent = Math.max(
    0,
    Math.min(100, Math.floor((me.en / model.unit.stats.en) * 100)),
  );
  const weaponPercent = (slot) => {
    const w = model.weapons[slot];
    if (w.energyMode === "heat")
      return `${Math.round(me.weaponHeat?.[slot] || 0)}%`;
    if (hasFiniteMagazine(w))
      return `${me.ammo[slot]}/${w.tuning.magazine}`;
    return "∞";
  };
  setHidden(hudElement('[data-slot="0"]'), me.slot !== 0);
  setHidden(hudElement('[data-slot="1"]'), me.slot === 0);
  hudText($("ammoBeam"), weaponPercent(shownPrimary));
  hudText($("ammoVulcan"), !hasSecondary || me.secondaryEnabled === false ? "--" : weaponPercent(sub));
  hudText($("meleeEnergy"), weaponPercent(0));
  for (const [el, slot] of [
    ["ammoBeam", shownPrimary],
    ["ammoVulcan", sub],
  ]) {
    if(el==="ammoVulcan"&&!hasSecondary){$(el).classList.remove("overheat");updateAmmoLabel($(el),"","空槽位");continue;}
    $(el).classList.toggle("overheat", !!me.weaponHeatLocked?.[slot]);
    const mode =
      model.weapons[slot].energyMode === "heat"
        ? "热量"
        : model.weapons[slot].energyMode === "magazine"
          ? "弹药"
          : "就绪";
    updateAmmoLabel($(el),mode,model.weapons[slot].energyMode === "heat" ? "热量" : "弹匣");
  }
  $("weaponEnergyBar").style.width = `${energyPercent}%`;
  $("weaponEnergyBar").classList.toggle(
    "low",
    me.en / model.unit.stats.en < 0.25,
  );
  hudText($("energyState"), `${Math.floor(me.en)}/${model.unit.stats.en}`);
  for (const [iconId, slotId] of [
    ["meleeIcon", 0],
    ["primaryIcon", shownPrimary],
    ["secondaryIcon", sub],
  ]) {
    const icon = iconId==="secondaryIcon"&&!hasSecondary?null:model.weapons[slotId]?.icon;
    const img = $(iconId);
    setHidden(img, !icon);
    if (icon && img.dataset.asset !== icon) {
      img.src = assetUrl(icon);
      img.dataset.asset = icon;
    }
  }
  hudSlotButtons
    .forEach((b) =>
      b.classList.toggle(
        "selected",
        (Number(b.dataset.slot) === 0 ? 0 : shownPrimary) === me.slot,
      ),
    );
  hudText($("supplyNotice"), me.en <= 0 ? "需要补给" : "");
  for (const [button, slotId] of [
    [hudElement('[data-slot="0"]'), 0],
    [hudElement('[data-slot="1"]'), shownPrimary],
    [$("secondaryButton"), sub],
  ]) {
    if(button.id==="secondaryButton"&&!hasSecondary){setActionProgress(button,0);for(const name of ["reloading","cooling","needs-reload"])button.classList.toggle(name,false);continue;}
    const weapon = model.weapons[slotId];
    const reloadRemaining=me.reloadSlot===slotId?me.reload:me.secondaryReloadSlot===slotId?me.secondaryReload:0;
    const reloading = hasFiniteMagazine(weapon)&&reloadRemaining>0;
    const remaining =
      slotId === sub
        ? Math.max(0, (me.secondaryReady || 0) - (me.renderTime??state.time))
        : ["machine_gun","he_machine_gun"].includes(weapon.category)
          ? 0
          : Math.max(0, (me.weaponReady[slotId] || 0) - (me.renderTime??state.time));
    const duration =
      slotId === sub
        ? weapon.burst?.cooldown || 1
        : slotId === 0
          ? model.melee.duration
          : weapon.tuning.interval;
    button.classList.toggle('system-active',weapon.utility==='phase_shift'&&phaseActive(model.unit,me));if(weapon.utility==='phase_shift'){button.title=phaseActive(model.unit,me)?'PS装甲已开启':me.opticalCloaked?'隐身中：PS装甲暂停':'PS装甲已关闭';}
    const heatLocked = !!me.weaponHeatLocked?.[slotId];
    const noEnergy = weaponEnergyBlocked(me,weapon,slotId);
    const environmentBlocked=!!weapon.mortar&&data.battleMap?.environment==='space';
    button.classList.toggle('environment-blocked',environmentBlocked);if(environmentBlocked)button.title='\u5b87\u5b99\u4e2d\u65e0\u6cd5\u4f7f\u7528\u8feb\u51fb\u70ae';
    const redFill = noEnergy || heatLocked || environmentBlocked;
    button.classList.toggle("needs-reload",weaponNeedsReload(me,weapon,slotId)&&!redFill);
    const progress = redFill ? 1
      : reloading ? 1 - reloadRemaining / weapon.tuning.reload
      : remaining / duration;
    setActionProgress(button,progress);
    button.classList.toggle("reloading", reloading && !redFill);
    button.classList.toggle("cooling", redFill || (!reloading && remaining > 0));
  }
  sortieUI.update(state, me);tacticalMap?.update(state,me);if(me.artilleryNonce===artilleryRequest?.nonce)artilleryRequest=null;
  view.classList.toggle("battle-hud-ready",true);
}
let radarTerrain;
function drawWorld(me, actors, time) {
  actors=actors.map(a=>localCameraActor(a,id,cameraZoom/cameraBaseZoom));
  const underwater=isSubmerged(data.battleMap,me);
  audio.setUnderwater(underwater);

  const hudContext=ctx,gpu=battleGL&&!battleGL.lost;
  if(gpu){if(rasterCanvas&&!rasterCanvas.hidden)useRasterSurface(false);ctx=displayContext;ctx.clearRect(0,0,W,H);if(settings.performanceStats||frameCapture.active)battleGL.beginGpuSample(performance.now());battleGL.beginFrame();battleGL.setTransform(gpuCanvas.width/W,0,0,gpuCanvas.height/H,0,0);ctx=battleGL;}

  ctx.fillStyle = "#14222c";
  // WebGL already cleared the entire target to this opaque colour in beginFrame.
  if(!gpu)ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.translate(anchor.x, anchor.y);
  ctx.scale(cameraZoom, cameraZoom);
  ctx.translate(-me.x - cameraPan.x, -me.y - cameraPan.y);
  const bounds = {
    x: me.x + cameraPan.x - anchor.x / cameraZoom,
    y: me.y + cameraPan.y - anchor.y / cameraZoom,
    width: W / cameraZoom, height: H / cameraZoom,
  };
  drawBattleMap(ctx, data.battleMap, mapCanvas, state.buildings, bounds);
  const presentationBounds=paddedView(bounds),visible=point=>inPresentationView(point,presentationBounds);
  const nearActors=actors.filter(visible);
  waterEnvironment.update(data.battleMap,nearActors,time,audio,me);
  const crowded = actors.length >= 16;
  for (const p of state.points || []) {
    if(!circleInView(p.x,p.y,p.radius+12,bounds))continue;
    ctx.strokeStyle =
      p.owner == null ? "#b9bcc2" : p.owner ? "#ff707b" : "#65cfff";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    ctx.stroke();
    if (p.progress) {
      ctx.strokeStyle = (p.owner ?? p.capturing) ? "#ff707b" : "#65cfff";
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.arc(
        p.x,
        p.y,
        p.radius,
        -Math.PI / 2,
        -Math.PI / 2 + p.progress * Math.PI * 2,
      );
      ctx.stroke();
    }
    ctx.fillStyle = ctx.strokeStyle;
    ctx.font = "bold 32px sans-serif";
    ctx.textAlign = "center";

  }
  const markers=mapMarkers(data.battleMap,state.points);
  for(const p of markers){
    const color=p.owner==null?"#bbb":p.owner===me.team?"#65cfff":"#ff707b";
    if(p.base&&circleInView(p.x,p.y,baseZoneRadius(data.battleMap,p)+4,bounds))drawBaseZone(ctx,p.x,p.y,baseZoneRadius(data.battleMap,p),color);
    if(circleInView(p.x,p.y,40,bounds))drawMapMarker(ctx,p.x,p.y,30,p.base,p.number,color);
  }
  const predictedShots=localWorld?null:localMotion?.world?.projectiles;
  const shots=predictedShots?.length?state.projectiles.concat(predictedShots):state.projectiles;
  drawArtilleryWarnings(ctx,shots,data,me.team,time);
  for(const a of nearActors){a.inSpace=data.battleMap?.environment==="space";a.overWater=waterAt(data.battleMap,a);a.submerged=!!a.overWater&&(a.elevation??1)<=-15;}

  const visibleActors=renderInterest(actors,me,bounds,time).filter(a=>!(a.hp<=0&&(a.exploded||time-a.clipStart>=data.presentation.deathDelay)));
  effects.drawGround(ctx,visibleActors,time,visible);
  if(battleGL)battleGL.crowdShadowLOD=fps<45;
  const gpuShadows=settings.shadows&&drawEnvironmentShadows(ctx,data,images,visibleActors,time,TUNING.scale,crowded,me);
  const visibleProjectiles = shots.filter(visible);
  if(gpu){battleGL.stats.visibleActors=visibleActors.length;battleGL.stats.visibleProjectiles=visibleProjectiles.length;}
  onscreenActors=0;
  for(const band of [0,1,2]) {
  if(band===1){drawTreeCanopies(ctx,data.battleMap,mapCanvas,bounds);for(const p of visibleProjectiles.filter(p=>p.bomb))drawProjectile(ctx,data,effectImages,p,typeof p.id==='string'?0:Math.max(0,time-state.time),crowded);}
  if(band===2)drawFlightClouds(ctx,me,time,data.battleMap?.environment,bounds);
  for (const a of visibleActors) {
    if((aboveClouds(a)?2:aboveTreeCanopy(a)?1:0)!==band)continue;
    const viewportPoint = screen(a, me);
    if (viewportPoint.x < -220 || viewportPoint.x > W + 220 || viewportPoint.y < -220 || viewportPoint.y > H + 220) continue;
    if (a.hp <= 0 && (a.exploded || time - a.clipStart >= data.presentation.deathDelay))
      continue;
    if(inPresentationView(a,bounds))onscreenActors++;
    meleeTrails.draw(ctx,data,images,a,a.renderTime??time,TUNING.scale,me);
    drawEnvironmentActor(ctx,data,images,a,a.renderTime??time,TUNING.scale,crowded,me,settings.shadows&&!gpuShadows);
    const actorTime=a.renderTime??time;
    if(a.hp>0 && a.spawnProtectedUntil>actorTime){
      ctx.save();ctx.globalAlpha=a.submerged?.64:1;
      drawSpawnProtection(ctx,data,effectImages,a,actorTime);ctx.restore();
    }
  }
  }

  if(gpu)battleGL.stats.onscreenActors=onscreenActors;
  projectileTrails.draw(
    ctx,
    visibleProjectiles,
    time,
    Math.max(0, time - state.time), crowded,
  );
  for (const p of visibleProjectiles) {
    if(p.bomb)continue;
    const wire=unitData(data,p).weapons[p.slot]?.projectile?.wireSeconds;
    if(wire&&time-p.t<wire){const owner=actors.find(a=>a.id===p.owner);if(owner){const start=muzzlePosition(data,owner,p.slot,time);ctx.save();ctx.strokeStyle='#aab6c3aa';ctx.lineWidth=1.1;ctx.beginPath();ctx.moveTo(start.x,start.y-(owner.elevation||0));ctx.lineTo(p.x,p.y-(p.elevation||0));ctx.stroke();ctx.restore();}}
    ctx.save();ctx.globalAlpha=isSubmerged(data.battleMap,p)?.64:1;drawProjectile(ctx, data, effectImages, p, typeof p.id==="string"?0:Math.max(0, time - state.time), crowded);ctx.restore();
  }
  waterEnvironment.draw(ctx,time);
  effects.draw(ctx, nearActors, time, me, started && !document.hidden, visible, crowded);
  drawClashSparks(ctx,nearActors,time,visible);

  if(settings.debug)for(const actor of state.actors)if(!actor.contactOnly&&visible(actor))drawShieldBoxes(ctx,unitData(data,actor),actor,state.time);
  ctx.restore();
  waterEnvironment.overlay(ctx,time,W,H,underwater);
  if(gpu){battleGL.endFrame(underwater?time:null);ctx=battleGL;ctx.save();ctx.setTransform(gpuCanvas.width/W,0,0,gpuCanvas.height/H,0,0);}else {if(underwater)waterEnvironment.distortCanvas(ctx,time);ctx=hudContext;}
  if(settings.particles)flightAirflow.draw(ctx,actors.find(a=>a.id===(spectator.target||id)),time,data.battleMap?.environment,W,H);
  // Static labels and health quads share the GPU batch; changing lock text stays on the HUD.
  const labelDensity=Math.max(1,Math.ceil((gpu?gpuCanvas.width:canvas.width)/W*2)/2);
  for (const a of actors.filter((a) => a.id !== id && a.hp > 0 && !a.entryActive)) {
    const p = screen(a, me);
    if (p.x < 30 || p.x > W - 30 || p.y < 100 || p.y > H - 80) continue;
    ctx.fillStyle = "#14232bea";
    ctx.fillRect(p.x - 43, p.y - 66, 86, 5);
    ctx.fillStyle = a.team === 0 ? "#72c7ff" : "#ff7d86";
    ctx.fillRect(
      p.x - 43,
      p.y - 66,
      86 * Math.max(0,Math.min(1,a.hp / unitData(data, a).unit.stats.hp)),
      5,
    );
    const name=a.name||a.id.toUpperCase();
    unitLabels.draw(ctx,a.id.startsWith('training-enemy-')?translate(name):name,unitData(data,a).unit.combatRole,a.team===0?'#72c7ff':'#ff7d86',p.x,p.y-78,labelDensity);
    if (a.id === me.lock) {
      drawLockFrame(gpu?displayContext:ctx, p, Math.hypot(a.x - me.x, a.y - me.y));
    }
  }
  if(gpu){ctx.flush();if(settings.performanceStats||frameCapture.active)battleGL.endGpuSample();ctx.restore();ctx=displayContext;}
  if(!me.entryActive&&(!state.match.phase||state.match.phase==="active")){
  if(scopeSlot!==null)drawSniperScope(ctx,cursor,screen(muzzlePosition(data,me,me.slot,time),me),W,H);
  ctx.strokeStyle = me.lock ? "#ffb77c" : "#9bd3d2";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  const target = actors.find((a) => a.id === me.lock);
  const lead = target && unitData(data,me).unit.vehicleController?.type!=='ship' && !unitData(data,me).weapons[me.slot].projectile?.groundTarget
    ? lockAimPoint(
        unitData(data, me),
        me,
        target,
        me.slot > 0 ? aimingPosition(data, me, me.slot, time) : me,
      )
    : null;
  const limitedLead = lead ? boundedViewAim(lead.x - me.x, lead.y - me.y, cameraPan) : null;
  const reticle = limitedLead ? screen({x:me.x+limitedLead.x,y:me.y+limitedLead.y}, me) : cursor;
  const hoveringEnemy = actors.some(a=>{
    if(a.id===me.id||a.team===me.team||a.hp<=0)return false;
    const p=screen({x:a.x,y:a.y-(a.elevation||0)},me);
    return Math.hypot(reticle.x-p.x,reticle.y-p.y)<=TUNING.radius*cameraZoom;
  });
  ctx.save();
  if(hoveringEnemy){
    ctx.translate(reticle.x,reticle.y);ctx.scale(1.18,1.18);ctx.translate(-reticle.x,-reticle.y);

  }
  ctx.beginPath();

  ctx.moveTo(reticle.x - 11.25, reticle.y);
  ctx.lineTo(reticle.x + 11.25, reticle.y);
  ctx.moveTo(reticle.x, reticle.y - 11.25);
  ctx.lineTo(reticle.x, reticle.y + 11.25);
  ctx.stroke();
  ctx.beginPath();
  const aimingWeapon=unitData(data,me).weapons[me.slot];
  const charge=aimingWeapon.chargeSeconds?Math.min(1,(me.chargeElapsed||0)/aimingWeapon.chargeSeconds):0;
  const spread=1;
  ctx.lineWidth = charge>=1?4: hoveringEnemy ? 3.5 : 1.5;
  if(charge>=1)ctx.strokeStyle="#ff6262";
  for (const side of [-1, 1]) {
    ctx.moveTo(reticle.x + side * 26.25 * spread, reticle.y - 22.5);
    ctx.lineTo(reticle.x + side * 40 * spread, reticle.y - 22.5);
    ctx.lineTo(reticle.x + side * 40 * spread, reticle.y + 22.5);
    ctx.lineTo(reticle.x + side * 26.25 * spread, reticle.y + 22.5);
  }
  ctx.stroke();
  ctx.restore();
  const weapon = unitData(data, me).weapons[me.slot],
    tune = weaponTuning(unitData(data, me), me.slot);
  drawWeaponAimRings(ctx,unitData(data,me),me,reticle,state.time);
  const reloading = hasFiniteMagazine(weapon) && me.reload > 0 && me.reloadSlot === me.slot;
  const remaining = Math.max(
    0,
    ["machine_gun","he_machine_gun"].includes(weapon.category) ? 0 : (me.weaponReady?.[me.slot] || 0) - (me.renderTime??state.time),
    (me.switchUntil || 0) - (me.renderTime??state.time),
  );
  const blocked =
    me.guarding ||
    me.hp <= 0 ||
    me.stun ||
    me.weaponHeatLocked?.[me.slot] ||
    (hasFiniteMagazine(weapon) && me.ammo[me.slot] <= 0) ||
    me.en < (weapon.energyCost || 0);
  const heatLocked = !!me.weaponHeatLocked?.[me.slot];
  const progress = heatLocked ? 1 - (me.weaponHeat?.[me.slot] || 0) / 100 : reloading
    ? 1 - me.reload / tune.reload
    : blocked
      ? 0
      : 1 - Math.min(1, remaining / Math.max(0.01, tune.interval));
  if(!weapon.chargeSeconds||heatLocked){
  ctx.fillStyle = "#0a1829dd";
  ctx.fillRect(reticle.x - 45.0, reticle.y + 38.75, 90, 8.75);
  ctx.fillStyle = reloading
    ? "#edcf68"
    : blocked || remaining > 0
      ? "#e97676"
      : "#83eee3";
  ctx.fillRect(reticle.x - 45.0, reticle.y + 38.75, 90 * Math.max(0, progress), 8.75);
  if (heatLocked) text("武器过热", reticle.x, reticle.y + 66.25, 12, "#ff7777");
  if (!blocked && !reloading && remaining <= 0)
    text("就绪", reticle.x, reticle.y + 66.25, 11, "#a4f6ed");
  }
  if (target && me.slot > 0 && lead !== target) {
    const center = screen(target, me);
    ctx.strokeStyle = "#7de4d4";
    ctx.setLineDash([4, 5]);
    ctx.beginPath();
    ctx.moveTo(center.x, center.y);
    ctx.lineTo(reticle.x, reticle.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  const hit = state.events.findLast(
    (e) =>
      e.owner === id &&
      (e.type === "hit" || e.type === "block") &&
      time - e.t < 0.2,
  );
  if (hit) {
    ctx.strokeStyle = hit.type === "block" ? "#83b6eb" : "#fff0a0";
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (const [x, y] of [
      [-1, -1],
      [-1, 1],
      [1, -1],
      [1, 1],
    ]) {
      ctx.moveTo(reticle.x + x * 15, reticle.y + y * 15);
      ctx.lineTo(reticle.x + x * 30, reticle.y + y * 30);
    }
    ctx.stroke();
  }
  }
  drawMotionFeedback(ctx, me, time, screen(me, me), state.match.ended,W,H);
  // North-up radar follows the player, independent of camera zoom.
  const radar = { x: 44, y: 36, size: 275, range: Math.max(W,H)/(2*MIN_ZOOM) };
  const radarCenter=radar.size/2,radarRadius=radarCenter-5;
  ctx.fillStyle = "#0a1722df";
  ctx.fillRect(radar.x, radar.y, radar.size, radar.size);
  ctx.strokeStyle = "#52707b";
  ctx.strokeRect(radar.x, radar.y, radar.size, radar.size);
  ctx.save();
  ctx.beginPath();
  ctx.rect(radar.x + 3, radar.y + 3, radar.size - 6, radar.size - 6);
  ctx.clip();
  ctx.globalAlpha = 0.7;
  radarTerrain = scaledMap(mapCanvas,radarTerrain,radarRadius/radar.range);
  ctx.drawImage(
    radarTerrain,
    radar.x + radarCenter - (me.x / radar.range) * radarRadius,
    radar.y + radarCenter - (me.y / radar.range) * radarRadius,
    (data.battleMap.width / radar.range) * radarRadius,
    (data.battleMap.height / radar.range) * radarRadius,
  );
  ctx.globalAlpha = 1;
  for(const p of markers)drawMapMarker(ctx,radar.x+radarCenter+(p.x-me.x)/radar.range*radarRadius,radar.y+radarCenter+(p.y-me.y)/radar.range*radarRadius,11,p.base,p.number,p.owner==null?"#bbb":p.owner===me.team?"#65cfff":"#ff707b");
  // Detailed actors use interpolated positions. Far contacts can still appear on radar.
  function drawRadarContact(a) {
    if(a.hp<=0)return;
    const dx=(a.x-me.x)/radar.range*radarRadius,dy=(a.y-me.y)/radar.range*radarRadius;
    if(Math.abs(dx)>radarCenter+2||Math.abs(dy)>radarCenter+2)return;
    const x=radar.x+radarCenter+dx,y=radar.y+radarCenter+dy;
    ctx.fillStyle =
      a.id === id ? "#61ef91" : a.team === me.team ? "#65aaff" : "#ff5757";
    ctx.beginPath();
    ctx.arc(x, y, a.id === id ? 5 : 4, 0, Math.PI * 2);
    ctx.fill();
  }
  for(const actor of actors)if(localWorld||!radarContacts.has(actor.id))drawRadarContact(actor);
  if(!localWorld)for(const actor of radarContacts.values())drawRadarContact(actor);
  ctx.restore();
  text("北 / 雷达", radar.x+radarCenter, radar.y+radar.size+23, 13);
  for (const enemy of actors.filter(
    (a) => a.hp > 0 && a.team !== me.team && a.lock === me.id,
  )) {
    const angle = Math.atan2(enemy.y - me.y, enemy.x - me.x),
      dx = Math.cos(angle),
      dy = Math.sin(angle);
    const radius = Math.min(
      (W / 2 - 24) / Math.max(0.001, Math.abs(dx)),
      (H / 2 - 24) / Math.max(0.001, Math.abs(dy)),
    );
    ctx.save();
    ctx.translate(W / 2 + dx * radius, H / 2 + dy * radius);
    ctx.rotate(angle);
    ctx.fillStyle = "rgba(255,45,45,0.55)";
    ctx.beginPath();
    ctx.moveTo(17, 0);
    ctx.lineTo(-20, -19);
    ctx.lineTo(-10, 0);
    ctx.lineTo(-20, 19);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}
let pendingFrame = null;
let lastBattlePaint=0;
const presentationCadence=new PresentationCadence();
let renderPositions=new Float64Array(128);
const mainSimMetrics={thread:"main",stepMs:0,ticks:0,sampleTime:0};
function frame(now) {
  if (pendingFrame) {
    const packet = pendingFrame;
    pendingFrame = null;
    if (packet.connection === ws && started) {
      acceptState(packet.state);
      transmit({type:"frame_ack", frame:packet.frame});
    }
  }
  refreshChat();
  view.classList.toggle("combat-cursor", started && !blocked());
  const hidePads = !touchScreen.matches || Boolean(blocked());
  if ($("touchControls").hidden !== hidePads) {
    $("touchControls").hidden = hidePads;
    if (hidePads) {
      clearPads();
      send();
    }
  }
  const dt = (now - lastFrame) / 1000;
  lastFrame = now;
  if (!started) base?.frame(now / 1000);
  if (started && !localWorld) send();
  let stepped = false;
  if (localWorld && !trainingEditor?.open) {
    if(localWorld.remote)localAccumulator=Math.min(.05,Math.max(0,(now-localWorld.received)/1000));
    else localAccumulator += Math.min(0.15, dt);
    // Input cannot change during this synchronous batch. Sample once, not once per catch-up tick.
    send();
    if(!localWorld.remote && localAccumulator>=1/60){
      const timed=settings.performanceStats, start=timed?performance.now():0;
      let ticks=0;
      do{localWorld.step(1/60);ticks++;localAccumulator-=1/60;}while(localAccumulator>=1/60);
      stepped=true;
      if(timed){mainSimMetrics.ticks+=ticks;mainSimMetrics.stepMs+=performance.now()-start;mainSimMetrics.sampleTime=now;}
    }
    if (localWorld.match.ended && localWorld.match.returnRemaining === 0) returnToRoom();
  }
  // Optional presentation cadence never changes the fixed simulation frequency.
  // Skip only presentation after simulation: never accumulate hidden combat debt for smoother FPS.
  if(started&&!presentationCadence.due(now,graphicsProfile().presentationFPS)){requestAnimationFrame(frame);return;}
  if(localWorld && (localWorld.remote || stepped)){const next=localWorld.snapshot({local:true,borrowed:true});if(next!==state)acceptState(next);}
  const presentationDt=lastBattlePaint?(now-lastBattlePaint)/1000:dt;lastBattlePaint=now;
  // Average frame durations before converting to FPS so long stalls count.
  fps = 1 / (.90 / fps + .10 * Math.max(.001, Math.min(1, presentationDt)));
  if ((!battleGL||battleGL.lost) && started && !document.hidden && state?.match.phase === "active" && state.actors.length >= 16) {
    if (!sampleStart) { sampleStart=now; sampleFrames=0; slowFrames=0; }
    sampleFrames++;
    if (dt > .08) slowFrames++;
    if (now-sampleStart >= 2000) {
      const rate = sampleFrames*1000/(now-sampleStart);
      if (!softwareRenderer && !rasterTried && (rate < (graphicsProfile().presentationFPS?24:32) || slowFrames >= 3)) {
        rasterTried = true;
        rasterBaseline = rate;
        useRasterSurface(true);
      } else if (rasterBaseline && rate < rasterBaseline*.8) {
        useRasterSurface(false);
        rasterBaseline = 0;
      }
      sampleStart=now; sampleFrames=0; slowFrames=0;
    }
  }
  if (started && state && !document.hidden && now >= qualityAt) {
    qualityAt = now + 2000;
    const next = adjustedRenderQuality(renderQuality,fps);
    if (next !== renderQuality) { renderQuality = next; resizeSurface(); }
  }
  if (started && state && images) {
    const elapsed = Math.min(0.1, Math.max(0, (now - received) / 1000));
    const sampled = !localWorld ? (timeline.sample(now,true) || state) : null;
    const sceneTime=localWorld?state.time+localAccumulator:timeline.presentationTime(now);
    const borrowedActors=localWorld?state.actors:null;
    if(borrowedActors){if(renderPositions.length<borrowedActors.length*2)renderPositions=new Float64Array(borrowedActors.length*2);for(let i=0;i<borrowedActors.length;i++){const a=borrowedActors[i];renderPositions[i*2]=a.x;renderPositions[i*2+1]=a.y;if(!state.match.ended&&a.hp>0&&!a.stun){a.x+=(a.vx||0)*localAccumulator;a.y+=(a.vy||0)*localAccumulator;}}}
    try {
    const actors = borrowedActors?borrowedActors.slice():state.match.ended ? state.actors.map(a => ({...a})) : sampled.actors.map(a => a.id===id ? localMotion.render(state.actors.find(b=>b.id===id)||a,now,sceneTime) : a);
    if(!state.match.ended)for(let i=0;i<actors.length;i++)actors[i]=presentEntry(actors[i],sceneTime);
    const me = actors.find(a => a.id === id);
    visualTime = state.match.ended ? state.time : localWorld ? state.time + localAccumulator : Math.max(visualTime, sampled.time + timeline.delay);
    for (const a of actors) if(!a.entryActive&&(a.entryLandedAt==null||sceneTime-a.entryLandedAt>=LANDING_SETTLE)&&(a.id!==id||localWorld||!localMotion?.world)) a.renderTime = state.match.ended || localWorld || a.id===id ? visualTime : sampled.time;
    if (me) {
      syncMousePointer();
      if(me.hp<=0||me.entryActive||scopeSlot!==me.slot||!isSniper(unitData(data,me).weapons[me.slot]))scopeSlot=null;
      if (lastEffectsState !== state) {
        effects.ingest(state.events.filter(e=>!e.clientEventId||e.actor!==id), visualTime, me, started && !document.hidden);
        lastEffectsState = state;
      }
      if(!localWorld)effects.ingest((localMotion?.drainFeedback()||[]).map(e=>({...e,t:visualTime})),visualTime,me,started&&!document.hidden);
      cameraAnchor = spectator.view(data, me, me.hp<=0&&!localWorld ? state.actors : actors, visualTime);
      if(spectator.target&&!localWorld){
        const tracked=actors.find(a=>a.id===spectator.target);
        if(tracked)cameraAnchor={...cameraAnchor,x:tracked.x,y:tracked.y};
      }
      if(borrowedActors)cameraAnchor={...cameraAnchor};
      const opening=state.match.phase&&state.match.phase!=="active";
      const cameraArrival=state.match.introElapsed==null?Infinity:opening?state.match.introElapsed+(sceneTime-state.time)-14:sceneTime-(state.match.actionStartedAt||state.time)+2.5;
      if(opening||cameraArrival<=2){
        const progress=Math.max(0,Math.min(1,cameraArrival/2));
        const eased=progress*progress*(3-2*progress);
        cameraBaseZoom=1.25+(.5-1.25)*eased;
        cameraPan.x=cameraPan.y=0;
      }
      if(cameraArrival>2&&cameraArrival<2.15)cameraBaseZoom=.5;
      const observer=actors.find(a=>a.id===spectator.target)||me;
      cameraHeightFactor=smoothAltitudeZoom(cameraHeightFactor,observer.elevation??1,dt);
      cameraZoom=cameraBaseZoom*cameraHeightFactor;
      if (!state.match.ended && !opening) {
        const target = actors.find(a => a.id === me.lock && a.hp > 0);
        const lead = target ? lockAimPoint(unitData(data, me), me, target, me) : null;
        let offset = boundedViewAim(
          lead ? lead.x-me.x : touchAimAngle!==null?Math.cos(touchAimAngle)*300/cameraZoom:(pointerAim.x-anchor.x)/cameraZoom+cameraPan.x,
          lead ? lead.y-me.y : touchAimAngle!==null?Math.sin(touchAimAngle)*300/cameraZoom:(pointerAim.y-anchor.y)/cameraZoom+cameraPan.y, cameraPan);
        const follow = me.hp > 0 && sortieUI?.panel.hidden ? (scopeSlot!==null?1-(1-.32)/(1+(unitData(data,me).weapons[me.slot].scopeExtraPercent??45.7142857143)/100):.32) : 0;
        const blend = 1-Math.exp(-Math.min(dt,.1)/.14);
        const panTarget=scopeSlot!==null&&follow>0?scopePanTarget(offset,cameraPan,cameraZoom,unitData(data,me).weapons[me.slot].scopeExtraPercent):{x:offset.x*follow,y:offset.y*follow};
        cameraPan.x += (panTarget.x-cameraPan.x)*blend;
        cameraPan.y += (panTarget.y-cameraPan.y)*blend;
        // Reproject with the updated camera, so camera smoothing never drags the cursor inward.
        offset = boundedViewAim(
          lead ? lead.x-me.x : touchAimAngle!==null?Math.cos(touchAimAngle)*300/cameraZoom:(pointerAim.x-anchor.x)/cameraZoom+cameraPan.x,
          lead ? lead.y-me.y : touchAimAngle!==null?Math.sin(touchAimAngle)*300/cameraZoom:(pointerAim.y-anchor.y)/cameraZoom+cameraPan.y, cameraPan);
        cursor.x = anchor.x+(offset.x-cameraPan.x)*cameraZoom;
        cursor.y = anchor.y+(offset.y-cameraPan.y)*cameraZoom;
        if (Math.hypot(offset.x,offset.y)>10 && !target) aim=Math.atan2(offset.y,offset.x);
      }
      const renderStarted=performance.now();
      drawWorld(cameraAnchor, actors, visualTime);
      const renderMs=performance.now()-renderStarted;
      battlePerformance.sample(renderMs,now,settings.performanceStats,battleGL&&!battleGL.lost?battleGL.stats:null,localWorld?.remote?localWorld.metrics:localWorld?mainSimMetrics:null,localWorld?.wallTime?Date.now()-localWorld.wallTime:0);
      if(performanceScenario&&!performanceScenario.recording&&now>=performanceScenario.warmUntil){
        frameCapture.startPreset(performanceScenario.id);performanceScenario.recording=true;
      }
      if(frameCapture.active){
        const gpu=battleGL&&!battleGL.lost,surface=gpu?gpuCanvas:canvas;
        const result=frameCapture.sample(now,actors.length,gpu?battleGL.stats:{onscreenActors},cameraZoom,renderMs,surface.width,surface.height,state.time);
        if(result&&performanceScenario)queueMicrotask(()=>{if(performanceScenario){leave();openSettings();}});
      }
      audio.update(
        actors,
        me,
        visualTime,
        started &&
          !state.match.ended &&
          !document.hidden &&
          !$("inspector").open &&
          performance.now() - received < 300,
      );
      if (now >= hudAt) { updateHud(me); lastHudState = state; hudAt = now + 50; }
      tacticalMap?.present();
      sortieUI.present(state,sceneTime);
      abilityPresentation.draw(unitData(data,me),effectImages,me,visualTime,!state.match.ended&&(!state.match.phase||state.match.phase==="active"),W,H);
      const deathFrame=!state.match.ended&&me.hp<=0?drawDeathTransition(deathContext,data,effectImages,me,visualTime,W,H):null;
      const hideDeath=!deathFrame||deathFrame.finished;
      if(deathCanvas.hidden!==hideDeath)deathCanvas.hidden=hideDeath;
    }
    } finally {
      if(borrowedActors)for(let i=0;i<borrowedActors.length;i++){borrowedActors[i].x=renderPositions[i*2];borrowedActors[i].y=renderPositions[i*2+1];}
    }
  }
  if ($("inspector").open && images) {
    const c = $("preview").getContext("2d");
    c.clearRect(0, 0, 640, 420);
    const clip = $("clipSelect").value;
    drawActor(
      c,
      data,
      images,
      {
        x: 320,
        y: 220,
        angle: -Math.PI / 2,
        clip,
        clipStart: 0,
        slot: Number($("previewSlot").value),
        shield: data.unit.shield.hp,
        preview: true,
        boosting: /OnMoving/.test(clip) && clip !== "OnMovingWalk",
        hp: data.unit.stats.hp,
      },
      now / 1000,
      6,
    );
  }
  requestAnimationFrame(frame);
}
try {
  const bootStage=text=>{const label=document.getElementById('bootStatus');if(label)label.textContent=text;};
  bootStage('Loading unit data...');
  data = await loadUnitData();
  defaultBattleMap=data.battleMap;
  tacticalMap=new TacticalMap(view,data,mapCanvas,request=>{artilleryRequest=request;mouseDown=false;send();});
  bootStage('Loading unit textures...');
  images = await loadImages(data);
  bootStage('Loading effects...');
  effectImages = await loadEffects(data);await waterEnvironment.load();
  audio = new BattleAudio(data);
  effects = new CombatEffects(data, effectImages, audio);
  projectileTrails = new ProjectileTrails(data, effectImages);
  for (const name of Object.keys(data.animations))
    $("clipSelect").add(new Option(`${name} [ProjectGreed / MOD]`, name));
  $("clipSelect").value = "Common_Idle";
  $("assetInfo").textContent =
    `${Object.keys(images).length} 张贴图 · ${Object.keys(data.unit.skeleton).length} 个骨骼挂点 · ${Object.keys(data.animations).length} 段动画`;
  bootStage('Preparing interface...');
  $("serverAddress").value = await serverAddress();
  base = new BaseUI(data, images, {
    editorRefresh:async()=>{Object.assign(effectImages,await loadEffects(data));},
    join: joinRoom,
    inRoom:()=>!!room,
    loadout: (profile) => {
      slot = profile.main === 0 ? 0 : primarySlot(profile);
      transmit({ type: "loadout", loadout: battleProfile(profile) });
      if (room?.local) {
        const p = room.players.find((p) => p.id === id);
        p.loadout = { ...profile };
        p.ready = false;
        renderRoom(room);
      }
    },
  });
  mountAvatar(avatar=>{base.save();if(room?.local){room.players.find(p=>p.id===id).avatar=avatar;renderRoom(room);}else transmit({type:'avatar',avatar});});
  const roomMapPicker=trainingMapPicker(view,defaultBattleMap,async map=>{if(!room||room.host!==id||room.playing)return;if(!mapFitsPlayers(room.players,map))throw Error('\u73a9\u5bb6\u4eba\u6570\u8d85\u51fa\u4e0a\u9650\uff0c\u65e0\u6cd5\u9009\u62e9\u8be5\u5730\u56fe');if(room.local){if(!mapFitsPlayers(room.players,map))throw Error('\u73a9\u5bb6\u4eba\u6570\u8d85\u51fa\u4e0a\u9650\uff0c\u65e0\u6cd5\u9009\u62e9\u8be5\u5730\u56fe');await applyRoomMap(map.id);room.players.forEach(p=>p.ready=false);room.mapId=map.id;renderRoom(room);}else transmit({type:'room_map',mapId:map.id});},{id:'roomMapPicker',title:'更换地图',roomOnly:true});
  $('roomMapPreview').tabIndex=0;$('roomMapPreview').setAttribute('role','button');$('roomMapPreview').setAttribute('aria-label','更换地图');
  const openRoomMap=()=>{if(room?.host===id&&!room.playing)roomMapPicker.showModal();};$('roomMapPreview').onclick=openRoomMap;$('roomMapPreview').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();openRoomMap();}};
  lobbyUI = new LobbyUI(data, mapCanvas, {
    roomNotice:text=>{chat('系统',text);if(!started)audio?.notifyChat();},
    connect,
    disconnect: () => leave(),
    create: (name, offline) =>
      offline ? createOfflineRoom(name) : joinRoom(name, true),
    rules: value=>{
      if(!room||room.host!==id||room.playing)return;
      if(room.local){room.rules=factionRules(value);for(const p of room.players)if(!p.bot)p.ready=false;renderRoom(room);}
      else transmit({type:'room_rules',rules:factionRules(value)});
    },
    joinTeam: (team) => {
      if(room?.local){
        if(room.playing || room.players.filter(p=>p.team===team).length>=teamCapacity(room.mapId))return;
        room.players.find(p=>p.id===id).team=team;
        room.players.filter(p=>!p.bot).forEach(p=>p.ready=false);renderRoom(room);
      }else transmit({type:"join_team",team});
    },
    addBot: (team, fill = false) => {
      if (room?.local) {
        if (
          room.playing || room.host !== id || room.players.length >= roomCapacity(room.mapId) ||
          room.players.filter((p) => p.team === team).length >= teamCapacity(room.mapId)
        )
          return;
        if(!aiUnitCandidates(data,data.battleMap,factionRules(room.rules),team).length){chat('系统','当前子模式没有可用的AI单位');return;}
        const count=fill?Math.min(roomCapacity(room.mapId)-room.players.length,teamCapacity(room.mapId)-room.players.filter(p=>p.team===team).length):1;
        for(let n=0;n<count;n++)room.players.push(randomBot(data, ++botSerial, team,Math.random,data.battleMap,factionRules(room.rules)));
        room.players.find((p) => p.id === id).ready = false;
        renderRoom(room);
      } else transmit({ type: fill ? "fill_bots" : "add_bot", team });
    },
    kickPlayer: playerId => transmit({type:"kick_player",id:playerId}),
    removeAllBots:()=>{
      if(!room||room.host!==id||room.playing)return;
      if(room.local){room.players=room.players.filter(p=>!p.bot);room.players.forEach(p=>p.ready=false);lobbyUI.teamPages=[0,0];renderRoom(room);}
      else transmit({type:'remove_all_bots'});
    },
    removeBot: (botId) => {
      if (room?.local) {
        room.players = room.players.filter((p) => p.id !== botId || !p.bot);
        room.players.find((p) => p.id === id).ready = false;
        renderRoom(room);
      } else transmit({ type: "remove_bot", id: botId });
    },
  });
  setInterval(() => {
    if (ws?.readyState === WebSocket.OPEN) {
      if(performance.now()-lastPacket>15000){ws.close();return;}
      pingAt = performance.now();
      transmit({ type: "ping", sentAt:pingAt });
    }
  }, 5000);
  slot =
    base.profile.main === 0
      ? 0
      : (state?.actors.find((a) => a.id === id)?.primarySlot ??
        primarySlot(base.profile));
  sortieUI = new SortieUI(
    data,
    base,
    mapCanvas,
    async (loadout, spawnId) => {
      resetInput();
      lock = null;
      if (localWorld) {
        const deployingWorld=localWorld;
        if (await deployingWorld.deploy(id, loadout, spawnId) && localWorld===deployingWorld) {
          slot = primarySlot(loadout);
          if(state?.match.phase!=="selection")sortieUI.panel.hidden = true;
        }
      } else transmit({ type: "deploy", loadout, spawnId });
    },
    resetInput,
    {
      sendChat:text=>localWorld?chat($("pilotName").value,text):transmit({type:"chat",text}),
      selectDeployment:(loadout,spawnId)=>localWorld?localWorld.selectDeployment(id,loadout,spawnId):transmit({type:"select_deployment",loadout,spawnId}),
      isHost: () => room?.host === id,
      returnLobby: () => {
        if (
          room?.host !== id ||
          !state?.match.ended ||
          state.match.endElapsed < 5
        )
          return;
        if (localWorld) returnToRoom("room");
        else transmit({ type: "return_lobby" });
      },
    },
  );
  {
   const button=document.createElement('button');button.id='openTraining';button.className='primary';button.textContent='训练场';const picker=trainingMapPicker(view,defaultBattleMap,startTraining);button.onclick=()=>picker.showModal();$('lobbyView').append(button);
   const refreshTraining=()=>{resetInput();localAccumulator=0;lock=null;slot=localWorld.actors.get(id).slot;resetBattlePresentation();acceptState(localWorld.snapshot({local:true,borrowed:true}));};
   if(isDeveloperBuild())trainingEditor=new TrainingEditor(view,base,()=>localWorld?.training?localWorld:null,refreshTraining,()=>{resetInput();localAccumulator=0;send();});
   trainingPanel=new TrainingPanel(view,()=>localWorld?.training?localWorld:null,refreshTraining,()=>{resetInput();send();},isDeveloperBuild()?actorId=>{trainingPanel.close();resetInput();localAccumulator=0;trainingEditor.show(actorId);}:null);
   const controls=document.createElement("button");controls.id="trainingControls";controls.textContent="\u8bad\u7ec3\u63a7\u5236";controls.hidden=true;controls.onclick=()=>{resetInput();trainingPanel.toggle();};view.append(controls);
  }
  // Online input prediction runs on requestAnimationFrame; sending is rate limited in send().
  const identity = $("playerIdentity");
  let savedId = "";
  try {
    savedId = localStorage.getItem("projectwar-player-id") || "";
  } catch {}
  const saveId = (value) => {
    const name = value
      .trim()
      .replace(/[\x00-\x1f\x7f]/g, "")
      .slice(0, 24);
    if (!name) return false;
    $("pilotName").value = name;
    try {
      localStorage.setItem("projectwar-player-id", name);
      base?.save();
    } catch {}
    return true;
  };
  identity.addEventListener("cancel", (e) => e.preventDefault());
  $("identityForm").onsubmit = (e) => {
    e.preventDefault();
    if (saveId($("identityInput").value)) identity.close();
  };
  $("pilotName").onchange = () => {
    if (!saveId($("pilotName").value)) identity.showModal();
  };
  if (!saveId(savedId)) identity.showModal();
  $("launch").disabled = false;
  $("launch").textContent = "连接服务器";
  requestAnimationFrame(frame);
  requestAnimationFrame(() => document.documentElement.removeAttribute("data-boot"));
} catch (e) {
  window.reportBootFailure?.(e.message);
  $("launch").textContent = "加载失败，请刷新";
  $("notice").textContent = e.message;
  console.error(e);
}
// Read-only diagnostics for browser verification and future development.
window.ProjectWar = {
  get graphics(){return {simulationThread:localWorld?.remote?'worker':'main',simulationMetrics:localWorld?.metrics,snapshotAge:localWorld?.remote?Date.now()-localWorld.wallTime:0,snapshotWallTime:localWorld?.wallTime,backend:battleGL&&!battleGL.lost?"webgl":"canvas2d",error:graphicsError,contextLost:!!battleGL?.lost,...battleGL?.stats,onscreenActors};},
  get state() {
    return state;
  },
  get playerId() {
    return id;
  },
  get data() {
    return data;
  },
  get presentation() {
    return {
      effects: effects?.drawn,
      underwater:audio?.underwater,waterSplashes:waterEnvironment.splashes.length,waterFilterHz:audio?.worldFilter?.frequency.value,
      audio: audio?.counts,
      audioErrors: audio?.errors,
      buffers: audio?.buffers.size,
      footstepVoices: audio?.steps.size,
      boostVoices: audio?.loops.size,
    };
  },
  get animationTime() {
    return visualTime;
  },
  get camera() {
    const a = cameraAnchor;
    return a
      ? {
          spectating: spectator.target,
          scoped: scopeSlot!==null,
          angle: 0,
          x: a.x + cameraPan.x,
          y: a.y + cameraPan.y,
          pan: { ...cameraPan },
          cursor: { ...cursor },
          zoom: cameraZoom,
          baseZoom: cameraBaseZoom, heightFactor: cameraHeightFactor,
        }
      : null;
  },
};

document.getElementById("clientVersion").textContent = "v" + (globalThis.ProjectWarPack?.version || document.querySelector('meta[name="application-version"]').content);

function setWeaponName(el,name){
 name=translate(name);const layout=W+':'+H;if(el.dataset.name===name&&el.dataset.nameLayout===layout)return;
 el.dataset.nameLayout=layout;
 if(el.dataset.name!==name){el.dataset.name=name;el.replaceChildren(Object.assign(document.createElement('span'),{className:'weapon-name-text',textContent:name}));}
 const text=el.firstElementChild;if(!text)return;
 const overflow=Math.max(0,text.scrollWidth-el.clientWidth);
 el.classList.toggle('scrolling-name',overflow>1);el.style.setProperty('--name-overflow',-overflow+'px');
}

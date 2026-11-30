import {signedModifier,reducedTurnSpeed} from './equipment-penalties.js';
import {shieldWeaponAvailable,shieldWeaponLabel} from './shield-weapons.js';
import {COUNTER_BRANCHES} from './weapon-parameters.js';
import {mountShieldSlot} from './shield-slot-ui.js';
import {DAMAGE_TYPES,damageGroup} from './damage-profile.js';
import {loadoutSpec,activeLoadoutSpec,replacementKeys,replaceMainWeapon,secondaryReplacementKeys,replaceSecondaryWeapon,equipmentName} from './weapon-loadout.js';
import {Encyclopedia} from './encyclopedia.js';
import {BaseInventoryPages} from './base-inventory-pages.js';
import {normalizeBaseInventory,syncPilotAssignments} from './pilot-roster.js';
import {addPreviewLabels} from './preview-labels.js';
import {bindDragPreview} from './drag-preview.js';
import {profileFiles} from './profile-files.js';
import {previewActor} from './unit-preview.js';
import {mountUnitEditor,renderWeaponLibrary} from './unit-editor.js';
import { ROOM_CAPACITY } from "./room-limits.js";
import { respawnSeconds,loadoutCost,costLabel,orderedInventory,inventoryNumber,unitData, UNIT_IDS, kitSlot, normalizeLoadout, normalizeFormation, formationLoadouts, mainSlots, weaponSlotNumber, secondarySlots, normalizeInventory, inventoryUnits } from "./catalog.js";
import { assetUrl } from "./assets.js";
import { actorPose, transform, visible, drawActor } from "./skeleton.js";
import { drawRoleBadge } from "./unit-badge.js";
const previewBackdrop=u=>u.vehicleController?.type==='ship'||u.unitTags?.some(t=>['Ship','MA','Large','LargeUnit','Transport'].includes(t))?'ui/warehouse-ship-topdown.webp':'ui/warehouse-unit-topdown.webp';
const $ = (id) => document.getElementById(id);
export const KIT_SLOTS = { beam_spray: 1, machine_gun: 3, bazooka: 4 };
export const primarySlot = profile => profileCatalog ? kitSlot(unitData(profileCatalog,{unitId:profile.unit,kit:profile.kit}),profile.kit) : 1;
const fresh = () => ({
  version: 1,
  inventory: normalizeInventory(),
  formation: UNIT_IDS.slice(0, 4),
  unit: "RGM_79",
  name: "吉姆",
  main: 1,
  kit: profileCatalog?normalizeLoadout(profileCatalog,{unit:"RGM_79"}).kit:"beam_spray",
  secondary: true,
  facilities: { hq: 1, factory: 1, giantFactory: 1, beacon: 1, academy: 1 },
});
let profileCatalog;
export function validateProfile(value, catalog=profileCatalog) {
  const knownKit=(unit,kit)=>typeof kit==='string' && (catalog ? !!loadoutSpec(unitData(catalog,unit),kit)||unitData(catalog,unit).unit.weaponKits.some(k=>k.id===kit) : /^(?:beam_spray|machine_gun|bazooka|beam_rifle|cannon|missile_launcher|kit_\d+|special_[\w]+)$/.test(kit));
  if (
    value?.version !== 1 ||
    !UNIT_IDS.includes(value.unit) ||
    ![0, 1].includes(value.main) ||
    (value.kit !== undefined && !knownKit(value.unit,value.kit)) ||
    typeof value.secondary !== "boolean" ||
    typeof value.name !== "string" ||
    !value.name.trim() ||
    value.name.length > 24
  )
    throw Error("不是有效的 ProjectWar 客制化存档");
  // Imported profiles can only select owned models and level-one facilities.
  return {
    ...fresh(),
    ...normalizeBaseInventory(value),
    name: value.name.trim(),
    inventory: normalizeInventory(value.inventory),
    unitSort:["stock","cost-up","cost-down","name"].includes(value.unitSort)?value.unitSort:"stock",
    activeFormation: typeof value.activeFormation==='string'?value.activeFormation:null,
    formations: Array.isArray(value.formations)?value.formations.filter(f=>f&&typeof f.id==='string'&&Array.isArray(f.formation)).map(f=>({id:f.id,name:String(f.name||'Formation').slice(0,24),formation:normalizeFormation(f.formation,value.unit,normalizeInventory(value.inventory)),formationKits:Array.isArray(f.formationKits)?f.formationKits.slice(0,4).map(k=>typeof k==='string'?k:null):[]})):[],
    formation: normalizeFormation(value.formation, value.unit, normalizeInventory(value.inventory)),
    formationKits: Array.isArray(value.formationKits) ? value.formationKits.slice(0,4).map(k => typeof k === "string" ? k : null) : [],
    unitPilots: Object.fromEntries(UNIT_IDS.filter(id=>{
      const p=value.unitPilots?.[id];
      return p && typeof p.portrait==="string" && /^(?:data:image\/(?:png|jpeg|webp);base64,|pilots\/)/.test(p.portrait);
    }).map(id=>[id,{pilotId:typeof value.unitPilots[id].pilotId==="string"?value.unitPilots[id].pilotId:undefined,name:String(value.unitPilots[id].name||""),portrait:value.unitPilots[id].portrait}])),
    unit: value.unit,
    loadouts: Object.fromEntries(
      UNIT_IDS.filter((id) => knownKit(id,value.loadouts?.[id])
      ).map((id) => [id, value.loadouts[id]]),
    ),
    main: 1,
    kit: value.kit || "beam_spray",
    secondary: !["MS_06F", "RGM_79_G"].includes(value.unit),
  };
}
export class BaseUI {
  constructor(data, images, actions) {
    this.data = data;
    profileCatalog=data;
    this.images = images;
    this.actions = actions;
    this.page = "lobby";
    this.encyclopedia=new Encyclopedia(data,$("encyclopediaPanel"));
    document.querySelectorAll("[data-section]").forEach((b) => {
      b.onclick = () =>
        this.go(b.dataset.section === "lobby" ? (this.actions.inRoom?.()?"room":"lobby") : b.dataset.section === "catalog" ? "catalog" : "facilities");
    });
    this.profile = fresh();
    try {
      const stored = profileFiles.restored || localStorage.getItem("projectwar-profile");
      if (stored) this.profile = validateProfile(JSON.parse(stored));
    } catch {profileFiles.rejectRestore();}
    document
      .querySelectorAll("[data-page]")
      .forEach((b) => (b.onclick = () => this.go(b.dataset.page)));
    $("roomFormation").onclick = () => this.go("formation");
    $("closeFormationPicker").onclick = () => this.closeFormationPicker();
    $("closeCustomize").onclick = () => this.closeCustomize();
    document.addEventListener("keydown", e => {
      if(e.code === "Escape" && !$("formationPicker").hidden) { e.preventDefault(); this.closeFormationPicker(); return; }
      if(e.code === "Escape" && !$("customizePanel").hidden) { e.preventDefault(); this.closeCustomize(); }
    });
    this.profile = {
      ...this.profile,
      ...normalizeLoadout(this.data, this.profile),
    };
    this.inventoryPages=new BaseInventoryPages(this);this.inventoryPages.initialize();
    profileFiles.mount(this, validateProfile);
    $("manageFormations").onclick=()=>this.manageFormations();
    this.render();
    this.go("lobby");
  }
  save() {
    syncPilotAssignments(this.profile);
    this.profile.formation = normalizeFormation(this.profile.formation, this.profile.unit, this.profile.inventory);
    this.profile.formationKits = formationLoadouts(this.data,this.profile).map(c=>c.kit);
    const total=this.profile.formation.reduce((sum,id,index)=>sum+(id?loadoutCost(this.data,id,this.profile.formationKits[index]):0),0);
    $('formationTotalCost').textContent=`${total}C`;
    this.rememberFormation();
    // Inspecting one formation copy must preserve the model-wide kit preference.
    this.profile.loadouts = { [this.profile.unit]: this.profile.kit, ...this.profile.loadouts };
    try {
      localStorage.setItem("projectwar-profile", JSON.stringify(this.profile));
      profileFiles.save(this.profile);
      $("menuNotice").textContent = "配置已保存";
    } catch {
      $("menuNotice").textContent = "浏览器不允许本地保存，请检查存储权限";
    }
    this.actions.loadout(this.profile);
  }
  openCustomize(unit, slot = null) {
    const returnPage="formation";
    if(this.page !== "customize")this.go("customize");
    this.customizeReturnPage=returnPage;
    this.profile.formationKits = formationLoadouts(this.data,this.profile).map(c=>c.kit);
    const total=this.profile.formation.reduce((sum,id,index)=>sum+(id?loadoutCost(this.data,id,this.profile.formationKits[index]):0),0);
    $('formationTotalCost').textContent=`${total}C`;
    this.customizeSlot = slot;
    this.profile = {...this.profile, ...normalizeLoadout(this.data, {
      unit, kit: slot == null ? this.profile.loadouts?.[unit] || (unit === this.profile.unit ? this.profile.kit : undefined) : this.profile.formationKits[slot],
    })};
    this.save(); this.customize(); this.storage();
    $("customizePanel").hidden = false;
    $("closeCustomize").hidden = !this.customizeReturnPage;
    if(this.customizeReturnPage)$("closeCustomize").focus();
  }
  closeCustomize() {
    this.go("formation");
  }
  go(page) {
    if(page === "storage" || page === "hangar")page="formation";
    this.customizeReturnPage=null;
    this.customizeSlot=null;
    $("closeCustomize").hidden=true;
    $("formationPicker").hidden=true;
    this.page = page;
    if(page === "dorm" || page === "warehouse")this.inventoryPages.open(page);
    if (page === "formation") {this.formation();this.storage();}
    if (page === "customize") {
      this.profile.kit = this.profile.loadouts?.[this.profile.unit] || this.profile.kit;
      this.customize();
    }
    if(page==="catalog")this.encyclopedia.render();
    if(page==="weapons")renderWeaponLibrary(this);
    const section = ["catalog","weapons"].includes(page)?"catalog":["lobby", "room"].includes(page) ? "lobby" : "base";
    document.querySelectorAll("#baseNav [data-page]").forEach((b) => {
      b.hidden =
        (["catalog","weapons"].includes(b.dataset.page)?"catalog":["lobby", "room"].includes(b.dataset.page) ? "lobby" : "base") !==
        section;
    });
    document
      .querySelectorAll("[data-section]")
      .forEach((b) =>
        b.setAttribute(
          "aria-pressed",
          String(
            b.dataset.section ===
              section,
          ),
        ),
      );
    document
      .querySelectorAll("[data-base-page]")
      .forEach((p) => (p.hidden = p.dataset.basePage !== page));
    document
      .querySelectorAll("[data-page]")
      .forEach((b) =>
        b.setAttribute("aria-pressed", String(b.dataset.page === (page === "customize" ? "formation" : page))),
      );
    $("baseTitle").textContent = {
      catalog: "单位图鉴",
      weapons: "武器总览",
      lobby: "作战大厅",
      room: "当前房间",
      facilities: "基地设施",
      customize: "客制化",
      formation: "编组",
    }[page];
  }
  render() {
    this.customize();
    this.storage();
    this.formation();
    this.facilities();
  }
  customize() {
    if(!unitData(this.data,this.profile.unit).unit.abilities?.some(a=>a.type==='transform'))this.customizeForm=false;
    const listScroll=$("customUnitList")?.scrollTop || 0;
    const back=$("closeCustomize");if(back)$("customizePanel").prepend(back);
    document.querySelector(".custom-unit-list-panel")?.remove();
    const data = unitData(this.data, {unitId:this.profile.unit,kit:this.profile.kit,transformed:!!this.customizeForm}),
      u = data.unit;
    $("hangarContent").innerHTML = `
      <div class="custom-banner"><strong>Customize</strong><span id="customTarget"></span></div>
      <div class="hangar-layout customize-workspace">
        <div class="custom-unit-list-panel"><div class="custom-panel-title">\u5355\u4f4d\u5217\u8868 <span id="customUnitCapacity">${inventoryUnits(this.profile).length}/${Math.max(20,inventoryUnits(this.profile).length)}</span></div><div id="customUnitList"></div></div>
        <div class="custom-equipment"><div class="custom-panel-title">武器与技能 <span>ARMAMENTS</span></div><label class="custom-kit" hidden><select id="weaponKit"></select></label><div class="armament-tabs"><button data-armament="weapons">武器</button><button data-armament="skills">技能</button><button data-armament="parts">零件</button></div><div class="equipment-content"><div class="custom-armaments"><div id="armamentList"></div></div><div class="custom-weapon-details"><div id="weaponDetailsBody"></div></div></div></div>
        <div class="custom-right-column">
          <div class="unit-stage"><div class="custom-panel-title">MS PREVIEW <span id="previewModel"></span></div><canvas id="hangarPreview" width="640" height="300"></canvas></div>
          <div class="unit-config"><div class="custom-panel-title">\u5355\u4f4d\u4fe1\u606f <span>UNIT INFO</span></div><dl class="unit-stats"></dl><div class="custom-performance"></div></div>
        </div>
      </div>`;
    const filters=this.unitFilters||={query:"",role:"",faction:"",era:"",sort:this.profile.unitSort||"stock"};
    const tools=document.createElement("div");tools.className="unit-list-tools";
    tools.innerHTML='<input id="unitSearch" type="search" placeholder="\u641c\u7d22\u5355\u4f4d\u540d\u79f0 / ID"><select id="unitFaction" aria-label="Faction"></select><select id="unitEra" aria-label="Era"></select><select id="unitRole" aria-label="Role"></select><select id="unitSort" aria-label="Sort"></select>';
    $("customUnitList").before(tools);
    const listTitle=document.querySelector(".custom-banner");if(back){listTitle.prepend(back);back.hidden=false;back.onclick=()=>this.closeCustomize();}
    const options=(id,values,value)=>{for(const [key,label] of values)$(id).add(new Option(label,key));$(id).value=value;};
    const tags=inventoryUnits(this.profile).flatMap(id=>unitData(this.data,id).unit.tags||[]);
    options("unitFaction",[["","\u5168\u90e8\u9635\u8425"],...[...new Set(tags.filter(t=>['EFSF','ZEON','PMC','OMNI','ZAFT','ORB'].includes(t)))].map(t=>[t,{EFSF:'\u5730\u7403\u8054\u90a6',ZEON:'\u5409\u7fc1',PMC:'PMC',OMNI:'地球联合军',ZAFT:'扎夫特',ORB:'奥布'}[t]])],filters.faction);
    options("unitEra",[["","\u5168\u90e8\u5e74\u4ee3"],...[...new Set(tags.filter(t=>/^(?:\d{4}T\d+|CE_\d{4}_T\d+)$/.test(t)))].sort().map(t=>[t,t.startsWith('CE_')?`C.E. ${t.slice(3,7)} / ${t.slice(8)}`:`U.C. ${t.slice(0,4)} / ${t.slice(4)}`])],filters.era);
    options("unitRole",[["","\u5168\u90e8\u5c5e\u6027"],["raid","\u7a81\u51fb"],["general","\u6cdb\u7528"],["support","\u652f\u63f4"],["normal","\u4e00\u822c"]],filters.role);
    options("unitSort",[["stock","\u5e93\u5b58\u987a\u5e8f"],["cost-up","COST \u4f4e\u5230\u9ad8"],["cost-down","COST \u9ad8\u5230\u4f4e"],["name","\u540d\u79f0\u6392\u5e8f"]],filters.sort);
    $("unitSearch").value=filters.query;
    for(const [id,key] of [["unitSearch","query"],["unitFaction","faction"],["unitEra","era"],["unitRole","role"],["unitSort","sort"]])$(id).addEventListener(id==="unitSearch"?"input":"change",()=>{filters[key]=$(id).value;if(key==="sort"){this.profile.unitSort=filters.sort;this.save();this.formation();}this.storage();});
    $("customTarget").textContent = (this.customizeSlot == null ? "" : `MS ${String(this.customizeSlot+1).padStart(2,"0")} / `) + u.name;
    $("previewModel").textContent = u.name;
    addPreviewLabels(document.querySelector('.unit-stage'),u);
    document.querySelector(".unit-stage").style.backgroundImage =
      `linear-gradient(#07131b1a,#07131b33),url("${assetUrl(previewBackdrop(u))}")`;
    const stats = document.querySelector(".unit-stats");
    const infoTabs = document.createElement("div");
    infoTabs.className = "unit-info-tabs";
    stats.before(infoTabs);
    const roster = UNIT_IDS.map(id=>unitData(this.data,id).unit);
    const walk=v=>v.mobility?v.mobility.moveSpeed*v.mobility.worldScale:v.sourceStats.walkSpeed*240;
    const boost=v=>Math.max(0,(v.mobility?v.mobility.boostSpeed*v.mobility.worldScale:v.sourceStats.boostSpeed*240)+(v.equipmentBoostSpeedPenalty||0));
    // Weighted roster-relative ratings; raw values remain on the performance tab.
    const rating=(v,parts)=>Math.round(100*parts.reduce((sum,[get,weight])=>sum+weight*Math.max(0,get(v))/Math.max(1,...roster.map(get)),0)/parts.reduce((sum,[,weight])=>sum+weight,0));
    const axes = [
      ["\u8010\u4e45",v=>rating(v,[[x=>x.stats.hp,.8],[x=>x.shield.hp,.2]])],
      ["\u673a\u52a8",v=>rating(v,[[walk,.65],[x=>reducedTurnSpeed(x,x.mobility?.moveRotateSpeed??110),.35]])],
      ["\u653b\u51fb",v=>rating(v,[[x=>100+x.attackBonuses.shooting,.35],[x=>100+x.attackBonuses.beam,.075],[x=>100+x.attackBonuses.shell,.075],[x=>100+x.attackBonuses.melee,.5]])],
      ["\u7eed\u822a",v=>rating(v,[[x=>x.stats.en,1]])],
      ["\u9632\u5fa1",v=>rating(v,[[x=>['shell','beam','melee','dp'].reduce((n,k)=>n+(x.defenses[k]?.percent??0),0),.7],[x=>['shell','beam','melee','dp'].reduce((n,k)=>n+(x.defenses[k]?.flat??0),0),.3]])],
      ["\u63a8\u8fdb",v=>rating(v,[[boost,.4],[x=>x.boostCapacity??100,.4],[x=>x.duel?.boostRecoverSpeed??25,.2]])],
    ];
    const point=(i,r)=>[200+Math.cos(-Math.PI/2+i*Math.PI/3)*r,160+Math.sin(-Math.PI/2+i*Math.PI/3)*r];
    const polygon=r=>axes.map((_,i)=>point(i,r).join(",")).join(" ");
    const values=axes.map(([,get],i)=>point(i,100*Math.max(0,Math.min(1,(get(u)||0)/100))).join(",")).join(" ");
    stats.className="unit-radar";
    stats.innerHTML=`<svg viewBox="0 0 400 320" role="img" aria-label="\u5355\u4f4d\u516d\u7ef4\u56fe">
      ${[.25,.5,.75,1].map(r=>`<polygon class="radar-grid" points="${polygon(100*r)}"/>`).join("")}
      ${axes.map((_,i)=>{const [x,y]=point(i,100);return `<line class="radar-grid" x1="200" y1="160" x2="${x}" y2="${y}"/>`}).join("")}
      <polygon class="radar-values" points="${values}"/>
      ${axes.map(([label,get],i)=>{const [x,y]=point(i,132);return `<text x="${x}" y="${y-3}" text-anchor="middle">${label}<tspan x="${x}" dy="19">${get(u)||0}</tspan></text>`}).join("")}
    </svg>`;
    const performance=document.querySelector(".custom-performance");
    const addBar=(panel,label,value,max=100,suffix="")=>{
      const row=document.createElement("div");
      row.innerHTML=`<span>${label}</span><b>${value}${suffix}</b><i><em style="width:${Math.max(0,Math.min(100,value/Math.max(1,max)*100))}%"></em></i>`;
      panel.append(row);
    };
    for(const [label,get] of [["\u8010\u4e45",v=>v.stats.hp],["EN",v=>v.stats.en]]) addBar(performance,label,get(u)||0,Math.max(1,...roster.map(get)));
    addBar(performance,"DP \u4e0a\u9650",u.duel?.dpMax??1000,2000);
    for (const [label, value, max, suffix] of [
      [
        "步行速度",
        Math.round(
          u.mobility
            ? u.mobility.moveSpeed * u.mobility.worldScale
            : u.sourceStats.walkSpeed * 240,
        ),
        600,
        "",
      ],
      [
        "推进速度",
        Math.round(
          boost(u),
        ),
        600,
        "",
      ],
    ]) {
      const row = document.createElement("div");
      row.innerHTML = `<span>${label}</span><b>${value}${suffix}</b><i><em style="width:${Math.min(100, (value / max) * 100)}%"></em></i>`;
      document.querySelector(".custom-performance").append(row);
    }
    for(const [label,value,max,suffix] of [
      ["COST",loadoutCost(this.data,u.id,this.profile.kit),1000,""],
      ["\u6b65\u884c\u8f6c\u5411",Math.round(reducedTurnSpeed(u,u.mobility?.moveRotateSpeed??u.sourceStats.turnSpeed*180/Math.PI)),360,"\u00b0/s"],
      ["\u63a8\u8fdb\u8f6c\u5411",Math.round(reducedTurnSpeed(u,u.mobility?.boostRotateSpeed??u.sourceStats.turnSpeed*180/Math.PI)),360,"\u00b0/s"],
      ["\u63a8\u8fdb\u5668\u5bb9\u91cf",u.boostCapacity??100,200,""],
      ["\u63a8\u8fdb\u6d88\u8017",u.duel?.boostFuelUsePerSecond??10,100,"/s"],
      ["\u63a8\u8fdb\u6062\u590d",u.duel?.boostRecoverSpeed??25,100,"/s"],
      ["\u8fc7\u70ed\u6062\u590d",u.duel?.boostOverHeatRecoverSpeed??35,100,"/s"],
    ])addBar(performance,label,value,max,suffix);
    const bonuses=document.createElement("div");bonuses.className="custom-performance unit-bonuses";
    for(const [key,label] of Object.entries({shooting:"\u5c04\u51fb\u52a0\u6210",melee:"\u683c\u6597\u52a0\u6210",beam:"\u5149\u675f\u52a0\u6210",shell:"\u5b9e\u5f39\u52a0\u6210"}))addBar(bonuses,label,u.attackBonuses[key]??0,100,"%");
    for(const [key,label] of Object.entries({shell:"\u5b9e\u5f39",beam:"\u5149\u675f",melee:"\u683c\u6597",dp:"DP",sp:"SP"})) {
      addBar(bonuses,`${label}\u6297\u6027`,u.defenses[key]?.percent??0,100,"%");
      addBar(bonuses,`${label}\u56fa\u5b9a\u51cf\u4f24`,u.defenses[key]?.flat??0,500);
    }
    performance.after(bonuses);
    const terrainNames = {
      ground: "地面",
      space: "宇宙",
      water: "水中",
      air: "空中",
      atmosphere: "大气层",
      mountain: "山地",
      forest: "森林",
      snow: "雪地",
      desert: "沙漠",
      rubble: "废墟",
    };
    for (const [key, value] of Object.entries(u.stats.adaptability || {})) {
      if (["mountain","forest","snow","desert","rubble"].includes(key)) continue;
      addBar(bonuses,terrainNames[key] || key,value,100,"%");
      bonuses.lastElementChild.dataset.adaptability=key;
    }
    const panels = [
      stats,
      document.querySelector(".custom-performance"),
      bonuses,
    ];
    const infoBody=document.createElement("div");infoBody.className="unit-info-body";
    infoTabs.after(infoBody);infoBody.append(...panels);
    const selectInfo = (index) => {
      infoBody.scrollTop=0;
      this.infoTab = index;
      panels.forEach((panel, n) => (panel.hidden = n !== index));
      [...infoTabs.children].forEach((button, n) =>
        button.setAttribute("aria-pressed", String(n === index)),
      );
    };
    ["基础", "性能", "加成"].forEach((label, index) => {
      const button = document.createElement("button");
      button.textContent = label;
      button.onclick = () => selectInfo(index);
      infoTabs.append(button);
    });
    selectInfo(Math.min(this.infoTab || 0, panels.length - 1));
    const chosen = [
      ...(data.kitMainSlots?.[this.profile.kit]||mainSlots(data,this.profile.kit)).map((slot,index)=>[`MAIN ${weaponSlotNumber(data,this.profile.kit,slot)}`,data.weapons[slot]]),
      ...(data.kitSecondarySlots?.[this.profile.kit]||secondarySlots(data,this.profile.kit)).map((slot,i)=>[`SUB ${weaponSlotNumber(data,this.profile.kit,slot,true)} / Q / Tab`,data.weapons[slot]]),
    ];
    for (const [slot, w] of chosen) {
      if (w.disabled&&!w.placeholder&&!w.shieldLocked) continue;
      const card = document.createElement("article");
      card.className = "armament-card";if(w.shieldLocked){card.style.opacity=".45";card.title="需要装备绑定武器或盾牌";}
      card.dataset.kind = "weapons";card.dataset.slotLabel=slot;
      if (w.icon) {
        const icon = document.createElement("img");
        icon.className = "armament-icon";
        icon.src = assetUrl(w.icon);
        icon.alt = "";
        card.append(icon);
      }
      const tag = document.createElement("small"),
        title = document.createElement("h3"),
        desc = document.createElement("p");
      tag.textContent = w.slot === "skill" ? "\u884c\u52a8 / E" : slot;
      const slotBadge=document.createElement("b");slotBadge.className="armament-slot";
      slotBadge.textContent=secondarySlots(data,this.profile.kit).includes(data.weapons.indexOf(w))?"Q":String(weaponSlotNumber(data,this.profile.kit,data.weapons.indexOf(w)));
      slotBadge.title=tag.textContent;card.append(slotBadge);
      title.textContent = w.name;
      desc.textContent = `伤害 ${w.damagePerShot || 0} · DP ${w.nativePayload?.DpDamage || 0} · COST +${w.costIncrement||0}`;
      card.append(title, desc);
      const detail = document.createElement("p");
      detail.className = "armament-detail";
      detail.textContent =
        w.slot === "skill"
          ? "副武器 · 冲撞"
          : w.type === "melee"
            ? `${w.combos?.length||1} \u6bb5\u683c\u6597`
            : `${w.energyMode === "magazine" ? "换弹 EN " + w.reloadEnergy : "射击 EN " + (w.energyCost || 0)} · ${w.burst ? w.burst.count + " 发一轮" : "射击间隔 " + w.tuning.interval + " 秒"}`;
      card.append(detail);
      const resources = document.createElement("p");
      resources.className = "armament-detail";
      resources.textContent =
        w.energyMode === "heat"
          ? `过热率 ${w.heat.perShot}% / 发${w.heat.fullCharge?" / \u6ee1\u84c4\u529b "+w.heat.fullCharge+"%":""} · 冷却 ${w.heat.recovery}% / 秒`
          : w.energyMode === "magazine"
            ? `弹匣 ${w.tuning.magazine} / ${w.tuning.magazine} · 备弹 ${w.reloadEnergy ? Math.floor(u.stats.en / w.reloadEnergy) * w.tuning.magazine : "∞"}（EN）`
            : w.slot === "skill"
              ? `冷却 ${w.nativeTiming?.cooldown || 3} 秒`
              : "弹量 ∞";
      const types = {
        shell: "实弹",
        beam: "光束",
        melee: "格斗",
        meleeShell: "格斗实弹",
        meleeBeam: "格斗光束",
        explosion: "爆炸",
      };
      const damage = document.createElement("p");
      damage.className = "armament-detail";
      damage.textContent = Object.entries(w.damageComponents || {})
        .filter(([, v]) => v > 0)
        .map(([k, v]) => `${types[k] || k} ${v}`)
        .join(" / ");

      const more = document.createElement("details"),
        summary = document.createElement("summary");
      summary.textContent = "详细参数";
      more.append(summary, tag, detail, resources, damage);
      const parameters = document.createElement("p");
      parameters.className = "armament-detail";
      parameters.textContent = `射程 ${w.tuning?.range ?? "—"} · 弹速 ${w.tuning?.speed ?? 0} · 命中 ${w.hit ?? "—"} · 部位破坏 ${w.partBreakModifier ?? 1}×`;
      if(w.chargeSeconds)parameters.textContent+=` / Charge ${w.chargeSeconds}s`;
      if(w.lockSeconds)parameters.textContent+=` / Lock ${w.lockSeconds}s`;
      more.append(parameters);
      const showDetails=()=>{
        this.selectedWeaponLabel=slot;const host=$("weaponDetailsBody");host.replaceChildren();
        const effect=document.createElement('section');effect.className='weapon-effect-panel';
        const frame=document.createElement('div');frame.className='weapon-detail-art';const icon=card.querySelector('img');if(icon){const copy=icon.cloneNode(true);copy.className='weapon-detail-icon';frame.append(copy);}
        effect.append(frame,title.cloneNode(true));
        const stats=document.createElement('dl');stats.className='weapon-stat-grid';
        const stat=(label,value)=>{const item=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;dd.textContent=value;item.append(dt,dd);stats.append(item);};
        stat('伤害',w.damagePerShot||0);stat('DP',w.nativePayload?.DpDamage||0);
        stat('绑定装备',shieldWeaponLabel(unitData(this.data,u.id),w.armoryKey||Object.keys(unitData(this.data,u.id).loadoutLibrary||{}).find(k=>unitData(this.data,u.id).loadoutLibrary[k].weapon.id===w.id)));stat('副武器同时开火',w.blockWhilePrimaryFiring?'主武器开火时禁止':'允许');stat('推进速度修正',signedModifier(w.boostSpeedPenalty));stat('普通 / 推进转向修正',signedModifier(w.turnSpeedPenalty)+'°/秒');stat('装备槽位',tag.textContent);stat('COST 增加量','+'+(w.costIncrement||0));
        if(w.type==='melee')stat('格斗段数',(w.combos?.length||1)+' 段');
        if(w.counter?.enabled){stat('反击分支',COUNTER_BRANCHES[w.counter.branch]||w.counter.branch);stat('反击架势','左键发动 / 再次左键取消');stat('架势移动速度','50%（防御姿态）');stat('受格斗伤害 / DP','25% / 25%');stat('反击伤害倍率',w.counter.damageMultiplier+'×');}
        if(w.meleeMotion){stat('突进距离',w.meleeMotion.lungeDistance);stat('突进时间',w.meleeMotion.lungeDuration+' 秒');stat('攻击半角',w.meleeMotion.halfAngleDegrees+'°');}
        if(w.type==='melee'&&!w.actionWeapon&&!w.id?.startsWith('Common_Push')&&!w.projectile?.tether){stat('首段推进格斗提速','+'+(w.boostLungeSpeedPercent??50)+'%');stat('首段推进格斗额外热量',(w.boostLungeHeat??10)+' 点');}
        if(w.tuning){stat('射击间隔',w.tuning.interval+' 秒');stat('射程',w.tuning.range??'—');stat('弹速',w.tuning.speed??0);}
        if(w.energyMode==='heat'){stat('单发过热',w.heat.perShot+'%');stat('过热恢复',w.heat.recovery+'% / 秒');if(w.heat.fullCharge)stat('满蓄力过热',w.heat.fullCharge+'%');}
        else if(w.energyMode==='magazine'){stat('弹匣容量',w.tuning.magazine);stat('换弹 EN',w.reloadEnergy||0);}
        else stat('弹量','∞');
        stat('射击 EN',w.energyCost||0);
        for(const [key,value] of Object.entries(w.damageComponents||{}))if(value>0)stat('命中 · '+(DAMAGE_TYPES[key]||key),value);
        if(w.nativePayload?.ProjectileExplosionRange||w.explosionDamage!=null){const area=damageGroup(w,'area');stat('范围 DP',area.dp);stat('爆炸范围',Math.max(w.nativePayload?.ProjectileExplosionRange||0,w.nativePayload?.ProjectileBlastRange||0)*2.6);for(const [key,value]of Object.entries(area.components))if(value>0)stat('范围 · '+(DAMAGE_TYPES[key]||key),value);}
        if(w.chargeSeconds){const charged=damageGroup(w,'charged');stat('满蓄力 DP',charged.dp);for(const [key,value]of Object.entries(charged.components))if(value>0)stat('满蓄力 · '+(DAMAGE_TYPES[key]||key),value);}
        if(w.chargeSeconds)stat('蓄力时间',w.chargeSeconds+' 秒');
        if(w.category==='missile')stat('导弹耐久',w.projectile?.hp??100);
        if(w.lockSeconds)stat('锁定时间',w.lockSeconds+' 秒');
        stat('部位破坏', (w.partBreakModifier??1)+'×');effect.append(stats);
        const replacements=document.createElement('section');replacements.className='weapon-replacement-panel';const heading=document.createElement('h3');heading.textContent='可替换武器';const list=document.createElement('div');list.className='weapon-replacement-list';replacements.append(heading,list);host.append(effect,replacements);
        const raw=unitData(this.data,u.id),spec=activeLoadoutSpec(raw,this.profile.kit,!!this.customizeForm),sub=slot.startsWith('SUB '),order=Number(slot.match(/(?:MAIN|SUB) (\d+)/)?.[1]),orders=sub?spec?.defaults.secondaryOrders:spec?.defaults.mainOrders,index=(orders||[]).indexOf(order),selectedKeys=sub?spec?.defaults.secondary:spec?.keys;
        const options=index>=0&&spec?(sub?secondaryReplacementKeys(raw,(this.customizeForm?raw.transformLoadouts:raw.weaponLoadouts)[spec.legacy].secondary[index],order,!!this.customizeForm):replacementKeys(raw,spec.defaults.main[index],index,order,!!this.customizeForm)):[];
        for(const key of options){const entry=raw.loadoutLibrary[key],button=document.createElement('button');button.className='replacement-weapon';button.dataset.weaponKey=key;const img=new Image();if(entry.weapon.icon)img.src=assetUrl(entry.weapon.icon);const body=document.createElement('span'),name=document.createElement('strong'),cost=document.createElement('small'),state=document.createElement('b');name.textContent=entry.weapon.name;cost.textContent=`COST +${entry.weapon.costIncrement||0}`;const proposed={...spec,keys:sub?spec.keys:spec.keys.map((k,i)=>i===index?key:k),defaults:sub?{...spec.defaults,secondary:spec.defaults.secondary.map((k,i)=>i===index?key:k)}:spec.defaults};const locked=!shieldWeaponAvailable(raw,key,spec.shield,proposed);state.textContent=locked?'缺少绑定装备':selectedKeys[index]===key?'装备中':'选择';if(locked){button.style.opacity='.4';button.title='需要：'+shieldWeaponLabel(raw,key);}body.append(name,cost);button.append(img,body,state);button.disabled=locked||spec.keys.includes(key)||spec.defaults.secondary.includes(key);button.onclick=()=>{const token=(sub?replaceSecondaryWeapon:replaceMainWeapon)(raw,this.profile.kit,index,key,!!this.customizeForm);this.setUnitKit(u.id,token,this.customizeSlot);this.customize();this.storage();};list.append(button);}
        if(options.length<=1){const note=document.createElement('p');note.textContent=index<0?'固定武装，不可替换':'此槽位暂无其他兼容武器';list.append(note);}
        document.querySelectorAll('#armamentList .armament-card').forEach(c=>c.classList.toggle('selected',c===card));
      };
      card.tabIndex=0;card.setAttribute('role','button');card.onclick=showDetails;card.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();showDetails();}};
      if(slot===(this.selectedWeaponLabel||chosen[0]?.[0]))showDetails();
      $("armamentList").append(card);
    }
    const showContext = (card, name, icon, lines) => {
      const host=$("weaponDetailsBody");host.replaceChildren();
      const effect=document.createElement('section');effect.className='weapon-effect-panel';
      const art=document.createElement('div');art.className='weapon-detail-art';
      if(icon){const img=new Image();img.src=assetUrl(icon);img.alt=name;art.append(img);}
      else {const placeholder=document.createElement('span');placeholder.className='equipment-placeholder';placeholder.textContent=card?.dataset.kind==='parts'?'+':'◇';art.append(placeholder);}
      const title=document.createElement('h3');title.textContent=name;effect.append(art,title);
      for(const line of lines){const p=document.createElement('p');p.textContent=line;effect.append(p);}
      host.append(effect);
      document.querySelectorAll('#armamentList .armament-card').forEach(c=>c.classList.toggle('selected',c===card));
    };
    const bindContext=(card,callback)=>{card.tabIndex=0;card.setAttribute('role','button');card.onclick=callback;card.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();callback();}};};
    for(const ability of u.abilities||[]){
      const card=document.createElement('article');card.className='armament-card';card.dataset.kind='skills';
      const img=document.createElement('img');img.className='armament-icon';if(ability.icon)img.src=assetUrl(ability.icon);else img.hidden=true;img.alt='';
      const name=document.createElement('strong');name.textContent=ability.name;
      const detail=document.createElement('span');detail.textContent=(ability.type==='fullboost'&&u.abilities.some(a=>a.type==='overdrive'))?'H \u6309\u4f4f 1s / 60s':ability.type==='transform'?'T \u53d8\u5f62':ability.type==='phase_shift'?'副武器切换 / 3s':ability.type==='optical_camouflage'?'F 切换隐身':ability.type==='flight'?'G \u5207\u6362\u98de\u884c':'F \u6309\u4f4f 1s / 60s';
      card.append(img,name,detail);$('armamentList').append(card);
      bindContext(card,()=>showContext(card,ability.name,ability.icon,[detail.textContent,...[ability.description,ability.effect].filter(v=>typeof v==='string'&&v)]));

    }
    for(let index=0;index<4;index++){
      const card=document.createElement('article');card.className='armament-card part-slot-card';card.dataset.kind='parts';
      const title=document.createElement('h3');title.textContent='零件槽位 '+(index+1);
      const status=document.createElement('p');status.textContent='未装备';card.append(title,status);
      bindContext(card,()=>showContext(card,title.textContent,null,['未装备零件','暂无零件效果']));
      $('armamentList').append(card);
    }
    if(u.abilities?.some(a=>a.type==='transform')){const toggle=document.createElement('button');toggle.id='customizeFormToggle';toggle.textContent=this.customizeForm?'变形后配置（点击切换变形前）':'变形前配置（点击切换变形后）';toggle.onclick=()=>{this.customizeForm=!this.customizeForm;this.selectedWeaponLabel=null;this.editorWeaponKey=null;this.customize();};document.querySelector('.custom-banner').append(toggle);}
    mountShieldSlot(this);
    const selectTab = (tab) => {
      this.armamentTab = tab;
      document
        .querySelectorAll("[data-armament]")
        .forEach((b) =>
          b.setAttribute("aria-pressed", String(b.dataset.armament === tab)),
        );
      document
        .querySelectorAll(".armament-card")
        .forEach((c) => (c.hidden = c.dataset.kind !== tab));
      const cards=[...document.querySelectorAll('#armamentList .armament-card')].filter(c=>c.dataset.kind===tab);
      if(cards.length)(cards.find(c=>tab==='weapons'&&c.dataset.slotLabel===this.selectedWeaponLabel)||cards.find(c=>c.classList.contains('selected'))||cards[0]).click();
      else showContext(null,tab==='skills'?'暂无技能':'暂无武器',null,[]);

    };
    document
      .querySelectorAll("[data-armament]")
      .forEach((b) => (b.onclick = () => selectTab(b.dataset.armament)));
    selectTab(this.armamentTab || "weapons");
    this.storage();
    $("customUnitList").scrollTop=listScroll;
    this.draw($("hangarPreview"), 0, 1.5, this.profile.unit);
    $("formationInventory").append(document.querySelector(".custom-unit-list-panel"));
    mountUnitEditor(this);
  }
  storage(host=$("customUnitList"),pick=null) {
    if(!host)return;
    const scroll=host.scrollTop;host.replaceChildren();
    this.inventoryLayoutObserver?.disconnect();this.inventoryVisibilityObserver?.disconnect();this.inventoryScrollCleanup?.();
    const pending=new Set(),visibleCards=new Set();let measureFrame=0,scrollTimer=0,scrolling=false;
    const queue=card=>{pending.add(card);if(scrolling||measureFrame)return;measureFrame=requestAnimationFrame(()=>{measureFrame=0;if(scrolling)return;const changes=[...pending].filter(c=>c.isConnected&&visibleCards.has(c)).map(c=>c.measureCard?.());pending.clear();for(const apply of changes)apply?.();});};
    const settle=()=>{if(!host.isConnected)return;scrolling=false;host.classList.remove('inventory-scrolling');for(const card of host.children){const visible=visibleCards.has(card);card.classList.toggle('inventory-visible',visible);if(visible)queue(card);}};
    const onScroll=()=>{if(!scrolling){scrolling=true;host.classList.add('inventory-scrolling');}clearTimeout(scrollTimer);scrollTimer=setTimeout(settle,140);};
    host.addEventListener('scroll',onScroll,{passive:true});
    this.inventoryScrollCleanup=()=>{clearTimeout(scrollTimer);cancelAnimationFrame(measureFrame);host.removeEventListener('scroll',onScroll);host.classList.remove('inventory-scrolling');};
    this.inventoryLayoutObserver=new ResizeObserver(entries=>{for(const entry of entries)queue(entry.target);});
    this.inventoryVisibilityObserver=new IntersectionObserver(entries=>{for(const entry of entries){const visible=entry.isIntersecting&&entry.intersectionRatio>0;if(visible)visibleCards.add(entry.target);else visibleCards.delete(entry.target);if(!scrolling){entry.target.classList.toggle('inventory-visible',visible);if(visible)queue(entry.target);}}},{root:null});
    let entries=[...orderedInventory(this.data,this.profile).entries()];
    {
      const own=this.unitFilters||{};
      const role=pick!==null?$("formationFilter").value:own.role,query=(pick!==null?$("formationSearch").value:own.query||"").trim().toLocaleLowerCase(),sort=pick!==null?$("formationSort").value:own.sort;
      entries=entries.filter(([serial,id])=>{const u=unitData(this.data,id).unit;return (pick!==null||((!own.faction||(u.tags||[]).includes(own.faction))&&(!own.era||(u.tags||[]).includes(own.era))))&&(!role||u.combatRole===role)&&(!query||`${u.name} ${id}`.toLocaleLowerCase().includes(query));});
      entries.sort((a,b)=>{const x=unitData(this.data,a[1]).unit,y=unitData(this.data,b[1]).unit;return Number(!!x.wip)-Number(!!y.wip)||(sort==="cost-up"?loadoutCost(this.data,a[1],a[1]===this.profile.unit?this.profile.kit:this.profile.loadouts?.[a[1]])-loadoutCost(this.data,b[1],b[1]===this.profile.unit?this.profile.kit:this.profile.loadouts?.[b[1]]):sort==="cost-down"?loadoutCost(this.data,b[1],b[1]===this.profile.unit?this.profile.kit:this.profile.loadouts?.[b[1]])-loadoutCost(this.data,a[1],a[1]===this.profile.unit?this.profile.kit:this.profile.loadouts?.[a[1]]):sort==="name"?x.name.localeCompare(y.name,"zh-CN"):a[0]-b[0]);});
    }
    for(const [serial,id] of entries){
      const u=unitData(this.data,id).unit,selected=id===this.profile.unit;
      const kit=selected?this.profile.kit:this.profile.loadouts?.[id]||(u.defaultWeaponKit||u.weaponKits[0].id);
      const card=document.createElement(pick===null?"article":"button");if(pick!==null)card.type="button";card.className="custom-unit-card";card.dataset.unit=id;
      card.setAttribute("aria-pressed",String(selected));
      const frame=document.createElement("span");frame.className="custom-card-portrait";
      const icon=document.createElement("img");icon.src=assetUrl(`units/${id}/${u.materials.textures[u.materials.icon]}`);icon.alt=u.name;frame.append(icon);
      const pilot=this.profile.unitPilots?.[id];
      if(pilot?.portrait){const portrait=document.createElement("img");portrait.className="custom-card-pilot";portrait.alt=pilot.name||"Pilot";portrait.src=pilot.portrait.startsWith("data:")?pilot.portrait:assetUrl(pilot.portrait);frame.append(portrait);}
      const body=document.createElement("span");body.className="custom-card-body";
      const code=document.createElement("small");code.className="custom-card-id";code.textContent=u.name+(u.wip?" [WIP]":"");
      const heading=document.createElement("span");heading.className="custom-card-heading";
      const badge=document.createElement("canvas");badge.className="custom-card-role";badge.width=48;badge.height=48;
      badge.title={raid:'\u7a81\u51fb',general:'\u6cdb\u7528',support:'\u652f\u63f4',normal:'\u4e00\u822c'}[u.combatRole]||'';
      badge.setAttribute('aria-label',badge.title);
      const badgeContext=badge.getContext('2d');badgeContext.scale(2,2);drawRoleBadge(badgeContext,u.combatRole,0,0,24);
      heading.append(badge,code);
      const identity=document.createElement("span");identity.className="custom-card-identity";
      const faction=(u.tags||[]).find(t=>['EFSF','ZEON','PMC','OMNI','ZAFT','ORB'].includes(t))||"";
      const era=(u.tags||[]).find(t=>/^(?:\d{4}T\d+|CE_\d{4}_T\d+)$/.test(t));
      const factionTag=document.createElement("span");factionTag.dataset.faction=faction;factionTag.textContent={EFSF:'\u5730\u7403\u8054\u90a6\u519b',ZEON:'\u5409\u7fc1\u516c\u56fd\u519b',PMC:'PMC',OMNI:'地球联合军',ZAFT:'扎夫特',ORB:'奥布'}[faction]||faction;
      const eraTag=document.createElement("span");eraTag.textContent=era?(era.startsWith('CE_')?`C.E. ${era.slice(3,7)} / ${era.slice(8)}`:`U.C. ${era.slice(0,4)} / ${era.slice(4)}`):"\u2014";identity.append(factionTag,eraTag);
      const tags=document.createElement("span");tags.className="custom-card-tags";
      for(const label of [...(u.unitTags||[]),{raid:'\u7a81\u51fb',general:'\u6cdb\u7528',support:'\u652f\u63f4',normal:'\u4e00\u822c'}[u.combatRole]]){if(!label)continue;const tag=document.createElement("span");tag.textContent=label;tags.append(tag);}
      const metrics=document.createElement('span');metrics.className='custom-card-metrics';metrics.innerHTML='<span class="formation-cost" title="COST"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2 9 5v10l-9 5-9-5V7Z"/><path d="m3 7 9 5 9-5M12 12v10"/></svg><b></b></span><span class="formation-cd" title="CD"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M9 2h6M12 5V2m0 6v5l3 2"/></svg><b></b></span>';
      metrics.querySelector('.formation-cost b').textContent=`${loadoutCost(this.data,id,kit)}C`;metrics.querySelector('.formation-cd b').textContent=`${respawnSeconds(this.data,id,kit)}S`;
      const terrain=document.createElement('span');terrain.className='custom-card-terrain';
      for(const [key,label] of [['ground','\u5730\u9762'],['space','\u5b87\u5b99']]){const tag=document.createElement('span');tag.className=key;tag.textContent=label;tag.classList.toggle('inactive',!((u.stats.adaptability?.[key]>=90||key==='ground'&&u.stats.adaptability?.air>=90)));terrain.append(tag);}
      const equipment=document.createElement('span');equipment.className='custom-card-equipment';
      const parts=document.createElement('span');parts.className='custom-card-parts';parts.setAttribute('aria-label','\u96f6\u4ef6');for(let i=0;i<4;i++){const slot=document.createElement('i');slot.title=`\u96f6\u4ef6 ${i+1} / \u672a\u88c5\u5907`;parts.append(slot);}equipment.append(parts);
      const loadout=document.createElement("span");loadout.className="custom-card-kit";loadout.title=equipmentName(unitData(this.data,id),kit);const kitText=document.createElement("span");kitText.textContent=loadout.title;loadout.append(kitText);
      const nameText=document.createElement('span');nameText.className='custom-card-name-text';nameText.textContent=code.textContent;code.replaceChildren(nameText);
      const details=document.createElement('span');details.className='custom-card-tag-line';details.append(identity,tags);
      const more=document.createElement('button');more.type='button';more.className='custom-card-more-tags';more.textContent='…';more.setAttribute('aria-label','\u67e5\u770b\u5168\u90e8\u6807\u7b7e');more.onclick=e=>{e.stopPropagation();const panel=document.createElement('dialog');panel.className='unit-tags-dialog';const content=document.createElement('div');content.className='unit-tags-content';content.append(identity.cloneNode(true),terrain.cloneNode(true),tags.cloneNode(true));const close=document.createElement('button');close.textContent='\u5173\u95ed';close.onclick=()=>panel.close();panel.append(content,close);panel.addEventListener('close',()=>panel.remove());document.getElementById('viewport').append(panel);panel.showModal();};details.append(more);
      body.append(heading,metrics,details,terrain,loadout,equipment);card.append(frame,body);
      const measure=()=>{const overflow=nameText.scrollWidth-code.clientWidth,kitOverflow=kitText.scrollWidth-loadout.clientWidth,tagsOverflow=identity.scrollWidth+tags.scrollWidth+6>details.clientWidth;return ()=>{code.classList.toggle('scrolling-name',overflow>1);code.style.setProperty('--name-scroll',`${-Math.max(0,overflow)}px`);loadout.classList.toggle('scrolling-name',kitOverflow>1);loadout.style.setProperty('--name-scroll',`${-Math.max(0,kitOverflow)}px`);details.classList.toggle('tags-overflow',tagsOverflow);};};
      card.measureCard=measure;this.inventoryLayoutObserver.observe(card);this.inventoryVisibilityObserver.observe(card);

      if(pick===null){
        const prepare=document.createElement('button');prepare.type='button';prepare.className='custom-card-prepare';prepare.textContent='\u6574\u5907';prepare.onclick=e=>{e.stopPropagation();this.openCustomize(id);};const controls=document.createElement('div');controls.className='custom-card-actions';const assign=document.createElement('button');assign.type='button';assign.className='custom-card-assign';assign.textContent='\u914d\u5c5e';assign.onclick=e=>{e.stopPropagation();this.inventoryPages.assign(id);};controls.append(assign,prepare);card.append(controls);
        card.removeAttribute('aria-pressed');
        card.onclick=()=>{if(this.page!=='formation')this.openCustomize(id,selected?this.customizeSlot:null);};
        if(this.page==='formation'){
          icon.draggable=false;icon.classList.add('formation-drag-source');bindDragPreview(icon,icon.src);
          icon.ondragstart=e=>{e.dataTransfer.setData('application/projectwar-unit',id);e.dataTransfer.effectAllowed='copy';};
          icon.ondragend=()=>document.querySelectorAll('.formation-card.drop-target').forEach(c=>c.classList.remove('drop-target'));
          let touch;
          icon.onpointerdown=e=>{if(e.button!==0)return;e.preventDefault();icon.setPointerCapture(e.pointerId);touch={x:e.clientX,y:e.clientY};};
          icon.onpointermove=e=>{if(touch&&Math.hypot(e.clientX-touch.x,e.clientY-touch.y)>8){icon.setPointerCapture(e.pointerId);icon.classList.add('dragging');}};
          icon.onpointerup=e=>{if(touch&&icon.classList.contains('dragging')){const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-formation-slot]');if(target)this.assignFormationUnit(Number(target.dataset.formationSlot),id);}touch=null;icon.classList.remove('dragging');};
          icon.onpointercancel=()=>{touch=null;icon.classList.remove('dragging');};
        }
      }
      else {
        card.setAttribute("aria-pressed",String(this.profile.formation[pick]===id));
        card.disabled=this.profile.formation.filter((unit,slot)=>slot!==pick&&unit===id).length>=this.profile.inventory[id];
        card.onclick=()=>{if(card.disabled)return;if(this.profile.formation[pick]!==id){this.profile.formation[pick]=id;this.profile.formationKits[pick]=normalizeLoadout(this.data,{unit:id,kit:id===this.profile.unit?this.profile.kit:this.profile.loadouts?.[id]}).kit;this.save();this.formation();}this.closeFormationPicker();};
      }
      host.append(card);
    }
    host.scrollTop=scroll;
  }
  closeFormationPicker() {
    $("formationPicker").hidden = true;
    $("formationCards").querySelectorAll(".formation-customize")[this.formationPickerSlot]?.focus();
  }
  openFormationPicker(index) {
    this.formationPickerSlot = index;
    const render=()=>this.storage($("formationPickerCards"),index);
    $("formationSearch").oninput=render;$("formationFilter").onchange=render;$("formationSort").onchange=render;
    render();
    $("formationPicker").hidden = false;
    $("closeFormationPicker").focus();
  }
  setUnitKit(id,kit,index=null){
    kit=normalizeLoadout(this.data,{unit:id,kit}).kit;
    if(index!==null&&this.profile.formation[index]!==id)index=null;
    this.profile.loadouts={...this.profile.loadouts,[id]:kit};
    this.profile.formationKits=formationLoadouts(this.data,this.profile).map((c,i)=>c.unit===id&&(index===null||index===i)?kit:c.kit);
    if(this.profile.unit===id)this.profile.kit=kit;
    this.save();
  }
  assignFormationUnit(index,id){
    if(!Number.isInteger(index)||index<0||index>=this.profile.formation.length||!this.profile.inventory[id])return false;
    if(this.profile.formation.filter((v,i)=>i!==index&&v===id).length>=this.profile.inventory[id])return false;
    if(this.profile.formation[index]!==id){
      this.profile.formation[index]=id;
      this.profile.formationKits[index]=normalizeLoadout(this.data,{unit:id,kit:id===this.profile.unit?this.profile.kit:this.profile.loadouts?.[id]}).kit;
    }
    this.save();this.formation();this.storage();return true;
  }
  rememberFormation(){
    const p=this.profile;p.formations??=[];
    let current=p.formations.find(f=>f.id===p.activeFormation);
    if(!current){current={id:crypto.randomUUID(),name:'\u7f16\u7ec4 1'};p.formations.push(current);p.activeFormation=current.id;}
    current.formation=[...p.formation];current.formationKits=[...(p.formationKits||[])];
  }
  switchFormation(id){
    if(id===this.profile.activeFormation)return;
    this.rememberFormation();const target=this.profile.formations.find(f=>f.id===id);if(!target)return;
    this.profile.activeFormation=id;this.profile.formation=[...target.formation];this.profile.formationKits=[...target.formationKits];
    this.save();this.formation();this.storage();
  }
  manageFormations(){
    this.rememberFormation();document.querySelector('.formation-manager')?.remove();
    const dialog=document.createElement('dialog');dialog.className='formation-manager';
    const header=document.createElement('div');header.className='dialog-title';const title=document.createElement('h2');title.textContent='\u5207\u6362\u7f16\u7ec4';const close=document.createElement('button');close.textContent='\u5173\u95ed';close.onclick=()=>dialog.close();header.append(title,close);
    const list=document.createElement('div');list.className='formation-preset-list';
    const render=()=>{list.replaceChildren();for(const f of this.profile.formations){
      const row=document.createElement('div');row.className='formation-preset-row';row.dataset.formationId=f.id;
      const info=document.createElement('div'),name=document.createElement('strong'),details=document.createElement('small');name.textContent=f.name;
      const current=f.id===this.profile.activeFormation;row.classList.toggle('current',current);
      const total=f.formation.reduce((sum,id,i)=>sum+(id?loadoutCost(this.data,id,f.formationKits[i]):0),0);
      details.textContent=`${f.formation.filter(Boolean).length}/4 MS ? ${total}C`;info.append(name,details);
      const select=document.createElement('button');select.className='formation-preset-select';select.textContent=current?'\u5f53\u524d\u7f16\u7ec4':'\u5207\u6362';select.disabled=current;select.onclick=()=>{this.switchFormation(f.id);dialog.close();};
      const remove=document.createElement('button');remove.className='formation-preset-delete';remove.textContent='\u5220\u9664';remove.disabled=this.profile.formations.length<=1;
      remove.onclick=()=>{this.rememberFormation();this.profile.formations=this.profile.formations.filter(p=>p.id!==f.id);if(current){const next=this.profile.formations[0];this.profile.activeFormation=next.id;this.profile.formation=[...next.formation];this.profile.formationKits=[...next.formationKits];}this.save();this.formation();this.storage();render();};
      row.append(info,select,remove);list.append(row);
    }};
    const create=document.createElement('button');create.id='newFormation';create.textContent='\u65b0\u5efa\u7f16\u7ec4';create.onclick=()=>this.newFormation(render);
    dialog.append(header,list,create);dialog.addEventListener('close',()=>dialog.remove());document.getElementById('viewport').append(dialog);render();dialog.showModal();
  }
  newFormation(onClose){
    this.rememberFormation();const dialog=document.createElement('dialog');dialog.className='formation-new-dialog';
    const form=document.createElement('form'),title=document.createElement('h2'),name=document.createElement('input'),create=document.createElement('button'),cancel=document.createElement('button');
    title.textContent='\u65b0\u5efa\u7f16\u7ec4';name.id='newFormationName';name.maxLength=24;name.required=true;name.value=`\u7f16\u7ec4 ${this.profile.formations.length+1}`;
    create.type='submit';create.textContent='\u521b\u5efa';cancel.type='button';cancel.textContent='\u53d6\u6d88';cancel.onclick=()=>dialog.close();
    form.append(title,name,create,cancel);dialog.append(form);document.getElementById('viewport').append(dialog);dialog.addEventListener('close',()=>{dialog.remove();onClose?.();});
    form.onsubmit=e=>{e.preventDefault();if(!name.value.trim())return;this.rememberFormation();const entry={id:crypto.randomUUID(),name:name.value.trim(),formation:[null,null,null,null],formationKits:[null,null,null,null]};this.profile.formations.push(entry);this.switchFormation(entry.id);dialog.close();};
    dialog.showModal();name.focus();name.select();
  }
  swapFormationSlots(a,b){
    if(!Number.isInteger(a)||!Number.isInteger(b)||a<0||b<0||a>3||b>3||a===b)return;
    for(const key of ['formation','formationKits'])[this.profile[key][a],this.profile[key][b]]=[this.profile[key][b],this.profile[key][a]];
    this.save();this.formation();
  }
  bindFormationSwap(preview,index,icon){
    preview.style.touchAction='none';preview.classList.add('formation-swap-source');bindDragPreview(preview,icon);let start=null,moved=false;
    preview.onpointerdown=e=>{if(e.button!==0)return;e.preventDefault();start={x:e.clientX,y:e.clientY};moved=false;preview.setPointerCapture(e.pointerId);};
    preview.onpointermove=e=>{if(start&&Math.hypot(e.clientX-start.x,e.clientY-start.y)>8)moved=true;};
    preview.onpointerup=e=>{const target=moved&&document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-formation-slot]');start=null;moved=false;if(target)this.swapFormationSlots(index,Number(target.dataset.formationSlot));};
    preview.onpointercancel=()=>{start=null;moved=false;};
  }
  formation() {
    const host = $("formationCards");
    if (!host) return;
    this.profile.formation = normalizeFormation(this.profile.formation, this.profile.unit, this.profile.inventory);
    this.profile.formationKits = formationLoadouts(this.data,this.profile).map(c=>c.kit);
    const total=this.profile.formation.reduce((sum,id,index)=>sum+(id?loadoutCost(this.data,id,this.profile.formationKits[index]):0),0);
    $('formationTotalCost').textContent=`${total}C`;
    this.rememberFormation();
    $('manageFormations').title=this.profile.formations.find(f=>f.id===this.profile.activeFormation)?.name||'';
    host.replaceChildren();
    this.formationKitObserver?.disconnect();
    this.formationKitObserver=new ResizeObserver(entries=>{const changes=entries.map(({target})=>({target,overflow:target.firstElementChild.scrollWidth-target.clientWidth+12}));for(const {target,overflow} of changes){target.classList.toggle('scrolling-name',overflow>12);target.style.setProperty('--name-scroll',`${-Math.max(0,overflow)}px`);}});
    this.profile.formation.forEach((id, index) => {
      if(!id){
        const empty=document.createElement('article');empty.className='warehouse-card formation-card empty-formation';empty.dataset.formationSlot=String(index);empty.dataset.unit='';
        empty.innerHTML='<div class="warehouse-name"></div><div class="warehouse-preview formation-empty-preview">+</div><div class="formation-empty-message">\u8bf7\u62d6\u62fd\u6dfb\u52a0\u5355\u4f4d</div>';
        empty.ondragover=e=>{if(e.dataTransfer.types.includes('application/projectwar-unit')){e.preventDefault();e.dataTransfer.dropEffect='copy';empty.classList.add('drop-target');}};
        empty.ondragleave=()=>empty.classList.remove('drop-target');empty.ondrop=e=>{e.preventDefault();empty.classList.remove('drop-target');this.assignFormationUnit(index,e.dataTransfer.getData('application/projectwar-unit'));};host.append(empty);return;
      }

      const model = unitData(this.data, id), u = model.unit;
      const card = document.createElement("article");
      card.className = "warehouse-card formation-card";card.dataset.unit=id;
      card.dataset.formationSlot=String(index);
      card.innerHTML = '<div class="warehouse-name"><canvas width="28" height="28"></canvas><strong></strong><button type="button" class="formation-remove" aria-label="\u79fb\u9664\u7f16\u7ec4\u5355\u4f4d">&#215;</button></div><div class="warehouse-preview"><canvas width="320" height="200"></canvas></div><div class="formation-loadout-summary"><button type="button" class="formation-kit-name" aria-haspopup="dialog"></button><div class="formation-loadout-metrics"><span class="formation-cost"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2 9 5v10l-9 5-9-5V7Z"/><path d="m3 7 9 5 9-5M12 12v10"/></svg><span></span></span><span class="formation-cd"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M9 2h6M12 5V2m0 6v5l3 2"/></svg><span></span></span></div></div><div class="formation-actions"><button class="formation-customize" type="button">\u6574\u5907</button><button class="formation-assign" type="button">\u914d\u5c5e</button></div>';
      card.ondragover=e=>{if(e.dataTransfer.types.includes('application/projectwar-unit')){e.preventDefault();e.dataTransfer.dropEffect='copy';card.classList.add('drop-target');}};
      card.ondragleave=()=>card.classList.remove('drop-target');
      card.ondrop=e=>{e.preventDefault();card.classList.remove('drop-target');this.assignFormationUnit(index,e.dataTransfer.getData('application/projectwar-unit'));};
      const kit=this.profile.formationKits[index],preview=card.querySelector('.warehouse-preview');
      preview.style.backgroundImage=`url("${assetUrl(previewBackdrop(u))}")`;
      addPreviewLabels(preview,u);
      this.bindFormationSwap(preview,index,assetUrl(`units/${id}/${u.materials.textures[u.materials.icon]}`));
      const name=card.querySelector('.warehouse-name strong');name.textContent=u.name;name.title=u.name;
      card.querySelector('.formation-remove').onclick=()=>{this.profile.formation[index]=null;this.profile.formationKits[index]=null;this.save();this.formation();this.storage();};
      card.querySelector('.formation-kit-name').textContent=equipmentName(model,kit);
      const kitButton=card.querySelector('.formation-kit-name');kitButton.title=kitButton.textContent;
      const kitLabel=document.createElement('span');kitLabel.textContent=kitButton.textContent;kitButton.replaceChildren(kitLabel);this.formationKitObserver.observe(kitButton);
      card.querySelector('.formation-kit-name').onclick=()=>this.openCustomize(id,index);

      card.querySelector('.formation-cost span').textContent=`${loadoutCost(this.data,id,kit)}C`;
      card.querySelector('.formation-cd span').textContent=`${respawnSeconds(this.data,id,kit)}S`;
      card.querySelector('.formation-cost').title='COST';card.querySelector('.formation-cd').title='CD';
      const summary=card.querySelector('.formation-loadout-summary');
      const pilot=this.profile.unitPilots?.[id];
      const pilotRow=document.createElement('div');pilotRow.className='formation-pilot-row';
      const identity=document.createElement('div');identity.className='formation-pilot-identity';
      const portrait=document.createElement(pilot?.portrait?'img':'span');portrait.className='formation-pilot-portrait';
      if(pilot?.portrait){portrait.src=pilot.portrait.startsWith('data:')?pilot.portrait:assetUrl(pilot.portrait);portrait.alt=pilot.name||'Pilot';}else portrait.textContent='+';
      const pilotName=document.createElement('span');pilotName.className='formation-pilot-name';pilotName.textContent=pilot?.name||'\u672a\u914d\u5c5e';identity.append(portrait,pilotName);pilotRow.append(identity);
      const parts=document.createElement('div');parts.className='formation-part-slots';parts.setAttribute('aria-label','\u96f6\u4ef6\u69fd\u4f4d');
      for(let part=0;part<4;part++){const slot=document.createElement('span');slot.className='formation-part-slot';slot.setAttribute('aria-label',`\u96f6\u4ef6\u69fd ${part+1}`);parts.append(slot);}
      pilotRow.append(parts);
      const footer=document.createElement('div');footer.className='formation-card-footer';summary.before(footer);footer.append(summary,pilotRow,card.querySelector('.formation-actions'));
      card.querySelector('.formation-actions').prepend(card.querySelector('.formation-assign'));


      drawRoleBadge(card.querySelector('.warehouse-name canvas').getContext('2d'),u.combatRole,0,0,28);
      card.querySelector(".formation-assign").onclick = () => this.inventoryPages.assign(id);
      card.querySelector(".formation-customize").onclick = () => this.openCustomize(id,index);
      host.append(card);
      card.querySelector('.warehouse-preview canvas').dataset.hangarPreview='true';
      this.draw(card.querySelector('.warehouse-preview canvas'), 0, 1, id, kit);
    });
  }
  facilities() {
    const descriptions = {
      hq: ["HQ", "其他设施等级上限 1"],
      factory: ["工厂", "单位格纳库 60 格"],
      giantFactory: ["巨型工厂", "舰船格纳库 6 格 · 当前无舰船"],
      beacon: ["信标", "驾驶员招募未开放"],
      academy: ["士官学院", "驾驶员培养未开放"],
    };
    $("facilityCards").replaceChildren();
    for (const [id, [name, description]] of Object.entries(descriptions)) {
      const card = document.createElement("article");
      card.className = "facility-card";
      card.innerHTML =
        '<h3></h3><canvas width="320" height="230"></canvas><p></p><button>信息</button><button>升级</button>';
      card.querySelector("h3").textContent = name + " · Lv.1";
      card.querySelector("p").textContent = description;
      card.querySelectorAll("button").forEach((button, index) => {
        button.onclick = () =>
          this.facilityPanel(id, name, description, index === 1);
      });
      $("facilityCards").append(card);
      this.facilityImage(
        card.querySelector("canvas"),
        this.data.facilities[id],
      );
    }
  }
  facilityPanel(id, name, description, upgrade) {
    const dialog = $("facilityDialog");
    $("facilityTitle").textContent = name + (upgrade ? " · 升级" : " · 信息");
    const content = $("facilityContent");
    content.replaceChildren();
    const rows = upgrade
      ? [
          ["当前等级", "Lv.1"],
          ["目标等级", "Lv.2"],
          ["等级上限", "Lv.5"],
          ["升级状态", "未开放"],
        ]
      : [
          ["等级", "Lv.1"],
          ["功能", description],
          ...(id === "factory"
            ? [["已用容量", `${inventoryUnits(this.profile).length} / 20`]]
            : []),
        ];
    const table = document.createElement("dl");
    for (const [label, value] of rows) {
      const dt = document.createElement("dt"),
        dd = document.createElement("dd");
      dt.textContent = label;
      dd.textContent = value;
      table.append(dt, dd);
    }
    content.append(table);
    if (!upgrade && id === "factory") {
      const open = document.createElement("button");
      open.textContent = "格纳库";
      open.onclick = () => {
        dialog.close();
        this.go("storage");
      };
      content.append(open);
    }
    const canvas = $("facilityArt");
    canvas.getContext("2d").clearRect(0, 0, canvas.width, canvas.height);
    this.facilityImage(canvas, this.data.facilities[id]);
    $("closeFacility").onclick = () => dialog.close();
    dialog.showModal();
  }
  async facilityImage(canvas, art) {
    const layers = await Promise.all(
      (art?.layers || []).map(async (l) => {
        const img = new Image();
        img.src = l.src;
        await img.decode();
        return { ...l, img };
      }),
    );
    if (!layers.length) return;
    const x0 = Math.min(
        ...layers.map((l) => l.x - (l.img.width * l.scale) / 2),
      ),
      x1 = Math.max(...layers.map((l) => l.x + (l.img.width * l.scale) / 2)),
      y0 = Math.min(...layers.map((l) => l.y - (l.img.height * l.scale) / 2)),
      y1 = Math.max(...layers.map((l) => l.y + (l.img.height * l.scale) / 2));
    const scale = Math.min(280 / (x1 - x0), 190 / (y1 - y0)),
      c = canvas.getContext("2d");
    c.imageSmoothingEnabled = false;
    for (const l of layers)
      c.drawImage(
        l.img,
        160 + (l.x - (x0 + x1) / 2 - (l.img.width * l.scale) / 2) * scale,
        115 + (l.y - (y0 + y1) / 2 - (l.img.height * l.scale) / 2) * scale,
        l.img.width * l.scale * scale,
        l.img.height * l.scale * scale,
      );
  }
  draw(canvas, time, scale = 6, unitId = this.profile.unit, selectedKit) {
    const data = unitData(this.data, unitId),
      images = this.images.units?.[unitId] || this.images;
    const c = canvas.getContext("2d");
    c.clearRect(0, 0, canvas.width, canvas.height);
    const a = previewActor(this.data,this.profile,unitId,selectedKit);if(canvas.id==='hangarPreview')a.transformed=!!this.customizeForm;
    // ProjectGreed uses one map-cell camera and model origin, not sprite bounds.
    scale =
      ((Math.min(canvas.width, canvas.height) - 48) / 160) *
      1.5 *
      (data.unit.presentation?.mapScale ?? 1) *
      (canvas.id === "hangarPreview" ? 1.3 : canvas.dataset.hangarPreview ? 1.5 : canvas.dataset.formationPreview ? 1.3 : 0.9);
    let centerX=0,centerY=0;
    if(previewBackdrop(data.unit).includes('ship')){
      const pose=actorPose(data,a,0),bounds=[];
      for(const l of data.unit.layers){const img=images[l.texture];if(!img||!visible(l,a,data,0))continue;const t=transform(data.unit,l,a.angle,pose),hw=img.width/(l.frames||1)*Math.abs(t.scaleX)/2,hh=img.height*Math.abs(t.scaleY)/2,cx=Math.abs(Math.cos(t.rotation)),sx=Math.abs(Math.sin(t.rotation)),rx=hw*cx+hh*sx,ry=hw*sx+hh*cx;bounds.push([t.x-rx,t.y-ry,t.x+rx,t.y+ry]);}
      if(bounds.length){const x0=Math.min(...bounds.map(b=>b[0])),y0=Math.min(...bounds.map(b=>b[1])),x1=Math.max(...bounds.map(b=>b[2])),y1=Math.max(...bounds.map(b=>b[3]));scale=Math.min(scale,canvas.width*.74/Math.max(1,x1-x0),canvas.height*.68/Math.max(1,y1-y0));centerX=(x0+x1)/2;centerY=(y0+y1)/2;}
      const host=canvas.closest('.unit-stage,.warehouse-preview');if(host)host.style.backgroundImage=`url("${assetUrl(previewBackdrop(data.unit))}")`;
    }
    a.x = canvas.width / 2-centerX*scale;
    a.y = canvas.height / 2-centerY*scale;
    canvas.dataset.previewScale = String(scale);
    canvas.dataset.previewWeapon = unitData(this.data,a).weapons[a.slot]?.id || "";
    canvas.dataset.previewKit = a.kit;
    drawActor(c, data, images, a, 0, scale);
  }
  frame() {}
  rooms(rooms) {
    $("roomList").replaceChildren();
    if (!rooms.length) {
      const row = document.createElement("tr"),
        cell = document.createElement("td");
      cell.colSpan = 4;
      cell.textContent = "暂无房间";
      row.append(cell);
      $("roomList").append(row);
    }
    for (const room of rooms) {
      const row = document.createElement("tr");
      for (const text of [
        room.name,
        room.playing ? "作战中" : "等待准备",
        `${room.players + (room.bots || 0)}/${ROOM_CAPACITY}${room.bots ? " · AI " + room.bots : ""}`,
      ]) {
        const td = document.createElement("td");
        td.textContent = text;
        row.append(td);
      }
      const b = document.createElement("button");
      b.textContent = "加入";
      b.disabled = room.playing || room.players + (room.bots || 0) >= ROOM_CAPACITY;
      b.onclick = () => this.actions.join(room.name);
      const action = document.createElement("td");
      action.append(b);
      row.append(action);
      $("roomList").append(row);
    }
  }
}

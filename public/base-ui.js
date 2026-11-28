import {profileFiles} from './profile-files.js';
import {previewActor} from './unit-preview.js';
import {mountUnitEditor} from './unit-editor.js';
import { ROOM_CAPACITY } from "./room-limits.js";
import { loadoutCost,costLabel,orderedInventory,inventoryNumber,unitData, UNIT_IDS, kitSlot, normalizeLoadout, normalizeFormation, formationLoadouts, mainSlots, secondarySlots, normalizeInventory, inventoryUnits } from "./catalog.js";
import { assetUrl } from "./assets.js";
import { drawActor } from "./skeleton.js";
import { drawRoleBadge } from "./unit-badge.js";
const $ = (id) => document.getElementById(id);
export const KIT_SLOTS = { beam_spray: 1, machine_gun: 3, bazooka: 4 };
export const primarySlot = (profile) =>
  ({
    RGM_79: KIT_SLOTS,
    MS_06F: { machine_gun: 1, bazooka: 3 },
    RGM_79_G: {
      machine_gun: 1,
      bazooka: 3,
      beam_rifle: 4,
      cannon: 5,
      missile_launcher: 6,
    },
    MS_09: { bazooka: 1, machine_gun: 3 },
    RX_78_1: { machine_gun: 1, bazooka: 3, beam_rifle: 4 },
    MS_14A: { beam_rifle: 1, bazooka: 3, machine_gun: 4 },
  })[profile.unit]?.[profile.kit] || 1;
const fresh = () => ({
  version: 1,
  inventory: normalizeInventory(),
  formation: UNIT_IDS.slice(0, 4),
  unit: "RGM_79",
  name: "吉姆",
  main: 1,
  kit: "beam_spray",
  secondary: true,
  facilities: { hq: 1, factory: 1, giantFactory: 1, beacon: 1, academy: 1 },
});
export function normalizeHangarSlots(inventory,saved){
 const counts=new Map(),keys=inventoryUnits({inventory}).map(id=>{const n=counts.get(id)||0;counts.set(id,n+1);return id+"#"+n;});
 const remaining=new Set(keys),length=Math.max(60,Math.ceil(keys.length/10)*10,Math.ceil((Array.isArray(saved)?Math.min(saved.length,1280):0)/10)*10);
 const slots=Array.from({length},(_,i)=>remaining.delete(saved?.[i])?saved[i]:null);
 for(const key of remaining)slots[slots.indexOf(null)]=key;
 return slots;
}
const roleName=role=>({raid:"突击",general:"泛用",support:"支援",normal:"一般"}[role]||"—");
let profileCatalog;
export function validateProfile(value, catalog=profileCatalog) {
  const knownKit=(unit,kit)=>typeof kit==='string' && (catalog ? unitData(catalog,unit).unit.weaponKits.some(k=>k.id===kit) : /^(?:beam_spray|machine_gun|bazooka|beam_rifle|cannon|missile_launcher|kit_\d+|special_[\w]+)$/.test(kit));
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
    name: value.name.trim(),
    inventory: normalizeInventory(value.inventory),
    hangarSlots: normalizeHangarSlots(normalizeInventory(value.inventory),value.hangarSlots),
    unitSort:["stock","cost-up","cost-down","name"].includes(value.unitSort)?value.unitSort:"stock",
    formation: normalizeFormation(value.formation, value.unit, normalizeInventory(value.inventory)),
    formationKits: Array.isArray(value.formationKits) ? value.formationKits.slice(0,4).map(k => typeof k === "string" ? k : null) : [],
    unitPilots: Object.fromEntries(UNIT_IDS.filter(id=>{
      const p=value.unitPilots?.[id];
      return p && typeof p.portrait==="string" && /^(?:data:image\/(?:png|jpeg|webp);base64,|pilots\/)/.test(p.portrait);
    }).map(id=>[id,{name:String(value.unitPilots[id].name||""),portrait:value.unitPilots[id].portrait}])),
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
    this.storagePage = 0;
    document.querySelectorAll("[data-section]").forEach((b) => {
      b.onclick = () =>
        this.go(b.dataset.section === "lobby" ? (this.actions.inRoom?.()?"room":"lobby") : "facilities");
    });
    this.profile = fresh();
    try {
      const stored = profileFiles.restored || localStorage.getItem("projectwar-profile");
      if (stored) this.profile = validateProfile(JSON.parse(stored));
    } catch {profileFiles.rejectRestore();}
    document
      .querySelectorAll("[data-page]")
      .forEach((b) => (b.onclick = () => this.go(b.dataset.page)));
    $("roomHangar").onclick = () => this.go("hangar");
    $("closeFormationPicker").onclick = () => this.closeFormationPicker();

    document.addEventListener("keydown", e => {
      if(e.code === "Escape" && !$("formationPicker").hidden) { e.preventDefault(); this.closeFormationPicker(); return; }
      if(e.code === "Escape" && !$("customizePanel").hidden) { e.preventDefault(); this.closeCustomize(); }
    });
    this.profile = {
      ...this.profile,
      ...normalizeLoadout(this.data, this.profile),
    };
    profileFiles.mount(this, validateProfile);
    this.render();
    this.go("lobby");
  }
  save() {
    this.profile.hangarSlots=normalizeHangarSlots(this.profile.inventory,this.profile.hangarSlots);
    this.profile.formation = normalizeFormation(this.profile.formation, this.profile.unit, this.profile.inventory);
    this.profile.formationKits = formationLoadouts(this.data,this.profile).map(c=>c.kit);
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
    if(this.page!=="customize"){
      const slots=normalizeHangarSlots(this.profile.inventory,this.profile.hangarSlots);
      const occurrence=slot==null?0:this.profile.formation.slice(0,slot).filter(x=>x===unit).length;
      const target=slots.indexOf(unit+"#"+occurrence);
      if(target>=0&&!slots.slice(this.storagePage*10,this.storagePage*10+10).some(k=>k?.split("#")[0]===unit))this.storagePage=Math.floor(target/10);
      this.go("customize");
    }
    this.customizeReturnPage="hangar";
    this.profile.formationKits = formationLoadouts(this.data,this.profile).map(c=>c.kit);
    this.customizeSlot = slot;
    this.profile = {...this.profile, ...normalizeLoadout(this.data, {
      unit, kit: slot == null ? this.profile.loadouts?.[unit] || (unit === this.profile.unit ? this.profile.kit : undefined) : this.profile.formationKits[slot],
    })};
    this.save(); this.hangar(); this.storage();
    $("customizePanel").hidden = false;
    $("closeCustomize").hidden = false;
    if(this.customizeReturnPage)$("closeCustomize").focus();
  }
  closeCustomize() {
    this.go("hangar");
  }
  go(page) {
    if(page === "formation" || page === "storage")page="hangar";
    this.customizeReturnPage=null;
    this.customizeSlot=null;
    if($("closeCustomize"))$("closeCustomize").hidden=true;
    $("formationPicker").hidden=true;
    this.page = page;
    if (page === "hangar") this.formation();
    if (page === "customize") {
      this.profile.kit = this.profile.loadouts?.[this.profile.unit] || this.profile.kit;
      this.hangar();
    }
    const section = ["lobby", "room"].includes(page) ? "lobby" : "base";
    document.querySelectorAll("#baseNav [data-page]").forEach((b) => {
      b.hidden =
        (["lobby", "room"].includes(b.dataset.page) ? "lobby" : "base") !==
        section;
    });
    document
      .querySelectorAll("[data-section]")
      .forEach((b) =>
        b.setAttribute(
          "aria-pressed",
          String(
            b.dataset.section ===
              (["lobby", "room"].includes(page) ? "lobby" : "base"),
          ),
        ),
      );
    document
      .querySelectorAll("[data-base-page]")
      .forEach((p) => (p.hidden = p.dataset.basePage !== page));
    document
      .querySelectorAll("[data-page]")
      .forEach((b) =>
        b.setAttribute("aria-pressed", String(b.dataset.page === (page==="customize"?"hangar":page))),
      );
    $("baseTitle").textContent = {
      lobby: "作战大厅",
      room: "当前房间",
      hangar: "格纳库",
      facilities: "基地设施",
      customize: "客制化",
      formation: "编组",
    }[page];
  }
  render() {
    this.hangar();
    this.storage();
    this.formation();
    this.facilities();
  }
  hangar() {
    const listScroll=$("customUnitList")?.scrollTop || 0;
    const data = unitData(this.data, {unitId:this.profile.unit,kit:this.profile.kit}),
      u = data.unit;
    $("hangarContent").innerHTML = `
      <div class="custom-banner"><strong>客制化 · CUSTOMIZE</strong><span id="customTarget"></span></div>
      <div class="hangar-layout customize-workspace">
        <div class="custom-unit-list-panel"><div class="custom-panel-title"><button id="closeCustomize" type="button">← 返回</button> \u5355\u4f4d\u5217\u8868 <span id="customUnitCapacity">${inventoryUnits(this.profile).length}/${normalizeHangarSlots(this.profile.inventory,this.profile.hangarSlots).length}</span></div><div id="customUnitList"></div></div>
        <div class="custom-armaments"><div class="custom-panel-title">\u6b66\u88c5\u4e0e\u6280\u80fd <span>ARMAMENTS</span></div><label class="custom-kit">\u6b66\u5668\u5957\u4ef6<select id="weaponKit"></select></label><div class="armament-tabs"><button data-armament="weapons">\u6b66\u5668</button><button data-armament="skills">\u6280\u80fd</button></div><div id="armamentList"></div></div>
        <div class="custom-parts"><div class="custom-panel-title">\u96f6\u4ef6 <span>PARTS</span></div></div>
        <div class="custom-right-column">
          <div class="unit-stage"><div class="custom-panel-title">MS PREVIEW <span id="previewModel"></span></div><canvas id="hangarPreview" width="640" height="300"></canvas><span id="previewFaction"></span><span id="previewEra"></span><canvas id="previewRole" width="36" height="36"></canvas><div class="preview-equipment"><span id="previewShield"></span><span id="previewType"></span></div></div>
          <div class="unit-config"><div class="custom-panel-title">\u5355\u4f4d\u4fe1\u606f <span>UNIT INFO</span></div><dl class="unit-stats"></dl><div class="custom-performance"></div></div>
        </div>
      </div>`;
    const filters=this.unitFilters||={query:"",role:"",faction:"",era:"",sort:this.profile.unitSort||"stock"};
    const tools=document.createElement("div");tools.className="unit-list-tools";
    tools.innerHTML='<input id="unitSearch" type="search" placeholder="\u641c\u7d22\u5355\u4f4d\u540d\u79f0 / ID"><select id="unitFaction" aria-label="Faction"></select><select id="unitEra" aria-label="Era"></select><select id="unitRole" aria-label="Role"></select><select id="unitSort" aria-label="Sort"></select>';
    $("closeCustomize").onclick=()=>this.closeCustomize();
    $("customUnitList").before(tools);
    const options=(id,values,value)=>{for(const [key,label] of values)$(id).add(new Option(label,key));$(id).value=value;};
    const tags=inventoryUnits(this.profile).flatMap(id=>unitData(this.data,id).unit.tags||[]);
    options("unitFaction",[["","\u5168\u90e8\u9635\u8425"],...[...new Set(tags.filter(t=>['EFSF','ZEON','PMC'].includes(t)))].map(t=>[t,{EFSF:'\u5730\u7403\u8054\u90a6',ZEON:'\u5409\u7fc1',PMC:'PMC'}[t]])],filters.faction);
    options("unitEra",[["","\u5168\u90e8\u5e74\u4ee3"],...[...new Set(tags.filter(t=>/^\d{4}T\d+$/.test(t)))].sort().map(t=>[t,`U.C. ${t.slice(0,4)} / ${t.slice(4)}`])],filters.era);
    options("unitRole",[["","\u5168\u90e8\u5c5e\u6027"],["raid","\u7a81\u51fb"],["general","\u6cdb\u7528"],["support","\u652f\u63f4"],["normal","\u4e00\u822c"]],filters.role);
    options("unitSort",[["stock","\u5e93\u5b58\u987a\u5e8f"],["cost-up","COST \u4f4e\u5230\u9ad8"],["cost-down","COST \u9ad8\u5230\u4f4e"],["name","\u540d\u79f0\u6392\u5e8f"]],filters.sort);
    $("unitSearch").value=filters.query;
    for(const [id,key] of [["unitSearch","query"],["unitFaction","faction"],["unitEra","era"],["unitRole","role"],["unitSort","sort"]])$(id).addEventListener(id==="unitSearch"?"input":"change",()=>{filters[key]=$(id).value;if(key==="sort"){this.profile.unitSort=filters.sort;this.save();this.formation();}this.storage();});
    $("customTarget").textContent = (this.customizeSlot == null ? "" : `MS ${String(this.customizeSlot+1).padStart(2,"0")} / `) + u.name;
    $("previewModel").textContent = u.name;
    const faction=(u.tags||[]).find(t=>['EFSF','ZEON','PMC'].includes(t))||"";
    $("previewFaction").textContent={EFSF:'\u5730\u7403\u8054\u90a6\u519b',ZEON:'\u5409\u7fc1\u516c\u56fd\u519b',PMC:'PMC'}[faction]||faction;
    const era=(u.tags||[]).find(t=>/^\d{4}T\d+$/.test(t));
    $("previewEra").textContent=era?`U.C. ${era.slice(0,4)} / ${era.slice(4)}`:"";
    const role=$("previewRole");role.title={raid:'\u7a81\u51fb',general:'\u6cdb\u7528',support:'\u652f\u63f4',normal:'\u4e00\u822c'}[u.combatRole]||'';
    role.setAttribute('aria-label',role.title);drawRoleBadge(role.getContext('2d'),u.combatRole,3,3,30);
    const shield=$("previewShield");shield.title=`\u76fe\u724c ${u.shield.hp}`;shield.classList.toggle('unavailable',!u.shield.hp);
    shield.innerHTML='<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 3 27 7v10c0 6-11 12-11 12S5 23 5 17V7Z"/><path d="M16 7v17M9 10h14"/></svg>';
    const type=$("previewType");type.title=(u.unitTags||['MS']).join(' / ');
    type.innerHTML='<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M9 10 6 4l10 5L26 4l-3 6 3 5v12H6V15Z"/><path d="M10 15h12v5H10ZM13 24h6"/></svg>';
    shield.setAttribute('aria-label',shield.title);type.setAttribute('aria-label',type.title);
    document.querySelector(".unit-stage").style.backgroundImage =
      `linear-gradient(#07131b1a,#07131b33),url("${assetUrl("ui/warehouse-unit-topdown.webp")}")`;
    const stats = document.querySelector(".unit-stats");
    const infoTabs = document.createElement("div");
    infoTabs.className = "unit-info-tabs";
    stats.before(infoTabs);
    const roster = UNIT_IDS.map(id=>unitData(this.data,id).unit);
    const walk=v=>v.mobility?v.mobility.moveSpeed*v.mobility.worldScale:v.sourceStats.walkSpeed*240;
    const boost=v=>v.mobility?v.mobility.boostSpeed*v.mobility.worldScale:v.sourceStats.boostSpeed*240;
    // Weighted roster-relative ratings; raw values remain on the performance tab.
    const rating=(v,parts)=>Math.round(100*parts.reduce((sum,[get,weight])=>sum+weight*Math.max(0,get(v))/Math.max(1,...roster.map(get)),0)/parts.reduce((sum,[,weight])=>sum+weight,0));
    const axes = [
      ["\u8010\u4e45",v=>rating(v,[[x=>x.stats.hp,.8],[x=>x.shield.hp,.2]])],
      ["\u673a\u52a8",v=>rating(v,[[walk,.65],[x=>x.mobility?.moveRotateSpeed??110,.35]])],
      ["\u653b\u51fb",v=>rating(v,[[x=>100+x.attackBonuses.shooting,.35],[x=>100+x.attackBonuses.beam,.075],[x=>100+x.attackBonuses.shell,.075],[x=>100+x.attackBonuses.melee,.5]])],
      ["\u7eed\u822a",v=>rating(v,[[x=>x.stats.en,1]])],
      ["\u9632\u5fa1",v=>rating(v,[[x=>['shell','beam','melee','dp'].reduce((n,k)=>n+(x.defenses[k]?.percent??0),0),.7],[x=>['shell','beam','melee','dp'].reduce((n,k)=>n+(x.defenses[k]?.flat??0),0),.3]])],
      ["\u63a8\u8fdb",v=>rating(v,[[boost,.4],[x=>x.boostCapacity??100,.4],[x=>x.duel?.boostRecoverSpeed??20,.2]])],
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
    for(const [label,get] of [["\u8010\u4e45",v=>v.stats.hp],["\u76fe\u724c",v=>v.shield.hp],["EN",v=>v.stats.en]]) addBar(performance,label,get(u)||0,Math.max(1,...roster.map(get)));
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
          u.mobility
            ? u.mobility.boostSpeed * u.mobility.worldScale
            : u.sourceStats.boostSpeed * 240,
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
      ["\u6b65\u884c\u8f6c\u5411",Math.round(u.mobility?.moveRotateSpeed??u.sourceStats.turnSpeed*180/Math.PI),360,"\u00b0/s"],
      ["\u63a8\u8fdb\u8f6c\u5411",Math.round(u.mobility?.boostRotateSpeed??u.sourceStats.turnSpeed*180/Math.PI),360,"\u00b0/s"],
      ["\u63a8\u8fdb\u5668\u5bb9\u91cf",u.boostCapacity??100,200,""],
      ["\u63a8\u8fdb\u6d88\u8017",u.duel?.boostFuelUsePerSecond??10,100,"/s"],
      ["\u63a8\u8fdb\u6062\u590d",u.duel?.boostRecoverSpeed??20,100,"/s"],
      ["\u8fc7\u70ed\u6062\u590d",u.duel?.boostOverHeatRecoverSpeed??30,100,"/s"],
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
    for (const kit of u.weaponKits) {
      const option = document.createElement("option");
      option.value = kit.id;
      option.textContent = kit.name;
      $("weaponKit").append(option);
    }
    $("weaponKit").value = this.profile.kit;
    $("weaponKit").onchange = () => {
      this.profile = {
        ...this.profile,
        ...normalizeLoadout(this.data, {
          ...this.profile,
          kit: $("weaponKit").value,
        }),
      };
      this.setUnitKit(this.profile.unit,this.profile.kit,this.customizeSlot);
      this.hangar();
      this.storage();
    };
    const chosen = [
      ...mainSlots(data,this.profile.kit).map((slot,index)=>[`MAIN ${index+1}`,data.weapons[slot]]),
      ...secondarySlots(data,this.profile.kit).map((slot,i)=>[`SUB ${i+1} / Q / Tab`,data.weapons[slot]]),
      ...(data.skills || []).map((w) => ["技能", w]),
    ];
    for (const [slot, w] of chosen) {
      if (w.disabled) continue;
      const card = document.createElement("article");
      card.className = "armament-card";
      card.dataset.kind = "weapons";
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
      slotBadge.textContent=w.slot==="skill"?"E":secondarySlots(data,this.profile.kit).includes(data.weapons.indexOf(w))?"Q":String(mainSlots(data,this.profile.kit).indexOf(data.weapons.indexOf(w))+1);
      slotBadge.title=tag.textContent;card.append(slotBadge);
      title.textContent = w.name;
      desc.textContent = `伤害 ${w.damagePerShot || 0} · DP ${w.nativePayload?.DpDamage || 0}`;
      card.append(title, desc);
      const detail = document.createElement("p");
      detail.className = "armament-detail";
      detail.textContent =
        w.slot === "skill"
          ? "E · 冲撞"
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
      card.append(more);
      $("armamentList").append(card);
    }
    for(const ability of u.abilities||[]){
      const card=document.createElement('article');card.className='armament-card';card.dataset.kind='skills';
      const img=document.createElement('img');img.className='armament-icon';if(ability.icon)img.src=assetUrl(ability.icon);else img.hidden=true;img.alt='';
      const name=document.createElement('strong');name.textContent=ability.name;
      const detail=document.createElement('span');detail.textContent=(ability.type==='fullboost'&&u.abilities.some(a=>a.type==='overdrive'))?'H \u6309\u4f4f 1s / 60s':ability.type==='transform'?'T \u53d8\u5f62':ability.type==='flight'?'G \u5207\u6362\u98de\u884c':'F \u6309\u4f4f 1s / 60s';
      card.append(img,name,detail);$('armamentList').append(card);
    }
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
    };
    document
      .querySelectorAll("[data-armament]")
      .forEach((b) => (b.onclick = () => selectTab(b.dataset.armament)));
    selectTab(this.armamentTab || "weapons");
    this.storage();
    $("customUnitList").scrollTop=listScroll;
    this.draw($("hangarPreview"), 0, 1.5, this.profile.unit);
    mountUnitEditor(this);
  }
  storage(host=$("customUnitList"),pick=null) {
    if(!host)return;
    const scroll=host.scrollTop;host.replaceChildren();
    let entries=[...orderedInventory(this.data,this.profile).entries()];
    {
      const own=this.unitFilters||{};
      const role=pick!==null?$("formationFilter").value:own.role,query=(pick!==null?$("formationSearch").value:own.query||"").trim().toLocaleLowerCase(),sort=pick!==null?$("formationSort").value:own.sort;
      entries=entries.filter(([serial,id])=>{const u=unitData(this.data,id).unit;return (pick!==null||((!own.faction||(u.tags||[]).includes(own.faction))&&(!own.era||(u.tags||[]).includes(own.era))))&&(!role||u.combatRole===role)&&(!query||`${u.name} ${id}`.toLocaleLowerCase().includes(query));});
      entries.sort((a,b)=>{const x=unitData(this.data,a[1]).unit,y=unitData(this.data,b[1]).unit;return sort==="cost-up"?loadoutCost(this.data,a[1],a[1]===this.profile.unit?this.profile.kit:this.profile.loadouts?.[a[1]])-loadoutCost(this.data,b[1],b[1]===this.profile.unit?this.profile.kit:this.profile.loadouts?.[b[1]]):sort==="cost-down"?loadoutCost(this.data,b[1],b[1]===this.profile.unit?this.profile.kit:this.profile.loadouts?.[b[1]])-loadoutCost(this.data,a[1],a[1]===this.profile.unit?this.profile.kit:this.profile.loadouts?.[a[1]]):sort==="name"?x.name.localeCompare(y.name,"zh-CN"):a[0]-b[0];});
    }
    for(const [serial,id] of entries){
      const u=unitData(this.data,id).unit,selected=id===this.profile.unit;
      const kit=selected?this.profile.kit:this.profile.loadouts?.[id]||u.weaponKits[0].id;
      const card=document.createElement("button");card.type="button";card.className="custom-unit-card";card.dataset.unit=id;
      card.setAttribute("aria-pressed",String(selected));
      const number=document.createElement("b");number.className="inventory-serial";number.textContent=String(serial+1);card.append(number);
      const frame=document.createElement("span");frame.className="custom-card-portrait";
      const icon=document.createElement("img");icon.src=assetUrl(`units/${id}/${u.materials.textures[u.materials.icon]}`);icon.alt=u.name;frame.append(icon);
      const pilot=this.profile.unitPilots?.[id];
      if(pilot?.portrait){const portrait=document.createElement("img");portrait.className="custom-card-pilot";portrait.alt=pilot.name||"Pilot";portrait.src=pilot.portrait.startsWith("data:")?pilot.portrait:assetUrl(pilot.portrait);frame.append(portrait);}
      const body=document.createElement("span");body.className="custom-card-body";
      const code=document.createElement("small");code.className="custom-card-id";code.textContent=u.name;
      const heading=document.createElement("span");heading.className="custom-card-heading";
      const badge=document.createElement("canvas");badge.className="custom-card-role";badge.width=48;badge.height=48;
      badge.title={raid:'\u7a81\u51fb',general:'\u6cdb\u7528',support:'\u652f\u63f4',normal:'\u4e00\u822c'}[u.combatRole]||'';
      badge.setAttribute('aria-label',badge.title);
      const badgeContext=badge.getContext('2d');badgeContext.scale(2,2);drawRoleBadge(badgeContext,u.combatRole,0,0,24);
      heading.append(badge,code);
      const identity=document.createElement("span");identity.className="custom-card-identity";
      const faction=(u.tags||[]).find(t=>['EFSF','ZEON','PMC'].includes(t))||"";
      const era=(u.tags||[]).find(t=>/^\d{4}T\d+$/.test(t));
      const factionTag=document.createElement("span");factionTag.dataset.faction=faction;factionTag.textContent={EFSF:'\u5730\u7403\u8054\u90a6\u519b',ZEON:'\u5409\u7fc1\u516c\u56fd\u519b',PMC:'PMC'}[faction]||faction;
      const eraTag=document.createElement("span");eraTag.textContent=era?`U.C. ${era.slice(0,4)} / ${era.slice(4)}`:"\u2014";identity.append(factionTag,eraTag);
      const tags=document.createElement("span");tags.className="custom-card-tags";
      for(const label of [...(u.unitTags||[]),{raid:'\u7a81\u51fb',general:'\u6cdb\u7528',support:'\u652f\u63f4',normal:'\u4e00\u822c'}[u.combatRole]]){if(!label)continue;const tag=document.createElement("span");tag.textContent=label;tags.append(tag);}
      const cost=document.createElement("b");cost.className="custom-card-cost";cost.textContent=costLabel(this.data,id,kit);heading.append(cost);
      const loadout=document.createElement("span");loadout.className="custom-card-kit";loadout.textContent=u.weaponKits.find(k=>k.id===kit)?.name||kit;
      body.append(heading,identity,tags,loadout);card.append(frame,body);
      if(pick===null)card.onclick=()=>this.openCustomize(id,selected?this.customizeSlot:null);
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
    $("formationCards").querySelectorAll(".formation-switch")[this.formationPickerSlot]?.focus();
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
  renderHangarSlots(){
    const host=$("hangarSlots"),pages=$("hangarPages");if(!host||!pages)return;
    const slots=this.profile.hangarSlots=normalizeHangarSlots(this.profile.inventory,this.profile.hangarSlots),total=slots.length/10;
    this.storagePage=Math.max(0,Math.min(total-1,this.storagePage||0));
    const formed=new Map(this.profile.formation.map((id,i)=>[id+"#"+this.profile.formation.slice(0,i).filter(x=>x===id).length,i]));
    $("hangarCount").textContent=slots.filter(Boolean).length+" / "+slots.length;
    host.replaceChildren();pages.replaceChildren();
    const move=(from,to)=>{if(!Number.isInteger(from)||!Number.isInteger(to)||from<0||to<0||from>=slots.length||to>=slots.length||!slots[from]||from===to)return;[slots[from],slots[to]]=[slots[to],slots[from]];this.hangarMoveFrom=null;this.save();this.renderHangarSlots();};
    for(let i=this.storagePage*10;i<this.storagePage*10+10;i++){
      const key=slots[i],card=document.createElement("article");card.className="hangar-slot"+(formed.has(key)?" in-formation":"")+(this.hangarMoveFrom===i?" moving":"");
      const serial=document.createElement("small");serial.className="hangar-serial";serial.textContent=String(i+1).padStart(2,"0");card.append(serial);
      card.ondragover=e=>{e.preventDefault();e.dataTransfer.dropEffect="move";};
      card.ondrop=e=>{e.preventDefault();const raw=e.dataTransfer.getData("application/x-projectwar-hangar");if(raw!=="")move(Number(raw),i);};
      const button=(label,fn)=>{const b=document.createElement("button");b.type="button";b.textContent=label;b.onclick=fn;return b;};
      if(key){
        const id=key.split("#")[0],u=unitData(this.data,id).unit,slot=formed.get(key),kit=slot==null?normalizeLoadout(this.data,{unit:id,kit:this.profile.loadouts?.[id]}).kit:this.profile.formationKits[slot];
        card.draggable=true;card.ondragstart=e=>{e.dataTransfer.setData("application/x-projectwar-hangar",String(i));e.dataTransfer.effectAllowed="move";};
        const img=document.createElement("img");img.src=assetUrl("units/"+id+"/"+u.materials.textures[u.materials.icon]);img.alt=u.name;img.draggable=false;
        const name=document.createElement("strong");name.textContent=u.name;
        const stats=document.createElement("span");stats.textContent=costLabel(this.data,id,kit)+" · "+roleName(u.combatRole);
        const actions=document.createElement("div");actions.className="hangar-slot-actions";
        actions.append(button("整备",()=>{this.hangarMoveFrom=null;this.openCustomize(id,slot??null);}),button(this.hangarMoveFrom===i?"取消":"移动",()=>{if(this.hangarMoveFrom!=null&&this.hangarMoveFrom!==i)move(this.hangarMoveFrom,i);else{this.hangarMoveFrom=this.hangarMoveFrom===i?null:i;this.renderHangarSlots();}}));
        card.append(img,name,stats,actions);
      }else{const b=button(this.hangarMoveFrom!=null?"移动至此":"空槽位",()=>move(this.hangarMoveFrom,i));b.className="hangar-empty";b.disabled=this.hangarMoveFrom==null;card.append(b);}
      host.append(card);
    }
    const page=(label,index,disabled=false)=>{const b=document.createElement("button");b.type="button";b.textContent=label;b.disabled=disabled;b.setAttribute("aria-pressed",String(index===this.storagePage));b.onclick=()=>{this.storagePage=index;this.renderHangarSlots();};pages.append(b);};
    page("‹",this.storagePage-1,this.storagePage===0);for(let p=0;p<total;p++)page(String(p+1),p);page("›",this.storagePage+1,this.storagePage===total-1);
  }
  formation() {
    const host = $("formationCards");
    if (!host) return;
    this.profile.formation = normalizeFormation(this.profile.formation, this.profile.unit, this.profile.inventory);
    this.profile.formationKits = formationLoadouts(this.data,this.profile).map(c=>c.kit);
    host.replaceChildren();
    this.profile.formation.forEach((id, index) => {
      const model = unitData(this.data, id), u = model.unit;
      const card = document.createElement("article");
      card.className = "storage-card formation-card";card.dataset.unit=id;
      card.innerHTML = '<span class="formation-number"></span><div class="storage-preview"><canvas width="320" height="250"></canvas><b class="card-cost"></b><b class="card-role"></b></div><strong></strong><small></small><div class="formation-actions"><button class="formation-switch" type="button">切换</button></div><div class="formation-pilot"><i>+</i><span>\u9a7e\u9a76\u5458</span></div>';
      card.querySelector('.formation-number').textContent = String(inventoryNumber(this.data,this.profile,id,this.profile.formation.slice(0,index).filter(x=>x===id).length));
      card.querySelector('.storage-preview').style.backgroundImage = `url("${assetUrl('ui/warehouse-unit-topdown.webp')}")`;
      card.querySelector('.card-cost').textContent = costLabel(this.data,id,this.profile.formationKits[index]);
      const role = card.querySelector('.card-role');
      role.dataset.role = u.combatRole;
      role.textContent = {raid:'\u7a81\u51fb',general:'\u6cdb\u7528',support:'\u652f\u63f4',normal:'\u4e00\u822c'}[u.combatRole];
      const heading=document.createElement('div');heading.className='formation-heading';const name=card.querySelector('strong');name.textContent=u.name;name.before(heading);heading.append(name,card.querySelector('.card-cost'));
      const kit = this.profile.formationKits[index];
      card.querySelector('small').textContent = u.weaponKits.find(k => k.id === kit)?.name || kit;
      const select=document.createElement("select");select.className="formation-kit";select.setAttribute("aria-label","Weapon kit");
      for(const k of u.weaponKits){const option=document.createElement("option");option.value=k.id;option.textContent=k.name;select.append(option);}select.value=kit;
      select.onchange=()=>{this.setUnitKit(id,select.value,index);this.formation();};card.querySelector("small").replaceWith(select);
      card.querySelector(".formation-switch").onclick = () => this.openFormationPicker(index);

      host.append(card);
      this.draw(card.querySelector('canvas'), 0, 4, id, kit);
    });
    this.renderHangarSlots();
  }
  facilities() {
    const descriptions = {
      hq: ["HQ", "其他设施等级上限 1"],
      factory: ["工厂", "单位格纳库 "+normalizeHangarSlots(this.profile.inventory,this.profile.hangarSlots).length+" 格"],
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
    const a = previewActor(this.data,this.profile,unitId,selectedKit);
    // ProjectGreed uses one map-cell camera and model origin, not sprite bounds.
    scale =
      ((Math.min(canvas.width, canvas.height) - 48) / 160) *
      1.5 *
      (data.unit.presentation?.mapScale ?? 1) *
      (canvas.id === "hangarPreview" ? 1.3 : 0.9);
    a.x = canvas.width / 2;
    a.y = canvas.height / 2;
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

import { unitData, UNIT_IDS, kitSlot, normalizeLoadout, normalizeFormation } from "./catalog.js";
import { assetUrl } from "./assets.js";
import { drawActor } from "./skeleton.js";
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
  formation: UNIT_IDS.slice(0, 4),
  unit: "RGM_79",
  name: "吉姆",
  main: 1,
  kit: "beam_spray",
  secondary: true,
  facilities: { hq: 1, factory: 1, giantFactory: 1, beacon: 1, academy: 1 },
});
export function validateProfile(value) {
  if (
    value?.version !== 1 ||
    !UNIT_IDS.includes(value.unit) ||
    ![0, 1].includes(value.main) ||
    (value.kit !== undefined &&
      ![
        "beam_spray",
        "machine_gun",
        "bazooka",
        "beam_rifle",
        "cannon",
        "missile_launcher",
      ].includes(value.kit)) ||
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
    formation: normalizeFormation(value.formation, value.unit),
    unit: value.unit,
    loadouts: Object.fromEntries(
      UNIT_IDS.filter((id) =>
        [
          "beam_spray",
          "machine_gun",
          "bazooka",
          "beam_rifle",
          "cannon",
          "missile_launcher",
        ].includes(value.loadouts?.[id]),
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
    this.images = images;
    this.actions = actions;
    this.page = "lobby";
    this.storagePage = 0;
    document.querySelectorAll("[data-section]").forEach((b) => {
      b.onclick = () =>
        this.go(b.dataset.section === "lobby" ? "lobby" : "facilities");
    });
    this.profile = fresh();
    try {
      const stored = localStorage.getItem("projectwar-profile");
      if (stored) this.profile = validateProfile(JSON.parse(stored));
    } catch {}
    document
      .querySelectorAll("[data-page]")
      .forEach((b) => (b.onclick = () => this.go(b.dataset.page)));
    $("roomHangar").onclick = () => this.go("hangar");
    $("exportProfile").onclick = () => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(
        new Blob([JSON.stringify(this.profile, null, 2)], {
          type: "application/json",
        }),
      );
      a.download = "ProjectWar-hangar.json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    };
    $("importProfile").onchange = async (e) => {
      try {
        const file = e.target.files[0];
        if (!file) return;
        if (file.size > 65536) throw Error("存档文件过大");
        this.profile = validateProfile(JSON.parse(await file.text()));
        this.profile = {
          ...this.profile,
          ...normalizeLoadout(this.data, this.profile),
        };
        this.save();
        this.render();
        $("menuNotice").textContent = "客制化存档已导入";
      } catch (error) {
        $("menuNotice").textContent = error.message;
      }
      e.target.value = "";
    };
    this.profile = {
      ...this.profile,
      ...normalizeLoadout(this.data, this.profile),
    };
    this.render();
    this.go("lobby");
  }
  save() {
    try {
      localStorage.setItem("projectwar-profile", JSON.stringify(this.profile));
      $("menuNotice").textContent = "配置已保存";
    } catch {
      $("menuNotice").textContent = "浏览器不允许本地保存，请使用导出存档";
    }
    this.actions.loadout(this.profile);
  }
  go(page) {
    this.page = page;
    if (page === "formation") this.formation();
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
        b.setAttribute("aria-pressed", String(b.dataset.page === page)),
      );
    $("baseTitle").textContent = {
      lobby: "作战大厅",
      room: "当前房间",
      hangar: "客制化 · CUSTOMIZE",
      facilities: "基地设施",
      storage: "格纳库",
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
    const data = unitData(this.data, this.profile.unit),
      u = data.unit;
    $("hangarContent").innerHTML = `
      <div class="custom-banner"><strong>Customize</strong><span id="customTarget"></span></div>
      <div class="hangar-layout custom-selected">
        <div class="unit-config"><div class="custom-panel-title">单位信息 <span>UNIT INFO</span></div><div class="eyebrow" id="customCost"></div><h2 id="customName"></h2><dl class="unit-stats"></dl><div class="custom-performance"></div><label>武器套件<select id="weaponKit"></select></label></div>
        <div class="custom-armaments"><div class="custom-panel-title">武装与技能 <span>ARMAMENTS</span></div><div class="armament-tabs"><button data-armament="weapons">武器</button><button data-armament="skills">技能</button></div><div id="armamentList"></div></div>
        <div class="unit-stage"><div class="custom-panel-title">MS PREVIEW <span id="previewModel"></span></div><canvas id="hangarPreview" width="600" height="560"></canvas><span id="previewCaption"></span></div>
      </div>`;
    $("customTarget").textContent = "格纳库选中机体 / " + u.name;
    $("customName").textContent = u.name;
    $("customCost").textContent = `${u.id} · COST ${u.stats.cost}`;
    $("previewModel").textContent = u.id;
    $("previewCaption").textContent = u.name;
    document.querySelector(".unit-stage").style.backgroundImage =
      `linear-gradient(#07131b1a,#07131b33),url("${assetUrl("ui/warehouse-unit-topdown.webp")}")`;
    const stats = document.querySelector(".unit-stats");
    const infoTabs = document.createElement("div");
    infoTabs.className = "unit-info-tabs";
    stats.before(infoTabs);
    for (const [key, value] of [
      ["耐久", u.stats.hp],
      ["盾牌", u.shield.hp],
      ["EN", u.stats.en],
      ["DP 上限", 1000],
      ["机动", u.stats.mobility],
      ["命中", u.stats.accuracy],
      ["部位结构强度", u.stats.partStructuralStrength],
    ]) {
      const dt = document.createElement("dt"),
        dd = document.createElement("dd");
      dt.textContent = key;
      dd.textContent = value;
      stats.append(dt, dd);
    }
    for (const [label, value, max, suffix] of [
      ["耐实弹", u.defenses.shell.percent, 100, "%"],
      ["耐光束", u.defenses.beam.percent, 100, "%"],
      ["耐格斗", u.defenses.melee.percent, 100, "%"],
      ["射击加成", u.attackBonuses.shooting, 100, "%"],
      ["格斗加成", u.attackBonuses.melee, 100, "%"],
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
    const extra = document.createElement("dl");
    extra.className = "unit-detail-stats";
    for (const [label, value] of [
      ["COST", u.stats.cost],
      [
        "步行转向 / 秒",
        `${Math.round(u.mobility?.moveRotateSpeed ?? (u.sourceStats.turnSpeed * 180) / Math.PI)}°`,
      ],
      [
        "推进转向 / 秒",
        `${Math.round(u.mobility?.boostRotateSpeed ?? (u.sourceStats.turnSpeed * 180) / Math.PI)}°`,
      ],
      ["实弹固定减伤", u.defenses.shell.flat],
      ["格斗固定减伤", u.defenses.melee.flat],
      ["DP减伤", `${u.defenses.dp.percent}% + ${u.defenses.dp.flat}`],
      ["推进器容量", u.boostCapacity ?? 100],
      ["推进消耗 / 秒", u.duel?.boostFuelUsePerSecond ?? 10],
      ["推进恢复 / 秒", u.duel?.boostRecoverSpeed ?? 20],
      ["过热恢复 / 秒", u.duel?.boostOverHeatRecoverSpeed ?? 30],
    ]) {
      const dt = document.createElement("dt"),
        dd = document.createElement("dd");
      dt.textContent = label;
      dd.textContent = value;
      extra.append(dt, dd);
    }
    stats.after(extra);
    const terrain = document.createElement("dl");
    terrain.className = "unit-detail-stats";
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
      const dt = document.createElement("dt"),
        dd = document.createElement("dd");
      dt.textContent = terrainNames[key] || key;
      dd.textContent = `${value}%`;
      terrain.append(dt, dd);
    }
    extra.after(terrain);
    const panels = [
      stats,
      document.querySelector(".custom-performance"),
      extra,
      terrain,
    ];
    const selectInfo = (index) => {
      this.infoTab = index;
      panels.forEach((panel, n) => (panel.hidden = n !== index));
      [...infoTabs.children].forEach((button, n) =>
        button.setAttribute("aria-pressed", String(n === index)),
      );
    };
    ["基础", "性能", "推进防御", "适应性"].forEach((label, index) => {
      const button = document.createElement("button");
      button.textContent = label;
      button.onclick = () => selectInfo(index);
      infoTabs.append(button);
    });
    selectInfo(this.infoTab || 0);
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
      this.profile.loadouts = {
        ...this.profile.loadouts,
        [this.profile.unit]: this.profile.kit,
      };
      this.save();
      this.hangar();
      this.storage();
    };
    const chosen = [
      ["主武器 1", data.weapons[0]],
      ["主武器 2", data.weapons[kitSlot(data, this.profile.kit)]],
      ["副武器 1 / Q", data.weapons[2]],
      ...(data.skills || []).map((w) => ["技能", w]),
    ];
    for (const [slot, w] of chosen) {
      if (w.disabled) continue;
      const card = document.createElement("article");
      card.className = "armament-card";
      card.dataset.kind = w.slot === "skill" ? "skills" : "weapons";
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
      tag.textContent = slot;
      title.textContent = w.name;
      desc.textContent = `伤害 ${w.damagePerShot || 0} · DP ${w.nativePayload?.DpDamage || 0}`;
      card.append(tag, title, desc);
      const detail = document.createElement("p");
      detail.className = "armament-detail";
      detail.textContent =
        w.slot === "skill"
          ? "E · 冲撞"
          : w.type === "melee"
            ? "单段格斗"
            : `${w.energyMode === "magazine" ? "换弹 EN " + w.reloadEnergy : "射击 EN " + (w.energyCost || 0)} · ${w.burst ? w.burst.count + " 发一轮" : "射击间隔 " + w.tuning.interval + " 秒"}`;
      card.append(detail);
      const resources = document.createElement("p");
      resources.className = "armament-detail";
      resources.textContent =
        w.energyMode === "heat"
          ? `过热率 ${w.heat.perShot}% / 发 · 冷却 ${w.heat.recovery}% / 秒`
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
      card.append(resources, damage);
      const more = document.createElement("details"),
        summary = document.createElement("summary");
      summary.textContent = "详细参数";
      more.append(summary, detail);
      const parameters = document.createElement("p");
      parameters.className = "armament-detail";
      parameters.textContent = `射程 ${w.tuning?.range ?? "—"} · 弹速 ${w.tuning?.speed ?? 0} · 命中 ${w.hit ?? "—"} · 部位破坏 ${w.partBreakModifier ?? 1}×`;
      more.append(parameters);
      card.append(more);
      $("armamentList").append(card);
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
    this.draw($("hangarPreview"), 0, 1.5, this.profile.unit);
  }
  storage() {
    const capacity = (this.profile.facilities.factory + 1) * 10;
    $("storageCapacity").textContent =
      `单位 ${UNIT_IDS.length} / ${capacity} · ${unitData(this.data, this.profile.unit).unit.name} 已选中`;
    $("storageCards").replaceChildren();
    for (
      let n = this.storagePage * 8;
      n < Math.min(capacity, (this.storagePage + 1) * 8);
      n++
    ) {
      const card = document.createElement("button");
      card.className = "storage-card";
      if (n < UNIT_IDS.length) {
        const id = UNIT_IDS[n],
          model = unitData(this.data, id);
        card.dataset.unitId = id;
        card.classList.toggle("selected", id === this.profile.unit);
        card.innerHTML =
          '<span></span><div class="storage-preview"><canvas width="320" height="250"></canvas><b class="card-cost"></b><b class="card-role"></b></div><strong></strong><small></small>';
        card.querySelector(".storage-preview").style.backgroundImage =
          `url("${assetUrl("ui/warehouse-unit-topdown.webp")}")`;
        card.querySelector(".card-cost").textContent =
          `COST ${model.unit.stats.cost}`;
        card.querySelector(".card-role").textContent = {
          raid: "突击",
          general: "泛用",
          support: "支援",
          normal: "一般",
        }[model.unit.combatRole || "normal"];
        card.querySelector(".card-role").dataset.role =
          model.unit.combatRole || "normal";
        card.querySelector("span").textContent =
          id === this.profile.unit
            ? "SELECTED"
            : "MS " + String(n + 1).padStart(2, "0");
        card.querySelector("strong").textContent = model.unit.name;
        card.querySelector("small").textContent = id;
        this.draw(card.querySelector("canvas"), 0, 4, id);
        card.onclick = () => {
          this.profile.loadouts = {
            ...this.profile.loadouts,
            [this.profile.unit]: this.profile.kit,
          };
          this.profile = {
            ...this.profile,
            ...normalizeLoadout(this.data, {
              unit: id,
              kit:
                this.profile.loadouts?.[id] ||
                (id === this.profile.unit ? this.profile.kit : undefined),
            }),
          };
          this.save();
          this.hangar();
          this.storage();
          this.go("hangar");
        };
      } else {
        card.classList.add("empty");
        card.textContent = String(n + 1).padStart(2, "0") + " · 空格纳库";
        card.disabled = true;
      }
      $("storageCards").append(card);
    }
    $("storagePages").replaceChildren();
    for (let n = 0; n < Math.ceil(capacity / 8); n++) {
      const b = document.createElement("button");
      b.textContent = String(n + 1);
      b.disabled = n === this.storagePage;
      b.onclick = () => {
        this.storagePage = n;
        this.storage();
      };
      $("storagePages").append(b);
    }
  }
  formation() {
    const host = $("formationCards");
    if (!host) return;
    this.profile.formation = normalizeFormation(this.profile.formation, this.profile.unit);
    host.replaceChildren();
    this.profile.formation.forEach((id, index) => {
      const model = unitData(this.data, id), u = model.unit;
      const card = document.createElement("article");
      card.className = "storage-card formation-card";
      card.innerHTML = '<span class="formation-number"></span><div class="storage-preview"><canvas width="320" height="250"></canvas><b class="card-cost"></b><b class="card-role"></b></div><strong></strong><small></small><select class="formation-unit" aria-label="\u9009\u62e9\u673a\u4f53"></select><div class="formation-pilot"><i>+</i><span>\u9a7e\u9a76\u5458</span></div>';
      card.querySelector('.formation-number').textContent = `MS ${String(index + 1).padStart(2, '0')}`;
      card.querySelector('.storage-preview').style.backgroundImage = `url("${assetUrl('ui/warehouse-unit-topdown.webp')}")`;
      card.querySelector('.card-cost').textContent = `COST ${u.stats.cost}`;
      const role = card.querySelector('.card-role');
      role.dataset.role = u.combatRole;
      role.textContent = {raid:'\u7a81\u51fb',general:'\u6cdb\u7528',support:'\u652f\u63f4',normal:'\u4e00\u822c'}[u.combatRole];
      card.querySelector('strong').textContent = u.name;
      const kit = id === this.profile.unit ? this.profile.kit : this.profile.loadouts?.[id] || u.weaponKits[0].id;
      card.querySelector('small').textContent = u.weaponKits.find(k => k.id === kit)?.name || kit;
      const select = card.querySelector('select');
      for (const unit of UNIT_IDS) select.add(new Option(unitData(this.data, unit).unit.name, unit));
      select.value = id;
      select.onchange = () => {
        const previous = this.profile.formation.indexOf(select.value);
        if (previous >= 0) this.profile.formation[previous] = id;
        this.profile.formation[index] = select.value;
        this.save(); this.formation();
      };
      host.append(card);
      this.draw(card.querySelector('canvas'), 0, 4, id);
    });
  }
  facilities() {
    const descriptions = {
      hq: ["HQ", "其他设施等级上限 1"],
      factory: ["工厂", "单位格纳库 20 格"],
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
            ? [["已用容量", `${UNIT_IDS.length} / 20`]]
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
  draw(canvas, time, scale = 6, unitId = this.profile.unit) {
    const data = unitData(this.data, unitId),
      images = this.images.units?.[unitId] || this.images;
    const c = canvas.getContext("2d");
    c.clearRect(0, 0, canvas.width, canvas.height);
    const a = {
        x: 0,
        y: 0,
        angle: Math.PI / 2,
        unitId,
        staticPose: true,
        slot: 1,
        kit:
          this.profile.unit === unitId
            ? this.profile.kit
            : this.profile.loadouts?.[unitId] || data.unit.weaponKits[0].id,
        shield: data.unit.shield.hp,
        hp: data.unit.stats.hp,
        clip: "Common_Idle",
        clipStart: 0,
        walkStart: 0,
        preview: true,
      },
      pose = {};
    // ProjectGreed uses one map-cell camera and model origin, not sprite bounds.
    scale =
      ((Math.min(canvas.width, canvas.height) - 48) / 160) *
      1.5 *
      (data.unit.presentation?.mapScale ?? 1) *
      (canvas.id === "hangarPreview" ? 0.85 : 0.9);
    a.x = canvas.width / 2;
    a.y = canvas.height / 2;
    canvas.dataset.previewScale = String(scale);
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
        `${room.players}/8${room.bots ? " · AI " + room.bots : ""}`,
      ]) {
        const td = document.createElement("td");
        td.textContent = text;
        row.append(td);
      }
      const b = document.createElement("button");
      b.textContent = "加入";
      b.disabled = room.playing || room.players + (room.bots || 0) >= 8;
      b.onclick = () => this.actions.join(room.name);
      const action = document.createElement("td");
      action.append(b);
      row.append(action);
      $("roomList").append(row);
    }
  }
}

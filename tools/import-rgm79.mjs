import "./import-city.mjs";
import { importDuelCatalog, scalars } from "./duel-catalog.mjs";
import { importRoster } from "./import-roster.mjs";
import { migrateRig } from "../public/rig.js";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
const source = path.resolve(process.argv[2] || "F:/ProjectGreed");
const root = path.resolve(import.meta.dirname, "..");
const srcUnit = path.join(source, "assets/units/RGM_79");
const unit = JSON.parse(
  fs.readFileSync(path.join(srcUnit, "unit.json"), "utf8"),
);
const originalUnit = structuredClone(unit);
const definitions = JSON.parse(
  fs.readFileSync(path.join(source, "assets/weapons.json"), "utf8"),
).definitions;
const files = [];
function copy(src, dest, sourceProject = "ProjectGreed", sourceRoot = source) {
  const bytes = fs.readFileSync(src);
  const out = path.join(root, "public/assets", dest);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, bytes);
  files.push({
    sourceProject,
    source: path.relative(sourceRoot, src).replaceAll("\\", "/"),
    file: dest,
    sha256: crypto.createHash("sha256").update(bytes).digest("hex"),
  });
}
copy(path.join(srcUnit, "unit.json"), "units/RGM_79/source-unit.json");
for (const file of Object.values(unit.materials.textures))
  copy(path.join(srcUnit, file), `units/RGM_79/${file}`);
const animations = {};
for (const [name, file] of Object.entries(unit.animations)) {
  copy(path.resolve(srcUnit, file), `animations/${name}.json`);
  animations[name] = JSON.parse(
    fs.readFileSync(path.resolve(srcUnit, file), "utf8"),
  );
}
function merge(a, b) {
  const out = structuredClone(a);
  for (const [k, v] of Object.entries(b))
    out[k] =
      v && typeof v === "object" && !Array.isArray(v)
        ? merge(out[k] || {}, v)
        : v;
  return out;
}
const ids = [
  "EF_BeamSaber_A",
  "EF_BeamSprayGun",
  "Common_DoubleVulcan_MS",
  "EF_90mmMG",
  "EF_HypeBazooka",
];
const weapons = ids.map((id) => {
  const ref = unit.weapons[id];
  const w = merge(definitions[ref.ref], ref.overrides || {});
  for (const key of ref.remove || []) delete w[key];
  for (const file of [w.sound?.file, w.projectile?.texture].filter(Boolean))
    copy(path.resolve(srcUnit, file), file.replace("../../", ""));
  return { id, ...w };
});
const catalog = JSON.parse(
  fs.readFileSync(path.join(source, "assets/effects/effects.json"), "utf8"),
);
const presentation = JSON.parse(
  fs.readFileSync(path.join(source, "assets/presentation.json"), "utf8"),
);
const effectIds = new Set([
  "Boost_Start",
  unit.presentation.deathEffect,
  presentation.lowHp.effect,
  presentation.deathElectricEffect,
]);
for (const w of weapons) {
  for (const id of [
    w.hitEffect,
    ...(w.muzzleEffects || []),
    ...(w.swingEffects || []),
    ...(w.attack?.steps || []).flatMap((step) => step.swingEffects || []),
  ].filter(Boolean))
    effectIds.add(id);
}
const effects = {};
for (const id of effectIds) {
  const effect = catalog[id];
  if (!effect) throw new Error(`Missing effect: ${id}`);
  effects[id] = {
    ...effect,
    duration:
      effect.duration ?? (effect.endFrame - effect.startFrame + 1) / effect.fps,
  };
  copy(
    path.join(source, "assets/effects", effect.texture),
    `effects/${effect.texture}`,
  );
  for (const sound of effect.sounds || [])
    copy(
      path.resolve(source, "assets/effects", sound.file),
      sound.file.replace("../", ""),
    );
}
for (const key of ["moveSound", "deathSound", "lockonSound"])
  copy(
    path.join(source, "assets", presentation[key].file),
    presentation[key].file,
  );
const duel = path.resolve(
  process.argv[3] || "F:/unity3D/UnityProject/ProjectDuel",
);
copy(
  path.join(duel, "Assets/Features/Battle/Audio/MechFoot_1.ogg"),
  "sounds/MechFoot_1.ogg",
  "ProjectDuel",
  duel,
);
for (const name of ["Boost_1", "BoostStart_1"])
  copy(
    path.join(duel, `Assets/Features/Battle/Audio/${name}.ogg`),
    `sounds/duel-${name}.ogg`,
    "ProjectDuel",
    duel,
  );
const music = [
  "Battle_01.mp3",
  "Battle_02.mp3",
  "Battle_03.mp3",
  "Battle_04.mp3",
].map((name) => {
  copy(path.join(source, "assets/music", name), `music/${name}`);
  return `music/${name}`;
});
const switchPath =
  "Assets/Features/Battle/Prefabs/BattleObject/UnitModelFramework/ModelFramework_Common/Anim/Common_SwitchWeapon_A.anim";
copy(
  path.join(duel, switchPath),
  "animations/source-switch.anim",
  "ProjectDuel",
  duel,
);
const rawSwitch = fs.readFileSync(path.join(duel, switchPath), "utf8");
const euler = rawSwitch
  .split("m_EulerCurves:")[1]
  .split("m_PositionCurves:")[0];
const curves = {};
for (const block of euler.split("- curve:").slice(1)) {
  const bone = block
    .match(/path: (.*)/)?.[1]
    ?.trim()
    .split("/")
    .at(-1);
  const name = {
    Body: "Body",
    ArmL: "LeftArm",
    ArmR: "RightArm",
    ShoulderR: "RightShoulder",
  }[bone];
  if (!name) continue;
  const keys = [
    ...block.matchAll(
      /time: ([\d.]+)\s+value: \{x: [^,]+, y: [^,]+, z: ([^}]+)\}/g,
    ),
  ].map((m) => [+m[1], -Number(m[2])]);
  if (keys.length) curves[name] = { dir: keys };
}
const switchAnimation = { duration: 0.2, curves };
copy(
  path.join(duel, "Assets/Features/Battle/Audio/Landing_1.ogg"),
  "sounds/duel-Landing_1.ogg",
  "ProjectDuel",
  duel,
);
for (const file of [
  "OutAmmo_1",
  "Warning_1",
  "KilledInfo_1",
  "Action_2",
  "Action_3",
  "BeamSaber_Switch_1",
  "ShootWeapon_Switch_1",
])
  copy(
    path.join(duel, `Assets/Features/Battle/Audio/${file}.ogg`),
    `sounds/duel-${file}.ogg`,
    "ProjectDuel",
    duel,
  );
const audio = {
  kill: { file: "sounds/duel-KilledInfo_1.ogg", volume: 0.65 },
  warning: { file: "sounds/duel-Warning_1.ogg", volume: 0.5 },
  switchMelee: { file: "sounds/duel-BeamSaber_Switch_1.ogg", volume: 0.5 },
  switchRanged: { file: "sounds/duel-ShootWeapon_Switch_1.ogg", volume: 0.5 },
  empty: { file: "sounds/duel-OutAmmo_1.ogg", volume: 0.5 },
  reloadStart: { file: "sounds/duel-Action_2.ogg", volume: 0.5 },
  reloadEnd: { file: "sounds/duel-Action_3.ogg", volume: 0.5 },
  landing: { file: "sounds/duel-Landing_1.ogg", volume: 0.35 },
  boost: { file: "sounds/duel-Boost_1.ogg", volume: 0.3 },
  boostStart: { file: "sounds/duel-BoostStart_1.ogg", volume: 0.3 },
  death: presentation.deathSound,
  lock: presentation.lockonSound,
  footstep: {
    file: "sounds/MechFoot_1.ogg",
    volume: 0.24,
    remoteVolumeMultiplier: 0.6,
    source: "ProjectDuel RGM_79 walkSound",
    sourceVolume: 0.075,
    contacts: [0.25, 0.75],
  },
};
const frameworkPath =
  "Assets/Features/Battle/Prefabs/BattleObject/UnitModelFramework/ModelFramework_Common/ModelFramework_Common.prefab";
copy(
  path.join(duel, frameworkPath),
  "rig/source-framework.prefab",
  "ProjectDuel",
  duel,
);
migrateRig(unit);
for (const w of weapons)
  if (w.muzzle?.bone)
    w.muzzle.bone =
      w.muzzle.bone === "Head"
        ? "Head_WeaponRoot"
        : unit.rig.aliases[w.muzzle.bone];
const meleePath =
  "Assets/Features/Battle/Prefabs/BattleObject/UnitModelFramework/ModelFramework_Common/Anim/Common_Cqb_Saber_A_Slash.anim";
const meleePrefab =
  "Assets/Features/Battle/Prefabs/BattleObject/Weapon/CqbWeapon/Weapon_Common_BeamSaber.prefab";
copy(
  path.join(duel, meleePath),
  "animations/source-melee.anim",
  "ProjectDuel",
  duel,
);
copy(
  path.join(duel, meleePrefab),
  "rig/source-saber.prefab",
  "ProjectDuel",
  duel,
);
const rawMelee = fs.readFileSync(path.join(duel, meleePath), "utf8");
const rawWeapon = fs.readFileSync(path.join(duel, meleePrefab), "utf8");
const number = (key) =>
  Number(rawWeapon.match(new RegExp("^  " + key + ": ([^\\r\\n]+)", "m"))[1]);
const meleeAnimation = {
  duration: Number(rawMelee.match(/m_StopTime: ([\d.]+)/)[1]),
  curves: {},
};
for (const [section, end, rotation] of [
  ["m_EulerCurves:", "m_PositionCurves:", true],
  ["m_PositionCurves:", "m_ScaleCurves:", false],
]) {
  for (const block of rawMelee
    .split(section)[1]
    .split(end)[0]
    .split("- curve:")
    .slice(1)) {
    const bone = block
      .match(/path: (.*)/)?.[1]
      ?.trim()
      .split("/")
      .at(-1);
    if (!["Body", "ArmL", "ArmR", "ShoulderL", "ShoulderR"].includes(bone))
      continue;
    const fields = (meleeAnimation.curves[bone] ||= {});
    const keys = [
      ...block.matchAll(
        /time: ([\d.]+)\s+value: \{x: ([^,]+), y: ([^,]+), z: ([^}]+)\}\s+inSlope: \{x: ([^,]+), y: ([^,]+), z: ([^}]+)\}\s+outSlope: \{x: ([^,]+), y: ([^,]+), z: ([^}]+)\}/g,
      ),
    ];
    for (const [field, index, factor] of rotation
      ? [["dir", 4, -1]]
      : [
          ["x", 2, 100],
          ["y", 3, 100],
        ])
      fields[field] = keys.map((m) => [
        +m[1],
        Number(m[index]) * factor - (unit.skeleton[bone][field] || 0),
        Number(m[index + 3]) * factor,
        Number(m[index + 6]) * factor,
      ]);
  }
}
const frames = Math.ceil(
  meleeAnimation.duration * Number(rawMelee.match(/m_SampleRate: ([\d.]+)/)[1]),
);
const duration = number("animationDuration");
const melee = {
  duration,
  hitStart: (number("hitboxStartFrame") / frames) * duration,
  hitEnd: ((number("hitboxEndFrame") + 1) / frames) * duration,
  bufferStart: number("comboAcceptStart") * duration,
  lungeEnd: number("additionalMovementEnd") * duration,
  lungeBase: 52,
  lungeMax: 104,
  lungeSpeedFactor: number("additionalMovementSpeedFactor"),
  maxTargets: number("maxTargets"),
  animation: meleeAnimation,
};
const runtimeAnimations = importDuelCatalog({
  duel,
  unit,
  animations,
  weapons,
  copy,
});
const output = {
  runtimeAnimations,
  melee,
  unit,
  music,
  switchAnimation,
  animations,
  weapons,
  effects,
  audio,
  presentation: {
    deathDelay: presentation.deathDelay,
    lowHp: presentation.lowHp,
    deathElectricEffect: presentation.deathElectricEffect,
  },
};
// Visuals use the original MOD model space end-to-end. Keep Duel balance only.
unit.skeleton = originalUnit.skeleton;
unit.layers = originalUnit.layers;
unit.rig = {
  version: 1,
  space: "legacy-model",
  animationSpace: "legacy-model",
};
weapons[2].muzzle.bone = "Head";
weapons[2].burst = {
  count: weapons[2].nativeTiming.firingEvents,
  interval: 0.1,
  cooldown: weapons[2].nativeTiming.cooldown,
};
weapons[0].combos = ["Common_Melee_A"].map((clip, index) => ({
  ...weapons[0].combos[index],
  clip,
  playbackRate: 1.25,
  sourceWindup: 0.6,
  animationDuration: animations[clip].duration / 1.25 - 0.24,
  hitStart: 0.24,
  hitEnd: 0.85 / 1.25 - 0.24,
}));
unit.balanceSource = "ProjectGreed";
for (const key of [
  "stats",
  "sourceStats",
  "shield",
  "defenses",
  "attackBonuses",
])
  unit[key] = structuredClone(originalUnit[key]);
weapons[1].clip = "Common_Shoot_A";
for (const [slot, magazine, reload, interval, windup, speed, range] of [
  [3, 30, 2.5, 0.1, 0, 1800, 1200],
  [4, 5, 3.5, 4, 0.35, 1320, 1500],
]) {
  weapons[slot].tuning = {
    magazine,
    reload,
    interval,
    windup,
    speed,
    range,
    switchTime: 0.5,
  };
  weapons[slot].en = 0;
}
output.facilities = JSON.parse(
  fs.readFileSync(path.join(source, "shared/base-facility-types.json"), "utf8"),
);
importRoster({ source, output, copy });
copy(
  path.join(duel, "Assets/Features/Battle/Audio/MechFoot_2.ogg"),
  "sounds/duel-MechFoot_2.ogg",
  "ProjectDuel",
  duel,
);
output.audio.zakuFootstep = {
  ...output.audio.footstep,
  file: "sounds/duel-MechFoot_2.ogg",
};
for (const model of [output, ...Object.values(output.roster)]) {
  const file = `Assets/Features/Battle/Prefabs/BattleObject/Unit/Mech/${model.unit.id}/Unit_${model.unit.id}.prefab`;
  if (fs.existsSync(path.join(duel, file))) {
    const raw = fs.readFileSync(path.join(duel, file), "utf8");
    const status = scalars(
      raw
        .split("m_EditorClassIdentifier: Assembly-CSharp::UnitStatus")[1]
        .split("--- !u!")[0],
    );
    model.unit.mobility = Object.fromEntries(
      Object.entries(status).filter(([key]) =>
        /^(move|boost(StartForce|Speed|Rotate|Front|Side|Back))/.test(key),
      ),
    );
    Object.assign(model.unit.mobility, {
      worldScale: 26,
      shield: {},
      source: file,
    });
    copy(
      path.join(duel, file),
      `units/${model.unit.id}/source-mobility.prefab`,
      "ProjectDuel",
      duel,
    );
  }
}
// Duel has no Gelgoog prefab. Preserve its Greed ratios against the imported GM.
const gelgoog = output.roster.MS_14A.unit;
gelgoog.mobility = {
  ...output.unit.mobility,
  source: "ProjectGreed ratios / ProjectDuel RGM_79 baseline",
  moveSpeed:
    (output.unit.mobility.moveSpeed * gelgoog.sourceStats.walkSpeed) /
    output.unit.sourceStats.walkSpeed,
  boostSpeed:
    (output.unit.mobility.boostSpeed * gelgoog.sourceStats.boostSpeed) /
    output.unit.sourceStats.boostSpeed,
  boostStartForceSpeed:
    (output.unit.mobility.boostStartForceSpeed *
      gelgoog.sourceStats.boostSpeed) /
    output.unit.sourceStats.boostSpeed,
  moveRotateSpeed:
    (output.unit.mobility.moveRotateSpeed * gelgoog.sourceStats.turnSpeed) /
    output.unit.sourceStats.turnSpeed,
  boostRotateSpeed:
    (output.unit.mobility.boostRotateSpeed * gelgoog.sourceStats.turnSpeed) /
    output.unit.sourceStats.turnSpeed,
};
copy(path.join(source, "assets/music/Menu_01.mp3"), "music/Menu_01.mp3");
output.menuMusic = ["Menu_01.mp3", "Menu_02.mp3", "Menu_03.mp3"].map((name) => {
  copy(path.join(source, "assets/music", name), `music/${name}`);
  return `music/${name}`;
});
output.roster.MS_09.unit.mobility.moveSpeed =
  output.roster.MS_06F.unit.mobility.moveSpeed;
const roles = JSON.parse(
  fs.readFileSync(path.join(source, "shared/unit-roles.json")),
);
for (const model of [output, ...Object.values(output.roster)]) {
  model.unit.boostCapacity = (model.unit.duel?.boostFuelMax ?? 100) + (model.unit.id === "MS_09" ? 50 : 0);
  const boostOverrides={RGM_79:115,RGM_79_G:115,RX_77_2:115,MS_14A:135,RX_78_1:145};
  if(boostOverrides[model.unit.id])model.unit.boostCapacity=boostOverrides[model.unit.id];
  if(model.unit.id==="RX_78_1"){model.unit.stats.cost=600;model.unit.stats.hp=50000;}
  if (model.unit.shield) model.unit.shield.hp *= 2;
  model.unit.combatRole = roles.units[model.unit.id]?.role || "normal";
  for (const weapon of new Set([...model.weapons,...Object.values(model.kitMelee||{}), ...(model.skills || [])])) {
    if (weapon.disabled) continue;
    const ref = model.unit.weapons[weapon.id];
    const native = merge(definitions[ref.ref], ref.overrides || {});
    for (const key of [
      "damageComponents",
      "damagePerShot",
      "nativePayload",
      "nativeTiming",
    ])
      weapon[key] = structuredClone(native[key]);
    if (weapon.type === "melee" && weapon.slot !== "skill") {
      weapon.damageComponents = Object.fromEntries(
        Object.entries(weapon.damageComponents).map(([key, value]) => [
          key,
          value * 2,
        ]),
      );
      weapon.damagePerShot *= 2;
    }

    if (weapon.category === "machine_gun") {
      weapon.damageComponents = Object.fromEntries(
        Object.entries(weapon.damageComponents).map(([key, value]) => [
          key,
          value * 1.25,
        ]),
      );
      weapon.damagePerShot *= 1.25;
    }
    weapon.nativePayload.DpDamage =
      (native.nativePayload.DpDamage || 0) *
      (weapon.category === "machine_gun" ? 1.5 : 1.25);
    weapon.en = native.en || 0;
    weapon.energyMode =
      weapon.type === "beam"
        ? "heat"
        : weapon.type === "melee"
          ? "none"
          : /Vulcan/i.test(weapon.id)
            ? "free"
            : "magazine";
    if (/Vulcan/i.test(weapon.id)) {
      weapon.burst = { count: 16, interval: 0.1, cooldown: 4 };
      weapon.pellets = 1;
    }
    weapon.energyCost = weapon.energyMode === "heat" ? weapon.en : 0;
    weapon.reloadEnergy = weapon.energyMode === "magazine" ? weapon.en * 3 : 0;
    weapon.infiniteAmmo = weapon.energyMode !== "magazine";
    delete weapon.duel;
    if (weapon.infiniteAmmo && weapon.tuning) {
      weapon.tuning.magazine = 0;
      weapon.tuning.reload = 0;
    }
    if (weapon.energyMode === "heat")
      weapon.heat = {
        perShot: /BeamSpray|BeamRifle|_BR$/i.test(weapon.id) ? 30 : 25,
        recovery: 7.5,
        overheatRecovery: 10,
      };
    if (weapon.energyMode === "magazine") {
      weapon.tuning.magazine = /Bazooka/i.test(weapon.id)
        ? 5
        : /90mmMG/i.test(weapon.id)
          ? 30
          : /120mm|100mm/i.test(weapon.id)
            ? 25
            : weapon.category === "missile"
              ? 3
              : weapon.tuning.magazine;
    }
    if (weapon.id === "ZN_MS_09_ChestBeam") {
      weapon.heat.perShot = 80;
      weapon.burst.cooldown = 5;
      weapon.tuning.interval = 5;
      weapon.tuning.lifetime = 0.5;
      weapon.tuning.range = weapon.tuning.speed * 0.5;
    }
    if (/Bazooka|BeamRifle|_BR$/i.test(weapon.id)) weapon.tuning.interval = 1;
    if (/BeamSpray|BeamRifle|_BR$/i.test(weapon.id))
      weapon.tuning.interval = 0.75;
    if (weapon.id === "EF_180mmCannon") {
      weapon.tuning.interval = 1;
      weapon.damagePerShot = 7500;
      weapon.damageComponents = { shell: 7500 };
      weapon.projectile.texture = "../../projectiles/Cannon_1.png";
      weapon.projectile.scale = .9;
      weapon.projectile.tracer = true;
    }
    if (weapon.category === "missile") {
      weapon.tuning.speed = 720;
      weapon.lockSeconds = weapon.id === "EF_RX_77_2_MS" ? 2 : 1;
      weapon.projectile.homingTurnRate = 2.8;
    }
    if(weapon.id === "EF_RX_77_2_MS") {
      weapon.tuning.magazine=24;weapon.volley={count:12,interval:.1};
      weapon.damagePerShot *= .625;
      weapon.damageComponents=Object.fromEntries(Object.entries(weapon.damageComponents).map(([kind,value])=>[kind,value*.625]));
    }
    if (weapon.category === "machine_gun") weapon.tuning.interval = 0.13;
    if (weapon.id === "EF_RX_77_2_BR") {
      weapon.name="\u84c4\u529b\u5149\u675f\u6b65\u67aa";weapon.chargeSeconds=2;
      weapon.heat.perShot=50;weapon.heat.fullCharge=90;weapon.tuning.interval=1.25;
      weapon.chargeEffect="Beam_Charge_1_Pink";weapon.chargeFullEffect="Beam_Charge_4_Pink";weapon.tuning.windup=0;
    }
    if(weapon.id === "Common_DoubleCannon") {
      weapon.tuning.magazine=6;weapon.tuning.interval=1.5;weapon.tuning.windup=.15;
      weapon.volley={count:2,interval:0};weapon.projectile.scale=.9;weapon.projectile.tracer=true;
    }

    for (const combo of weapon.combos || []) {
      combo.beamDamage =
        weapon.damageComponents.meleeBeam || weapon.damageComponents.beam || 0;
      combo.cqbDamage = weapon.damageComponents.melee || 0;
      combo.dpDamage = weapon.nativePayload.DpDamage || 0;
    }
    const icon = /Vulcan/i.test(weapon.id)
      ? "Ciws_1"
      : weapon.type === "melee"
        ? "Cqb_1"
        : /Bazooka/i.test(weapon.id)
          ? "Bazooka_1"
          : weapon.category === "machine_gun"
            ? "MachineGun_1"
            : weapon.category === "missile"
              ? "Missile_1"
              : weapon.type === "beam"
                ? "BeamRifle_1"
                : "ShellCannon_1";
    weapon.icon = `ui/weapon-icons/${icon}.png`;
    copy(path.join(source, "assets", weapon.icon), weapon.icon);
  }
}
const battleMod =
  process.env.BATTLE_OPERATION_MOD ||
  "E:/RustedWarfare_Reunion/mods/GundamWars_BattleOperation2_V5";

copy(path.join(battleMod,"Resource/Image/Fx/Unit/Image/Protect_1.png"),"effects/textures/Protect_1.png","BattleOperation2",battleMod);
output.effects.Protect_1={"texture": "textures/Protect_1.png", "frames": 10, "startFrame": 0, "endFrame": 9, "fps": 7.5, "duration": 1.3333333333333333, "scaleFrom": 1, "scaleTo": 1, "alpha": 0.75, "offset": {"x": 0, "y": 0}, "rotation": -90, "drift": 0, "sounds": []};
copy(path.join(battleMod,"Resource/Image/Fx/Weapon/Beam/Charge/Image/Beam_Charge_1_Pink.png"),"effects/textures/Beam_Charge_1_Pink.png","BattleOperation2",battleMod);
copy(path.join(battleMod,"Resource/Sound/SE/Weapon/Fire/BeamCharge_1.ogg"),"sounds/BeamCharge_1.ogg","BattleOperation2",battleMod);
output.effects.Beam_Charge_1_Pink={texture:"textures/Beam_Charge_1_Pink.png",frames:12,startFrame:0,endFrame:11,fps:4,duration:3,scaleFrom:.5,scaleTo:.5,alpha:.65,offset:{x:0,y:0},rotation:0,drift:0,sounds:[]};
output.audio.chargeStart={file:"sounds/BeamCharge_1.ogg",volume:.45};
copy(path.join(battleMod,"Resource/Sound/SE/Action/Common/CriticalAttack_1.wav"),"sounds/CriticalAttack_1.wav","BattleOperation2",battleMod);
output.audio.chargeReady={file:"sounds/CriticalAttack_1.wav",volume:.45};
copy(path.join(battleMod,"Resource/Sound/SE/Unit/Locked.ogg"),"sounds/missile-Locked.ogg","BattleOperation2",battleMod);
output.audio.missileLockReady={file:"sounds/missile-Locked.ogg",volume:.5};
copy(path.join(battleMod,"Resource/Image/Fx/Weapon/Beam/Charge/Image/Beam_Charge_4_Pink.png"),"effects/textures/Beam_Charge_4_Pink.png","BattleOperation2",battleMod);
output.effects.Beam_Charge_4_Pink={texture:"textures/Beam_Charge_4_Pink.png",frames:12,startFrame:0,endFrame:11,fps:5,duration:2.4,scaleFrom:.45,scaleTo:.45,alpha:1,offset:{x:0,y:0},rotation:0,drift:0,sounds:[]};
for (const [id, frames, volume] of [
  ["Daze_1", 5, 0.5],
  ["Stagger_1", 6, 0.75],
]) {
  copy(
    path.join(battleMod, `Resource/Image/Fx/Unit/Image/${id}.png`),
    `effects/textures/${id}.png`,
    "BattleOperation2",
    battleMod,
  );
  copy(
    path.join(battleMod, `Resource/Sound/SE/Unit/${id}.ogg`),
    `sounds/${id}.ogg`,
    "BattleOperation2",
    battleMod,
  );
  output.effects[id] = {
    texture: `textures/${id}.png`,
    frames,
    startFrame: 0,
    endFrame: frames - 1,
    fps: 12,
    duration: frames / 12,
    scaleFrom: 0.75,
    scaleTo: 0.75,
    alpha: 0.5,
    rotation: 0,
    offset: { x: 0, y: 0 },
    drift: 0,
    sounds: [{ file: `sounds/${id}.ogg`, volume }],
    source: "BattleOperation2/Resource/Image/Fx/Unit/Common_Unit_1.gw",
  };
}
const trailFiles = [
  ["RocketTrailLine_1", "Shell/Image"],
  ...["Pink", "Yellow"].flatMap((color) => [
    [`Beam_TrailLine_1_${color}`, "Beam/Common/Image"],
    [`Beam_TrailLine_1_S_${color}`, "Beam/Common/Image"],
  ]),
];
for (const [name, folder] of trailFiles)
  copy(
    path.join(battleMod, `Resource/Image/Fx/Weapon/${folder}/${name}.png`),
    `effects/trails/${name}.png`,
    "BattleOperation2",
    battleMod,
  );
for (const model of [output, ...Object.values(output.roster)])
  for (const weapon of model.weapons) {
    if (!weapon.projectile) continue;
    if(weapon.type==="shell"&&/Cannon/i.test(weapon.id))weapon.projectile.groundTarget=true;
    const beam = weapon.type === "beam",
      smoke = ["bazooka", "missile"].includes(weapon.category);
    const color = weapon.projectile.texture.includes("Yellow")
      ? "Yellow"
      : "Pink";
    const small =
      weapon.category === "beam_gun" || weapon.category === "beam_shotgun";
    weapon.projectile.trail = {
      kind: beam ? "beam" : smoke ? "smoke" : "tracer",
      texture: beam
        ? `effects/trails/Beam_TrailLine_1_${small ? "S_" : ""}${color}.png`
        : smoke
          ? "effects/trails/RocketTrailLine_1.png"
          : weapon.projectile.texture.replace("../../", ""),
      color: beam
        ? color === "Yellow"
          ? "#ffe16b"
          : "#ff78c7"
        : smoke
          ? "#dddddd"
          : "#ffe4a0",
      lifetime: beam ? (small ? 5 / 60 : 10 / 60) : smoke ? 15 / 60 : 0.065,
      alpha: beam ? 0.35 : smoke ? 0.3 : 0.5,
      width: beam
        ? small
          ? 7
          : 11
        : smoke
          ? 17
          : /Vulcan/.test(weapon.id)
            ? 2
            : 3,
      glow: beam ? 16 : smoke ? 0 : 4,
    };
    if(["EF_180mmCannon","Common_DoubleCannon"].includes(weapon.id)){weapon.projectile.alpha=.85;weapon.projectile.trail.alpha=.35;weapon.projectile.trail.glow=2;}
    if(weapon.category==="cannon")Object.assign(weapon.projectile.trail,{kind:"shell",lifetime:.14,alpha:.55,width:5});
    if(smoke)Object.assign(weapon.projectile.trail,{lifetime:weapon.category==="bazooka"?.357:.34,alpha:weapon.category==="bazooka"?.45:.35,width:15.2});
    if(/Vulcan/.test(weapon.id)){weapon.projectile.lengthScale=.5;weapon.projectile.trail.lifetime*=.5;}
    if(weapon.category==="bazooka")weapon.projectile.scale*=1.15;
    if(weapon.category==="machine_gun"){weapon.projectile.alpha=1;Object.assign(weapon.projectile.trail,{color:"#ffe4a0",alpha:1,glow:4,opaque:true});}
  }
output.battleMap = JSON.parse(
  fs.readFileSync(path.join(root, "public/assets/maps/PVP_HK_01/map.json")),
);
fs.writeFileSync(
  path.join(root, "public/assets/rgm79.json"),
  JSON.stringify(output, null, 2),
);
fs.writeFileSync(
  path.join(root, "public/assets/import-manifest.json"),
  JSON.stringify(
    { sourceProject: "ProjectGreed", unit: unit.id, files },
    null,
    2,
  ),
);
console.log(
  `Imported ${files.length} files, ${Object.keys(animations).length} animations, ${weapons.length} weapons.`,
);

// Managed armaments remain authoritative across re-imports.
const { buildArmaments } = await import("./build-armaments.mjs");
buildArmaments();

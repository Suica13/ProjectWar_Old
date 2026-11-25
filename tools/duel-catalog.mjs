import fs from "node:fs";
import path from "node:path";

export function scalars(text) {
  return Object.fromEntries(
    [...text.matchAll(/^  (\w+): (-?[\d.]+)\s*$/gm)].map((m) => [
      m[1],
      Number(m[2]),
    ]),
  );
}
export function parseUnityRig(text) {
  const names = {},
    transforms = {};
  for (const m of text.matchAll(
    /--- !u!(\d+) &(-?\d+)\n([\s\S]*?)(?=\n--- !u!|$)/g,
  )) {
    if (m[1] === "1") names[m[2]] = m[3].match(/m_Name: (.*)/)?.[1]?.trim();
    if (m[1] === "4") {
      const b = m[3],
        v = b.match(/m_LocalPosition: \{x: ([^,]+), y: ([^,]+), z: ([^}]+)\}/);
      if (v)
        transforms[m[2]] = {
          go: b.match(/m_GameObject: \{fileID: (-?\d+)/)[1],
          parent: b.match(/m_Father: \{fileID: (-?\d+)/)[1],
          x: Number(v[1]) * 100,
          y: Number(v[2]) * 100,
          dir: 0,
          height: 0,
        };
    }
  }
  const rig = {};
  for (const v of Object.values(transforms)) {
    const name = names[v.go];
    if (!name || name === "Sprite" || name === "ModelFramework_Common")
      continue;
    let parent = names[transforms[v.parent]?.go];
    if (parent === "ModelFramework_Common") parent = null;
    rig[name] = {
      parent: parent || null,
      x: v.x,
      y: v.y,
      dir: v.dir,
      height: 0,
    };
  }
  return rig;
}
export function parseUnityClip(text, sourceRig) {
  const clip = {
    duration: Number(text.match(/m_StopTime: ([\d.]+)/)[1]),
    fps: Number(text.match(/m_SampleRate: ([\d.]+)/)[1]),
    space: "duel-local",
    curves: {},
    sourceRig,
    events: [],
  };
  for (const [section, end, fields] of [
    ["m_EulerCurves:", "m_PositionCurves:", [["dir", 4, -1]]],
    [
      "m_PositionCurves:",
      "m_ScaleCurves:",
      [
        ["x", 2, 100],
        ["y", 3, 100],
      ],
    ],
  ]) {
    for (const block of text
      .split(section)[1]
      .split(end)[0]
      .split("- curve:")
      .slice(1)) {
      const node = block
        .match(/path: (.*)/)?.[1]
        ?.trim()
        .split("/")
        .at(-1);
      if (!sourceRig[node]) continue;
      const keys = [
        ...block.matchAll(
          /time: ([\d.eE+-]+)\s+value: \{x: ([^,]+), y: ([^,]+), z: ([^}]+)\}\s+inSlope: \{x: ([^,]+), y: ([^,]+), z: ([^}]+)\}\s+outSlope: \{x: ([^,]+), y: ([^,]+), z: ([^}]+)\}/g,
        ),
      ];
      if (!keys.length) throw Error(`Cannot parse Unity curve: ${node}`);
      const target = (clip.curves[node] ||= {});
      for (const [field, index, factor] of fields)
        target[field] = keys.map((m) => [
          +m[1],
          Number(m[index]) * factor - sourceRig[node][field],
          Number.isFinite(Number(m[index + 3]))
            ? Number(m[index + 3]) * factor
            : null,
          Number.isFinite(Number(m[index + 6]))
            ? Number(m[index + 6]) * factor
            : null,
        ]);
    }
  }
  for (const m of (text.split("m_Events:")[1] || "").matchAll(
    /- time: ([\d.]+)\s+functionName: (\w+)/g,
  ))
    clip.events.push({ time: +m[1], name: m[2] });
  return clip;
}
export function importDuelCatalog({ duel, unit, animations, weapons, copy }) {
  const base = "Assets/Features/Battle/Prefabs/BattleObject/";
  const dir = base + "UnitModelFramework/ModelFramework_Common/Anim/";
  const framework = fs.readFileSync(
    path.join(
      duel,
      base +
        "UnitModelFramework/ModelFramework_Common/ModelFramework_Common.prefab",
    ),
    "utf8",
  );
  const sourceRig = parseUnityRig(framework);
  const pref = base + "Unit/Mech/RGM_79/Unit_RGM_79.prefab";
  const raw = fs.readFileSync(path.join(duel, pref), "utf8");
  copy(
    path.join(duel, pref),
    "units/RGM_79/source-duel.prefab",
    "ProjectDuel",
    duel,
  );
  const unitStatus = raw
    .split("m_EditorClassIdentifier: Assembly-CSharp::UnitStatus")[1]
    .split("--- !u!")[0];
  const status = scalars(unitStatus);
  const guidFiles = new Map();
  for (const name of fs
    .readdirSync(path.join(duel, dir))
    .filter((n) => n.endsWith(".anim.meta"))) {
    const guid = fs
      .readFileSync(path.join(duel, dir, name), "utf8")
      .match(/guid: (\w+)/)?.[1];
    guidFiles.set(guid, name.slice(0, -5));
  }
  const runtime = {};
  function load(key, candidates, fallback = key, extra = {}) {
    let file;
    for (const value of candidates) {
      const guid = raw.match(
        new RegExp("^  " + value + ": \\{fileID: [-0-9]+, guid: (\\w+)", "m"),
      )?.[1];
      const name = guidFiles.get(guid) || value + ".anim";
      if (fs.existsSync(path.join(duel, dir, name))) {
        file = name;
        break;
      }
    }
    if (file) {
      const src = path.join(duel, dir, file),
        dest = "animations/duel/" + file;
      copy(src, dest, "ProjectDuel", duel);
      runtime[key] = {
        ...parseUnityClip(fs.readFileSync(src, "utf8"), sourceRig),
        source: { project: "ProjectDuel", file: dir + file },
        ...extra,
      };
    } else {
      if (!animations[fallback]) throw Error(`No animation for ${key}`);
      runtime[key] = {
        ...animations[fallback],
        space: "legacy-model",
        source: {
          project: "ProjectGreed / original MOD",
          file: "animations/" + fallback + ".json",
        },
        ...extra,
      };
    }
  }
  const choices = {
    Common_Idle: ["idleAnimationClip", "Common_Idle_A"],
    Guard: ["defenseAnimationClip", "Common_Guard_A"],
    Common_Dead: ["deadAnimationClip", "Common_Dead_A"],
    Common_Daze: ["dazeAnimationClip", "Common_Daze_A"],
    Common_Stagger: ["staggerAnimationClip", "Common_Stagger_A"],
    EnterPilot: ["Common_Embark_A"],
    QuitPilot: ["Common_Disembark_A"],
    NoPilotIdle: ["Common_Vacant_A"],
    Common_Push_A: ["Common_Cqb_Push_A"],
    Common_Shoot_A2: ["Common_Shoot_A_Fire"],
    Common_Shoot_A: ["Common_Shoot_A_Fire"],
    Common_Shoot_A_FA: ["Common_Shoot_B_Fire"],
    Common_Melee_A: ["Common_Cqb_Saber_A_Slash"],
    Common_Melee_F: ["Common_Cqb_Saber_A_Thrust"],
    OnMoving: ["boostFrontAnimationClip", "Common_Boost_A_Front"],
    OnMovingReversing: ["boostBackAnimationClip", "Common_Boost_A_Back"],
    OnMovingWalk: ["walkFrontAnimationClip", "Common_Walk_A"],
  };
  for (const key of Object.keys(animations)) load(key, choices[key] || [], key);
  for (const [direction, candidates, fallback] of [
    ["Front", ["walkFrontAnimationClip", "Common_Walk_A"], "OnMovingWalk"],
    [
      "Back",
      ["Common_Walk_Back_A", "walkFrontAnimationClip", "Common_Walk_A"],
      "OnMovingWalk",
    ],
    ["Right", ["walkRightAnimationClip", "Common_Walk_LR_A"], "OnMovingWalk"],
    ["Left", ["Common_Walk_Left_A", "Common_Walk_LR_A"], "OnMovingWalk"],
  ])
    load("Walk" + direction, candidates, fallback, {
      reverse: direction === "Back" || direction === "Left",
      loop: true,
    });
  for (const direction of ["Front", "Back", "Left", "Right"])
    load(
      "Boost" + direction,
      ["boost" + direction + "AnimationClip", "Common_Boost_A_" + direction],
      direction === "Back" ? "OnMovingReversing" : "OnMoving",
      { loop: false },
    );
  load("Switch", ["Common_SwitchWeapon_A"], "Common_Idle");
  load("MeleeSecond", ["Common_Cqb_Saber_A_Uppercut"], "Common_Melee_A");
  load("Reload", ["Common_Reload_A"], "Common_Idle");
  load("ShootStart", ["Common_Shoot_A_Start"], "Common_Shoot_A2");
  load("ShootEnd", ["Common_Shoot_A_End"], "Common_Shoot_A2");
  const shieldFile =
    base +
    "Weapon/Shield/Shield_0079_EFSF_LaterStandardTypeShield_Red_B.prefab";
  const shield = scalars(fs.readFileSync(path.join(duel, shieldFile), "utf8"));
  copy(
    path.join(duel, shieldFile),
    "units/RGM_79/source-shield.prefab",
    "ProjectDuel",
    duel,
  );
  unit.duel = { ...status, worldScale: 26, source: pref, shield };
  unit.stats.hp = status.maxHealth;
  unit.stats.partStructuralStrength = status.structuralStrength;
  unit.shield.hp = shield.shieldHealth;
  for (const [kind, prefix] of [
    ["beam", "beam"],
    ["shell", "shell"],
    ["melee", "cqb"],
    ["dp", "dp"],
  ])
    unit.defenses[kind] = {
      percent: status[prefix + "DefPower"],
      flat: status[prefix + "DefPowerFixed"],
    };
  for (const [kind, prefix] of [
    ["beam", "Beam"],
    ["shell", "Shell"],
    ["melee", "CQB"],
    ["dp", "Dp"],
  ])
    unit.shield.defenses[kind] = {
      percent: shield["shield" + prefix + "DefPower"],
      flat: shield["shield" + prefix + "DefPowerFixed"],
    };
  unit.attackBonuses = {
    shooting: status.shootAtkPower - 100,
    melee: status.cqbAtkPower - 100,
  };
  const weaponFiles = [
    "CqbWeapon/Weapon_Common_BeamSaber_A2.prefab",
    "ShootWeapon/Weapon_0079_EFSF_BeamSprayGun.prefab",
    "ShootWeapon/Weapon_0079_EFSF_HeadVulcan.prefab",
  ];
  for (const [slot, file] of weaponFiles.entries()) {
    const sourceFile = base + "Weapon/" + file,
      rawWeapon = fs.readFileSync(path.join(duel, sourceFile), "utf8");
    copy(
      path.join(duel, sourceFile),
      "weapons/duel-" + path.basename(file),
      "ProjectDuel",
      duel,
    );
    const cfg = scalars(rawWeapon),
      w = weapons[slot];
    w.legacyBalance = {
      damageComponents: w.damageComponents,
      damagePerShot: w.damagePerShot,
      en: w.en,
    };
    w.duel = { ...cfg, source: sourceFile };
    w.en = 0;
    if (slot === 0) {
      w.combos = rawWeapon
        .split("  animation: Cqb_")
        .slice(1)
        .map((block) => {
          const c = scalars(block.split("--- !u!")[0]);
          const guid = block.match(
            /animationClip: \{fileID: [-0-9]+, guid: (\w+)/,
          )[1];
          const animName = guidFiles.get(guid),
            clip = parseUnityClip(
              fs.readFileSync(path.join(duel, dir, animName), "utf8"),
              sourceRig,
            );
          const frames = Math.ceil(clip.duration * clip.fps);
          return {
            ...c,
            hitStart: (c.hitboxStartFrame / frames) * c.animationDuration,
            hitEnd: ((c.hitboxEndFrame + 1) / frames) * c.animationDuration,
            clip: animName.includes("Uppercut")
              ? "MeleeSecond"
              : "Common_Melee_A",
          };
        });
      const c = w.combos[0];
      w.damageComponents = { beam: c.beamDamage, melee: c.cqbDamage };
      w.nativePayload.DpDamage = c.dpDamage;
      w.tuning = {
        magazine: 0,
        reload: 0,
        interval: c.animationDuration,
        windup: 0,
        range: 140,
        speed: 0,
        switchTime: cfg.switchInActionTime,
      };
    } else {
      w.damageComponents = { beam: cfg.beamDamage, shell: cfg.shellDamage };
      w.nativePayload.DpDamage = cfg.dpDamage;
      w.tuning = {
        magazine: slot === 1 ? cfg.totalAmmoCapacity : cfg.magazineCapacity,
        reload: slot === 1 ? 0 : cfg.reloadTime,
        interval: slot === 1 ? cfg.skipStartMinimumInterval : cfg.fireInterval,
        windup: cfg.startActionTime,
        speed: cfg.bulletSpeed * unit.duel.worldScale * 8,
        range: cfg.bulletSpeed * cfg.bulletLifetime * unit.duel.worldScale * 8,
        switchTime: cfg.switchInActionTime,
      };
      // Browser combat adjustment: retain native lifetime and relative speeds.
      w.tuning.projectileSpeedMultiplier = 8;
    }
    w.damagePerShot = Object.values(w.damageComponents).reduce(
      (a, b) => a + b,
      0,
    );
  }
  return runtime;
}

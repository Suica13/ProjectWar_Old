import fs from "node:fs";
import path from "node:path";
const merge = (a, b) => {
  const out = structuredClone(a);
  for (const [k, v] of Object.entries(b))
    out[k] =
      v && typeof v === "object" && !Array.isArray(v)
        ? merge(out[k] || {}, v)
        : v;
  return out;
};
export function importRoster({ source, output, copy }) {
  const definitions = JSON.parse(
    fs.readFileSync(path.join(source, "assets/weapons.json")),
  ).definitions;
  const effects = JSON.parse(
    fs.readFileSync(path.join(source, "assets/effects/effects.json")),
  );
  output.kitSlots = { beam_spray: 1, machine_gun: 3, bazooka: 4 };
  output.roster = {};
  copy(
    path.join(source, "assets/ui/warehouse-unit-topdown.webp"),
    "ui/warehouse-unit-topdown.webp",
  );
  function resolveWeapon(unit, id) {
    const ref = unit.weapons[id],
      w = merge(definitions[ref.ref], ref.overrides || {});
    for (const key of ref.remove || []) delete w[key];
    return { id, ...w };
  }
  function resources(unit, w) {
    const dir = path.join(source, "assets/units", unit.id);
    for (const file of [w.sound?.file, w.projectile?.texture].filter(Boolean))
      copy(path.resolve(dir, file), file.replace("../../", ""));
    for (const id of [
      w.hitEffect,
      ...(w.muzzleEffects || []),
      ...(w.swingEffects || []),
      ...(w.attack?.steps || []).flatMap((s) => s.swingEffects || []),
    ].filter(Boolean)) {
      const e = effects[id];
      if (!e) throw Error("Missing effect " + id);
      output.effects[id] = {
        ...e,
        duration: e.duration ?? (e.endFrame - e.startFrame + 1) / e.fps,
      };
      copy(
        path.join(source, "assets/effects", e.texture),
        "effects/" + e.texture,
      );
      for (const sound of e.sounds || [])
        copy(
          path.resolve(source, "assets/effects", sound.file),
          sound.file.replace("../", ""),
        );
    }
  }
  // Native skill weapons remain separate from the two main weapon controls.
  const gm = output.unit;
  output.skills = Object.keys(gm.weapons)
    .map((id) => resolveWeapon(gm, id))
    .filter((w) => w.slot === "skill");
  for (const w of output.skills) resources(gm, w);
  for (const id of ["MS_06F", "RGM_79_G", "MS_09", "RX_78_1", "MS_14A"]) {
    const dir = path.join(source, "assets/units", id);
    const unit = JSON.parse(fs.readFileSync(path.join(dir, "unit.json")));
    copy(path.join(dir, "unit.json"), `units/${id}/source-unit.json`);
    for (const file of Object.values(unit.materials.textures))
      copy(path.resolve(dir, file), `units/${id}/${file}`);
    const animations = {};
    for (const [name, file] of Object.entries(unit.animations)) {
      animations[name] = JSON.parse(fs.readFileSync(path.resolve(dir, file)));
      copy(path.resolve(dir, file), `animations/${id}/${name}.json`);
    }
    const all = Object.keys(unit.weapons).map((name) =>
      resolveWeapon(unit, name),
    );
    for (const w of all) resources(unit, w);
    const melee = all.find((w) => w.type === "melee" && w.slot !== "skill");
    const primary = unit.weaponKits.map((k) =>
      all.find((w) => k.weapons.includes(w.id) && w.slot === "primary"),
    );
    const secondary = all.find(
      (w) => w.slot !== "primary" && w.slot !== "skill" && w.type !== "melee",
    );
    const empty = {
      id: "none",
      name: "无固定副武器",
      disabled: true,
      en: 0,
      type: "shell",
      damageComponents: { shell: 0 },
      tuning: {
        magazine: 0,
        reload: 0,
        interval: 1,
        windup: 0,
        speed: 1,
        range: 1,
      },
    };
    const weapons = [
      melee,
      primary[0],
      secondary || empty,
      ...primary.slice(1),
    ];
    for (const w of weapons) {
      if (w.disabled) continue;
      w.en = 0;
      if (w.type === "melee") {
        w.combos = [
          {
            ...output.weapons[0].combos[0],
            clip: w.clip,
            beamDamage:
              w.damageComponents.beam || w.damageComponents.meleeBeam || 0,
            cqbDamage: w.damageComponents.melee || 0,
            dpDamage: w.nativePayload?.DpDamage || 0,
          },
        ];
        w.tuning = { ...output.weapons[0].tuning };
        if (id === "RX_78_1") {
          const stages = [];
          for (const step of w.attack.steps) {
            if (step.animation)
              stages.push({ clip: step.animation, swingEffects: [] });
            if (step.swingEffects)
              stages.at(-1).swingEffects.push(...step.swingEffects);
          }
          w.combos = stages.map((stage) => ({
            ...w.combos[0],
            ...stage,
            sourceWindup: stage.clip === "Common_Melee_A_Fast" ? 0.51 : 0.25,
            hitStart: 0.2,
            hitEnd: 0.4,
            animationDuration:
              0.2 +
              (animations[stage.clip].duration -
                (stage.clip === "Common_Melee_A_Fast" ? 0.51 : 0.25)) /
                1.25,
          }));
        }
        w.recovery = 1;
      } else {
        const rapid = w.category === "machine_gun",
          count = w.nativeTiming?.firingEvents || 1;
        w.tuning = {
          magazine: rapid ? 30 : w.category === "missile" ? 12 : 8,
          reload: rapid ? 2.5 : 3.5,
          interval: rapid ? 0.1 : w.nativeTiming?.cooldown || 1,
          windup: rapid ? 0 : w.nativeTiming?.firstShot || 0,
          speed: (w.projectile?.speed || 55) * 24,
          range: 1500,
          switchTime: 0.5,
        };
        if (w.category === "missile") w.volley = { count, interval: 0.12 };
        if (w === secondary) {
          w.burst = {
            count: 1,
            interval: 0.1,
            cooldown: w.nativeTiming?.cooldown || 5,
          };
          w.pellets = Math.max(
            1,
            ...(w.attack?.steps || []).map((s) => s.shots || 1),
          );
        }
      }
    }
    unit.balanceSource = "ProjectGreed";
    unit.rig = {
      version: 1,
      space: "legacy-model",
      animationSpace: "legacy-model",
    };
    const kitSlots = Object.fromEntries(
      unit.weaponKits.map((k, i) => [k.id, i === 0 ? 1 : i + 2]),
    );
    output.roster[id] = {
      unit,
      animations,
      weapons,
      kitSlots,
      skills: all.filter((w) => w.slot === "skill"),
    };
  }
}

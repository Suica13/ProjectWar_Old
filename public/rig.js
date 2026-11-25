// Version 2: local transforms and explicit parents, using ProjectDuel node names.
// x is lateral, y is forward; angles are clockwise degrees in this renderer.
export const BONE_NAMES = {
  Pelvis: "Crotch",
  Body: "Body",
  Head: "Head",
  Eye: "Eye",
  LeftArm: "ArmL",
  RightArm: "ArmR",
  LeftShoulder: "ShoulderL",
  RightShoulder: "ShoulderR",
  LeftLeg: "LegL",
  RightLeg: "LegR",
  LeftFoot: "FootL",
  RightFoot: "FootR",
  LeftWeapon: "ShieldPose",
  RightWeapon: "SaberPose",
};
const parents = {
  Crotch: null,
  Body: null,
  Head: "Body",
  Eye: "Head",
  ArmL: "Body",
  ArmR: "Body",
  ShoulderL: "ArmL",
  ShoulderR: "ArmR",
  LegL: "Crotch",
  LegR: "Crotch",
  FootL: "LegL",
  FootR: "LegR",
  ArmL_WeaponRoot: "ArmL",
  ArmR_WeaponRoot: "ArmR",
  Head_WeaponRoot: "Head",
  ShieldPose: "ArmL_WeaponRoot",
  SaberPose: "ArmR_WeaponRoot",
};
const radians = Math.PI / 180;
// Coordinate rotation for lateral/forward ordering.
function rotate(x, y, dir) {
  const c = Math.cos(dir * radians),
    s = Math.sin(dir * radians);
  return { x: c * x + s * y, y: c * y - s * x };
}
function compose(parent, local) {
  const p = rotate(local.x, local.y, parent.dir);
  return {
    x: parent.x + p.x,
    y: parent.y + p.y,
    dir: parent.dir + local.dir,
    height: parent.height + local.height,
  };
}
const identity = () => ({ x: 0, y: 0, dir: 0, height: 0 });
function relative(world, parent) {
  const p = rotate(world.x - parent.x, world.y - parent.y, -parent.dir);
  return {
    ...p,
    dir: world.dir - parent.dir,
    height: world.height - parent.height,
  };
}
export function migrateRig(unit) {
  unit.sourceSkeleton = structuredClone(unit.skeleton);
  const skeleton = {},
    worlds = {};
  for (const [name, parent] of Object.entries(parents)) {
    const legacy = Object.keys(BONE_NAMES).find((k) => BONE_NAMES[k] === name);
    const old = unit.sourceSkeleton[legacy];
    const p = worlds[parent] || identity();
    const world = old
      ? {
          x: old.x,
          y: old.y,
          dir: (old.endDirOffset || 0) + (old.drawDirOffset || 0),
          height: 0,
        }
      : { ...p };
    const local = relative(world, p);
    skeleton[name] = { parent, ...local };
    worlds[name] = world;
  }
  unit.skeleton = skeleton;
  unit.rig = {
    version: 2,
    space: "parent-local",
    naming: "ProjectDuel",
    animationSpace: "legacy-model",
    aliases: BONE_NAMES,
  };
  for (const layer of unit.layers) {
    layer.sourceBone = layer.bone;
    layer.bone = BONE_NAMES[layer.bone];
    if (layer.sourceBone === "RightArm" && !["ArmR"].includes(layer.name))
      layer.bone = "ArmR_WeaponRoot";
    if (layer.name === "Shield") layer.bone = "ArmL_WeaponRoot";
  }
}
// Convert the original model-space MOD keys to local transforms at the exact
// sample time. This avoids baking/resampling and double-applying parent motion.
export function localizePose(unit, original) {
  const pose = { $space: "local" },
    worlds = {};
  for (const [name, bind] of Object.entries(unit.skeleton)) {
    const source = Object.keys(BONE_NAMES).find((k) => BONE_NAMES[k] === name);
    const old = unit.sourceSkeleton[source],
      key = original[source];
    const parent = worlds[bind.parent] || identity();
    let local = { ...bind };
    if (old && key) {
      const target = {
        x: old.x + (key.x || 0),
        y: old.y + (key.y || 0),
        dir:
          (old.endDirOffset || 0) + (old.drawDirOffset || 0) + (key.dir || 0),
        height: key.height || 0,
      };
      local = relative(target, parent);
    }
    worlds[name] = compose(parent, local);
    pose[name] = {
      x: local.x - bind.x,
      y: local.y - bind.y,
      dir: local.dir - bind.dir,
      height: local.height - bind.height,
    };
  }
  return pose;
}
export function resolveRig(unit, pose) {
  const worlds = {},
    visiting = new Set();
  function visit(name) {
    if (worlds[name]) return worlds[name];
    const bind = unit.skeleton[name];
    if (!bind) throw Error(`Unknown rig node: ${name}`);
    if (visiting.has(name)) throw Error(`Rig cycle: ${name}`);
    visiting.add(name);
    const p = pose[name] || {},
      local = {
        x: bind.x + (p.x || 0),
        y: bind.y + (p.y || 0),
        dir: bind.dir + (p.dir || 0),
        height: bind.height + (p.height || 0),
      };
    worlds[name] = compose(
      bind.parent ? visit(bind.parent) : identity(),
      local,
    );
    visiting.delete(name);
    return worlds[name];
  }
  for (const name of Object.keys(unit.skeleton)) visit(name);
  return worlds;
}

const bindCache = new WeakMap();
function bindWorlds(skeleton) {
  if (!bindCache.has(skeleton))
    bindCache.set(skeleton, resolveRig({ skeleton }, {}));
  return bindCache.get(skeleton);
}
// Preserve sampled source-space trajectories while solving new parent-local
// keys. Bind-pose differences are offsets, never baked into animation curves.
export function retargetPose(unit, clip, keys) {
  if (clip.space !== "duel-local") return localizePose(unit, keys);
  const source = resolveRig({ skeleton: clip.sourceRig }, keys);
  const rest = bindWorlds(clip.sourceRig),
    targetRest = bindWorlds(unit.skeleton);
  const result = { $space: "local" },
    worlds = {};
  for (const [name, bind] of Object.entries(unit.skeleton)) {
    const parent = worlds[bind.parent] || identity();
    let local = { ...bind };
    if (
      source[name] &&
      keys[name] &&
      clip.sourceRig[name].parent === bind.parent
    ) {
      // Matching hierarchies transfer LOCAL deltas. World offsets would rotate
      // the different bind lengths around the old pivot, detaching the grip.
      for (const field of ["x", "y", "dir", "height"])
        local[field] += keys[name][field] || 0;
    } else if (source[name] && keys[name]) {
      const s = source[name],
        r = rest[name],
        t = targetRest[name];
      local = relative(
        {
          x: t.x + s.x - r.x,
          y: t.y + s.y - r.y,
          dir: t.dir + s.dir - r.dir,
          height: t.height + s.height - r.height,
        },
        parent,
      );
    }
    worlds[name] = compose(parent, local);
    result[name] = {
      x: local.x - bind.x,
      y: local.y - bind.y,
      dir: local.dir - bind.dir,
      height: local.height - bind.height,
    };
  }
  return result;
}

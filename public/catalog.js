const cache = new WeakMap();
export const UNIT_IDS = [
  "RGM_79",
  "MS_06F",
  "RGM_79_G",
  "MS_09",
  "RX_78_1",
  "MS_14A",
];
export function unitData(root, actor) {
  const id = typeof actor === "string" ? actor : actor?.unitId;
  if (!id || id === root.unit.id || !root.roster?.[id]) return root;
  if (!cache.has(root)) cache.set(root, new Map());
  const map = cache.get(root);
  if (!map.has(id)) map.set(id, { ...root, ...root.roster[id] });
  return map.get(id);
}
export function kitSlot(data, kit) {
  return data.kitSlots?.[kit] ?? 1;
}
export function normalizeLoadout(root, value = {}) {
  const id = UNIT_IDS.includes(value.unit) ? value.unit : "RGM_79";
  const data = unitData(root, id);
  const kit = Object.hasOwn(data.kitSlots, value.kit)
    ? value.kit
    : data.unit.weaponKits[0].id;
  return { unit: id, kit, main: 1, secondary: !data.weapons[2].disabled };
}

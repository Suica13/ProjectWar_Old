const defaults = {
  master: 1,
  music: 0.25,
  sfx: 1,
  footsteps: 1,
  propulsion: 1,
  graphicsQuality:"auto",
  worldRenderer:"webgl",
  trimSprites:false,
  shadows: true,
  limitWorldPixels:false,
  debug:false,
  performanceStats:false,
  particles: true,
  rotationLock: false,
  entryStyle:"slide",
};
export const settings = { ...defaults };
try {
  const saved = JSON.parse(localStorage.getItem("projectwar.settings"));
  for (const key of Object.keys(defaults)) {
    if(key==="graphicsQuality")settings[key]=["auto","high","balanced","performance"].includes(saved?.[key])?saved[key]:"auto";
    else if(key==="worldRenderer")settings[key]=saved?.[key]==="canvas"?"canvas":"webgl";
    else if(key==="entryStyle")settings[key]="slide";
    else if (key === "trimSprites" || key === "limitWorldPixels" || key === "debug" || key === "performanceStats" || key === "shadows" || key === "particles" || key === "rotationLock") settings[key] = typeof saved?.[key] === "boolean" ? saved[key] : defaults[key];
    else if (Number.isFinite(saved?.[key]))
      settings[key] = Math.max(0, Math.min(1, saved[key]));
  }
} catch {}
export function volume(category) {
  return settings.master * (settings[category] ?? settings.sfx);
}
export function saveSettings() {
  if(typeof window!=="undefined")window.dispatchEvent(new Event("projectwar-settings-changed"));
  try {
    localStorage.setItem("projectwar.settings", JSON.stringify(settings));
  } catch {}
}

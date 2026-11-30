// Standalone HTML supplies embedded assets; development uses HTTP paths.
export function assetUrl(file) {
  const parts=[];for(const part of file.replace(/^\/assets\//, "").replaceAll("\\","/").split("/")){if(part==="..")parts.pop();else if(part&&part!==".")parts.push(part);}const key=parts.join("/");
  return globalThis.ProjectWarPack?.assets[key] || "/assets/" + key;
}
export async function loadUnitData() {
  if (globalThis.ProjectWarPack) return globalThis.ProjectWarPack.data;
  const response = await fetch("/assets/rgm79.json");
  if (!response.ok) throw Error("Unit data failed to load");
  return response.json();
}
export async function serverAddress() {
  return (await clientConfig()).defaultServerAddress;
}
export async function clientConfig() {
  return (
    globalThis.ProjectWarPack?.config || (await fetch("/config.json")).json()
  );
}
export function serverEndpoint(address) {
  const value = address.trim();
  if (!value) throw Error("请输入服务器 IP 和端口");
  const url = new URL(/^[a-z]+:\/\//i.test(value) ? value : `ws://${value}`);
  if (url.protocol === "http:") url.protocol = "ws:";
  if (url.protocol === "https:") url.protocol = "wss:";
  if (!["ws:", "wss:"].includes(url.protocol) || url.username || url.password)
    throw Error("服务器地址无效");
  if (!url.port) url.port = "13450";
  if (url.pathname === "/") url.pathname = "/ws";
  return url.href;
}

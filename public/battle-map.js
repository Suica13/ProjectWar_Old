import {circleInView} from './graphics-quality.js';
import {prepareHeadquarters} from './headquarters.js';
import {createSpaceTerrain} from './space-map.js';
import {createWaterTerrain} from './water-map.js';
import {mapBases} from './deployment-points.js';
import {createChunkedMap,drawChunkedMap} from './map-chunks.js';
import {readMapCandidates} from './spatial-grid.js';
﻿import { assetUrl } from "./assets.js";
export function circleHitsMap(map, x, y, radius = 32, accepts = null) {
  return !!readMapCandidates(map,x-radius,y-radius,x+radius,y+radius).some((o) => {
    if (o.hp === 0 || o.nonBlocking || (accepts && !accepts(o))) return false;
    const c = Math.cos(o.angle),
      s = Math.sin(o.angle),
      dx = x - o.x,
      dy = y - o.y,
      lx = dx * c + dy * s,
      ly = -dx * s + dy * c;
    const nx = Math.max(-o.width / 2, Math.min(o.width / 2, lx)),
      ny = Math.max(-o.height / 2, Math.min(o.height / 2, ly));
    return Math.hypot(lx - nx, ly - ny) < radius;
  });
}
const hqExitStates=new WeakMap();
function insideHQ(o,x,y,padding=0){const c=Math.cos(o.angle||0),s=Math.sin(o.angle||0),dx=x-o.x,dy=y-o.y;return Math.abs(dx*c+dy*s)<=o.width/2+padding&&Math.abs(-dx*s+dy*c)<=o.height/2+padding;}
function hqExitState(map,actor,radius){
 let state=hqExitStates.get(actor);
 if(!state||state.map!==map||state.deployedAt!==actor.deployedAt){state={map,deployedAt:actor.deployedAt,allowed:new Set(map.obstacles.filter(o=>o.headquarters&&insideHQ(o,actor.x,actor.y)))};hqExitStates.set(actor,state);}
 for(const o of state.allowed)if(!insideHQ(o,actor.x,actor.y,radius))state.allowed.delete(o);
 return state.allowed;
}
const clearPositions=new WeakMap();
export function resolveMapCollision(map, actor, radius = 32, tick) {
  if(map?.environment!=='space'&&actor.flying&&(actor.elevation||0)>48)return;
  if (!map) return;
  // The movement and separation passes can visit the very same position
  // during one tick. Recheck pushed actors, clamped positions and penetrations.
  const startX=actor.x,startY=actor.y;
  let clear=tick==null?null:clearPositions.get(actor);
  if(clear&&clear.tick===tick&&clear.map===map&&clear.x===startX&&clear.y===startY&&clear.radius===radius&&clear.deployedAt===actor.deployedAt)return;
  let corrected=false;
  const exits=hqExitState(map,actor,radius);
  for (let pass = 0; pass < 3; pass++){
    const beforeX=actor.x,beforeY=actor.y;
    for (const o of readMapCandidates(map,actor.x-radius,actor.y-radius,actor.x+radius,actor.y+radius)) {
      if (o.hp === 0 || o.nonBlocking || exits.has(o)) continue;
      const c = Math.cos(o.angle),
        s = Math.sin(o.angle),
        dx = actor.x - o.x,
        dy = actor.y - o.y;
      let x = dx * c + dy * s,
        y = -dx * s + dy * c;
      const hx = o.width / 2,
        hy = o.height / 2,
        nx = Math.max(-hx, Math.min(hx, x)),
        ny = Math.max(-hy, Math.min(hy, y));
      const d = Math.hypot(x - nx, y - ny);
      if (d >= radius) continue;
      corrected=true;
      if (d > 0) {
        x = nx + ((x - nx) * radius) / d;
        y = ny + ((y - ny) * radius) / d;
      } else if (hx - Math.abs(x) < hy - Math.abs(y))
        x = (x >= 0 ? 1 : -1) * (hx + radius);
      else y = (y >= 0 ? 1 : -1) * (hy + radius);
      actor.x = o.x + x * c - y * s;
      actor.y = o.y + x * s + y * c;
    }
    if(actor.x===beforeX&&actor.y===beforeY)break;
  }
  actor.x = Math.max(radius, Math.min(map.width - radius, actor.x));
  actor.y = Math.max(radius, Math.min(map.height - radius, actor.y));
  if(tick!=null){
    if(!corrected&&startX===actor.x&&startY===actor.y){
      if(!clear){clear={};clearPositions.set(actor,clear);}
      clear.tick=tick;clear.map=map;clear.x=startX;clear.y=startY;clear.radius=radius;clear.deployedAt=actor.deployedAt;
    }else if(clear)clear.tick=null;
  }
}
export function mapRayHit(map, x, y, endX, endY) {
  return mapRayContact(map, x, y, endX, endY).t;
}
export function mapMovementRayHit(map,x,y,endX,endY,radius=0){return mapRayContact(map,x,y,endX,endY,true,radius).t;}
export function mapRayContact(map, x, y, endX, endY, movement = false, radius = 0, accepts = null) {
  let nearest = Infinity;
  let obstacle = null;
  for (const o of readMapCandidates(map,Math.min(x,endX)-radius,Math.min(y,endY)-radius,Math.max(x,endX)+radius,Math.max(y,endY)+radius,false)) {
    if (o.hp === 0 || (movement&&o.nonBlocking) || (accepts&&!accepts(o)) || (o.movementOnly && !movement)) continue;
    if(movement&&o.headquarters&&insideHQ(o,x,y,radius)&&
      (insideHQ(o,x,y)||Math.hypot(endX-o.x,endY-o.y)>Math.hypot(x-o.x,y-o.y)))continue;
    const c = Math.cos(o.angle),
      s = Math.sin(o.angle),
      dx = x - o.x,
      dy = y - o.y,
      px = dx * c + dy * s,
      py = -dx * s + dy * c,
      vx = (endX - x) * c + (endY - y) * s,
      vy = -(endX - x) * s + (endY - y) * c;
    let low = 0,
      high = 1;
    for (const [p, v, h] of [
      [px, vx, o.width / 2 + radius],
      [py, vy, o.height / 2 + radius],
    ]) {
      if (Math.abs(v) < 1e-9) {
        if (Math.abs(p) > h) {
          high = -1;
          break;
        }
      } else {
        let a = (-h - p) / v,
          b = (h - p) / v;
        if (a > b) [a, b] = [b, a];
        low = Math.max(low, a);
        high = Math.min(high, b);
      }
    }
    if (low <= high && low >= 0 && low <= 1 && low < nearest) {
      nearest = low;
      obstacle = o;
    }
  }
  return { t: nearest, obstacle };
}
export function nearestBuildingPoint(o, x, y) {
  const c = Math.cos(o.angle),
    s = Math.sin(o.angle),
    dx = x - o.x,
    dy = y - o.y;
  const lx = Math.max(-o.width / 2, Math.min(o.width / 2, dx * c + dy * s));
  const ly = Math.max(-o.height / 2, Math.min(o.height / 2, -dx * s + dy * c));
  return { x: o.x + lx * c - ly * s, y: o.y + lx * s + ly * c };
}
export function teamSpawn(map, team, index = 0, occupied = []) {
  const origin = map.spawns[team];
  for (let radius = 180; radius <= 600; radius += 70)
    for (let i = 0; i < 16; i++) {
      const angle = ((index + i) * Math.PI) / 8,
        x = origin.x + Math.cos(angle) * radius,
        y = origin.y + Math.sin(angle) * radius;
      if (
        x > 40 &&
        x < map.width - 40 &&
        y > 40 &&
        y < map.height - 40 &&
        !circleHitsMap(map, x, y, 40) &&
        !occupied.some((a) => a.hp > 0 && Math.hypot(a.x - x, a.y - y) < 150)
      )
        return { x, y, angle: origin.angle };
    }
  throw Error("No clear team spawn " + team);
}
export async function loadBattleMap(map) {
  prepareHeadquarters(map);
  if(map.environment==='space'&&!map.proceduralTheme)return createSpaceTerrain(map);
  if(map.id==='WATER_TEST')return createWaterTerrain(map);

  const files = new Set([
      ...map.tilesets.map((t) => t.file),
      ...(map.terrainChunks||[]).map(t=>t.file),
      ...map.sprites.flatMap((s) => [s.file,s.destroyedFile].filter(Boolean)),
    ]),
    images = {};
  await Promise.all(
    [...files].map(async (file) => {
      const image = new Image();
      image.terrainTexture=!!map.terrainChunks?.some(t=>t.file===file);
      image.src = assetUrl(file);
      await image.decode();
      images[file] = image;
    }),
  );
  return createChunkedMap(map,images);
}

function paintBuildings(ctx, map, images, destroyed) {
  for (const sprite of map.sprites) {
    if (destroyed.includes(sprite.buildingId)) continue;
    ctx.save();
    ctx.translate(sprite.x, sprite.y);
    ctx.rotate(sprite.angle);
    ctx.drawImage(
      images[sprite.file],
      -sprite.width * sprite.pivotX,
      -sprite.height * sprite.pivotY,
      sprite.width,
      sprite.height,
    );
    ctx.restore();
  }
}
// Refresh only changed parcels of a cached map (radar or zoomed-out terrain).
export function scaledMap(source, cache, ratio) {
  if (cache && cache.mapKey === source.destroyedKey) return cache;
  const partial = !source.chunked && cache && cache.mapKey === source.previousMapKey;
  if (!cache) {
    cache = document.createElement("canvas");
    cache.width = Math.ceil(Math.min(source.width,(source.worldWidth||source.width)*ratio));
    cache.height = Math.ceil(Math.min(source.height,(source.worldHeight||source.height)*ratio));
  }
  const paint = cache.getContext("2d",{willReadFrequently:true});
  if (partial) {
    const sx = cache.width/source.width, sy = cache.height/source.height;
    for (const {x,y,w,h} of source.dirtyRegions)
      paint.drawImage(source,x,y,w,h,x*sx,y*sy,w*sx,h*sy);
  } else paint.drawImage(source,0,0,cache.width,cache.height);
  cache.mapKey = source.destroyedKey;
  return cache;
}
export function drawBattleMap(ctx, map, canvas, buildings = [], bounds) {
  if(canvas.chunked){drawChunkedMap(ctx,map,canvas,buildings,bounds);drawMapMarkers(ctx,map,bounds);return;}
  const destroyed = buildings.filter((b) => b.hp === 0).map((b) => b.id),
    key = destroyed.join(",");
  if(map.environment==='space'&&canvas.destroyedKey!==key){
    const updated=createSpaceTerrain(map,new Set(destroyed)),paint=canvas.getContext('2d');
    paint.save();paint.setTransform(1,0,0,1,0,0);paint.clearRect(0,0,canvas.width,canvas.height);paint.drawImage(updated,0,0);paint.restore();
    canvas.destroyedKey=key;canvas.renderVersion=(canvas.renderVersion||0)+1;
  }
  if (canvas.terrain && canvas.destroyedKey !== key) {
    const paint = canvas.getContext("2d");
    const old = canvas.destroyedIds || new Set(), next = new Set(destroyed);
    const regions = [];
    for (const item of [...map.sprites,...map.obstacles]) {
      const id = item.buildingId || item.id;
      if (!id || old.has(id) === next.has(id)) continue;
      // The radius encloses a rotated sprite around its authored pivot and its rubble.
      const radius = Math.ceil(Math.hypot(item.width*Math.max(item.pivotX??.5,1-(item.pivotX??.5)),
        item.height*Math.max(item.pivotY??.5,1-(item.pivotY??.5))))+32;
      const x=Math.max(0,Math.floor(item.x-radius)), y=Math.max(0,Math.floor(item.y-radius));
      const w=Math.min(map.width,Math.ceil(item.x+radius))-x, h=Math.min(map.height,Math.ceil(item.y+radius))-y;
      if (w>0 && h>0) regions.push({x,y,w,h});
    }
    canvas.previousMapKey = canvas.destroyedKey;
    canvas.dirtyRegions = regions;
    canvas.destroyedIds = next;
    paint.save();
    paint.beginPath();
    for (const {x,y,w,h} of regions) paint.rect(x,y,w,h);
    paint.clip();
    for (const {x,y,w,h} of regions) paint.drawImage(canvas.terrain,x,y,w,h,x,y,w,h);
    paintBuildings(paint, map, canvas.spriteImages, destroyed);
    canvas.destroyedKey = key;
    for (const o of map.obstacles.filter((o) => destroyed.includes(o.id))) {
      paint.save();
      paint.translate(o.x, o.y);
      paint.rotate(o.angle);
      paint.fillStyle = "#181b1cc0";
      paint.fillRect(-o.width / 2, -o.height / 2, o.width, o.height);
      paint.fillStyle = "#626464";
      for (let i = 0; i < 12; i++)
        paint.fillRect(
          Math.sin(i * 13) * o.width * 0.42,
          Math.cos(i * 7) * o.height * 0.42,
          12 + (i % 4) * 5,
          8 + (i % 3) * 4,
        );
      paint.restore();
    }
    paint.restore();
  }
  if (bounds) {
    const x = Math.max(0, Math.floor(bounds.x)), y = Math.max(0, Math.floor(bounds.y));
    const w = Math.min(map.width, Math.ceil(bounds.x + bounds.width)) - x;
    const h = Math.min(map.height, Math.ceil(bounds.y + bounds.height)) - y;
    if (w > 0 && h > 0) {
      let source = canvas;
      if (ctx.getTransform().a <= .55) {
        canvas.overview = scaledMap(canvas,canvas.overview,.5);
        source = canvas.overview;
      }
      const sx = source.width/map.width, sy = source.height/map.height;
      ctx.drawImage(source,x*sx,y*sy,w*sx,h*sy,x,y,w,h);
    }
  } else ctx.drawImage(canvas, 0, 0);
  drawMapMarkers(ctx,map,bounds);
}
function drawMapMarkers(ctx,map,bounds){
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#bd585b";
  if(!bounds||bounds.x<4||bounds.y<4||bounds.x+bounds.width>map.width-4||bounds.y+bounds.height>map.height-4)ctx.strokeRect(2, 2, map.width - 4, map.height - 4);
  mapBases(map).forEach((spawn) => {
    if(!circleInView(spawn.x,spawn.y,150,bounds))return;
    const team=spawn.owner;
    ctx.strokeStyle = team ? "#eb686e" : "#62c8ff";
    ctx.fillStyle = team ? "#eb686e" : "#62c8ff";
    ctx.beginPath();
    ctx.arc(spawn.x, spawn.y, 110, 0, Math.PI * 2);
    ctx.stroke();
    ctx.font = "bold 18px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(String(spawn.number), spawn.x, spawn.y - 125);
  });
}

// Upload terrain before entering battle, spread across frames to keep the map picker responsive.
export async function warmBattleMap(renderer,map,cache){
 if(!renderer||renderer.lost||!cache.baked)return;
 // Terrain uses a separate density-dependent GPU cache. Uploading those files
 // to the sprite atlas wastes memory and evicts units before the first frame.
 const files=[...new Set(map.sprites.flatMap(s=>[s.file,s.destroyedFile].filter(Boolean)))];
 for(let i=0;i<files.length;i++){if(renderer.lost)return;const image=cache.spriteImages[files[i]];renderer.texture(image,0,0,image.width,image.height);if(i%3===2)await new Promise(resolve=>requestAnimationFrame(resolve));}
}

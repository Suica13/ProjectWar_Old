import {isSubmerged} from './water-map.js';
function tileTerrain(map,a,key){const x=Math.floor(a.x/map.tileWidth),y=Math.floor(a.y/map.tileHeight);return x>=0&&y>=0&&x<map.columns&&y<map.rows&&map[key]?.[y*map.columns+x]==='1';}
export function mobilityEnvironment(map,a){return map?.environment==='space'?'space':isSubmerged(map,a)?'water':a.flying?'air':tileTerrain(map||{},a,'mountainTileMask')?'mountain':tileTerrain(map||{},a,'forestTileMask')?'forest':map?.mountainRegions?.some(r=>Math.hypot(a.x-r.x,a.y-r.y)<=r.radius)?'mountain':'ground';}
export function adaptabilitySpeed(unit,map,a){const key=mobilityEnvironment(map,a),value=unit.stats?.adaptability?.[key]??unit.sourceStats?.adaptability?.[key]??100;return Math.max(0,Number.isFinite(value)?value:100)/100;}

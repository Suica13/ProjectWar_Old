import {isSubmerged} from './water-map.js';
export function mobilityEnvironment(map,a){return map?.environment==='space'?'space':isSubmerged(map,a)?'water':a.flying?'air':map?.mountainRegions?.some(r=>Math.hypot(a.x-r.x,a.y-r.y)<=r.radius)?'mountain':'ground';}
export function adaptabilitySpeed(unit,map,a){const key=mobilityEnvironment(map,a),value=unit.stats?.adaptability?.[key]??unit.sourceStats?.adaptability?.[key]??100;return Math.max(0,Number.isFinite(value)?value:100)/100;}

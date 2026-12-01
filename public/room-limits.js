import {pvpMapById} from './pvp-map-catalog.js';
export const TEAM_CAPACITY = 25;
export const ROOM_CAPACITY = 2 * TEAM_CAPACITY;

// Both teams start with the same pool, sized for the larger roster.
export function initialTeamStrength(players){const counts=[0,0];for(const p of players)if(p.team===0||p.team===1)counts[p.team]++;return 2000*Math.max(1,...counts);}

export function teamCapacity(mapOrId){const map=typeof mapOrId==='string'?pvpMapById(mapOrId):mapOrId;return {S:9,M:18,L:25}[/^\[([SML])\]/.exec(map?.name||'[M]')?.[1]]||18;}
export function roomCapacity(mapOrId){return teamCapacity(mapOrId)*2;}
export function mapFitsPlayers(players,mapOrId){const cap=teamCapacity(mapOrId);return players.length<=cap*2&&[0,1].every(t=>players.filter(p=>p.team===t).length<=cap);}

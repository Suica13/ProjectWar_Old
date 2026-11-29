export const TEAM_CAPACITY = 25;
export const ROOM_CAPACITY = 2 * TEAM_CAPACITY;

// Both teams start with the same pool, sized for the larger roster.
export function initialTeamStrength(players){const counts=[0,0];for(const p of players)if(p.team===0||p.team===1)counts[p.team]++;return 2000*Math.max(1,...counts);}

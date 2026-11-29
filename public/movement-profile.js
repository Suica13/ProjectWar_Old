export const isTankUnit=u=>u?.presentation?.movement==='tank'||/^(RX_75(?:_|R|$)|RMV_1$|RTX_440$|MS_06V|Type61)/.test(u?.id||'');
export const isHoverUnit=u=>/^MS_09(?:_|D|R|$)/.test(u?.id||'')||u?.presentation?.movement==='hover';
export const isZeonWalker=u=>!isTankUnit(u)&&!isHoverUnit(u)&&(u?.tags||[]).includes('ZEON');
export const TANK_SOUND={file:'sounds/TankFoot_1.ogg',volume:.24,remoteVolumeMultiplier:.6,contacts:[0],source:'ProjectDuel RX_75 walkSound; 0.6 second interval, no overlap, fade on stop'};

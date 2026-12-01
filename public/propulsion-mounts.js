import {isTankUnit} from './movement-profile.js';
// Model coordinates: x is lateral, y is forward. Shared by ignition, exhaust and trails.
export const VEHICLE_EXHAUSTS={FF_B2:[{x:-3,y:-20,size:1},{x:3,y:-20,size:1}],FF_S3:[{x:-5,y:-19,size:1},{x:5,y:-19,size:1}],SalamisClass:[{x:0,y:-142,size:4.5}],MusaiClass:[{x:-51,y:-103,size:3.75},{x:51,y:-103,size:3.75}]};
export function exhaustMounts(unit){if(isTankUnit(unit))return [];return (unit.vehicleController?.exhausts||VEHICLE_EXHAUSTS[unit.id]||[{x:-5,y:-7,size:1},{x:5,y:-7,size:1}]).map(n=>({...n,x:n.x*.95,y:n.y*.95}));}
export const permanentExhaust=unit=>unit.vehicleController?.type==='aircraft';

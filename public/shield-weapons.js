export function shieldWeaponAvailable(base,key,shield){
 const owners=Object.entries(base.shieldLibrary||{}).filter(([,s])=>s.weapons?.includes(key));
 return !owners.length||owners.some(([id])=>id===shield);
}
export function shieldWeaponLabel(base,key){return Object.entries(base.shieldLibrary||{}).filter(([,s])=>s.weapons?.includes(key)).map(([,s])=>s.name||s.id).join(' / ');}
export function shieldSlotCandidates(base,role,order,transformed=false){return (base.shieldWeaponSlots||[]).filter(b=>b.role===role&&b.order===order&&!!b.transformed===!!transformed).map(b=>b.key);}
export function prepareShieldWeaponSlots(a,c){
 for(const [id,s]of Object.entries(a.shields||{}))for(const key of s.weapons||[])if(!a.weapons[key])throw Error("Unknown shield weapon: "+id+" / "+key);
 for(const b of c.shieldWeaponSlots||[]){
  const e=a.weapons[b.key];if(!a.shields[b.shield]?.weapons?.includes(b.key)||!e)throw Error('Invalid shield armament binding: '+b.key);
  if(!['primary','secondary'].includes(b.role)||!Number.isInteger(b.order)||b.order<1||b.order>(b.role==='primary'?5:3))throw Error('Invalid shield armament slot');
  if(b.role==='secondary'&&!e.weapon.projectile&&!e.weapon.actionWeapon)throw Error('Shield melee requires primary slot');
  c.shieldCandidates=[...new Set([...(c.shieldCandidates||[c.shieldId].filter(Boolean)),b.shield])];
  const bindings={...c.fixedSlots,...c.handheldSlots};if(!Object.values(bindings).includes(b.key)&&!Object.values(c.kitMelee).includes(b.key)){const slot=Math.max(2,...Object.keys(bindings).map(Number))+1;(e.mountType==='fixed'?c.fixedSlots:c.handheldSlots)[slot]=b.key;}
  if(e.mountType==='handheld'&&!c.allowedWeapons.includes(b.key))c.allowedWeapons.push(b.key);
  for(const rows of Object.values((b.transformed?c.transformedEquipment:c.kitEquipment)||{}))if(!rows.some(r=>r.role===b.role&&r.order===b.order))rows.push({key:'Reserved_'+b.role+'_'+b.order,role:b.role,order:b.order});
 }
}

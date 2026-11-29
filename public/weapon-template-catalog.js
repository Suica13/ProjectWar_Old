// Named behavior families; weapon entries keep their own balance, art and mount configuration.
export const WEAPON_TEMPLATE_CATALOG = {
 head_vulcan_burst:'Head vulcan 16-round burst',cannon_shoulder_pair:'Paired shoulder cannon',
 machine_gun_auto: 'Automatic machine gun', beam_rifle_single: 'Single-shot beam rifle', beam_rifle_charge: 'Charged beam rifle',
 beam_gun_single:'Beam gun / spray gun', bazooka_single:'Single-shot bazooka', bazooka_volley:'Paired / volley bazooka', beam_bazooka:'Beam bazooka',
 missile_handheld:'Handheld missile cycle',missile_mounted:'Mounted missile cycles (including wire-guided)',
 cannon_handheld:'Handheld ground-target cannon',cannon_mounted:'Mounted ground-target cannon',
 mortar_barrage:'Tactical-map artillery barrage',shell_shotgun:'Shell shotgun',beam_shotgun:'Beam spread weapon',
 sniper_single:'Single-shot sniper',sniper_charge:'Charged sniper',grenade:'Grenade',flamethrower:'Flamethrower',nuke:'Nuclear projectile',
 tether_melee:'Heat rod / tether',intrinsic_melee:'Intrinsic melee',action_tackle:'Boost tackle',disabled:'Empty slot'
};
export function weaponTemplateName(entry){
 const w=entry.weapon;if(w.disabled||entry.mountType==='empty')return 'disabled';
 if(['head_vulcan_burst','cannon_shoulder_pair'].includes(w.balanceTemplate))return w.balanceTemplate;
 if(w.projectile?.tether)return 'tether_melee';
 if(w.type==='melee')return w.id.startsWith('Common_Push')?'action_tackle':w.template?.startsWith('melee_')?w.template:'intrinsic_melee';
 if(w.mortar||w.category==='mortar')return 'mortar_barrage';
 if(w.category==='bazooka')return w.type==='beam'?'beam_bazooka':w.volley?.count>1?'bazooka_volley':'bazooka_single';
 if(w.category==='beam_gun')return 'beam_gun_single';
 if(w.category==='sniper')return w.chargeSeconds?'sniper_charge':'sniper_single';
 if(w.category==='grenade')return 'grenade';
 if(w.category==='other')return /Flamethrower/.test(w.id)?'flamethrower':/Grenade/.test(w.id)?'grenade':w.template;
 if(['beam_shotgun','nuke'].includes(w.category))return w.category;
 return w.template;
}

// Named behavior families; weapon entries keep their own balance, art and mount configuration.
export const WEAPON_TEMPLATE_CATALOG = {
 head_vulcan_burst:'Head vulcan 16-round burst',cannon_shoulder_pair:'Paired shoulder cannon',
 he_machine_gun_auto:'Automatic HE machine gun',he_machine_gun_burst:'Burst HE machine gun',machine_gun_auto: 'Automatic machine gun', beam_rifle_single: 'Single-shot beam rifle', beam_rifle_charge: 'Charged beam rifle',
 beam_gun_single:'Beam gun / spray gun', bazooka_single:'Single-shot bazooka', bazooka_volley:'Paired / volley bazooka', beam_bazooka:'Beam bazooka',
 missile_handheld:'Handheld missile cycle',missile_mounted:'Mounted missile cycles (including wire-guided)',
 cannon_handheld:'Handheld ground-target cannon',cannon_mounted:'Mounted ground-target cannon',
 mortar_barrage:'Tactical-map artillery barrage',shell_shotgun:'Shell shotgun',beam_shotgun:'Beam spread weapon',
 sniper_single:'Single-shot sniper',sniper_charge:'Charged sniper',grenade:'Grenade',flamethrower:'Flamethrower',nuke:'Nuclear projectile',
 utility_toggle:'Equipment toggle',projectile_generic:'Native projectile',tether_melee:'Heat rod / tether',intrinsic_melee:'Intrinsic melee',action_tackle:'Boost tackle',disabled:'Empty slot'
};
export function weaponTemplateName(entry){
 const w=entry.weapon;if(w.disabled||entry.mountType==='empty')return 'disabled';
 if(['head_vulcan_burst','cannon_shoulder_pair'].includes(w.balanceTemplate))return w.balanceTemplate;
 if(w.projectile?.tether)return 'tether_melee';
 if(w.type==='melee')return w.id.startsWith('Common_Push')?'action_tackle':w.template?.startsWith('melee_')?w.template:'intrinsic_melee';
 if(w.mortar||w.category==='mortar')return 'mortar_barrage';
 if(w.category==='bazooka')return w.type==='beam'?'beam_bazooka':(w.volley?.count>1||w.fireCycle?.length>1||(w.attack?.steps||[]).reduce((n,s)=>n+(s.shots||0),0)>1)?'bazooka_volley':'bazooka_single';
 if(w.category==='beam_gun')return 'beam_gun_single';
 if(w.category==='sniper')return w.chargeSeconds?'sniper_charge':'sniper_single';
 if(w.category==='grenade')return 'grenade';
 if(w.utility)return 'utility_toggle';
 if(w.category==='he_machine_gun')return w.fireMode==='burst'?'he_machine_gun_burst':'he_machine_gun_auto';
 if(w.category==='machine_gun')return w.template||'machine_gun_auto';
 if(w.category==='beam_rifle')return w.chargeSeconds?'beam_rifle_charge':'beam_rifle_single';
 if(['cannon','missile'].includes(w.category))return w.category+'_'+(entry.mountType==='handheld'?'handheld':'mounted');
 if(w.category==='shell_shotgun')return 'shell_shotgun';
 if(w.category==='other')return /Flamethrower/.test(w.id)?'flamethrower':/Grenade/.test(w.id)?'grenade':w.template||'projectile_generic';
 if(['beam_shotgun','nuke'].includes(w.category))return w.category;
 return w.template||(w.projectile?'projectile_generic':undefined);
}

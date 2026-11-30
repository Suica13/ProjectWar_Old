export const phaseSpec=unit=>unit.abilities?.find(s=>s.type==='phase_shift');
export const cloakSpec=unit=>unit.abilities?.find(s=>s.type==='optical_camouflage');
export const phaseActive=(unit,a)=>!!phaseSpec(unit)&&a.hp>0&&(a.psHp??phaseSpec(unit).hp)>0&&a.psRequested!==false&&!a.opticalCloaked&&(a.en??unit.stats.en)>0;
export function initPhase(unit,a){const s=phaseSpec(unit);a.psHp=s?.hp||0;a.psRequested=!!s;a.psToggleReady=0;a.psEnergySpent=0;a.psEnergySeen=0;a.opticalCloaked=false;a.opticalReady=0;a.opticalHeld=false;}
export function togglePhase(unit,a,time){if(!phaseSpec(unit)||a.hp<=0||a.stun||time<(a.psToggleReady||0))return false;a.psRequested=!a.psRequested;a.psToggleReady=time+3;return true;}
export function updateCloak(unit,a,time,dt,input=true){const spec=cloakSpec(unit);if(!spec)return;if(input){const held=!!a.input.system;if(held&&!a.opticalHeld&&a.hp>0&&!a.stun&&time>=(a.opticalReady||0)&&a.en>0){a.opticalCloaked=!a.opticalCloaked;a.cloakStartedAt=time;a.opticalReady=time+3;}a.opticalHeld=held;}
 if(a.opticalCloaked){if(input)a.en=Math.max(0,a.en-(spec.enPerSecond||5)*dt);if(a.hp<=0||a.en<=0||a.attack||a.primaryRemaining||a.secondaryRemaining||a.input.fire||a.stun)a.opticalCloaked=false;}}
export function absorbPhase(unit,a,amount){if(!phaseActive(unit,a)||amount<=0)return 0;const absorbed=Math.min(a.psHp,amount),spec=phaseSpec(unit);a.psHp-=absorbed;const cost=absorbed/spec.hp*unit.stats.en*.2;a.en=Math.max(0,a.en-cost);a.psEnergySpent=(a.psEnergySpent||0)+cost;return absorbed;}
export function phaseRatio(unit,kind){const level=phaseSpec(unit)?.level||.8;return kind==='shell'||kind==='explosion'?level:kind==='shellAP'?level/4:kind==='meleeShell'?level/2:0;}

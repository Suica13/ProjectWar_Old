import fs from 'node:fs';import path from 'node:path';
const mod=process.env.PROJECTWAR_MOD_ROOT||'E:/RustedWarfare_Reunion/mods/units';
const dir='data/armaments/units',read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
let count=0;
for(const file of fs.readdirSync(dir).filter(f=>f.endsWith('.json'))){
 const target=path.join(dir,file),c=read(target),source=read('public/assets/units/'+c.unit+'/source-unit.json'),text=fs.readFileSync(path.join(mod,source.source),'utf8');
 const value=(key,fallback)=>{const m=text.match(new RegExp('^'+key+'\\s*=\\s*([0-9.]+)','m'));if(m)return Number(m[1]);if(fallback!==undefined)return fallback;throw Error(c.unit+': missing native '+key);};
 const walk=value('baseMoveSpeed'),boost=value('boostMoveSpeed'),turn=value('baseTurnSpeed'),shield=value('shieldSpeed',1);
 c.mobility={moveSpeed:walk,boostSpeed:boost,moveRotateSpeed:turn*180/Math.PI,boostRotateSpeed:turn*180/Math.PI,
 moveAccelerationTime:.1,moveFrontSpeedModifier:1,moveSideSpeedModifier:.9,moveBackSpeedModifier:.8,
 boostFrontSpeedModifier:1,boostSideSpeedModifier:.85,boostBackSpeedModifier:.7,
 boostStartForceSpeed:boost*4/3,boostStartForceFromRest:0,boostStartForceAccelerationTime:.1,boostStartForceHoldTime:.25,boostStartForceDecelerationTime:.1,
 worldScale:240,shield:{shieldMoveSpeedPerBuff:shield,shieldBoostSpeedPerBuff:shield},source:source.source};
 c.nativeMobilitySource={file:source.source,baseMoveSpeed:walk,boostMoveSpeed:boost,baseTurnSpeed:turn,shieldSpeed:shield};
 fs.writeFileSync(target,JSON.stringify(c,null,2)+'\n');count++;
}
console.log('Native BattleUniverse mobility imported for '+count+' units');

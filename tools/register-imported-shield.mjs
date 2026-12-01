import fs from 'node:fs';import path from 'node:path';import {createHash} from 'node:crypto';
const root=path.resolve(import.meta.dirname,'..'),dir=path.join(root,'data/armaments/shields');
export function registerImportedShield(c,profile){
 if(c.shieldId)return false;
 const layer=profile.layers.find(l=>l.visibleWhen?.shieldVisible&&!l.visibleWhen.phaseShiftActive);if(!layer||!(c.attributes?.shield?.hp>0))return false;
 const artFor=l=>{const file=profile.materials[l.texture];return file.startsWith('@/')?file.slice(2):path.posix.normalize(`units/${c.unit}/${file}`);};
 const art=artFor(layer),hash=createHash('sha256').update(fs.readFileSync(path.join(root,'public/assets',art))).digest('hex');
 const shields=fs.readdirSync(dir).filter(f=>f.endsWith('.json')).map(f=>JSON.parse(fs.readFileSync(path.join(dir,f))));
 let shield=shields.find(s=>s.textureHash===hash);
 if(!shield){
  const id=layer.texture.replace(/\.png$/i,'');
  shield={id,name:id,texture:layer.texture,textureHash:hash,art,layer:structuredClone(layer),hp:c.attributes.shield.hp,defenses:structuredClone(c.attributes.shield.defenses||{}),hitbox:structuredClone(layer.shieldHitbox||{width:14,length:62}),costIncrement:25,boostSpeedPenalty:-15,turnSpeedPenalty:-5,mobilityModifierVersion:1};
  const phase=profile.layers.find(l=>l.name==='Shield_PS'&&l.visibleWhen?.phaseShiftActive);
  if(phase){shield.phaseArt=artFor(phase);shield.phaseLayer=structuredClone(phase);}
  fs.writeFileSync(path.join(dir,id+'.json'),JSON.stringify(shield,null,2)+'\n');
 }
 c.shieldId=shield.id;c.shieldCandidates??=[shield.id];if(!Object.hasOwn(c,'defaultShield'))c.defaultShield=shield.id;
 return true;
}

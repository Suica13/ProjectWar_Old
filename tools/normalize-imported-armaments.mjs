import fs from 'node:fs';import {readArmory,buildArmaments} from './build-armaments.mjs';
const a=readArmory(),base=JSON.parse(fs.readFileSync('public/assets/rgm79.json')),old=[base,...['MS_06F','RGM_79_G','MS_09','RX_78_1','MS_14A','RX_77_2'].map(id=>base.roster[id])].flatMap(m=>m.weapons);
for(const [key,e]of Object.entries(a.weapons)){const w=e.weapon;if(w.balanceStatus!=='placeholder')continue;
 if(w.type==='beam'&&w.category==='missile')w.category='beam_gun';
 if(w.category==='machine_gun')w.tuning.interval=.13;
 if(w.energyMode==='magazine'&&/90mmMG/i.test(w.id))w.tuning.magazine=30;
 if(w.projectile){const ref=old.find(x=>x.category===w.category&&x.projectile)||old.find(x=>x.type===w.type&&x.projectile);if(ref){w.projectile.trail=structuredClone(ref.projectile.trail);for(const field of ['alpha','scaleY','tintBrightness']){delete w.projectile[field];if(ref.projectile[field]!=null)w.projectile[field]=ref.projectile[field];}if(w.category==='bazooka')w.projectile.scale=1.15;}
 if(/Vulcan/.test(w.id)){w.projectile.lengthScale=.5;w.projectile.trail.lifetime=.0325;}
 if(w.type==='beam'){w.projectile.trail=structuredClone(old.find(x=>x.type==='beam'&&x.projectile).projectile.trail);}
 if(w.type==='beam')w.projectile.trail.color=w.projectile.texture.includes('Yellow')?'#ffe16b':'#ff78c7';}
 fs.writeFileSync(`data/armaments/weapons/${key}.json`,JSON.stringify(e,null,2)+'\n');}
for(const[id,c]of Object.entries(a.units)){if(!fs.existsSync(`data/armaments/roster/${id}.json`))continue;fs.copyFileSync(`F:/ProjectGreed/assets/units/${id}/unit.json`,`public/assets/units/${id}/source-unit.json`);}
buildArmaments();

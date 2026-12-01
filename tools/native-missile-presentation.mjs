import fs from 'node:fs';import path from 'node:path';
const mods=process.env.RUSTED_WARFARE_MODS||'E:/RustedWarfare_Reunion/mods';
const roots=[path.join(mods,'units/GW_BattleUniverse_DLC_0079'),path.join(mods,'units/GW_BattleUniverse_DLC_SEED'),path.join(mods,'units/GW_BattleUniverse_Main'),path.join(mods,'GundamWars_BattleOperation2_V5')];
// Read the damage-carrying missile unit, rather than substituting a gun-family sprite.
export function importNativeMissilePresentation(w,assets='public/assets'){
 const source=w.source?.file||w.nativeTiming?.source||w.levelSource;if(!source||!w.projectile)return false;
 const sourceRoot=roots.find(root=>fs.existsSync(path.join(root,source)));if(!sourceRoot)return false;
 const text=fs.readFileSync(path.join(sourceRoot,source),'utf8'),name=text.match(/\b(Projectile_MS[\w]*)\s*\*/)?.[1];if(!name)return false;
 const search=[sourceRoot,...roots.filter(r=>r!==sourceRoot)],relative='Units/BattleUnits/Weapon/Shell/Projectile/'+name+'.ini';
 const owner=search.find(root=>fs.existsSync(path.join(root,relative)));if(!owner)return false;
 const seen=new Set();
 const read=(file,root)=>{if(seen.has(file))return '';seen.add(file);const text=fs.readFileSync(file,'utf8');let inherited='';for(const match of text.matchAll(/ROOT:([^,\r\n"]+\.(?:ini|gw))/g)){const rel=match[1].replaceAll('\\','/').replace(/^\//,'');const r=[root,...search].find(r=>fs.existsSync(path.join(r,rel)));if(r)inherited+=read(path.join(r,rel),r)+'\n';}return inherited+'\n'+text;};
 const config=read(path.join(owner,relative),owner),sections=[...config.matchAll(/\[decal_Projectile_Image\]([\s\S]*?)(?=\n\[|$)/g)];
 const body=sections.map(s=>s[1]).join('\n'),last=(key)=>[...body.matchAll(new RegExp('^'+key+':\\s*(.+)$','gm'))].at(-1)?.[1].trim();
 const image=last('image')?.replace(/^ROOT:/,'').replaceAll('\\','/').replace(/^\//,'');if(!image)return false;
 const imageRoot=[owner,...search].find(r=>fs.existsSync(path.join(r,image)));if(!imageRoot)throw Error('Missing native missile image: '+image);
 const dest='projectiles/'+path.basename(image);fs.mkdirSync(path.join(assets,'projectiles'),{recursive:true});fs.copyFileSync(path.join(imageRoot,image),path.join(assets,dest));
 w.nativeProjectilePresentation={texture:'../../'+dest,scale:Number(last('imageScale')||1),forwardOffset:Number(last('yOffsetRelative')||0),rotation:Number(last('dirOffset')||0)};
 Object.assign(w.projectile,w.nativeProjectilePresentation);return true;
}

import fs from 'node:fs';import path from 'node:path';import {pathToFileURL} from 'node:url';
import {compileArmaments,projectWarAttributes,stripTurnBasedStats} from '../public/armament-compiler.js';
export {compileArmaments,projectWarAttributes,stripTurnBasedStats};
const root=path.resolve(import.meta.dirname,'..');
const read=file=>JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''));
const clone=value=>structuredClone(value);
export function readArmory(directory=path.join(root,'data/armaments')){
 const files=sub=>Object.fromEntries(fs.readdirSync(path.join(directory,sub)).filter(f=>f.endsWith('.json')).map(f=>[f.slice(0,-5),read(path.join(directory,sub,f))]));
 return {shields:fs.existsSync(path.join(directory,'shields'))?files('shields'):{},aliases:fs.existsSync(path.join(directory,'aliases.json'))?read(path.join(directory,'aliases.json')):{},templates:fs.existsSync(path.join(directory,'templates.json'))?read(path.join(directory,'templates.json')):{},weapons:stripTurnBasedStats(files('weapons')),units:Object.fromEntries(Object.entries(stripTurnBasedStats(files('units'))).map(([id,c])=>[id,{...c,attributes:projectWarAttributes(c.attributes)}])),profiles:files('profiles'),roster:fs.existsSync(path.join(directory,'roster'))?files('roster'):{},music:fs.existsSync(path.join(directory,'music.json'))?read(path.join(directory,'music.json')):null};
}
export function buildArmaments(){
 const target=path.join(root,'public/assets/rgm79.json'),output=compileArmaments(read(target),readArmory());
 const visuals=path.join(root,'data/visual-effects.json');if(fs.existsSync(visuals)){const custom=read(visuals);Object.assign(output.effects,custom.effects);output.presentation.deathTransition=custom.deathTransition;}
 const abilities=read(path.join(root,'data/unit-abilities.json')),armory=readArmory();Object.assign(output.effects,abilities.effects);
 for(const model of [output,...Object.values(output.roster)]){model.unit.abilities=clone(armory.units[model.unit.id]?.attributes?.abilities??abilities.units[model.unit.id]??[]);model.unit.abilityOptions=clone(abilities.units[model.unit.id]||[]);}
 delete output.effects.Ground_Spark_Start;delete output.effects.Ground_Spark_End;
 fs.writeFileSync(target,JSON.stringify(output,null,2)+'\n');
 const catalog=path.join(root,'public/catalog.js');fs.writeFileSync(catalog,fs.readFileSync(catalog,'utf8').replace(/export const UNIT_IDS = \[[\s\S]*?\];/, 'export const UNIT_IDS = '+JSON.stringify([output.unit.id,...Object.keys(output.roster)],null,2)+';'));return output;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){buildArmaments();console.log('Armament definitions validated and runtime catalog generated');}

// Refresh the editor-only source reference without altering playable equipment.
import fs from 'node:fs';import path from 'node:path';
const source=process.argv[2]||'F:/ProjectGreed/assets';
const definitions=JSON.parse(fs.readFileSync(path.join(source,'weapons.json'),'utf8')).definitions;
function merge(target,patch){for(const[k,v]of Object.entries(patch||{}))target[k]=v&&typeof v==='object'&&!Array.isArray(v)&&target[k]&&typeof target[k]==='object'?merge(target[k],v):structuredClone(v);return target;}
const catalog={};
for(const file of fs.readdirSync('data/armaments/units').filter(f=>f.endsWith('.json'))){const id=file.slice(0,-5),unit=JSON.parse(fs.readFileSync(path.join(source,'units',id,'unit.json'),'utf8'));catalog[id]={};
 for(const[key,ref]of Object.entries(unit.weapons||{})){if(!definitions[ref.ref])throw Error('Missing native definition '+ref.ref);const configuration=merge(structuredClone(definitions[ref.ref]),ref.overrides);for(const k of ref.remove||[])delete configuration[k];catalog[id][key]={reference:ref.ref,configuration};}
}
fs.writeFileSync('data/armaments/native-configurations.json',JSON.stringify(catalog));console.log('Native configuration references: '+Object.keys(catalog).length+' units');

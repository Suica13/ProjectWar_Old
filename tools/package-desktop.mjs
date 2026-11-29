import './package-app-content.mjs';
import fs from 'node:fs';
import path from 'node:path';
import {packager} from '@electron/packager';
const version=JSON.parse(fs.readFileSync('package.json')).version;
const stage='build/desktop-source';fs.mkdirSync(stage,{recursive:true});
fs.copyFileSync('apps/desktop/main.cjs',stage+'/main.cjs');
fs.cpSync('build/app-content',stage+'/content',{recursive:true});
fs.writeFileSync(stage+'/package.json',JSON.stringify({name:'projectwar',productName:'ProjectWar',version,main:'main.cjs'}));
const result=await packager({dir:stage,out:'build/v'+version,name:'ProjectWar',platform:'win32',arch:'x64',overwrite:true,asar:false,appVersion:version,executableName:'ProjectWar'});
console.log(result);


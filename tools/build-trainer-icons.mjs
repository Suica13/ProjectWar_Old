import fs from 'node:fs';import path from 'node:path';import {chromium} from 'playwright';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const data=read('public/assets/rgm79.json');
const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
try{const page=await browser.newPage();for(const [id,base] of [['MS_06T','MS_06F'],['RGM_79T','RGM_79']]){
 const u=(base==='RGM_79'?data:data.roster[base]).unit,file=path.join('public/assets/units',base,u.materials.textures[u.materials.icon]);
 const url=await page.evaluate(async src=>{const img=new Image();img.src=src;await img.decode();const c=document.createElement('canvas');c.width=img.width;c.height=img.height;const g=c.getContext('2d');g.drawImage(img,0,0);const s=Math.round(Math.min(c.width,c.height)*.32),y=c.height-s;g.fillStyle='#10394b';g.fillRect(0,y,s,s);g.strokeStyle='#9ce7ed';g.lineWidth=Math.max(1,s*.035);g.strokeRect(g.lineWidth/2,y+g.lineWidth/2,s-g.lineWidth,s-g.lineWidth);g.fillStyle='#eaffff';g.font=`bold ${Math.round(s*.8)}px Arial`;g.textAlign='center';g.textBaseline='middle';g.fillText('T',s/2,y+s*.55);return c.toDataURL('image/png');},'data:image/png;base64,'+fs.readFileSync(file).toString('base64'));
 const dest=`public/assets/units/${id}/textures/${id}.png`;fs.writeFileSync(dest,Buffer.from(url.split(',')[1],'base64'));
 const profile=read(`data/armaments/profiles/${id}.json`);profile.materials[id+'.png']='textures/'+id+'.png';fs.writeFileSync(`data/armaments/profiles/${id}.json`,JSON.stringify(profile,null,2)+'\n');
 for(const model of [data.roster[id],read(`data/armaments/roster/${id}.json`)]){model.unit.materials.icon=id+'.png';model.unit.materials.textures[id+'.png']='textures/'+id+'.png';if(model!==data.roster[id])fs.writeFileSync(`data/armaments/roster/${id}.json`,JSON.stringify(model,null,2)+'\n');}
 console.log(id+' icon: '+base+' + T');
 }fs.writeFileSync('public/assets/rgm79.json',JSON.stringify(data,null,2)+'\n');
}finally{await browser.close();}

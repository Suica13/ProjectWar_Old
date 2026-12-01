import {unitData} from './catalog.js';
import {assetUrl} from './assets.js';
import {translate} from './i18n.js';
let panel;
export function updateClashHUD(host,data,me,actors,time){
 if(!panel){panel=document.createElement('div');panel.id='meleeClashHUD';panel.hidden=true;panel.innerHTML='<img class="clash-own"><div class="clash-center"><div class="clash-label"></div><div class="clash-meter" role="progressbar" aria-valuemin="0" aria-valuemax="100"><div class="clash-blue"></div><b class="clash-spark" aria-hidden="true">✦</b></div><small></small></div><img class="clash-enemy">';host.append(panel);}
 const c=me?.clash,enemy=c&&actors.find(a=>a.id===c.other);panel.hidden=!c||!enemy||me.hp<=0||enemy.hp<=0;
 if(panel.hidden)return;
 const progress=Math.max(0,Math.min(100,50+50*c.progress*c.side));
 panel.querySelector('.clash-blue').style.width=progress+'%';panel.querySelector('.clash-spark').style.left=progress+'%';panel.querySelector('.clash-meter').setAttribute('aria-valuenow',String(Math.round(progress)));panel.querySelector('.clash-meter').setAttribute('aria-label',translate('格斗压制'));
 panel.querySelector('.clash-label').textContent=translate('格斗压制')+' · '+Math.max(0,c.until-time).toFixed(1)+'s';panel.querySelector('small').textContent=translate('连续按下开火键');
 for(const [selector,a]of [['.clash-own',me],['.clash-enemy',enemy]]){const u=unitData(data,a).unit,img=panel.querySelector(selector),src=assetUrl(`units/${u.id}/${u.materials.textures[u.materials.icon]}`);if(img.getAttribute('src')!==src)img.src=src;img.alt=translate(u.name);img.title=translate(u.name);}
}
export function drawClashSparks(ctx,actors,time,visible=()=>true){
 for(const a of actors){if(!a.clash||a.clash.side!==1||!visible(a))continue;const b=actors.find(b=>b.id===a.clash.other);if(!b)continue;
  const x=a.x+a.clash.contactX,y=a.y+a.clash.contactY-(a.elevation||0);
  ctx.save();ctx.translate(x,y);ctx.strokeStyle='#ffc865';ctx.lineWidth=2;
  for(let i=0;i<10;i++){const age=(time*3.5+i*.137)%1,angle=i*2.399+Math.floor(time*3.5+i*.137)*.8,r=age*40;ctx.globalAlpha=1-age;ctx.beginPath();ctx.moveTo(Math.cos(angle)*r,Math.sin(angle)*r);ctx.lineTo(Math.cos(angle)*(r+7),Math.sin(angle)*(r+7));ctx.stroke();}
  ctx.globalAlpha=.7+.25*Math.sin(time*49);ctx.fillStyle='#fff2b6';ctx.beginPath();ctx.moveTo(-12,0);ctx.lineTo(-3,-3);ctx.lineTo(0,-12);ctx.lineTo(3,-3);ctx.lineTo(12,0);ctx.lineTo(3,3);ctx.lineTo(0,12);ctx.lineTo(-3,3);ctx.closePath();ctx.fill();ctx.restore();
 }
}

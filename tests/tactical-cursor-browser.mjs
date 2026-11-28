import {chromium} from 'playwright';import assert from 'node:assert/strict';import {identify} from './browser-helpers.mjs';
const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});const page=await browser.newPage({viewport:{width:1920,height:1080}});
try{await page.goto('file:///F:/ProjectWar/client.html');await identify(page);const result=await page.evaluate(async()=>{
 const {TacticalMap}=await import('projectwar/tactical-map.js');const terrain=document.createElement('canvas');terrain.width=terrain.height=10;const map={width:2000,height:1000,spawns:[],points:[]};let chosen=null;
 const ui=new TacticalMap(document.getElementById('viewport'),{battleMap:map},terrain,q=>chosen=q);const me={id:'test',hp:100,team:0,x:1000,y:500};ui.show({slot:2,range:2000,radius:100,count:6});ui.update({match:{phase:'active'},actors:[me],points:[]},me);
 let terrainDraws=0;const background=ui.canvas.getContext('2d');background.drawImage=()=>terrainDraws++;
 let cursorDraws=0;const overlay=ui.cursorCanvas.getContext('2d'),arc=overlay.arc.bind(overlay);overlay.arc=(...args)=>{cursorDraws++;arc(...args);};
 const rect=ui.canvas.getBoundingClientRect();for(let i=0;i<60;i++){ui.canvas.dispatchEvent(new PointerEvent('pointermove',{clientX:rect.left+rect.width*(.2+i/100),clientY:rect.top+rect.height*.5}));ui.present();}
 const visible=overlay.getImageData(0,0,1200,760).data.some((v,i)=>i%4===3&&v>0);ui.canvas.dispatchEvent(new PointerEvent('pointerdown',{button:0,clientX:rect.left+rect.width*.5,clientY:rect.top+rect.height*.5}));return{terrainDraws,cursorDraws,visible,chosen,closed:!ui.open};
 });assert.equal(result.terrainDraws,0);assert.ok(result.cursorDraws>=60);assert.ok(result.visible);assert.equal(result.chosen.slot,2);assert.ok(result.closed);console.log('PASS cursor renders between HUD updates without redrawing terrain; target selection preserved');}finally{await browser.close();}

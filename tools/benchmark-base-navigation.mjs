// Compare the same released catalog and assets, changing only the JS under test.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {once} from 'node:events';
import {chromium} from 'playwright';
import {identify} from '../tests/browser-helpers.mjs';

const [assetRoot,reference,candidate,output]=process.argv.slice(2);
assert.ok(assetRoot&&reference&&candidate&&output,'Supply packaged asset root, reference JS, candidate JS, output JSON');
const types={'.html':'text/html','.css':'text/css','.js':'text/javascript','.json':'application/json','.png':'image/png','.webp':'image/webp','.ogg':'audio/ogg'};
const browser=await chromium.launch({executablePath:process.env.BENCH_CHROMIUM,headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const rows=[];
try {
 for(const source of [reference,candidate,candidate,reference]){
  const server=http.createServer((req,res)=>{
   const url=new URL(req.url,'http://localhost').pathname;
   const name=url==='/'?'index.html':decodeURIComponent(url.slice(1));
   if(name.split('/').some(part=>part==='..')){res.writeHead(404).end();return;}
   const override=path.join(source,name);
   const useOverride=(name==='style.css'||/^[\w-]+\.js$/.test(name))&&!['catalog.js','unit-editor.js'].includes(name)&&fs.existsSync(override);
   const stream=fs.createReadStream(useOverride?override:path.join(assetRoot,name));
   stream.on('open',()=>{res.setHeader('content-type',types[path.extname(name)]||'application/octet-stream');stream.pipe(res);});
   stream.on('error',()=>res.writeHead(404).end());
  });
  server.listen(0,'127.0.0.1');await once(server,'listening');
  const page=await browser.newPage({viewport:{width:844,height:390},hasTouch:true,deviceScaleFactor:1,locale:'zh-CN'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  try{
   await page.addInitScript(()=>{
    window.uiWork={created:0,canvasDraws:0,changed:0};
    const create=Document.prototype.createElement,draw=CanvasRenderingContext2D.prototype.drawImage;
    Document.prototype.createElement=function(...args){uiWork.created++;return create.apply(this,args);};
    CanvasRenderingContext2D.prototype.drawImage=function(...args){uiWork.canvasDraws++;return draw.apply(this,args);};
    new MutationObserver(records=>uiWork.changed+=records.length).observe(document,{attributes:true,characterData:true,subtree:true,childList:true});
   });
   const samples={};
   const snapshot=async label=>{
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
    samples[label]=await page.evaluate(()=>({...uiWork,dom:document.getElementsByTagName('*').length,
     hiddenBaseNodes:[...document.querySelectorAll('[data-base-page][hidden]')].reduce((n,e)=>n+e.getElementsByTagName('*').length,0),
     facilityCards:document.querySelectorAll('.facility-card').length,formationCards:document.querySelectorAll('.formation-card').length,
     infantryCards:document.querySelectorAll('#customUnitList .custom-unit-card').length}));
   };
   await page.goto('http://127.0.0.1:'+server.address().port);
   await identify(page);await snapshot('lobby');
   await page.tap('[data-section="base"]');
   assert.equal(await page.locator('.facility-card').count(),5);
   await snapshot('facilities');
   await page.tap('[data-page="formation"]');
   assert.equal(await page.locator('.formation-card').count(),4);
   const cards=page.locator('#customUnitList .custom-unit-card');
   assert.ok(await cards.count()>0);
   await snapshot('formation');
   await page.selectOption('#unitSort','cost-up');
   const prepare=cards.first().locator('.custom-card-prepare');
   samples.inventoryPrepareHit=await prepare.evaluate(el=>{
    const r=el.getBoundingClientRect(),p=el.closest('article').getBoundingClientRect();
    const target=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
    return {button:r.toJSON(),card:p.toJSON(),target:target?.className,hit:el.contains(target)};
   });
   let selected;
   if(samples.inventoryPrepareHit.hit){
    selected=await cards.first().getAttribute('data-unit');
    await prepare.tap();
   } else {
    const slot=page.locator('.formation-card:not(.empty-formation)').first();
    selected=await slot.getAttribute('data-unit');
    await slot.locator('.formation-customize').tap();
   }
   assert.ok(await page.locator('#hangarPreview').isVisible());
   assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('projectwar-profile')).unit),selected);
   await snapshot('customize');
   await page.tap('#closeCustomize');
   assert.equal(await page.locator('#unitSort').inputValue(),'cost-up');
   await page.tap('[data-page="dorm"]');await page.tap('[data-page="warehouse"]');
   await page.tap('[data-section="lobby"]');await page.tap('#shellSettings');
   await page.selectOption('#graphicsQuality','performance');
   await page.tap('#resume');await page.tap('#shellSettings');
   assert.equal(await page.locator('#graphicsQuality').inputValue(),'performance');
   await page.tap('#resume');
   assert.deepEqual(errors,[]);
   rows.push({source,samples});fs.writeFileSync(output,JSON.stringify(rows,null,2)+'\n');
  }finally{await page.close();await new Promise(done=>server.close(done));}
 }
}finally{await browser.close();}


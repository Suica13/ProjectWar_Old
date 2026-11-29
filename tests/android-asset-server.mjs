import fs from 'node:fs';import path from 'node:path';import {spawn,spawnSync} from 'node:child_process';import {once} from 'node:events';import {chromium} from 'playwright';import assert from 'node:assert/strict';import {identify,startOffline} from './browser-helpers.mjs';
const root=path.resolve('tmp/android-asset-test'),java=process.env.JAVA_HOME||JSON.parse(fs.readFileSync('apps/toolchain.local.json')).javaHome;
fs.mkdirSync(root+'/android/content/res',{recursive:true});fs.mkdirSync(root+'/io/projectwar/game',{recursive:true});
fs.writeFileSync(root+'/android/content/res/AssetManager.java','package android.content.res;import java.io.*;public class AssetManager{public InputStream open(String p)throws IOException{return new FileInputStream(new File(System.getProperty("assets"),p));}}');
fs.writeFileSync(root+'/io/projectwar/game/TestServer.java','package io.projectwar.game;public class TestServer{public static void main(String[] args)throws Exception{try(AssetServer server=new AssetServer(new android.content.res.AssetManager())){System.out.println("READY");System.in.read();}}}');
const result=spawnSync(path.join(java,'bin/javac.exe'),['-d',root,root+'/android/content/res/AssetManager.java',root+'/io/projectwar/game/TestServer.java','apps/android/app/src/main/java/io/projectwar/game/AssetServer.java'],{encoding:'utf8'});assert.equal(result.status,0,result.stderr);
const child=spawn(path.join(java,'bin/java.exe'),['-Dassets='+path.resolve('build/app-content'),'-cp',root,'io.projectwar.game.TestServer']);await once(child.stdout,'data');
let browser;
try{
 const url='http://127.0.0.1:13451';assert.equal((await fetch(url+'/game.js')).headers.get('content-type'),'text/javascript');assert.equal((await fetch(url+'/missing')).status,404);assert.equal((await fetch(url+'/',{method:'POST'})).status,403);
 browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});const page=await browser.newPage({viewport:{width:844,height:390},hasTouch:true,isMobile:true,deviceScaleFactor:2});const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(url);await identify(page);
 assert.equal(await page.evaluate(async()=>{const m=await import('/catalog.js');return m.UNIT_IDS.join(',');}),'RGM_79_G');
 await startOffline(page,1);await page.waitForFunction(()=>ProjectWar.state?.match.phase==='active',null,{timeout:60000});assert.equal(await page.evaluate(()=>ProjectWar.graphics.backend),'webgl');await page.screenshot({path:'tmp/verification/android-content.png'});assert.deepEqual(errors,[]);
 console.log('PASS Android Java resource transport, HTTP validation, release catalog and mobile-emulated battle (not GeckoView device test)');
}finally{if(browser)await browser.close();child.stdin.end('\n');await once(child,'exit');}

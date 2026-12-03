const {app,BrowserWindow,session,dialog}=require('electron');
const http=require('node:http'),fs=require('node:fs');
const path=require('node:path');
app.setName('ProjectWar');
app.setPath('userData',path.join(app.getPath('appData'),'ProjectWar'));
if(process.env.PROJECTWAR_TEST_PROFILE)app.setPath('userData',process.env.PROJECTWAR_TEST_PROFILE);
if(!app.requestSingleInstanceLock())app.quit();
else {
let win;
app.on('second-instance',()=>{if(win){win.restore();win.focus();}});
app.whenReady().then(async()=>{
 const root=path.join(__dirname,'content');
 const origin='http://127.0.0.1:13452';
 const types={'.js':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.webp':'image/webp','.ogg':'audio/ogg','.mp3':'audio/mpeg','.wav':'audio/wav'};
 const server=http.createServer((req,res)=>{if(req.method!=='GET'||req.headers.host!=='127.0.0.1:13452'){res.writeHead(403).end();return;}let file;try{const u=new URL(req.url,origin);file=path.resolve(root,'.'+decodeURIComponent(u.pathname==='/'?'/index.html':u.pathname));}catch{res.writeHead(400).end();return;}if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}const stream=fs.createReadStream(file);stream.on('error',()=>{if(!res.headersSent)res.writeHead(404);res.end();});stream.on('open',()=>{res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','X-Content-Type-Options':'nosniff'});stream.pipe(res);});});
 try{await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(13452,'127.0.0.1',resolve);});}catch(error){dialog.showErrorBox('ProjectWar',error.message);app.quit();return;}
 app.on('before-quit',()=>server.close());
 session.defaultSession.setPermissionRequestHandler((wc,p,cb)=>cb(p==='fullscreen'));
 win=new BrowserWindow({title:'ProjectWar '+app.getVersion(),width:1440,height:900,minWidth:640,minHeight:360,backgroundColor:'#080f17',show:false,autoHideMenuBar:true,webPreferences:{nodeIntegration:false,contextIsolation:true,sandbox:true}});
 win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
 win.webContents.on('will-navigate',(event,url)=>{if(new URL(url).origin!==origin)event.preventDefault();});
 win.webContents.on('before-input-event',(e,input)=>{if(input.type==='keyDown'&&input.key==='F11'){win.setFullScreen(!win.isFullScreen());e.preventDefault();}});
 win.webContents.on('render-process-gone',()=>dialog.showErrorBox('ProjectWar','Renderer stopped. Restart the client; saved data is retained.'));
 win.once('ready-to-show',()=>{if(!process.env.PROJECTWAR_TEST_HEADLESS)win.show();});
 await win.loadURL(origin+'/');
});
app.on('window-all-closed',()=>app.quit());
}

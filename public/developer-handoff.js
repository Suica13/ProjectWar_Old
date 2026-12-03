// Carry the existing file-client profile into a newly opened local developer origin.
if(typeof location!=='undefined'&&location.hostname==='127.0.0.1'&&location.hash.startsWith('#developer-profile=')){
 try{const text=decodeURIComponent(location.hash.slice('#developer-profile='.length));if(text.length<=262144){const values=JSON.parse(text);for(const key of ['projectwar-profile','projectwar-player-id','projectwar.settings'])if(typeof values[key]==='string'&&localStorage.getItem(key)===null)localStorage.setItem(key,values[key]);}}catch{}
 try{history.replaceState(null,'',location.pathname+location.search);}catch{}
}

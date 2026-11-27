import fs from 'node:fs';import path from 'node:path';
export function importGreedMusic(){
 const source='F:/ProjectGreed/assets/music',playlist=JSON.parse(fs.readFileSync(path.join(source,'playlist.json'))),file='public/assets/rgm79.json',data=JSON.parse(fs.readFileSync(file));
 for(const track of playlist.tracks)fs.copyFileSync(path.join(source,track.file),path.join('public/assets/music',track.file));
 data.music=[...new Set(playlist.tracks.filter(t=>t.scene==='battle').map(t=>'music/'+t.file))];data.menuMusic=[...new Set(playlist.tracks.filter(t=>t.scene==='menu').map(t=>'music/'+t.file))];
 fs.writeFileSync(file,JSON.stringify(data,null,2)+'\n');fs.writeFileSync('data/armaments/music.json',JSON.stringify({source:'ProjectGreed',menu:data.menuMusic,battle:data.music},null,2)+'\n');
 console.log(`Greed BGM: ${data.menuMusic.length} menu, ${data.music.length} unique battle tracks`);
}
importGreedMusic();

export function numberThreeBases(bases){for(const owner of new Set(bases.map(b=>b.owner))){const side=bases.filter(b=>b.owner===owner).sort((a,b)=>a.y-b.y);if(side.length===3)side.forEach((b,i)=>{b.number=[2,1,3][i];b.name=String(b.number);});}return bases;}
export function mapBases(map){return map?.bases?.length?numberThreeBases(map.bases):(map?.spawns||[]).map((p,owner)=>({...p,id:'base-'+owner,owner,number:owner+1}));}
export function deploymentPoints(map,points,team){return [...mapBases(map).filter(p=>p.owner===team),...points.filter(p=>p.owner===team)];}
export function resolveDeployment(map,points,team,id='base'){const options=deploymentPoints(map,points,team);return id==='base'?options.find(p=>mapBases(map).some(b=>b.id===p.id)):options.find(p=>p.id===id);}

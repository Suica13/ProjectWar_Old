export function mapBases(map){return map?.bases?.length?map.bases:(map?.spawns||[]).map((p,owner)=>({...p,id:'base-'+owner,owner,number:owner+1}));}
export function deploymentPoints(map,points,team){return [...mapBases(map).filter(p=>p.owner===team),...points.filter(p=>p.owner===team)];}
export function resolveDeployment(map,points,team,id='base'){const options=deploymentPoints(map,points,team);return id==='base'?options.find(p=>mapBases(map).some(b=>b.id===p.id)):options.find(p=>p.id===id);}

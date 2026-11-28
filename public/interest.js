export function validView(view){return view&&['x','y','width','height'].every(k=>Number.isFinite(view[k]))&&view.width>0&&view.height>0&&view.width<=50000&&view.height<=50000;}
// Keep all units and global battle state for radar, targeting and spectator selection.
// Only omit remote projectiles that cannot reach the padded viewport soon.
export function interestSnapshot(snapshot,view,playerId){
 if(!validView(view))return snapshot;
 const margin=1024,x=view.x-view.width/2-margin,y=view.y-view.height/2-margin,w=view.width+margin*2,h=view.height+margin*2;
 const near=(p,pad=0)=>p&&p.x+pad>=x&&p.x-pad<=x+w&&p.y+pad>=y&&p.y-pad<=y+h;
 return {...snapshot,projectiles:snapshot.projectiles.filter(p=>p.owner===playerId||near(p,(p.speed||0)*.25)||near(p.groundTarget))};
}

// At equilibrium, aim distance scales as 1 / (1 - follow).
export const SCOPE_FOLLOW=1-(1-.65)/.75;
export const isSniper = weapon => weapon?.category === 'sniper' || /^sniper_/.test(weapon?.template||'');
export function drawSniperScope(ctx,cursor,muzzle,width=1920,height=1080){
 ctx.save();ctx.fillStyle='rgba(0,0,0,.8125)';ctx.beginPath();ctx.rect(0,0,width,height);ctx.moveTo(cursor.x+230,cursor.y);ctx.arc(cursor.x,cursor.y,230,0,Math.PI*2);ctx.fill('evenodd');
 ctx.strokeStyle='rgba(255,65,65,.55)';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(muzzle.x,muzzle.y);ctx.lineTo(cursor.x,cursor.y);ctx.stroke();
 ctx.strokeStyle='#b5caca';ctx.lineWidth=2;ctx.beginPath();ctx.arc(cursor.x,cursor.y,230,0,Math.PI*2);ctx.stroke();
 ctx.lineWidth=1;for(let i=0;i<4;i++){const a=i*Math.PI/2;ctx.beginPath();ctx.moveTo(cursor.x+Math.cos(a)*185,cursor.y+Math.sin(a)*185);ctx.lineTo(cursor.x+Math.cos(a)*226,cursor.y+Math.sin(a)*226);ctx.stroke();}ctx.restore();
}

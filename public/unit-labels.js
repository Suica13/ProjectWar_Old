import {drawRoleBadge} from './unit-badge.js';
// Bake static name/role content; health and positions still update every frame.
export class UnitLabels {
 constructor(){this.cache=new Map();this.measure=null;}
 clear(){this.cache.clear();}
 draw(ctx,name,role,color,x,y,density=1){
  const key=JSON.stringify([name,role,color,density]);let tile=this.cache.get(key);
  if(!tile){this.measure??=document.createElement('canvas').getContext('2d');const font='13px "Segoe UI","Microsoft YaHei",sans-serif';this.measure.font=font;const half=Math.max(72,Math.ceil(this.measure.measureText(name).width/2)+3),canvas=document.createElement('canvas');canvas.width=Math.ceil(half*2*density);canvas.height=Math.ceil(44*density);const b=canvas.getContext('2d');b.scale(density,density);b.translate(half,18);b.font=font;b.textAlign='center';b.textBaseline='alphabetic';b.fillStyle=color;b.fillText(name,0,0);drawRoleBadge(b,role,-68,4);tile={canvas,half};if(this.cache.size>=128)this.cache.delete(this.cache.keys().next().value);this.cache.set(key,tile);}
  ctx.drawImage(tile.canvas,x-tile.half,y-18,tile.half*2,44);
 }
}

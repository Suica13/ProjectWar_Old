// Canvas-style draw state, recycled by nesting depth. Gradients and dash arrays
// retain Canvas save/restore reference semantics; transforms are copied by value.
export const createDrawState=()=>({m:[1,0,0,1,0,0],globalAlpha:1,globalCompositeOperation:'source-over',fillStyle:'#000',strokeStyle:'#000',lineWidth:1,lineCap:'butt',lineDashOffset:0,dash:[],imageSmoothingEnabled:true,filter:'none',silhouette:0,font:'10px sans-serif',textAlign:'start',textBaseline:'alphabetic',shadowBlur:0,shadowColor:'transparent'});
export function copyDrawState(to,from){
 const a=to.m,b=from.m;for(let i=0;i<6;i++)a[i]=b[i];
 to.globalAlpha=from.globalAlpha;to.globalCompositeOperation=from.globalCompositeOperation;
 to.fillStyle=from.fillStyle;to.strokeStyle=from.strokeStyle;to.lineWidth=from.lineWidth;
 to.lineCap=from.lineCap;to.lineDashOffset=from.lineDashOffset;to.dash=from.dash;
 to.imageSmoothingEnabled=from.imageSmoothingEnabled;to.filter=from.filter;to.silhouette=from.silhouette;
 to.font=from.font;to.textAlign=from.textAlign;to.textBaseline=from.textBaseline;
 to.shadowBlur=from.shadowBlur;to.shadowColor=from.shadowColor;return to;
}
export class DrawStateStack {
 constructor(){this.state=createDrawState();this.stack=[];this.pool=[];this.defaults=createDrawState();}
 save(){const saved=this.pool.pop()||createDrawState();this.stack.push(copyDrawState(saved,this.state));}
 restore(){if(this.stack.length){this.pool.push(this.state);this.state=this.stack.pop();}}
 reset(){while(this.stack.length)this.pool.push(this.stack.pop());copyDrawState(this.state,this.defaults);}
}

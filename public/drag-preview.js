// Screen-space drag icon shared by mouse and touch inventory gestures.
let activeClear=null;
for(const event of ['pointerup','pointercancel'])globalThis.document?.addEventListener(event,()=>{activeClear?.();activeClear=null;},true);
globalThis.window?.addEventListener('blur',()=>{activeClear?.();activeClear=null;});
export function bindDragPreview(element,src,{native=false}={}){
 let start=null,ghost=null;
 const clear=()=>{ghost?.remove();ghost=null;start=null;};
 const show=(x,y)=>{if(!ghost){ghost=document.createElement('img');ghost.className='unit-drag-preview';ghost.src=src;ghost.alt='';document.body.append(ghost);}ghost.style.left=`${x}px`;ghost.style.top=`${y}px`;};
 element.addEventListener('pointerdown',e=>{if(e.button!==0||(native&&e.target.closest('button,select,input')))return;activeClear?.();activeClear=clear;start={x:e.clientX,y:e.clientY,type:e.pointerType};});
 element.addEventListener('pointermove',e=>{if(!start||(native&&start.type==='mouse'))return;if(Math.hypot(e.clientX-start.x,e.clientY-start.y)>8)show(e.clientX,e.clientY);});
 if(native)element.addEventListener('dragstart',e=>{show(e.clientX,e.clientY);e.dataTransfer.setDragImage(ghost,36,36);requestAnimationFrame(()=>{ghost?.remove();ghost=null;});});
 element.addEventListener('dragend',clear);element.addEventListener('pointercancel',clear);

}

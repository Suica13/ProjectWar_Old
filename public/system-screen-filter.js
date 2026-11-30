export const SYSTEM_FILTER_FRAMES=Array.from({length:12},(_,i)=>`ui/system-filter/${String(i+1).padStart(2,'0')}.png`);
export const SYSTEM_FILTER_FPS=12;
// Anchor both borders without distorting the artwork at different aspect ratios.
export function drawSystemFilter(ctx,image,width,height){
 const scale=width/image.width,half=image.height/2,h=half*scale;
 ctx.save();ctx.imageSmoothingEnabled=false;
 ctx.beginPath();ctx.rect(0,0,width,height/2);ctx.clip();
 ctx.drawImage(image,0,0,image.width,half,0,0,width,h);ctx.restore();
 ctx.save();ctx.imageSmoothingEnabled=false;
 ctx.beginPath();ctx.rect(0,height/2,width,height/2);ctx.clip();
 ctx.drawImage(image,0,half,image.width,half,0,height-h,width,h);ctx.restore();
}

// Cracks start on death; static and blackout retain the actual explosion timing.
export function deathTransitionState(data,actor,time){
 const config=data.presentation?.deathTransition;
 if(!config||!actor||actor.hp>0||(!actor.deathPending&&actor.explosionAt==null))return null;
 const deathStart=actor.clipStart??actor.explosionAt??time;
 if(time<deathStart)return null;
 const start=actor.explosionAt??deathStart+(data.presentation.deathDelay||0),age=time-start;
 const exploded=actor.exploded!==false&&age>=0;
 const playbackSpeed=1.25,duration=config.duration/playbackSpeed;
 const fadeStart=duration+config.hold,end=fadeStart+config.fade;
 let frame=null;
 if(exploded&&age<duration){let elapsed=0;for(let i=0;i<config.frames;i++){elapsed+=(config.frameDurations?.[i]??config.duration/config.frames)/playbackSpeed;if(age<elapsed){frame=i;break;}}}
 const darkness=!exploded?0:age<duration?Math.min(1,age/duration):age<fadeStart?1:Math.max(0,1-(age-fadeStart)/config.fade);
 const cracks=config.crackTextures||[];
 let seed=Math.round(deathStart*1000);for(const c of String(actor.id??''))seed=(Math.imul(seed,31)+c.charCodeAt(0))|0;
 const crackTexture=cracks[(seed>>>0)%cracks.length];
 const crackAlpha=exploded&&age>=duration?0:Math.min(1,(time-deathStart)/(config.crackFade||.35));
 return {age,frame,darkness,crackTexture,crackAlpha,canSpectate:exploded&&age>=fadeStart,finished:exploded&&age>=end};
}
export function drawDeathTransition(ctx,data,images,actor,time,width,height){
 ctx.clearRect(0,0,width,height);const state=deathTransitionState(data,actor,time);if(!state||state.finished)return state;
 ctx.save();
 const crack=images[state.crackTexture];
 if(crack&&state.crackAlpha>0){ctx.globalAlpha=state.crackAlpha;ctx.drawImage(crack,0,0,width,height);}
 ctx.fillStyle='#000';ctx.globalAlpha=state.darkness;ctx.fillRect(0,0,width,height);ctx.globalAlpha=1;
 const config=data.presentation.deathTransition,image=images[config.texture];
 if(state.frame!==null&&image){const w=image.width/config.frames;ctx.drawImage(image,state.frame*w,0,w,image.height,0,0,width,height);}
 ctx.restore();return state;
}

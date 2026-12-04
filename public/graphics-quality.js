import {settings} from './settings.js';
const profiles={high:{shadowDistance:Infinity,trailInterval:.045,compositeFPS:30},balanced:{shadowDistance:650,trailInterval:.06,compositeFPS:20},performance:{shadowScale:.5,shadowDistance:300,trailInterval:.09,compositeFPS:15,resolutionDownFPS:58,resolutionUpFPS:59.5}};
const coarsePointer=typeof matchMedia!=='undefined'?matchMedia('(pointer:coarse)'):null;
export function graphicsProfile(){const selected=settings.graphicsQuality;return profiles[selected]||profiles[coarsePointer?.matches?'performance':'high'];}
// Bounds are the actual world viewport, including furthest camera zoom.
export function paddedView(bounds){const x=bounds.width*.25,y=bounds.height*.25;return {x:bounds.x-x,y:bounds.y-y,width:bounds.width+2*x,height:bounds.height+2*y};}
export function inPresentationView(a,bounds){const x=a.x+(a.entryOffsetX||0),y=a.y+(a.entryOffsetY||0)-(a.elevation||0);return x>=bounds.x&&x<=bounds.x+bounds.width&&y>=bounds.y&&y<=bounds.y+bounds.height;}

// Phase-locked presentation cadence avoids dropping to 20 FPS on a slightly jittery 60 Hz display.
export class PresentationCadence {
 constructor(){this.next=0;this.rate=0;}
 due(now,rate=0){if(!rate){this.rate=0;return true;}const interval=1000/rate;if(this.rate!==rate){this.next=now;this.rate=rate;}if(now+.5<this.next)return false;if(now-this.next>interval)this.next=now;this.next+=interval;return true;}
}

export const circleInView=(x,y,r,b)=>!b||(x+r>=b.x&&y+r>=b.y&&x-r<=b.x+b.width&&y-r<=b.y+b.height);

// Resolution changes pixel cost only; camera bounds and simulation cadence stay intact.
export function adjustedRenderQuality(current,fps,profile=graphicsProfile()){return fps<(profile.resolutionDownFPS??38)?Math.max(.55,current-.15):fps>(profile.resolutionUpFPS??57)?Math.min(1,current+.05):current;}

import {settings} from './settings.js';
const profiles={high:{shadowDistance:Infinity,trailInterval:.045,compositeFPS:30},balanced:{shadowDistance:650,trailInterval:.06,compositeFPS:20},performance:{shadowDistance:300,trailInterval:.09,compositeFPS:15}};
const coarsePointer=typeof matchMedia!=='undefined'?matchMedia('(pointer:coarse)'):null;
export function graphicsProfile(){const selected=settings.graphicsQuality;return profiles[selected]||profiles[coarsePointer?.matches?'performance':'high'];}
// Bounds are the actual world viewport, including furthest camera zoom.
export function paddedView(bounds){const x=bounds.width*.25,y=bounds.height*.25;return {x:bounds.x-x,y:bounds.y-y,width:bounds.width+2*x,height:bounds.height+2*y};}
export function inPresentationView(a,bounds){const x=a.x+(a.entryOffsetX||0),y=a.y+(a.entryOffsetY||0)-(a.elevation||0);return x>=bounds.x&&x<=bounds.x+bounds.width&&y>=bounds.y&&y<=bounds.y+bounds.height;}

// Match the unit perspective curve: an elevated observer sees a wider ground area.
export function altitudeZoomFactor(elevation=1){
 const height=Number.isFinite(elevation)?elevation:1;
 return 1/Math.max(1,Math.min(1.65,1+(height-1)*.008));
}
export function smoothAltitudeZoom(current,elevation,dt){
 const target=altitudeZoomFactor(elevation);
 return current+(target-current)*(1-Math.exp(-Math.max(0,Math.min(dt,.1))/.25));
}

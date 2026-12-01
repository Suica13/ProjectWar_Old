// Match the unit perspective curve: an elevated observer sees a wider ground area.
export function altitudeZoomFactor(elevation=1){
 const height=Number.isFinite(elevation)?elevation:1;
 return 1/Math.max(.85,Math.min(1.65,1+(height-1)*.008));
}
export function smoothAltitudeZoom(current,elevation,dt){
 const target=altitudeZoomFactor(elevation);
 return current+(target-current)*(1-Math.exp(-Math.max(0,Math.min(dt,.1))/.25));
}

// Compensate only the rendered local actor; never alter simulation geometry or manual zoom.
export function localCameraActor(actor,localId,heightFactor){
 if(actor.id!==localId||actor.hp<=0)return actor;
 return {...actor,heightScaleOverride:1/Math.max(.01,heightFactor)};
}

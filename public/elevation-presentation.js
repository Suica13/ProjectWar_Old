// Perspective affects presentation and muzzle alignment, never the collision radius.
export function elevationScale(actor){return actor.heightScaleOverride??Math.max(.85,Math.min(1.65,1+((actor.elevation??1)-1)*.008));}

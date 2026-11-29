export const LOWER_BONES = ["Crotch", "LegL", "LegR", "FootL", "FootR"];
export function movementDirection(actor) {
  const delta = (actor.moveAngle ?? actor.angle) - actor.angle;
  const forward = Math.cos(delta),
    side = Math.sin(delta);
  return Math.abs(forward) >= Math.abs(side)
    ? forward >= 0
      ? "Front"
      : "Back"
    : side >= 0
      ? "Right"
      : "Left";
}
export function locomotionKey(actor) {
  return actor.moving
    ? ((actor.boosting||actor.inSpace||actor.hoverMovement) ? "Boost" : "Walk") + movementDirection(actor)
    : "Common_Idle";
}
export function clipTime(clip, elapsed, loop = false) {
  const duration = clip.duration;
  const t = loop
    ? ((elapsed % duration) + duration) % duration
    : Math.min(duration, Math.max(0, elapsed));
  return clip.reverse ? (duration - t) % duration : t;
}

export const MIN_ZOOM = 0.4 / 0.9;
// Furthest-zoom viewport bounds follow the camera center, without an inset.
export function boundedViewAim(x, y, pan = {x:0,y:0}) {
  const clamp = (v,a,b) => Math.max(a,Math.min(b,v));
  return {
    x: clamp(x, -960/MIN_ZOOM+pan.x, 960/MIN_ZOOM+pan.x),
    y: clamp(y, -640/MIN_ZOOM+pan.y, 440/MIN_ZOOM+pan.y),
  };
}
export function drawLockFrame(ctx, p, distance) {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.strokeStyle = "#ffb77c";
  ctx.lineWidth = 2.5;
  for (const x of [-1, 1]) for (const y of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(x * 34, y * 55); ctx.lineTo(x * 47, y * 55);
    ctx.lineTo(x * 57, y * 45); ctx.lineTo(x * 57, y * 31); ctx.stroke();
  }
  ctx.strokeStyle = "#ffb77c66"; ctx.lineWidth = 1;
  ctx.beginPath();
  for (const side of [-1, 1]) {
    ctx.moveTo(side * 63, -17); ctx.lineTo(side * 63, 17);
    ctx.moveTo(side * 69, 0); ctx.lineTo(side * 58, 0);
  }
  ctx.stroke();
  ctx.fillStyle = "#ffb77c";
  ctx.beginPath(); ctx.moveTo(-6, -62); ctx.lineTo(6, -62); ctx.lineTo(0, -56); ctx.fill();
  ctx.font = '12px "Segoe UI",sans-serif'; ctx.textAlign = "center";
  ctx.fillText(`${Math.round(distance)} u`, 0, 76);
  ctx.restore();
}
export function drawMotionFeedback(ctx, a, time, origin, ended) {
  if (ended || a.hp <= 0) return;
  ctx.save();
  if (a.boosting) {
    // Deterministic, soft edge streaks; strongest during ignition.
    const strength = .05 + .09 * Math.exp(-(a.boostAge || 0) * 4);
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 28; i++) {
      const angle = i * 2.39996323;
      const phase = (time * 1.5 + i * .61803399) % 1;
      const dx = Math.cos(angle), dy = Math.sin(angle);
      const edge = Math.min(1040 / Math.max(.01, Math.abs(dx)), 630 / Math.max(.01, Math.abs(dy)));
      const r = edge * (.72 + phase * .3);
      ctx.strokeStyle = `rgba(195,233,249,${strength * Math.sin(phase * Math.PI)})`;
      ctx.beginPath();
      ctx.moveTo(origin.x + dx * r, origin.y + dy * r);
      ctx.lineTo(origin.x + dx * (r + 45 + phase * 65), origin.y + dy * (r + 45 + phase * 65));
      ctx.stroke();
    }
  }
  if (a.stun) {
    // Solid yellow geometry, slow 1.5 Hz blink, without shaking the camera.
    const down = a.stun === "down", lit = Math.sin(time * Math.PI * 3) > -.25;
    ctx.fillStyle = lit ? "#ffce24" : "#856b15";
    const thick = down ? 12 : 5, length = down ? 250 : 110;
    for (const x of [0, 1920]) for (const y of [0, 1080]) {
      ctx.fillRect(x ? x-length : 0, y ? y-thick : 0, length, thick);
      ctx.fillRect(x ? x-thick : 0, y ? y-length : 0, thick, length);
    }
    if (down) {
      for (const x of [22, 1888]) for (let y=420; y<660; y+=30) ctx.fillRect(x,y,10,18);
    }
  }
  ctx.restore();
}

export function lockViewPan(x=0,y=0) {
  const k=.32/(1-.32), clamp=(v,a,b)=>Math.max(a,Math.min(b,Number.isFinite(v)?v:0));
  return {x:clamp(x,-960/MIN_ZOOM*k,960/MIN_ZOOM*k),y:clamp(y,-640/MIN_ZOOM*k,440/MIN_ZOOM*k)};
}
export function inLockView(actor,target,pan={x:0,y:0}) {
  const p=lockViewPan(pan.x,pan.y),x=(target.x-actor.x-p.x)*MIN_ZOOM+960,y=(target.y-actor.y-p.y)*MIN_ZOOM+640;
  return x>=0&&x<=1920&&y>=0&&y<=1080;
}

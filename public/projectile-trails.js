import { unitData } from "./catalog.js";
import { TUNING } from "./simulation.js";
// World-space history preserves curved missile paths and survives projectile removal.
export class ProjectileTrails {
  records = new Map();
  lastTime = -Infinity;
  constructor(data, images) {
    Object.assign(this, { data, images });
  }
  clear() {
    this.records.clear();
    this.lastTime = -Infinity;
  }
  update(projectiles, time, elapsed = 0) {
    if (time < this.lastTime - 0.5) this.clear();
    time = Math.max(time, this.lastTime);
    this.lastTime = time;
    for (const p of projectiles) {
      const config = unitData(this.data, p).weapons[p.slot]?.projectile;
      if (!config?.trail) continue;
      const distance =
        Math.min(typeof p.id==="string"?0:elapsed, p.life) * p.speed +
        (config.forwardOffset || 0) * TUNING.scale;
      const point = {
        x: p.x + Math.cos(p.angle) * distance,
        y: p.y + Math.sin(p.angle) * distance,
        t: time,
      };
      let record = this.records.get(p.id);
      if (!record) {
        const age = Math.max(0, Math.min(0.02, time - (p.t ?? time)));
        record = {
          trail: config.trail,
          points: [
            {
              x: point.x - Math.cos(p.angle) * p.speed * age,
              y: point.y - Math.sin(p.angle) * p.speed * age,
              t: time - age,
            },
          ],
        };
        this.records.set(p.id, record);
      }
      const last = record.points.at(-1);
      if (time-last.t >= 1/60-1e-6 && Math.hypot(point.x - last.x, point.y - last.y) > 0.1)
        record.points.push(point);
      if (record.points.length > 64)
        record.points.splice(0, record.points.length - 64);
    }
    for (const [id, record] of this.records) {
      const cutoff = time - record.trail.lifetime;
      while (record.points.length > 1 && record.points[1].t < cutoff)
        record.points.shift();
      if (record.points.at(-1).t < cutoff) this.records.delete(id);
    }
  }
  draw(ctx, projectiles, time, elapsed = 0, crowded = false) {
    if (crowded) {
      // Short tracers are straight streaks. Batch by material instead of submitting
      // several textured quads per bullet for every frame of automatic fire.
      const paths = new Map();
      const curved = [];
      for (const p of projectiles) {
        const cfg = unitData(this.data,p).weapons[p.slot]?.projectile;
        const trail = cfg?.trail;
        if (trail?.kind !== "tracer") { curved.push(p); continue; }
        let path = paths.get(trail);
        if (!path) { path = new Path2D(); paths.set(trail,path); }
        const dx = Math.cos(p.angle), dy = Math.sin(p.angle);
        const offset = Math.min(elapsed,p.life)*p.speed + (cfg.forwardOffset||0)*TUNING.scale;
        const x = p.x+dx*offset, y = p.y+dy*offset;
        const length = Math.min(trail.lifetime, Math.max(.008,time-p.t))*p.speed;
        path.moveTo(x-dx*length,y-dy*length); path.lineTo(x,y);
      }
      ctx.save();
      for (const [trail,path] of paths) {
        ctx.strokeStyle=trail.color; ctx.globalAlpha=trail.alpha; ctx.lineWidth=trail.width;
        ctx.stroke(path);
      }
      ctx.restore();
      projectiles=curved;
    }
    this.update(projectiles, time, elapsed);
    for (const { trail, points } of this.records.values()) {
      const image = this.images[trail.texture];
      if (!image) continue;
      const stride = Math.max(1,Math.ceil((points.length-1)/(crowded?4:8)));
      for (let i = 0; i < points.length-1; i += stride) {
        const a = points[i],
          b = points[Math.min(points.length-1,i+stride)],
          age = Math.max(0, time - (a.t + b.t) / 2);
        const fade = Math.max(0, 1 - age / trail.lifetime);
        if (!fade) continue;
        const length = Math.hypot(b.x - a.x, b.y - a.y);
        ctx.save();
        ctx.translate((a.x + b.x) / 2, (a.y + b.y) / 2);
        ctx.rotate(Math.atan2(b.y - a.y, b.x - a.x) + Math.PI / 2);
        ctx.globalAlpha *= trail.opaque ? 1 : trail.alpha * fade;
        ctx.imageSmoothingEnabled = true;
        if (trail.glow && !crowded) {
          ctx.globalCompositeOperation = "lighter";
          ctx.shadowColor = trail.color + "66";
          ctx.shadowBlur = trail.glow * 0.4;
        }
        const width =
          trail.width * (trail.kind === "smoke" ? 1 + 0.25 * fade : 1);
        ctx.drawImage(image, -width / 2, -length / 2 - 1, width, length + 2);
        ctx.restore();
      }
    }
  }
}

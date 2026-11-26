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
        Math.min(elapsed, p.life) * p.speed +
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
      if (time > last.t && Math.hypot(point.x - last.x, point.y - last.y) > 0.1)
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
  draw(ctx, projectiles, time, elapsed = 0) {
    this.update(projectiles, time, elapsed);
    for (const { trail, points } of this.records.values()) {
      const image = this.images[trail.texture];
      if (!image) continue;
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1],
          b = points[i],
          age = Math.max(0, time - (a.t + b.t) / 2);
        const fade = Math.max(0, 1 - age / trail.lifetime);
        if (!fade) continue;
        const length = Math.hypot(b.x - a.x, b.y - a.y);
        ctx.save();
        ctx.translate((a.x + b.x) / 2, (a.y + b.y) / 2);
        ctx.rotate(Math.atan2(b.y - a.y, b.x - a.x) + Math.PI / 2);
        ctx.globalAlpha *= trail.alpha * fade;
        ctx.imageSmoothingEnabled = true;
        if (trail.glow) {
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

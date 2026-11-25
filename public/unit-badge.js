// ProjectGreed role symbols retain their own colors, independently of team ID colors.
export const ROLE_STYLES = {
  general: ["\u2702\ufe0e", "#76baff", "#173e67"],
  support: ["\u270b\ufe0e", "#91efb3", "#1c503a"],
  raid: ["\u270a\ufe0e", "#ff9298", "#5d2935"],
  normal: ["\u25cf", "#c7d2dc", "#344451"],
};
export function drawRoleBadge(ctx, role, x, y, size = 20) {
  const [glyph, color, background] = ROLE_STYLES[role] || ROLE_STYLES.normal;
  ctx.save();
  ctx.fillStyle = background;
  ctx.fillRect(x, y, size, size);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, size - 1, size - 1);
  ctx.translate(x + size / 2, y + size / 2);
  if (role === "general") ctx.rotate(-Math.PI / 4);
  ctx.font = `${size * 0.75}px "Segoe UI Symbol", "Noto Sans Symbols 2", sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = color;
  ctx.fillText(glyph, 0, 0.5);
  ctx.restore();
}

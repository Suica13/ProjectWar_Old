export class TouchControls {
  input = {
    x: 0,
    y: 0,
    fire: false,
    boost: false,
    boostSystem:false,
    guard: false,
    reload: false,
    secondary: false,
    cycleSecondary:false,
    transform:false,
    skill: false,
    system: false,
    flight: false,
  };
  sticks = new Map();
  buttons = new Map();
  constructor({ canvas, layer, blocked, onChange, onAim, onLock, onAction }) {
    Object.assign(this, { canvas, layer, blocked, onChange, onAim, onLock, onAction });
    canvas.addEventListener("pointerdown", (e) => this.start(e));
    canvas.addEventListener("pointermove", (e) => this.move(e));
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"])
      canvas.addEventListener(type, (e) => this.end(e.pointerId));
    for (const button of layer.querySelectorAll("[data-touch-action]")) {
      button.addEventListener("pointerdown", (e) => {
        if (this.blocked() || this.buttons.has(button) || e.button > 0) return;
        e.preventDefault();
        this.buttons.set(button, e.pointerId);
        button.setPointerCapture(e.pointerId);
        button.classList.add("held");
        const action = button.dataset.touchAction;
        if (action === "lock") this.onLock();
        else if (["cycleMain","map","zoomIn","zoomOut","training"].includes(action)) this.onAction?.(action);
        else this.input[action] = true;
        this.onChange();
      });
      const release = (e) => {
        if (this.buttons.get(button) !== e.pointerId) return;
        this.buttons.delete(button);
        button.classList.remove("held");
        if (button.dataset.touchAction !== "lock")
          this.input[button.dataset.touchAction] = false;
        if (button.hasPointerCapture(e.pointerId))
          button.releasePointerCapture(e.pointerId);
        this.onChange();
      };
      for (const type of ["pointerup", "pointercancel", "lostpointercapture"])
        button.addEventListener(type, release);
    }
    window.addEventListener("blur", () => this.clear());
    window.addEventListener("resize", () => this.clear());
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) this.clear();
    });
  }
  point(e) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) * (Number(this.canvas.dataset.logicalWidth)||1920)) / rect.width,
      y: ((e.clientY - rect.top) * (Number(this.canvas.dataset.logicalHeight)||1080)) / rect.height,
    };
  }
  overUI(e) {
    const p = this.point(e);
    // Radar is drawn directly into the canvas, including its caption.
    if (p.x >= 44 && p.x <= 294 && p.y >= 36 && p.y <= 316) return true;
    return [
      ...document.querySelectorAll(
        ".telemetry,.weapons,.heat,.mission,#chat,#radar,#radarPanel,#menuButton,#target",
      ),
    ].some((el) => {
      if (!el.getClientRects().length) return false;
      const r = el.getBoundingClientRect();
      return (
        e.clientX >= r.left &&
        e.clientX <= r.right &&
        e.clientY >= r.top &&
        e.clientY <= r.bottom
      );
    });
  }
  start(e) {
    if (e.pointerType === "mouse" || this.layer.hidden || this.blocked())
      return;
    // Suppress compatibility mouse events: aiming must never pull the trigger.
    e.preventDefault();
    if (this.overUI(e)) return;
    const origin = this.point(e),
      side = origin.x < (Number(this.canvas.dataset.logicalWidth)||1920)/2 ? "move" : "aim";
    if ([...this.sticks.values()].some((stick) => stick.side === side)) return;
    const pad = this.layer.querySelector(
      side === "move" ? "#movePad" : "#aimPad",
    );
    pad.style.left = `${origin.x}px`;
    pad.style.top = `${origin.y}px`;
    this.sticks.set(e.pointerId, { side, origin, pad, active: false });
    this.canvas.setPointerCapture(e.pointerId);
  }
  move(e) {
    const stick = this.sticks.get(e.pointerId);
    if (!stick) return;
    e.preventDefault();
    if (this.blocked()) {
      this.clear();
      return;
    }
    const p = this.point(e),
      dx = p.x - stick.origin.x,
      dy = p.y - stick.origin.y;
    const distance = Math.hypot(dx, dy),
      scale = this.canvas.getBoundingClientRect().width / (Number(this.canvas.dataset.logicalWidth)||1920);
    const deadzone = Math.max(8, 4 / scale),
      radius = 100;
    if (distance > deadzone) stick.active = true;
    stick.pad.hidden = !stick.active;
    const limit = Math.max(1, distance / 68);
    stick.pad.firstElementChild.style.transform = `translate(${dx / limit}px,${dy / limit}px)`;
    if (stick.side === "move") {
      const amount = Math.min(
        1,
        Math.max(0, (distance - deadzone) / (radius - deadzone)),
      );
      this.input.x = distance ? (dx / distance) * amount : 0;
      this.input.y = distance ? (dy / distance) * amount : 0;
    } else if (distance > deadzone) this.onAim(Math.atan2(dy, dx));
    this.onChange();
  }
  end(pointer) {
    const stick = this.sticks.get(pointer);
    if (!stick) return;
    this.sticks.delete(pointer);
    stick.pad.hidden = true;
    stick.pad.firstElementChild.style.removeProperty("transform");
    if (stick.side === "move") this.input.x = this.input.y = 0;
    if (this.canvas.hasPointerCapture(pointer))
      this.canvas.releasePointerCapture(pointer);
    this.onChange();
  }
  clear() {
    for (const pointer of [...this.sticks.keys()]) this.end(pointer);
    for (const [button, pointer] of this.buttons) {
      button.classList.remove("held");
      if (button.hasPointerCapture(pointer))
        button.releasePointerCapture(pointer);
    }
    this.buttons.clear();
    for (const key of Object.keys(this.input))
      this.input[key] = key === "x" || key === "y" ? 0 : false;
    this.onChange();
  }
}

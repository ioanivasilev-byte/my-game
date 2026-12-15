/** Keyboard + mouse input with pointer lock. */
export class Input {
  readonly keys = new Set<string>();
  private pressed = new Set<string>();
  mouseDX = 0;
  mouseDY = 0;
  wheel = 0;
  buttons = [false, false, false];
  private clicked = [false, false, false];
  locked = false;
  enabled = false;
  onLockChange: ((locked: boolean) => void) | null = null;

  constructor(private readonly element: HTMLElement) {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('wheel', this.onWheel, { passive: true });
    window.addEventListener('blur', this.reset);
    window.addEventListener('contextmenu', (e) => {
      if (this.enabled) e.preventDefault();
    });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === this.element;
      if (!this.locked) this.reset();
      this.onLockChange?.(this.locked);
    });
  }

  requestLock() {
    if (document.pointerLockElement === this.element) return;
    const p = this.element.requestPointerLock() as unknown as Promise<void> | undefined;
    if (p && typeof p.catch === 'function') p.catch(() => {});
  }

  exitLock() {
    if (document.pointerLockElement) document.exitPointerLock();
  }

  private onKeyDown = (e: KeyboardEvent) => {
    if (!this.enabled) return;
    if (['Space', 'Tab', 'ControlLeft', 'KeyW', 'KeyS', 'KeyA', 'KeyD', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
    if (!this.keys.has(e.code)) this.pressed.add(e.code);
    this.keys.add(e.code);
  };
  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };
  private onMouseMove = (e: MouseEvent) => {
    if (!this.locked) return;
    this.mouseDX += e.movementX;
    this.mouseDY += e.movementY;
  };
  private onMouseDown = (e: MouseEvent) => {
    if (!this.locked) return;
    if (e.button < 3) {
      this.buttons[e.button] = true;
      this.clicked[e.button] = true;
    }
  };
  private onMouseUp = (e: MouseEvent) => {
    if (e.button < 3) this.buttons[e.button] = false;
  };
  private onWheel = (e: WheelEvent) => {
    if (this.locked) this.wheel += Math.sign(e.deltaY);
  };
  reset = () => {
    this.keys.clear();
    this.pressed.clear();
    this.buttons = [false, false, false];
    this.clicked = [false, false, false];
    this.mouseDX = this.mouseDY = 0;
    this.wheel = 0;
  };

  down(code: string) {
    return this.keys.has(code);
  }
  /** True once per physical key press. */
  justPressed(code: string) {
    return this.pressed.has(code);
  }
  justClicked(btn: number) {
    return this.clicked[btn];
  }
  /** Call at end of each frame. */
  endFrame() {
    this.pressed.clear();
    this.clicked = [false, false, false];
    this.mouseDX = this.mouseDY = 0;
    this.wheel = 0;
  }
}

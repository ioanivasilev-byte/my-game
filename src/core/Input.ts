import { IS_TOUCH } from './Device';
import { settings } from './Settings';

/** Keyboard + mouse input with pointer lock, plus the on-screen controls of touch devices. */
export class Input {
  /** Touch device: there is no pointer lock, the on-screen controls feed this class instead. */
  readonly touch = IS_TOUCH;
  /** Analog movement from the on-screen stick: x right, y forward, length up to 1. */
  stickX = 0;
  stickY = 0;
  stickActive = false;
  /** Trigger pulled by the automatic fire of the touch controls. */
  autoFire = false;
  /** Keys latched by a press instead of being held (crouch / sprint in toggle mode). */
  private latched = new Set<string>();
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
    window.addEventListener('touchstart', this.onTouchStart, { capture: true, passive: true });
    window.addEventListener('touchend', this.onTouchStart, { capture: true, passive: true });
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
    if (this.touch) {
      if (!this.locked) {
        this.locked = true;
        this.onLockChange?.(true);
      }
      return;
    }
    if (document.pointerLockElement === this.element) return;
    const p = this.element.requestPointerLock() as unknown as Promise<void> | undefined;
    if (p && typeof p.catch === 'function') p.catch(() => {});
  }

  exitLock() {
    if (this.touch) {
      if (this.locked) {
        this.locked = false;
        this.reset();
        this.onLockChange?.(false);
      }
      return;
    }
    if (document.pointerLockElement) document.exitPointerLock();
  }

  // ---- on-screen controls (touch) ----
  /** Hold or release a virtual key (same codes as the keyboard). */
  setKey(code: string, down: boolean) {
    if (!this.enabled) return;
    if (down) {
      if (!this.keys.has(code)) this.pressed.add(code);
      this.keys.add(code);
    } else this.keys.delete(code);
  }
  /** A single press of a virtual key. */
  tap(code: string) {
    if (!this.enabled) return;
    this.pressed.add(code);
  }
  setButton(i: number, down: boolean) {
    if (!this.enabled) return;
    if (down && !this.buttons[i]) this.clicked[i] = true;
    this.buttons[i] = down;
  }
  /** Look by a finger drag, in mouse-equivalent pixels. */
  addLook(dx: number, dy: number) {
    if (!this.enabled || !this.locked) return;
    this.mouseDX += dx;
    this.mouseDY += dy;
  }
  setStick(x: number, y: number, active: boolean) {
    this.stickX = x;
    this.stickY = y;
    this.stickActive = active;
  }

  /** Let go of every key, button and the stick (e.g. when a text field takes the keyboard). */
  releaseAll() {
    this.keys.clear();
    this.latched.clear();
    this.autoFire = false;
    this.pressed.clear();
    for (let i = 0; i < this.buttons.length; i++) this.buttons[i] = false;
    this.setStick(0, 0, false);
  }

  private onKeyDown = (e: KeyboardEvent) => {
    if (!this.enabled) return;
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
    if (['Space', 'Tab', 'ControlLeft', 'KeyW', 'KeyS', 'KeyA', 'KeyD', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
    if (e.repeat && this.toggles(e.code)) return;
    if (this.toggles(e.code)) {
      if (this.latched.has(e.code)) {
        this.latched.delete(e.code);
        this.keys.delete(e.code);
        return;
      }
      this.latched.add(e.code);
    } else if (e.code === 'Space') this.unlatch('KeyC', 'ControlLeft', 'ControlRight');
    if (!this.keys.has(e.code)) this.pressed.add(e.code);
    this.keys.add(e.code);
  };
  private onKeyUp = (e: KeyboardEvent) => {
    // letting go of forward ends a latched sprint
    if (e.code === 'KeyW') this.unlatch('ShiftLeft', 'ShiftRight');
    if (this.latched.has(e.code)) return;
    this.keys.delete(e.code);
  };
  private toggles(code: string) {
    const s = settings.get();
    if (code === 'KeyC' || code === 'ControlLeft' || code === 'ControlRight') return s.crouchMode === 'toggle';
    if (code === 'ShiftLeft' || code === 'ShiftRight') return s.sprintMode === 'toggle';
    return false;
  }
  private unlatch(...codes: string[]) {
    for (const c of codes) if (this.latched.delete(c)) this.keys.delete(c);
  }
  private onMouseMove = (e: MouseEvent) => {
    if (!this.locked || this.emulated()) return;
    this.mouseDX += e.movementX;
    this.mouseDY += e.movementY;
  };
  /** Time of the last touch: browsers fire emulated mouse events after taps, which must not pull the trigger. */
  private lastTouch = -1e9;
  private onTouchStart = () => {
    this.lastTouch = performance.now();
  };
  private emulated() {
    return performance.now() - this.lastTouch < 1500;
  }
  private onMouseDown = (e: MouseEvent) => {
    if (!this.locked || this.emulated()) return;
    if (e.button < 3) {
      this.buttons[e.button] = e.button === 2 && settings.get().aimMode === 'toggle' ? !this.buttons[2] : true;
      this.clicked[e.button] = true;
    }
  };
  private onMouseUp = (e: MouseEvent) => {
    if (this.emulated()) return;
    if (e.button === 2 && settings.get().aimMode === 'toggle') return;
    if (e.button < 3) this.buttons[e.button] = false;
  };
  private onWheel = (e: WheelEvent) => {
    if (this.locked) this.wheel += Math.sign(e.deltaY);
  };
  reset = () => {
    this.keys.clear();
    this.latched.clear();
    this.autoFire = false;
    this.pressed.clear();
    this.buttons = [false, false, false];
    this.clicked = [false, false, false];
    this.mouseDX = this.mouseDY = 0;
    this.wheel = 0;
    this.stickX = this.stickY = 0;
    this.stickActive = false;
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

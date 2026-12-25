import { IS_TOUCH } from './Device';
import { settings } from './Settings';
import { logicalKey } from './Keys';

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
    const code = logicalKey(e.code);
    if (!code) return;
    e.preventDefault();
    this.press(code, e.repeat);
  };
  private press(code: string, repeat = false) {
    if (code === 'Mouse0' || code === 'Mouse2') {
      if (!repeat && this.locked) this.pull(code === 'Mouse0' ? 0 : 2);
      return;
    }
    if (repeat && this.toggles(code)) return;
    if (this.toggles(code)) {
      if (this.latched.has(code)) {
        this.latched.delete(code);
        this.keys.delete(code);
        return;
      }
      this.latched.add(code);
    } else if (code === 'Space') this.unlatch('KeyC');
    if (!this.keys.has(code)) this.pressed.add(code);
    this.keys.add(code);
  }
  private release(code: string) {
    if (code === 'Mouse0') this.buttons[0] = false;
    else if (code === 'Mouse2') {
      if (settings.get().aimMode !== 'toggle') this.buttons[2] = false;
    } else {
      // letting go of forward ends a latched sprint
      if (code === 'KeyW') this.unlatch('ShiftLeft');
      if (!this.latched.has(code)) this.keys.delete(code);
    }
  }
  private pull(button: 0 | 2) {
    this.buttons[button] = button === 2 && settings.get().aimMode === 'toggle' ? !this.buttons[2] : true;
    this.clicked[button] = true;
  }
  private onKeyUp = (e: KeyboardEvent) => {
    this.release(logicalKey(e.code));
  };
  private toggles(code: string) {
    const s = settings.get();
    if (code === 'KeyC') return s.crouchMode === 'toggle';
    if (code === 'ShiftLeft') return s.sprintMode === 'toggle';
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
    const code = logicalKey('Mouse' + e.button);
    if (!code) return;
    // the side buttons would leave the page
    e.preventDefault();
    this.press(code);
  };
  private onMouseUp = (e: MouseEvent) => {
    if (this.emulated()) return;
    if (e.button > 2 && this.enabled) e.preventDefault();
    this.release(logicalKey('Mouse' + e.button));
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

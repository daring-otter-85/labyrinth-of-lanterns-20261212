// Keyboard and mouse, translated into three plain things the game understands:
// a held direction, named actions (pause, restart, mute...), and clicks in
// logical stage coordinates. The game itself never touches a DOM event.

const MOVE_KEYS = {
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
};

const ACTION_KEYS = {
  KeyP: 'toggle-pause',
  Escape: 'escape',
  KeyR: 'restart',
  KeyM: 'mute',
  KeyH: 'help',
  KeyF: 'fullscreen',
  Enter: 'confirm',
  Space: 'confirm',
  Digit1: 'difficulty-0',
  Digit2: 'difficulty-1',
  Digit3: 'difficulty-2',
};

export class Input {
  /**
   * handlers: { onAction(action), onClick(x, y), onMove(x, y), toStage(event) }
   * toStage converts a pointer event into logical 1280x800 coordinates.
   */
  constructor(canvas, handlers) {
    this.handlers = handlers;
    this.held = new Set();
    this.mouse = { x: -100, y: -100, down: false };

    window.addEventListener('keydown', (event) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (MOVE_KEYS[event.code] || event.code === 'Space' || event.code === 'Tab') {
        event.preventDefault();
      }
      if (event.repeat) return;
      if (MOVE_KEYS[event.code]) this.held.add(event.code);
      const action = ACTION_KEYS[event.code];
      if (action) this.handlers.onAction(action);
    });
    window.addEventListener('keyup', (event) => {
      this.held.delete(event.code);
    });
    window.addEventListener('blur', () => {
      this.held.clear();
      this.mouse.down = false;
    });

    canvas.addEventListener('pointermove', (event) => {
      const point = this.handlers.toStage(event);
      this.mouse.x = point.x;
      this.mouse.y = point.y;
      this.handlers.onMove(point.x, point.y);
    });
    canvas.addEventListener('pointerdown', (event) => {
      const point = this.handlers.toStage(event);
      this.mouse.x = point.x;
      this.mouse.y = point.y;
      this.mouse.down = true;
      this.handlers.onClick(point.x, point.y);
    });
    window.addEventListener('pointerup', () => {
      this.mouse.down = false;
    });
  }

  /** The currently held direction, each axis in [-1, 1]. */
  direction() {
    let dx = 0;
    let dy = 0;
    for (const code of this.held) {
      const step = MOVE_KEYS[code];
      if (step) {
        dx += step[0];
        dy += step[1];
      }
    }
    return { dx: Math.sign(dx), dy: Math.sign(dy) };
  }
}

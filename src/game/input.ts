// Global keyboard + mouse state, polled by the game loop.

const keys = new Set<string>();
const pressedOnce = new Set<string>();

export function initInput() {
  const down = (e: KeyboardEvent) => {
    // Don't hijack typing in leaderboard initials input
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (e.repeat) return;
    keys.add(e.code);
    pressedOnce.add(e.code);
  };
  const up = (e: KeyboardEvent) => keys.delete(e.code);
  const mouseDown = (e: MouseEvent) => {
    const target = e.target as HTMLElement | null;
    if (!target || target.tagName !== 'CANVAS') return;
    if (e.button === 0) pressedOnce.add('MouseLeft');
    if (e.button === 2) pressedOnce.add('MouseRight');
  };
  const contextMenu = (e: MouseEvent) => {
    const target = e.target as HTMLElement | null;
    if (target && target.tagName === 'CANVAS') e.preventDefault();
  };

  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  window.addEventListener('mousedown', mouseDown);
  window.addEventListener('contextmenu', contextMenu);
  return () => {
    window.removeEventListener('keydown', down);
    window.removeEventListener('keyup', up);
    window.removeEventListener('mousedown', mouseDown);
    window.removeEventListener('contextmenu', contextMenu);
    keys.clear();
    pressedOnce.clear();
  };
}

export function isDown(code: string): boolean {
  return keys.has(code);
}

/** True once per physical key/mouse press; consumed on read. */
export function consumePress(code: string): boolean {
  if (pressedOnce.has(code)) {
    pressedOnce.delete(code);
    return true;
  }
  return false;
}

export function clearFramePresses() {
  pressedOnce.clear();
}

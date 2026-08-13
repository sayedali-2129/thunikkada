/** Auto-scroll while dragging near the top/bottom edge of the viewport. */

const EDGE_PX = 90;
const MAX_SPEED = 36;

let rafId = 0;
let lastY = 0;
let active = false;

function getScrollElement(): HTMLElement {
  // Prefer nearest overflow scroll container under the pointer path if any,
  // otherwise the document scroller (admin product form scrolls the page).
  const main = document.querySelector('.admin-layout__main');
  if (main instanceof HTMLElement) {
    let el: HTMLElement | null = main;
    while (el) {
      const style = getComputedStyle(el);
      const canScroll =
        (style.overflowY === 'auto' || style.overflowY === 'scroll') &&
        el.scrollHeight > el.clientHeight + 1;
      if (canScroll) return el;
      el = el.parentElement;
    }
  }
  return (document.scrollingElement as HTMLElement) || document.documentElement;
}

function tick() {
  if (!active) return;

  const scroller = getScrollElement();
  const isDoc =
    scroller === document.documentElement ||
    scroller === document.body ||
    scroller === document.scrollingElement;

  const top = isDoc ? 0 : scroller.getBoundingClientRect().top;
  const bottom = isDoc
    ? window.innerHeight
    : scroller.getBoundingClientRect().bottom;

  let dy = 0;
  const distTop = lastY - top;
  const distBottom = bottom - lastY;

  if (distTop < EDGE_PX) {
    const t = Math.max(0, Math.min(1, 1 - distTop / EDGE_PX));
    dy = -MAX_SPEED * t;
  } else if (distBottom < EDGE_PX) {
    const t = Math.max(0, Math.min(1, 1 - distBottom / EDGE_PX));
    dy = MAX_SPEED * t;
  }

  if (dy !== 0) {
    scroller.scrollTop += dy;
  }

  rafId = requestAnimationFrame(tick);
}

function onDragOver(e: DragEvent) {
  lastY = e.clientY;
  // Keep dragover events firing near edges (required for HTML5 DnD)
  e.preventDefault();
}

function onPointerMove(e: PointerEvent) {
  lastY = e.clientY;
}

/** Call from dragstart when a reorder drag begins. */
export function startDragAutoScroll() {
  if (active) return;
  active = true;
  lastY = window.innerHeight / 2;
  // Capture phase so we still get events over inputs / nested UI
  window.addEventListener('dragover', onDragOver, true);
  window.addEventListener('pointermove', onPointerMove, { passive: true });
  rafId = requestAnimationFrame(tick);
}

/** Call from dragend / drop. */
export function stopDragAutoScroll() {
  active = false;
  cancelAnimationFrame(rafId);
  rafId = 0;
  window.removeEventListener('dragover', onDragOver, true);
  window.removeEventListener('pointermove', onPointerMove);
}

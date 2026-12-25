import { whenIdle } from './idle.js';
import { drawPriceChart, measurePriceChart } from './price-chart-static.js';

const POINTER_EVENTS = ['pointerenter', 'pointermove', 'pointerdown', 'click'];

/**
 * Shows the price history on `canvas`: first as a static drawing, then, as soon as somebody points at it, as the
 * Chart.js chart with its tooltips and legend. Both look the same. Returns a function that removes it.
 */
export function mountPriceChart(canvas, history) {
  let removed = false;
  let chart = null;
  let loading = null;
  let pending = null;

  const redraw = () => {
    if (!removed && !loading && !drawPriceChart(canvas, history)) activate();
  };

  // The first drawing is split over two idle moments, so that it is never part of a frame that answers a tap.
  let drawn = false;
  let waiting = false;
  const resizes = new ResizeObserver(() => {
    if (drawn) redraw();
    if (waiting) return;
    waiting = true;
    whenIdle(() => {
      measurePriceChart(canvas, history);
      whenIdle(() => {
        drawn = true;
        redraw();
      });
    });
  });

  const onPointer = (event) => {
    // Keeps the latest position, but a click (on a legend entry) must not be lost to a later move.
    const { clientX, clientY } = event;
    pending = { clientX, clientY, clicked: event.type === 'click' || pending?.clicked };
    activate();
  };

  function activate() {
    loading ??= import('./price-chart.js').then(({ createPriceChart }) => {
      if (removed) return;
      stopWatching();
      chart = createPriceChart(canvas, history);
      if (pending) {
        const { clientX, clientY, clicked } = pending;
        const replay = (type) => canvas.dispatchEvent(new MouseEvent(type, { clientX, clientY, bubbles: true }));
        replay('mousemove');
        if (clicked) replay('click');
      }
    });
    loading.catch(() => {
      // Offline, for example: the drawing stays, and the next contact tries again.
      loading = null;
      if (!removed) drawPriceChart(canvas, history);
    });
  }

  function stopWatching() {
    resizes.disconnect();
    for (const type of POINTER_EVENTS) canvas.removeEventListener(type, onPointer);
  }

  for (const type of POINTER_EVENTS) canvas.addEventListener(type, onPointer);
  resizes.observe(canvas);

  return () => {
    removed = true;
    stopWatching();
    chart?.destroy();
  };
}

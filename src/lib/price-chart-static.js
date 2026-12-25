// Draws the price history exactly as Chart.js does with the options in price-chart.js, in a fraction of the time and
// size. Chart.js itself is only loaded when somebody points at the chart.

const FONT = "normal 12px 'Helvetica Neue', 'Helvetica', 'Arial', sans-serif";
const LINE_HEIGHT = 14.4;
const LABEL_COLOR = '#7b6f63';
const LEGEND_HEIGHT = 32;
const LEGEND_PADDING = 10;
const TICK = 8;
const TICK_PADDING = 3;
const TOP = LINE_HEIGHT / 2 + TICK_PADDING;
const TENSION = 0.35;
const STEEP = (50 * Math.PI) / 180;

const PRICE = { label: 'Price (USD)', border: '#b4552d', background: 'rgba(180, 85, 45, 0.12)' };
const DEMAND = { label: 'Demand index', border: '#7d8a6d', background: 'rgba(0,0,0,0.1)' };

function niceStep(range) {
  const rounded = Math.round(range);
  const value = Math.abs(range - rounded) < range / 1000 ? rounded : range;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const fraction = value / magnitude;
  return (fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10) * magnitude;
}

function priceTicks(prices) {
  const low = Math.min(...prices);
  const high = Math.max(...prices);
  let step = niceStep((high - low) / 10);
  const spaces = Math.ceil(high / step) - Math.floor(low / step);
  if (spaces > 10) step = niceStep((spaces * step) / 10);
  const first = Math.floor(low / step);
  const last = Math.ceil(high / step);
  return Array.from({ length: last - first + 1 }, (_, index) => Number(((first + index) * step).toFixed(6)));
}

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

/** Cubic segments through the points; same smoothing and clamping as Chart.js' default interpolation. */
function traceCurve(ctx, points, area) {
  const controls = points.map((point, index) => {
    const before = points[Math.max(index - 1, 0)];
    const after = points[Math.min(index + 1, points.length - 1)];
    const toBefore = Math.hypot(point.x - before.x, point.y - before.y);
    const toAfter = Math.hypot(after.x - point.x, after.y - point.y);
    const back = (TENSION * toBefore) / (toBefore + toAfter);
    const forth = (TENSION * toAfter) / (toBefore + toAfter);
    const x = (value) => clamp(value, area.left, area.right);
    const y = (value) => clamp(value, area.top, area.bottom);
    return {
      inX: x(point.x - back * (after.x - before.x)),
      inY: y(point.y - back * (after.y - before.y)),
      outX: x(point.x + forth * (after.x - before.x)),
      outY: y(point.y + forth * (after.y - before.y)),
    };
  });
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i += 1) {
    ctx.bezierCurveTo(controls[i - 1].outX, controls[i - 1].outY, controls[i].inX, controls[i].inY, points[i].x, points[i].y);
  }
}

const DEMANDS = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
const measured = new WeakMap();

/** Label sizes, measured once per history. The first time, that takes about as long as the drawing itself. */
export function measurePriceChart(canvas, history) {
  if (!measured.has(history)) {
    const ctx = canvas.getContext('2d');
    ctx.font = FONT;
    const widthOf = (text) => ctx.measureText(text).width;
    const widest = (texts) => Math.max(...texts.map(widthOf));
    const months = history.map((point) => point.label);
    const prices = priceTicks(history.map((point) => point.price));
    measured.set(history, {
      months,
      prices,
      monthWidth: widest(months),
      priceWidth: widest(prices.map((price) => `$${price}`)),
      demandWidth: widest(DEMANDS.map(String)),
      legendWidths: [widthOf(PRICE.label), widthOf(DEMAND.label)],
    });
  }
  return measured.get(history);
}

/** Returns false, without drawing, for sizes that need Chart.js' full layout. */
export function drawPriceChart(canvas, history) {
  const { width, height } = canvas.getBoundingClientRect();
  const ratio = window.devicePixelRatio || 1;
  const ctx = canvas.getContext('2d');
  ctx.font = FONT;
  const { months, prices, monthWidth, priceWidth, demandWidth, legendWidths } = measurePriceChart(canvas, history);
  const left = priceWidth + TICK + 2 * TICK_PADDING;
  const right = width - demandWidth - TICK - 2 * TICK_PADDING;
  const spacing = (right - left) / (months.length - 1);
  const legend = [PRICE, DEMAND].map((item, index) => ({ ...item, width: 18 + legendWidths[index] }));
  const legendWidth = legend[0].width + legend[1].width + 2 * LEGEND_PADDING;

  // Month labels are either flat or, when there is no room, at 50 degrees.
  const flat = spacing > monthWidth + 6.5;
  const steep = spacing < 25.8;
  const visible = Math.floor((right - left) / ((LINE_HEIGHT + 3) / Math.sin(STEEP)) + 1);
  if (history.length !== 12 || (!flat && !steep) || visible < 6 || legendWidth > width || height < 200) return false;

  const angle = flat ? 0 : STEEP;
  const every = flat || visible >= months.length ? 1 : 2;
  const monthsHeight = Math.sin(angle) * monthWidth + Math.cos(angle) * LINE_HEIGHT + TICK + 2 * TICK_PADDING;
  const area = { left, right, top: TOP, bottom: height - LEGEND_HEIGHT - monthsHeight };
  const x = (index) => left + index * spacing;
  const scaleY = (low, high) => (value) => area.bottom - ((value - low) / (high - low)) * (area.bottom - area.top);
  const priceY = scaleY(prices[0], prices[prices.length - 1]);
  const demandY = scaleY(0, 100);

  // Setting the size clears the canvas and resets its state.
  canvas.width = Math.round(width * ratio * 10) / 10;
  canvas.height = Math.round(height * ratio * 10) / 10;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

  const crisp = (value) => Math.round((value - 0.5) * ratio) / ratio + 0.5;
  const line = (color, x1, y1, x2, y2) => {
    ctx.lineWidth = 1;
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  };
  const edge = (value, direction) => crisp(value) + direction / 2;
  const label = (text, align, atX, atY, offsetY = 0, rotation = 0) => {
    ctx.save();
    ctx.translate(atX, atY);
    ctx.rotate(-rotation);
    ctx.font = FONT;
    ctx.fillStyle = LABEL_COLOR;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, offsetY);
    ctx.restore();
  };

  const gridColor = 'rgba(123, 111, 99, 0.14)';
  for (const price of prices) {
    const y = crisp(priceY(price));
    line(gridColor, edge(left, 1), y, right, y);
    line(gridColor, left - TICK, y, edge(left, -1), y);
  }

  ctx.font = FONT;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  let itemX = (LEGEND_PADDING + width - legendWidth) / 2;
  for (const item of legend) {
    const y = height - LEGEND_HEIGHT + 16;
    ctx.lineWidth = 2;
    ctx.fillStyle = item.background;
    ctx.strokeStyle = item.border;
    ctx.beginPath();
    ctx.arc(itemX + 6, y, 6 * Math.SQRT2, 0, 2 * Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#666';
    ctx.fillText(item.label, itemX + 18, y);
    itemX += item.width + LEGEND_PADDING;
  }

  const borderColor = 'rgba(0,0,0,0.1)';
  line(borderColor, edge(left, -1), crisp(area.bottom), edge(right, 1), crisp(area.bottom));
  for (let i = 0; i < months.length; i += every) {
    const y = area.bottom + TICK + TICK_PADDING;
    if (flat) label(months[i], 'center', x(i), y, LINE_HEIGHT / 2);
    else label(months[i], 'right', x(i) - Math.sin(angle) * (LINE_HEIGHT / 2), y, LINE_HEIGHT / 2, angle);
  }
  line(borderColor, crisp(left), edge(area.top, -1), crisp(left), edge(area.bottom, 1));
  for (const price of prices) label(`$${price}`, 'right', left - TICK - TICK_PADDING, priceY(price));
  line(borderColor, crisp(right), edge(area.top, -1), crisp(right), edge(area.bottom, 1));
  for (const demand of DEMANDS) label(String(demand), 'left', right + TICK + TICK_PADDING, demandY(demand));

  const curve = ({ border }, points, dash) => {
    ctx.lineWidth = 2;
    ctx.strokeStyle = border;
    ctx.setLineDash(dash);
    ctx.beginPath();
    traceCurve(ctx, points, area);
    ctx.stroke();
    ctx.setLineDash([]);
  };
  const demandPoints = history.map((point, index) => ({ x: x(index), y: demandY(point.demand) }));
  const pricePoints = history.map((point, index) => ({ x: x(index), y: priceY(point.price) }));

  ctx.save();
  ctx.beginPath();
  ctx.rect(left - 1, area.top, right - left + 2, area.bottom - area.top + 1);
  ctx.clip();
  curve(DEMAND, demandPoints, [5, 4]);
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.rect(left, area.top, right - left, area.bottom - area.top);
  ctx.clip();
  ctx.fillStyle = PRICE.background;
  ctx.beginPath();
  traceCurve(ctx, pricePoints, area);
  ctx.lineTo(right, area.bottom);
  ctx.lineTo(left, area.bottom);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  curve(PRICE, pricePoints, []);
  ctx.fillStyle = PRICE.background;
  for (const point of pricePoints) {
    ctx.beginPath();
    ctx.arc(point.x, point.y, 2, 0, 2 * Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  return true;
}

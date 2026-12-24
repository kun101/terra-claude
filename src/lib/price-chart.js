// Chart.js with only the pieces the price history chart needs. Loaded by price-chart-mount.js on first contact.
// price-chart-static.js draws the same picture: change both together.
import {
  CategoryScale,
  Chart,
  Filler,
  Legend,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Tooltip,
} from 'chart.js';

Chart.register(CategoryScale, Filler, Legend, LinearScale, LineController, LineElement, PointElement, Tooltip);

export function createPriceChart(canvas, history) {
  return new Chart(canvas, {
    type: 'line',
    data: {
      labels: history.map((point) => point.label),
      datasets: [
        {
          label: 'Price (USD)',
          data: history.map((point) => point.price),
          borderColor: '#b4552d',
          backgroundColor: 'rgba(180, 85, 45, 0.12)',
          fill: true,
          tension: 0.35,
          pointRadius: 2,
          borderWidth: 2,
          yAxisID: 'y',
        },
        {
          label: 'Demand index',
          data: history.map((point) => point.demand),
          borderColor: '#7d8a6d',
          borderDash: [5, 4],
          tension: 0.35,
          pointRadius: 0,
          borderWidth: 2,
          yAxisID: 'y1',
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { position: 'bottom', labels: { boxWidth: 12, usePointStyle: true } },
        tooltip: { backgroundColor: '#2f2a25', padding: 10 },
      },
      scales: {
        x: { grid: { display: false }, ticks: { color: '#7b6f63' } },
        y: {
          beginAtZero: false,
          ticks: { color: '#7b6f63', callback: (value) => `$${value}` },
          grid: { color: 'rgba(123, 111, 99, 0.14)' },
        },
        y1: {
          position: 'right',
          beginAtZero: true,
          max: 100,
          ticks: { color: '#7b6f63' },
          grid: { display: false },
        },
      },
    },
  });
}

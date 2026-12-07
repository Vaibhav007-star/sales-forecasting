import { DemandSurface3D } from '/static/js/surface3d.js';

let data = null;
let surf3d = null;
let fcChart = null;
let btChart = null;

async function init() {
  surf3d = new DemandSurface3D(
    document.getElementById('surf3d'),
    (msg) => { document.getElementById('hover3d').textContent = msg; }
  );

  data = await fetch('/api/forecasts').then((r) => r.json());
  document.getElementById('kpiOrders').textContent = data.total_orders.toLocaleString();
  document.getElementById('kpiDates').textContent = `${data.date_min} → ${data.date_max}`;
  document.getElementById('kpiRev').textContent = `$${Math.round(data.total_revenue).toLocaleString()}`;

  document.querySelectorAll('#catTabs button[data-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#catTabs button[data-cat]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      renderCategory(btn.dataset.cat);
    });
  });

  document.getElementById('themeBtn').addEventListener('click', () => {
    const cur = document.documentElement.getAttribute('data-theme');
    document.documentElement.setAttribute('data-theme', cur === 'dark' ? 'light' : 'dark');
  });

  renderCategory('All');
}

function renderCategory(cat) {
  const s = data.series[cat];
  document.getElementById('kpiRmse').textContent = `$${s.metrics.rmse.toLocaleString()}`;
  document.getElementById('kpiMae').textContent = `MAE $${s.metrics.mae.toLocaleString()} · R² ${s.metrics.r2}`;
  const fwdSum = s.forecast.reduce((acc, x) => acc + x.forecast, 0);
  document.getElementById('kpiFwd').textContent = `$${Math.round(fwdSum).toLocaleString()}`;

  surf3d.renderBars(data.surface_3d, cat);

  const histLabels = s.history.map((h) => h.date);
  const fcLabels = s.forecast.map((f) => f.date);
  const labels = [...histLabels, ...fcLabels];

  const histSeries = [...s.history.map((h) => h.sales), ...fcLabels.map(() => null)];
  const fcSeries = [...histLabels.map(() => null), ...s.forecast.map((f) => f.forecast)];
  const hiSeries = [...histLabels.map(() => null), ...s.forecast.map((f) => f.high_95)];
  const loSeries = [...histLabels.map(() => null), ...s.forecast.map((f) => f.low_95)];

  if (fcChart) fcChart.destroy();
  fcChart = new Chart(document.getElementById('fcChart'), {
    type: 'line',
    data: {
      labels,
      datasets: [
        { label: 'Actual Sales', data: histSeries, borderColor: '#22d3ee', tension: 0.25, pointRadius: 1.5 },
        { label: '12-Week Forecast', data: fcSeries, borderColor: '#34d399', borderDash: [5, 4], tension: 0.25 },
        { label: 'Upper 95%', data: hiSeries, borderColor: 'rgba(52,211,153,0.3)', pointRadius: 0, fill: '+1', backgroundColor: 'rgba(52,211,153,0.12)' },
        { label: 'Lower 95%', data: loSeries, borderColor: 'rgba(52,211,153,0.3)', pointRadius: 0 },
      ],
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      scales: { y: { ticks: { color: '#94a3b8' }, grid: { color: 'rgba(148,163,184,0.1)' } }, x: { ticks: { color: '#94a3b8', maxTicksLimit: 10 }, grid: { display: false } } },
    },
  });

  if (btChart) btChart.destroy();
  btChart = new Chart(document.getElementById('btChart'), {
    type: 'line',
    data: {
      labels: s.backtest.map((b) => b.date),
      datasets: [
        { label: 'Actual', data: s.backtest.map((b) => b.actual), borderColor: '#22d3ee', tension: 0.2 },
        { label: 'Predicted', data: s.backtest.map((b) => b.predicted), borderColor: '#f59e0b', tension: 0.2 },
      ],
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      scales: { y: { ticks: { color: '#94a3b8' }, grid: { color: 'rgba(148,163,184,0.1)' } }, x: { ticks: { color: '#94a3b8' }, grid: { display: false } } },
    },
  });
}

init();

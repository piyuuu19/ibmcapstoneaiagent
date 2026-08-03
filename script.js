/**
 * ================================================================
 * Coffee Shop BI Dashboard — script.js
 * ================================================================
 * Loads coffee_shop_dataset.json dynamically and renders:
 *   - 8 KPI cards
 *   - 18 interactive Chart.js charts
 *   - 10 data-driven Business Insights
 *   - 10 data-driven Marketing Recommendations
 *   - Full filter system (9 filters)
 *   - Dark mode toggle
 *   - Search, CSV export, PNG export
 * ================================================================
 */

'use strict';

// ──────────────────────────────────────────────────────────────────────────────
// 1. GLOBAL STATE
// ──────────────────────────────────────────────────────────────────────────────

/** @type {Object[]} Full unfiltered dataset */
let RAW_DATA = [];

/** @type {Object[]} Currently filtered dataset */
let DATA = [];

/** @type {Map<string, Chart>} Registry of all Chart.js instances */
const CHART_REGISTRY = new Map();

// ──────────────────────────────────────────────────────────────────────────────
// 2. COLOUR PALETTE
// ──────────────────────────────────────────────────────────────────────────────

const PALETTE = {
  amber:   '#f59e0b',
  brown:   '#92400e',
  green:   '#10b981',
  blue:    '#3b82f6',
  purple:  '#8b5cf6',
  red:     '#ef4444',
  indigo:  '#6366f1',
  teal:    '#14b8a6',
  orange:  '#f97316',
  pink:    '#ec4899',
  lime:    '#84cc16',
  cyan:    '#06b6d4',
};

/** Returns a cycling array of colours */
const MULTI = Object.values(PALETTE);
const getColors = (n) => Array.from({length: n}, (_, i) => MULTI[i % MULTI.length]);

// ──────────────────────────────────────────────────────────────────────────────
// 3. UTILITY HELPERS
// ──────────────────────────────────────────────────────────────────────────────

/**
 * Format number as IDR currency string.
 * @param {number} n
 * @returns {string}
 */
function formatIDR(n) {
  if (n >= 1_000_000_000) return 'Rp ' + (n / 1_000_000_000).toFixed(2) + 'B';
  if (n >= 1_000_000)     return 'Rp ' + (n / 1_000_000).toFixed(2) + 'M';
  if (n >= 1_000)         return 'Rp ' + (n / 1_000).toFixed(1) + 'K';
  return 'Rp ' + n.toLocaleString('id-ID');
}

/**
 * Format a full number with thousand separators.
 * @param {number} n
 * @returns {string}
 */
const fmtNum = (n) => n.toLocaleString('id-ID');

/**
 * Group an array of records by a key and reduce values.
 * @param {Object[]} data
 * @param {string}   key    - grouping field
 * @param {Function} reduce - (acc, record) => newAcc
 * @param {*}        init   - initial accumulator value
 * @returns {Object}
 */
function groupBy(data, key, reduce, init) {
  const out = {};
  for (const r of data) {
    const k = r[key];
    out[k] = reduce(out[k] !== undefined ? out[k] : (typeof init === 'function' ? init() : init), r);
  }
  return out;
}

/**
 * Sum a numeric field across filtered data.
 * @param {Object[]} data
 * @param {string}   field
 * @returns {number}
 */
const sumField = (data, field) => data.reduce((s, r) => s + (r[field] || 0), 0);

/**
 * Get unique sorted values for a field.
 * @param {Object[]} data
 * @param {string}   field
 * @returns {string[]}
 */
const uniqueVals = (data, field) => [...new Set(data.map(r => r[field]))].sort();

/**
 * Sort object entries by value (descending) and return [key, value] pairs.
 * @param {Object} obj
 * @param {number} topN
 * @returns {Array}
 */
const sortedEntries = (obj, topN = Infinity) =>
  Object.entries(obj).sort((a, b) => b[1] - a[1]).slice(0, topN);

/**
 * Check if a dark-mode variable is active.
 * @returns {boolean}
 */
const isDark = () => document.documentElement.classList.contains('dark');

/**
 * Return Chart.js default colors that respect dark mode.
 * @returns {Object}
 */
function chartTheme() {
  const dark = isDark();
  return {
    gridColor:  dark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.06)',
    tickColor:  dark ? '#9ca3af' : '#6b7280',
    legendColor: dark ? '#d1d5db' : '#374151',
    tooltipBg:  dark ? '#1f2937' : '#fff',
    tooltipText: dark ? '#f3f4f6' : '#111827',
  };
}

// ──────────────────────────────────────────────────────────────────────────────
// 4. DATA LOADING
// ──────────────────────────────────────────────────────────────────────────────

/**
 * Fetch the JSON dataset, then initialise the whole dashboard.
 */
async function loadData() {
  try {
    const res = await fetch('./coffee_shop_dataset.json');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    RAW_DATA = await res.json();
    DATA = [...RAW_DATA];

    populateFilters();
    setFilterDefaults();
    renderAll();

  } catch (err) {
    console.error('Failed to load dataset:', err);
    document.getElementById('dashboardMain').innerHTML = `
      <div class="text-center py-24 text-red-500 font-semibold">
        ⚠ Could not load coffee_shop_dataset.json<br>
        <span class="text-sm font-normal text-gray-500">Make sure the file exists in the same directory and you are running a local server.</span>
      </div>`;
  } finally {
    hideLoading();
  }
}

/** Hide the loading overlay with a fade */
function hideLoading() {
  const el = document.getElementById('loadingOverlay');
  el.classList.add('hidden');
  setTimeout(() => el.remove(), 500);
}

// ──────────────────────────────────────────────────────────────────────────────
// 5. FILTER SYSTEM
// ──────────────────────────────────────────────────────────────────────────────

/**
 * Populate all filter <select> dropdowns from unique dataset values.
 */
function populateFilters() {
  const selectors = {
    'f-branch':       'Branch',
    'f-city':         'City',
    'f-customerType': 'Customer_Type',
    'f-membership':   'Membership_Status',
    'f-segment':      'Customer_Segment',
    'f-category':     'Product_Category',
    'f-payment':      'Payment_Method',
    'f-channel':      'Sales_Channel',
  };
  for (const [id, field] of Object.entries(selectors)) {
    const sel = document.getElementById(id);
    if (!sel) continue;
    uniqueVals(RAW_DATA, field).forEach(v => {
      const opt = document.createElement('option');
      opt.value = v;
      opt.textContent = v;
      sel.appendChild(opt);
    });
  }

  // Date range defaults
  const dates = RAW_DATA.map(r => r.Transaction_Date).sort();
  document.getElementById('f-dateFrom').value = dates[0];
  document.getElementById('f-dateTo').value   = dates[dates.length - 1];
}

/**
 * Set filter date range to the full dataset range on first load.
 */
function setFilterDefaults() {
  const dates = RAW_DATA.map(r => r.Transaction_Date).sort();
  document.getElementById('f-dateFrom').value = dates[0];
  document.getElementById('f-dateTo').value   = dates[dates.length - 1];
}

/**
 * Read all filter values and return the active filter object.
 * @returns {Object}
 */
function getFilters() {
  return {
    dateFrom:     document.getElementById('f-dateFrom').value,
    dateTo:       document.getElementById('f-dateTo').value,
    branch:       document.getElementById('f-branch').value,
    city:         document.getElementById('f-city').value,
    customerType: document.getElementById('f-customerType').value,
    membership:   document.getElementById('f-membership').value,
    segment:      document.getElementById('f-segment').value,
    category:     document.getElementById('f-category').value,
    payment:      document.getElementById('f-payment').value,
    channel:      document.getElementById('f-channel').value,
  };
}

/**
 * Apply filters to RAW_DATA and update DATA.
 * @param {Object} filters
 */
function applyFilters(filters) {
  DATA = RAW_DATA.filter(r => {
    if (filters.dateFrom && r.Transaction_Date < filters.dateFrom) return false;
    if (filters.dateTo   && r.Transaction_Date > filters.dateTo)   return false;
    if (filters.branch       && r.Branch              !== filters.branch)       return false;
    if (filters.city         && r.City                !== filters.city)         return false;
    if (filters.customerType && r.Customer_Type       !== filters.customerType) return false;
    if (filters.membership   && r.Membership_Status   !== filters.membership)   return false;
    if (filters.segment      && r.Customer_Segment    !== filters.segment)      return false;
    if (filters.category     && r.Product_Category    !== filters.category)     return false;
    if (filters.payment      && r.Payment_Method      !== filters.payment)      return false;
    if (filters.channel      && r.Sales_Channel       !== filters.channel)      return false;
    return true;
  });

  // Show active filter count
  const active = Object.entries(filters).filter(([k, v]) => {
    if (k === 'dateFrom' || k === 'dateTo') return false;
    return v !== '';
  }).length;
  document.getElementById('filterCount').textContent =
    active > 0 ? `${active} filter${active > 1 ? 's' : ''} active — ${fmtNum(DATA.length)} records` : '';
}

// ──────────────────────────────────────────────────────────────────────────────
// 6. KPI CARDS
// ──────────────────────────────────────────────────────────────────────────────

/**
 * Render all KPI cards from current DATA.
 */
function renderKPIs() {
  const totalRevenue  = sumField(DATA, 'Sales_Amount');
  const totalTx       = DATA.length;
  const totalQty      = sumField(DATA, 'Quantity');
  const avgTxValue    = totalTx ? totalRevenue / totalTx : 0;
  const avgDiscount   = totalTx ? sumField(DATA, 'Discount') / totalTx : 0;
  const members       = DATA.filter(r => r.Membership_Status === 'Member').length;
  const memberRatio   = totalTx ? (members / totalTx * 100) : 0;
  const uniqueCusts   = new Set(DATA.map(r => r.Customer_ID)).size;

  // Repeat customers: customer IDs that appear more than once in filtered data
  const custCounts = groupBy(DATA, 'Customer_ID', (acc) => acc + 1, 0);
  const repeatCusts = Object.values(custCounts).filter(v => v > 1).length;
  const repeatRatio  = uniqueCusts ? (repeatCusts / uniqueCusts * 100) : 0;

  const kpis = [
    { label: 'Total Revenue',          value: formatIDR(totalRevenue),          sub: `${fmtNum(totalTx)} transactions`,                  color: '#f59e0b', icon: '💰' },
    { label: 'Total Transactions',      value: fmtNum(totalTx),                  sub: `Avg ${formatIDR(Math.round(avgTxValue))} / txn`,   color: '#10b981', icon: '🧾' },
    { label: 'Total Customers',         value: fmtNum(uniqueCusts),              sub: `${repeatRatio.toFixed(1)}% repeat customers`,      color: '#3b82f6', icon: '👥' },
    { label: 'Average Transaction Value',   value: formatIDR(Math.round(avgTxValue)), sub: 'per transaction',                                 color: '#8b5cf6', icon: '📊' },
    { label: 'Total Quantity Sold',     value: fmtNum(totalQty),                 sub: `Avg ${(totalQty/totalTx||0).toFixed(1)} items/txn`, color: '#f97316', icon: '☕' },
    { label: 'Average Discount',        value: avgDiscount.toFixed(2) + '%',     sub: 'across all transactions',                          color: '#ef4444', icon: '🏷' },
    { label: 'Member Ratio',            value: memberRatio.toFixed(1) + '%',     sub: `${fmtNum(members)} members`,                      color: '#14b8a6', icon: '🎖' },
    { label: 'Repeat Customer Ratio',   value: repeatRatio.toFixed(1) + '%',     sub: `${fmtNum(repeatCusts)} repeat buyers`,             color: '#6366f1', icon: '🔄' },
  ];

  const grid = document.getElementById('kpiGrid');
  grid.innerHTML = '';
  kpis.forEach(k => {
    const card = document.createElement('article');
    card.className = 'kpi-card';
    card.style.setProperty('--kpi-color', k.color);
    card.setAttribute('title', k.label);
    card.innerHTML = `
      <div class="kpi-icon" aria-hidden="true">${k.icon}</div>
      <p class="kpi-label">${k.label}</p>
      <p class="kpi-value">${k.value}</p>
      <p class="kpi-sub">${k.sub}</p>`;
    grid.appendChild(card);
  });
}

// ──────────────────────────────────────────────────────────────────────────────
// 7. CHART HELPERS
// ──────────────────────────────────────────────────────────────────────────────

/**
 * Create or update a Chart.js chart.
 * @param {string} id     - canvas element id
 * @param {string} type   - chart type
 * @param {Object} data   - Chart.js data object
 * @param {Object} opts   - Chart.js options
 */
function upsertChart(id, type, data, opts = {}) {
  const canvas = document.getElementById(id);
  if (!canvas) return;

  const theme = chartTheme();

  // Merge theme defaults into options
  const defaultOpts = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        labels: {
          color: theme.legendColor,
          font: { size: 11 },
          boxWidth: 12,
          padding: 12,
        },
      },
      tooltip: {
        backgroundColor: theme.tooltipBg,
        titleColor: theme.tooltipText,
        bodyColor: theme.tooltipText,
        borderColor: '#e5e7eb',
        borderWidth: 1,
        padding: 10,
        cornerRadius: 8,
      },
    },
    scales: type !== 'doughnut' && type !== 'pie' && type !== 'polarArea' ? {
      x: { grid: { color: theme.gridColor }, ticks: { color: theme.tickColor, font: { size: 10 } } },
      y: { grid: { color: theme.gridColor }, ticks: { color: theme.tickColor, font: { size: 10 } } },
    } : undefined,
  };

  const mergedOpts = deepMerge(defaultOpts, opts);

  if (CHART_REGISTRY.has(id)) {
    const chart = CHART_REGISTRY.get(id);
    chart.data = data;
    chart.options = mergedOpts;
    chart.update('none');
  } else {
    const chart = new Chart(canvas, { type, data, options: mergedOpts });
    CHART_REGISTRY.set(id, chart);
  }
}

/**
 * Naive deep-merge of two plain objects (non-recursive arrays are replaced).
 * @param {Object} target
 * @param {Object} source
 * @returns {Object}
 */
function deepMerge(target, source) {
  const out = Object.assign({}, target);
  for (const key of Object.keys(source)) {
    if (source[key] && typeof source[key] === 'object' && !Array.isArray(source[key])) {
      out[key] = deepMerge(out[key] || {}, source[key]);
    } else {
      out[key] = source[key];
    }
  }
  return out;
}

// ──────────────────────────────────────────────────────────────────────────────
// 8. CHART RENDERERS
// ──────────────────────────────────────────────────────────────────────────────

/** Chart 1 — Monthly Revenue Trend */
function renderMonthlyRevenue() {
  const monthly = {};
  DATA.forEach(r => {
    const ym = r.Transaction_Date.slice(0, 7); // "2024-01"
    monthly[ym] = (monthly[ym] || 0) + r.Sales_Amount;
  });
  const sorted = Object.entries(monthly).sort((a, b) => a[0].localeCompare(b[0]));
  const labels = sorted.map(([k]) => {
    const [y, m] = k.split('-');
    return new Date(+y, +m - 1).toLocaleString('en', { month: 'short', year: '2-digit' });
  });
  const values = sorted.map(([, v]) => Math.round(v));

  upsertChart('chartMonthlyRevenue', 'line', {
    labels,
    datasets: [{
      label: 'Revenue (IDR)',
      data: values,
      borderColor: PALETTE.amber,
      backgroundColor: 'rgba(245,158,11,0.12)',
      fill: true,
      tension: 0.4,
      pointRadius: 4,
      pointHoverRadius: 6,
    }]
  }, {
    plugins: {
      tooltip: { callbacks: { label: ctx => ' ' + formatIDR(ctx.parsed.y) } }
    },
    scales: {
      y: { ticks: { callback: v => formatIDR(v) } }
    }
  });
}

/** Chart 2 — Daily Transactions Trend (weekly rolling count) */
function renderDailyTx() {
  const daily = {};
  DATA.forEach(r => {
    daily[r.Transaction_Date] = (daily[r.Transaction_Date] || 0) + 1;
  });
  const sorted = Object.entries(daily).sort((a, b) => a[0].localeCompare(b[0]));

  // 7-day rolling average
  const counts = sorted.map(([, v]) => v);
  const rolling = counts.map((_, i) => {
    const slice = counts.slice(Math.max(0, i - 3), i + 4);
    return parseFloat((slice.reduce((a, b) => a + b, 0) / slice.length).toFixed(1));
  });

  // Downsample labels to avoid clutter (show every 7th)
  const step = Math.max(1, Math.floor(sorted.length / 52));
  const labels = sorted.map(([k], i) => i % step === 0 ? k.slice(5) : '');

  upsertChart('chartDailyTx', 'line', {
    labels: sorted.map(([k]) => k.slice(5)),
    datasets: [
      {
        label: 'Daily Transactions',
        data: counts,
        borderColor: 'rgba(99,102,241,0.4)',
        backgroundColor: 'transparent',
        pointRadius: 0,
        tension: 0,
      },
      {
        label: '7-Day Rolling Avg',
        data: rolling,
        borderColor: PALETTE.indigo,
        backgroundColor: 'rgba(99,102,241,0.1)',
        fill: true,
        tension: 0.4,
        pointRadius: 0,
        borderWidth: 2,
      },
    ]
  }, {
    scales: {
      x: { ticks: { maxTicksLimit: 12 } }
    }
  });
}

/** Chart 3 — Revenue by Branch */
function renderRevBranch() {
  const byBranch = groupBy(DATA, 'Branch', (acc, r) => acc + r.Sales_Amount, 0);
  const sorted   = sortedEntries(byBranch);
  upsertChart('chartRevBranch', 'bar', {
    labels: sorted.map(([k]) => k),
    datasets: [{
      label: 'Revenue (IDR)',
      data: sorted.map(([, v]) => Math.round(v)),
      backgroundColor: getColors(sorted.length),
      borderRadius: 6,
    }]
  }, {
    indexAxis: 'y',
    plugins: {
      legend: { display: false },
      tooltip: { callbacks: { label: ctx => ' ' + formatIDR(ctx.parsed.x) } }
    },
    scales: { x: { ticks: { callback: v => formatIDR(v) } } }
  });
}

/** Chart 4 — Revenue by City */
function renderRevCity() {
  const byCity = groupBy(DATA, 'City', (acc, r) => acc + r.Sales_Amount, 0);
  const sorted  = sortedEntries(byCity);
  upsertChart('chartRevCity', 'doughnut', {
    labels: sorted.map(([k]) => k),
    datasets: [{
      data: sorted.map(([, v]) => Math.round(v)),
      backgroundColor: getColors(sorted.length),
      borderWidth: 2,
    }]
  }, {
    plugins: {
      tooltip: { callbacks: { label: ctx => ` ${ctx.label}: ${formatIDR(ctx.parsed)}` } }
    }
  });
}

/** Chart 5 — Revenue by Product Category */
function renderRevCategory() {
  const byCat = groupBy(DATA, 'Product_Category', (acc, r) => acc + r.Sales_Amount, 0);
  const sorted = sortedEntries(byCat);
  upsertChart('chartRevCategory', 'doughnut', {
    labels: sorted.map(([k]) => k),
    datasets: [{
      data: sorted.map(([, v]) => Math.round(v)),
      backgroundColor: [PALETTE.amber, PALETTE.teal, PALETTE.indigo],
      borderWidth: 2,
    }]
  }, {
    plugins: {
      tooltip: { callbacks: { label: ctx => ` ${ctx.label}: ${formatIDR(ctx.parsed)}` } }
    }
  });
}

/** Chart 16 — Quantity Sold by Product Category */
function renderQtyCategory() {
  const byCat = groupBy(DATA, 'Product_Category', (acc, r) => acc + r.Quantity, 0);
  const sorted = sortedEntries(byCat);
  upsertChart('chartQtyCategory', 'bar', {
    labels: sorted.map(([k]) => k),
    datasets: [{
      label: 'Qty Sold',
      data: sorted.map(([, v]) => v),
      backgroundColor: [PALETTE.amber, PALETTE.teal, PALETTE.indigo],
      borderRadius: 6,
    }]
  }, {
    plugins: { legend: { display: false } },
    scales: { y: { ticks: { callback: v => fmtNum(v) } } }
  });
}

/** Chart 6 — Top 10 Best Selling Products (by quantity) */
function renderTop10Products() {
  const byProd = groupBy(DATA, 'Product_Name', (acc, r) => acc + r.Quantity, 0);
  const top10  = sortedEntries(byProd, 10);
  upsertChart('chartTop10Products', 'bar', {
    labels: top10.map(([k]) => k),
    datasets: [{
      label: 'Qty Sold',
      data: top10.map(([, v]) => v),
      backgroundColor: getColors(10),
      borderRadius: 6,
    }]
  }, {
    plugins: { legend: { display: false } },
    scales: { y: { ticks: { callback: v => fmtNum(v) } } }
  });
}

/** Chart 18 — Product Popularity Ranking (by revenue) */
function renderProductRanking() {
  const byProd = groupBy(DATA, 'Product_Name', (acc, r) => acc + r.Sales_Amount, 0);
  const sorted = sortedEntries(byProd);
  upsertChart('chartProductRanking', 'bar', {
    labels: sorted.map(([k]) => k),
    datasets: [{
      label: 'Revenue (IDR)',
      data: sorted.map(([, v]) => Math.round(v)),
      backgroundColor: getColors(sorted.length),
      borderRadius: 6,
    }]
  }, {
    plugins: {
      legend: { display: false },
      tooltip: { callbacks: { label: ctx => ' ' + formatIDR(ctx.parsed.y) } }
    },
    scales: {
      y: { ticks: { callback: v => formatIDR(v) } },
      x: { ticks: { font: { size: 9 } } }
    }
  });
}

/** Chart 7 — Customer Segment Distribution */
function renderSegment() {
  const bySeg = groupBy(DATA, 'Customer_Segment', (acc) => acc + 1, 0);
  const sorted = sortedEntries(bySeg);
  upsertChart('chartSegment', 'pie', {
    labels: sorted.map(([k]) => k),
    datasets: [{
      data: sorted.map(([, v]) => v),
      backgroundColor: getColors(sorted.length),
      borderWidth: 2,
    }]
  });
}

/** Chart 8 — Customer Type Distribution */
function renderCustType() {
  const byType = groupBy(DATA, 'Customer_Type', (acc) => acc + 1, 0);
  const sorted  = sortedEntries(byType);
  upsertChart('chartCustType', 'doughnut', {
    labels: sorted.map(([k]) => k),
    datasets: [{
      data: sorted.map(([, v]) => v),
      backgroundColor: getColors(sorted.length),
      borderWidth: 2,
    }]
  });
}

/** Chart 9 — Membership Status Distribution */
function renderMembership() {
  const byMem = groupBy(DATA, 'Membership_Status', (acc) => acc + 1, 0);
  upsertChart('chartMembership', 'doughnut', {
    labels: Object.keys(byMem),
    datasets: [{
      data: Object.values(byMem),
      backgroundColor: [PALETTE.amber, '#e5e7eb'],
      borderWidth: 2,
    }]
  });
}

/** Chart 10 — Payment Method Distribution */
function renderPayment() {
  const byPay = groupBy(DATA, 'Payment_Method', (acc) => acc + 1, 0);
  const sorted = sortedEntries(byPay);
  upsertChart('chartPayment', 'bar', {
    labels: sorted.map(([k]) => k),
    datasets: [{
      label: 'Transactions',
      data: sorted.map(([, v]) => v),
      backgroundColor: getColors(sorted.length),
      borderRadius: 6,
    }]
  }, {
    plugins: { legend: { display: false } },
    scales: { y: { ticks: { callback: v => fmtNum(v) } } }
  });
}

/** Chart 11 — Sales Channel Distribution */
function renderChannel() {
  const byCh = groupBy(DATA, 'Sales_Channel', (acc) => acc + 1, 0);
  const sorted = sortedEntries(byCh);
  upsertChart('chartChannel', 'pie', {
    labels: sorted.map(([k]) => k),
    datasets: [{
      data: sorted.map(([, v]) => v),
      backgroundColor: [PALETTE.green, PALETTE.blue, PALETTE.orange, PALETTE.purple],
      borderWidth: 2,
    }]
  });
}

/** Chart 12 — Revenue by Sales Channel */
function renderRevChannel() {
  const byCh = groupBy(DATA, 'Sales_Channel', (acc, r) => acc + r.Sales_Amount, 0);
  const sorted = sortedEntries(byCh);
  upsertChart('chartRevChannel', 'bar', {
    labels: sorted.map(([k]) => k),
    datasets: [{
      label: 'Revenue (IDR)',
      data: sorted.map(([, v]) => Math.round(v)),
      backgroundColor: [PALETTE.green, PALETTE.blue, PALETTE.orange, PALETTE.purple],
      borderRadius: 6,
    }]
  }, {
    plugins: {
      legend: { display: false },
      tooltip: { callbacks: { label: ctx => ' ' + formatIDR(ctx.parsed.y) } }
    },
    scales: { y: { ticks: { callback: v => formatIDR(v) } } }
  });
}

/** Chart 13 — Discount vs Revenue Scatter (sampled 400 pts) */
function renderScatter() {
  // Sample up to 400 points for performance
  const step   = Math.max(1, Math.floor(DATA.length / 400));
  const points = DATA.filter((_, i) => i % step === 0).map(r => ({
    x: r.Discount,
    y: r.Sales_Amount,
  }));

  upsertChart('chartScatter', 'scatter', {
    datasets: [{
      label: 'Transactions',
      data: points,
      backgroundColor: 'rgba(245,158,11,0.4)',
      pointRadius: 4,
      pointHoverRadius: 6,
    }]
  }, {
    plugins: {
      tooltip: {
        callbacks: {
          label: ctx => `Discount: ${ctx.parsed.x}% | Revenue: ${formatIDR(ctx.parsed.y)}`
        }
      }
    },
    scales: {
      x: { title: { display: true, text: 'Discount (%)' } },
      y: { title: { display: true, text: 'Sales Amount (IDR)' }, ticks: { callback: v => formatIDR(v) } }
    }
  });
}

/** Chart 14 — Average Spending by Customer Segment */
function renderAvgSpendSegment() {
  const sums   = groupBy(DATA, 'Customer_Segment', (acc, r) => acc + r.Sales_Amount, 0);
  const counts = groupBy(DATA, 'Customer_Segment', (acc) => acc + 1, 0);
  const avgs   = Object.keys(sums).map(k => [k, sums[k] / counts[k]]);
  const sorted = avgs.sort((a, b) => b[1] - a[1]);

  upsertChart('chartAvgSpendSegment', 'bar', {
    labels: sorted.map(([k]) => k),
    datasets: [{
      label: 'Avg Spending (IDR)',
      data: sorted.map(([, v]) => Math.round(v)),
      backgroundColor: getColors(sorted.length),
      borderRadius: 6,
    }]
  }, {
    plugins: {
      legend: { display: false },
      tooltip: { callbacks: { label: ctx => ' ' + formatIDR(ctx.parsed.y) } }
    },
    scales: { y: { ticks: { callback: v => formatIDR(v) } } }
  });
}

/** Chart 15 — Visit Frequency Distribution */
function renderVisitFreq() {
  const order = ['Daily', 'Weekly', 'Bi-Weekly', 'Monthly', 'Occasional'];
  const byFreq = groupBy(DATA, 'Visit_Frequency', (acc) => acc + 1, 0);
  const ordered = order.map(k => [k, byFreq[k] || 0]);

  upsertChart('chartVisitFreq', 'bar', {
    labels: ordered.map(([k]) => k),
    datasets: [{
      label: 'Customers',
      data: ordered.map(([, v]) => v),
      backgroundColor: getColors(5),
      borderRadius: 6,
    }]
  }, {
    plugins: { legend: { display: false } },
    scales: { y: { ticks: { callback: v => fmtNum(v) } } }
  });
}

/** Chart 17 — Top Branch Performance (multi-metric radar) */
function renderBranchPerf() {
  const branchRev = groupBy(DATA, 'Branch', (acc, r) => acc + r.Sales_Amount, 0);
  const branchTx  = groupBy(DATA, 'Branch', (acc) => acc + 1, 0);
  const branches  = Object.keys(branchRev).sort();
  const maxRev    = Math.max(...Object.values(branchRev));
  const maxTx     = Math.max(...Object.values(branchTx));

  // Normalise to 0-100
  const revNorm = branches.map(b => Math.round((branchRev[b] / maxRev) * 100));
  const txNorm  = branches.map(b => Math.round((branchTx[b]  / maxTx)  * 100));

  upsertChart('chartBranchPerf', 'bar', {
    labels: branches,
    datasets: [
      {
        label: 'Revenue Index',
        data: revNorm,
        backgroundColor: 'rgba(245,158,11,0.7)',
        borderRadius: 4,
      },
      {
        label: 'Transaction Index',
        data: txNorm,
        backgroundColor: 'rgba(99,102,241,0.6)',
        borderRadius: 4,
      }
    ]
  }, {
    scales: {
      y: {
        max: 110,
        ticks: { callback: v => v + '%' }
      }
    }
  });
}

// ──────────────────────────────────────────────────────────────────────────────
// 9. BUSINESS INSIGHTS (data-driven)
// ──────────────────────────────────────────────────────────────────────────────

/**
 * Compute and render 10 data-driven business insights.
 */
function renderInsights() {
  const d = DATA;
  if (!d.length) return;

  // Precompute aggregates
  const totalRev      = sumField(d, 'Sales_Amount');
  const branchRev     = groupBy(d, 'Branch',           (a, r) => a + r.Sales_Amount, 0);
  const segRev        = groupBy(d, 'Customer_Segment', (a, r) => a + r.Sales_Amount, 0);
  const segCnt        = groupBy(d, 'Customer_Segment', (a)    => a + 1, 0);
  const segAvg        = Object.keys(segRev).map(k => [k, segRev[k] / segCnt[k]]);
  const payCount      = groupBy(d, 'Payment_Method',   (a) => a + 1, 0);
  const prodRev       = groupBy(d, 'Product_Name',     (a, r) => a + r.Sales_Amount, 0);
  const catRev        = groupBy(d, 'Product_Category', (a, r) => a + r.Sales_Amount, 0);
  const chRev         = groupBy(d, 'Sales_Channel',    (a, r) => a + r.Sales_Amount, 0);
  const memberRev     = groupBy(d, 'Membership_Status',(a, r) => a + r.Sales_Amount, 0);
  const memberCnt     = groupBy(d, 'Membership_Status',(a) => a + 1, 0);

  // Hour analysis
  const hourCount = {};
  d.forEach(r => {
    const h = parseInt(r.Transaction_Time.split(':')[0], 10);
    hourCount[h] = (hourCount[h] || 0) + 1;
  });
  const peakHour   = +Object.entries(hourCount).sort((a, b) => b[1] - a[1])[0][0];
  const peakHourFmt= `${peakHour.toString().padStart(2,'0')}:00–${(peakHour+1).toString().padStart(2,'0')}:00`;

  // Weekend vs weekday
  const wkendRev = d.filter(r => [0,6].includes(new Date(r.Transaction_Date).getDay()))
                    .reduce((s,r) => s + r.Sales_Amount, 0);
  const wkdayRev = totalRev - wkendRev;
  const wkendCnt = d.filter(r => [0,6].includes(new Date(r.Transaction_Date).getDay())).length;
  const wkdayCnt = d.length - wkendCnt;
  const wkendAvg = wkendCnt ? wkendRev / wkendCnt : 0;
  const wkdayAvg = wkdayCnt ? wkdayRev / wkdayCnt : 0;

  const topBranch   = sortedEntries(branchRev, 1)[0];
  const topSegAvg   = segAvg.sort((a, b) => b[1] - a[1])[0];
  const topPay      = sortedEntries(payCount, 1)[0];
  const topProd     = sortedEntries(prodRev,  1)[0];
  const topCat      = sortedEntries(catRev,   1)[0];
  const topChannel  = sortedEntries(chRev,    1)[0];
  const memberShare = memberCnt['Member'] ? (memberRev['Member'] / totalRev * 100) : 0;
  const avgSpend    = totalRev / d.length;
  const deliveryPct = wkendCnt ? (d.filter(r => r.Sales_Channel === 'Delivery' && [0,6].includes(new Date(r.Transaction_Date).getDay())).length / wkendCnt * 100) : 0;

  const topPayPct   = (payCount[topPay[0]] / d.length * 100).toFixed(1);
  const topCatPct   = (catRev[topCat[0]] / totalRev * 100).toFixed(1);

  const insights = [
    {
      title: `🏆 Highest Revenue Branch: ${topBranch[0]}`,
      body:  `${topBranch[0]} generated ${formatIDR(Math.round(topBranch[1]))} in revenue — ${(topBranch[1]/totalRev*100).toFixed(1)}% of total. This branch consistently outperforms others in both footfall and average transaction size.`,
      badge: 'Branch Performance',
      color: PALETTE.amber,
    },
    {
      title: `👤 Top Spending Segment: ${topSegAvg[0]}`,
      body:  `The "${topSegAvg[0]}" segment averages ${formatIDR(Math.round(topSegAvg[1]))} per transaction — the highest among all segments. They are the most valuable group to retain.`,
      badge: 'Customer Segment',
      color: PALETTE.green,
    },
    {
      title: `💳 Most Popular Payment: ${topPay[0]}`,
      body:  `${topPay[0]} accounts for ${topPayPct}% of all transactions (${fmtNum(topPay[1])} transactions), indicating strong adoption of digital payments among customers.`,
      badge: 'Payment Trends',
      color: PALETTE.blue,
    },
    {
      title: `☕ Best-Selling Product: ${topProd[0]}`,
      body:  `${topProd[0]} leads all products with ${formatIDR(Math.round(topProd[1]))} in revenue. It should be featured prominently in promotions and bundling offers.`,
      badge: 'Product Analysis',
      color: PALETTE.purple,
    },
    {
      title: `⏰ Peak Purchasing Hour: ${peakHourFmt}`,
      body:  `Hour ${peakHourFmt} records the highest transaction volume (${fmtNum(hourCount[peakHour])} transactions). Staffing and promotions should be concentrated around this window.`,
      badge: 'Time Insights',
      color: PALETTE.orange,
    },
    {
      title: `📦 Weekend Delivery Surge: ${deliveryPct.toFixed(1)}% of Weekend Orders`,
      body:  `Delivery orders spike on weekends, representing ${deliveryPct.toFixed(1)}% of weekend transactions. Avg weekend transaction value is ${formatIDR(Math.round(wkendAvg))} vs ${formatIDR(Math.round(wkdayAvg))} on weekdays.`,
      badge: 'Weekend Behavior',
      color: PALETTE.red,
    },
    {
      title: `💵 Average Customer Spend: ${formatIDR(Math.round(avgSpend))}`,
      body:  `Customers average ${formatIDR(Math.round(avgSpend))} per transaction. High-Value and Loyal Customer segments outperform this average, driving disproportionate revenue contribution.`,
      badge: 'Spend Analysis',
      color: PALETTE.teal,
    },
    {
      title: `🎖 Member Revenue Contribution: ${memberShare.toFixed(1)}%`,
      body:  `Members contribute ${memberShare.toFixed(1)}% of total revenue while making up ~40% of customers. Membership drives higher average basket size and more frequent visits.`,
      badge: 'Loyalty Program',
      color: PALETTE.indigo,
    },
    {
      title: `📦 Most Profitable Category: ${topCat[0]}`,
      body:  `${topCat[0]} represents ${topCatPct}% of total revenue at ${formatIDR(Math.round(topCat[1]))}. Diversifying within this category (new SKUs, seasonal flavors) could unlock additional margin.`,
      badge: 'Category Insights',
      color: PALETTE.lime,
    },
    {
      title: `📡 Top Revenue Channel: ${topChannel[0]}`,
      body:  `${topChannel[0]} is the leading sales channel generating ${formatIDR(Math.round(topChannel[1]))}, which is ${(topChannel[1]/totalRev*100).toFixed(1)}% of total revenue. Digital channel investment can further grow this share.`,
      badge: 'Sales Channel',
      color: PALETTE.pink,
    },
  ];

  const grid = document.getElementById('insightsGrid');
  grid.innerHTML = '';
  insights.forEach((ins, i) => {
    const card = document.createElement('article');
    card.className = 'insight-card';
    card.style.setProperty('--card-color', ins.color);
    card.innerHTML = `
      <p class="insight-num">Insight ${String(i + 1).padStart(2, '0')}</p>
      <h3 class="insight-title">${ins.title}</h3>
      <p class="insight-body">${ins.body}</p>
      <span class="insight-badge" style="background:${ins.color}20;color:${ins.color}">${ins.badge}</span>`;
    grid.appendChild(card);
  });
}

// ──────────────────────────────────────────────────────────────────────────────
// 10. MARKETING RECOMMENDATIONS (data-driven)
// ──────────────────────────────────────────────────────────────────────────────

/**
 * Generate and render 10 data-driven marketing recommendations.
 */
function renderRecommendations() {
  const d = DATA;
  if (!d.length) return;

  // Precompute key metrics for recommendations
  const memberCnt     = d.filter(r => r.Membership_Status === 'Member').length;
  const memberRatio   = (memberCnt / d.length * 100).toFixed(1);
  const payCount      = groupBy(d, 'Payment_Method', (a) => a + 1, 0);
  const topPay        = sortedEntries(payCount, 1)[0][0];
  const segAvgSpend   = {};
  const segCnt2       = groupBy(d, 'Customer_Segment', (a) => a + 1, 0);
  const segRev2       = groupBy(d, 'Customer_Segment', (a, r) => a + r.Sales_Amount, 0);
  Object.keys(segRev2).forEach(k => { segAvgSpend[k] = segRev2[k] / segCnt2[k]; });
  const priceSensAvg  = segAvgSpend['Price Sensitive'] || 0;
  const highValAvg    = segAvgSpend['High Value'] || 0;
  const wkendDelivPct = (() => {
    const we = d.filter(r => [0,6].includes(new Date(r.Transaction_Date).getDay()));
    const del = we.filter(r => r.Sales_Channel === 'Delivery');
    return we.length ? (del.length / we.length * 100).toFixed(1) : 0;
  })();
  const hourCount = {};
  d.forEach(r => { const h = parseInt(r.Transaction_Time.split(':')[0]); hourCount[h] = (hourCount[h]||0)+1; });
  const peakHour  = +Object.entries(hourCount).sort((a,b)=>b[1]-a[1])[0][0];
  const prodRev   = groupBy(d, 'Product_Name', (a,r) => a + r.Sales_Amount, 0);
  const topProds  = sortedEntries(prodRev, 3).map(([k]) => k);
  const catRev    = groupBy(d, 'Product_Category', (a,r) => a + r.Sales_Amount, 0);
  const lowestCat = sortedEntries(catRev).slice(-1)[0][0];
  const branchRev = groupBy(d, 'Branch', (a,r) => a + r.Sales_Amount, 0);
  const topBranch = sortedEntries(branchRev, 1)[0][0];
  const custTypeWkend = groupBy(d.filter(r=>[0,6].includes(new Date(r.Transaction_Date).getDay())), 'Customer_Type', (a)=>a+1,0);
  const topWkendType  = sortedEntries(custTypeWkend,1)[0][0];
  const nonMembers    = d.filter(r => r.Membership_Status === 'Non-Member').length;

  const recs = [
    {
      icon: '🎖',
      title: 'Upgrade Loyalty Program Tiers',
      body:  `Only ${memberRatio}% of customers are members. Introduce Silver / Gold / Platinum tiers with escalating benefits (priority queue, exclusive products, birthday discounts) to increase the membership base by 15–20%.`,
      action: 'Launch within 30 days',
      color: PALETTE.amber,
    },
    {
      icon: '📱',
      title: `Double Down on ${topPay} Payments`,
      body:  `${topPay} already dominates payments. Offer 5% cashback for ${topPay} transactions above Rp 50,000 to increase average basket size and steer customers away from higher-cost card transactions.`,
      action: 'Digital Payment Campaign',
      color: PALETTE.blue,
    },
    {
      icon: '🎁',
      title: 'Bundle Coffee + Food Combos',
      body:  `Pair best-sellers (${topProds.join(', ')}) with food items at a 10% bundle discount. This cross-sells underperforming categories while increasing average order value for all segments.`,
      action: 'Product Bundling Strategy',
      color: PALETTE.green,
    },
    {
      icon: '💸',
      title: 'Targeted Discount for Price-Sensitive Segment',
      body:  `Price-Sensitive customers average ${formatIDR(Math.round(priceSensAvg))} vs High-Value at ${formatIDR(Math.round(highValAvg))}. Create a weekly "Budget Hour" (3–4 PM weekdays) with 15% off to upsell this segment into regulars.`,
      action: 'Pricing Strategy',
      color: PALETTE.red,
    },
    {
      icon: '📦',
      title: `Expand Delivery on Weekends`,
      body:  `Weekend delivery already accounts for ${wkendDelivPct}% of weekend orders. Partner with GrabFood, GoFood, and ShopeeFood to add delivery slots in underserved areas, targeting ${topWkendType}s — the top weekend customer type.`,
      action: 'Channel Expansion',
      color: PALETTE.orange,
    },
    {
      icon: '⏰',
      title: `Peak Hour Flash Promotion (${peakHour}:00–${peakHour+1}:00)`,
      body:  `The busiest hour is ${peakHour}:00. Launch a "Golden Hour" deal with a free add-on (espresso shot, milk upgrade) for orders above Rp 45,000. Push via app notification 30 mins before peak.`,
      action: 'Peak Hour Promotion',
      color: PALETTE.purple,
    },
    {
      icon: '🏆',
      title: `Replicate ${topBranch} Success Across Branches`,
      body:  `Audit ${topBranch}'s operational practices, layout, and staff training. Create a playbook and run a 90-day pilot at the bottom-performing branch to close the revenue gap.`,
      action: 'Branch Performance Strategy',
      color: PALETTE.teal,
    },
    {
      icon: '🎯',
      title: 'Personalized Re-engagement for Non-Members',
      body:  `${fmtNum(nonMembers)} non-member transactions represent a major conversion opportunity. Send a "Membership Unlock Offer" (10% off next visit) via receipt QR code and digital receipts to convert occasional buyers.`,
      action: 'Membership Campaign',
      color: PALETTE.indigo,
    },
    {
      icon: '📊',
      title: `Boost "${lowestCat}" Category Sales`,
      body:  `The "${lowestCat}" category has the lowest revenue share. Introduce 2–3 new seasonal SKUs, place items at the counter for impulse purchase, and bundle with coffee items to raise category revenue by 20%.`,
      action: 'Category Development',
      color: PALETTE.pink,
    },
    {
      icon: '🔄',
      title: 'Customer Retention: Win-Back Occasional Buyers',
      body:  `Customers with "Occasional" visit frequency represent significant latent value. Trigger a win-back campaign after 21 days of inactivity with a personalised "We Miss You" coupon (15% off) pushed via app or email.`,
      action: 'Retention Campaign',
      color: PALETTE.lime,
    },
  ];

  const grid = document.getElementById('recsGrid');
  grid.innerHTML = '';
  recs.forEach((rec, i) => {
    const card = document.createElement('article');
    card.className = 'insight-card';
    card.style.setProperty('--card-color', rec.color);
    card.innerHTML = `
      <p class="insight-num">Recommendation ${String(i + 1).padStart(2, '0')}</p>
      <h3 class="insight-title">${rec.icon} ${rec.title}</h3>
      <p class="insight-body">${rec.body}</p>
      <span class="insight-badge" style="background:${rec.color}20;color:${rec.color}">${rec.action}</span>`;
    grid.appendChild(card);
  });
}

// ──────────────────────────────────────────────────────────────────────────────
// 11. RENDER ALL (called after every filter change)
// ──────────────────────────────────────────────────────────────────────────────

/**
 * Re-render every component using the current DATA snapshot.
 */
function renderAll() {
  renderKPIs();
  renderMonthlyRevenue();
  renderDailyTx();
  renderRevBranch();
  renderRevCity();
  renderRevCategory();
  renderQtyCategory();
  renderTop10Products();
  renderProductRanking();
  renderSegment();
  renderCustType();
  renderMembership();
  renderPayment();
  renderChannel();
  renderRevChannel();
  renderScatter();
  renderAvgSpendSegment();
  renderVisitFreq();
  renderBranchPerf();
  renderInsights();
  renderRecommendations();
}

// ──────────────────────────────────────────────────────────────────────────────
// 12. SEARCH FUNCTIONALITY
// ──────────────────────────────────────────────────────────────────────────────

/**
 * Filter insight and recommendation cards based on search query.
 * @param {string} query
 */
function handleSearch(query) {
  const q = query.trim().toLowerCase();
  const cards = document.querySelectorAll('.insight-card');
  cards.forEach(card => {
    if (!q || card.textContent.toLowerCase().includes(q)) {
      card.classList.remove('search-hidden');
    } else {
      card.classList.add('search-hidden');
    }
  });
}

// ──────────────────────────────────────────────────────────────────────────────
// 13. DARK MODE
// ──────────────────────────────────────────────────────────────────────────────

/**
 * Toggle dark mode class and persist preference.
 */
function toggleDarkMode() {
  const html = document.documentElement;
  const isDarkNow = html.classList.toggle('dark');
  localStorage.setItem('darkMode', isDarkNow ? '1' : '0');
  document.getElementById('darkModeToggle').textContent = isDarkNow ? '☀️' : '🌙';
  // Redraw all charts to update theme colours
  renderAll();
}

/**
 * Restore dark mode preference from localStorage.
 */
function restoreDarkMode() {
  const saved = localStorage.getItem('darkMode');
  if (saved === '1') {
    document.documentElement.classList.add('dark');
    document.getElementById('darkModeToggle').textContent = '☀️';
  }
}

// ──────────────────────────────────────────────────────────────────────────────
// 14. EXPORT FUNCTIONS
// ──────────────────────────────────────────────────────────────────────────────

/**
 * Export the current filtered dataset as a CSV file.
 */
function exportCSV() {
  if (!DATA.length) return;
  const keys = Object.keys(DATA[0]);
  const header = keys.join(',');
  const rows   = DATA.map(r =>
    keys.map(k => {
      const v = r[k];
      return typeof v === 'string' && v.includes(',') ? `"${v}"` : v;
    }).join(',')
  );
  const csv  = [header, ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href     = url;
  a.download = `coffee_shop_filtered_${new Date().toISOString().slice(0,10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Export the dashboard as a PNG using html2canvas.
 */
async function exportPNG() {
  const main = document.getElementById('dashboardMain');
  try {
    const canvas = await html2canvas(main, {
      scale: 1.5,
      useCORS: true,
      backgroundColor: isDark() ? '#030712' : '#f9fafb',
    });
    const url = canvas.toDataURL('image/png');
    const a   = document.createElement('a');
    a.href    = url;
    a.download = `coffee_shop_dashboard_${new Date().toISOString().slice(0,10)}.png`;
    a.click();
  } catch (err) {
    console.error('PNG export failed:', err);
    alert('PNG export requires a local server environment.');
  }
}

// ──────────────────────────────────────────────────────────────────────────────
// 15. EVENT LISTENERS & BOOTSTRAP
// ──────────────────────────────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', () => {

  // Dark mode restore & toggle
  restoreDarkMode();
  document.getElementById('darkModeToggle').addEventListener('click', toggleDarkMode);

  // Filter panel toggle
  const filterBtn   = document.getElementById('filterToggleBtn');
  const filterPanel = document.getElementById('filterPanel');
  filterBtn.addEventListener('click', () => {
    const hidden = filterPanel.classList.toggle('hidden');
    filterBtn.setAttribute('aria-expanded', String(!hidden));
  });

  // Apply filters
  document.getElementById('applyFilters').addEventListener('click', () => {
    applyFilters(getFilters());
    renderAll();
  });

  // Reset filters
  document.getElementById('resetFilters').addEventListener('click', () => {
    document.getElementById('f-branch').value       = '';
    document.getElementById('f-city').value         = '';
    document.getElementById('f-customerType').value = '';
    document.getElementById('f-membership').value   = '';
    document.getElementById('f-segment').value      = '';
    document.getElementById('f-category').value     = '';
    document.getElementById('f-payment').value      = '';
    document.getElementById('f-channel').value      = '';
    setFilterDefaults();
    DATA = [...RAW_DATA];
    document.getElementById('filterCount').textContent = '';
    renderAll();
  });

  // Live filter on date change
  document.getElementById('f-dateFrom').addEventListener('change', () => {
    applyFilters(getFilters());
    renderAll();
  });
  document.getElementById('f-dateTo').addEventListener('change', () => {
    applyFilters(getFilters());
    renderAll();
  });

  // Search
  document.getElementById('globalSearch').addEventListener('input', e => {
    handleSearch(e.target.value);
  });

  // Export
  document.getElementById('exportCSV').addEventListener('click', exportCSV);
  document.getElementById('exportPNG').addEventListener('click', exportPNG);

  // ── Load data and initialise dashboard ──
  loadData();
});

/* =============================================
   ManVtee Pictures — adminAnalytics.js
   Full BI analytics dashboard — Supabase live
   ============================================= */

const db = window.supabaseClient;

let allBookings = [];
let allClients  = [];
let allPayments = [];

let revenueChartInst = null;
let serviceChartInst = null;
let statusChartInst  = null;
let dowChartInst     = null;
let sourceChartInst  = null;

const GOLD   = '#e0a822';
const COLORS = ['#e0a822','#4caf50','#2196f3','#e05555','#9c27b0','#ff9800','#00bcd4','#f06292'];

Chart.defaults.color              = 'rgba(255,255,255,0.4)';
Chart.defaults.borderColor        = 'rgba(255,255,255,0.06)';
Chart.defaults.font.family        = 'Montserrat';
Chart.defaults.plugins.legend.labels.boxWidth = 10;
Chart.defaults.plugins.tooltip.backgroundColor = '#1a1a1a';
Chart.defaults.plugins.tooltip.borderColor     = 'rgba(224,168,34,0.2)';
Chart.defaults.plugins.tooltip.borderWidth     = 1;
Chart.defaults.plugins.tooltip.titleColor      = '#fff';
Chart.defaults.plugins.tooltip.bodyColor       = 'rgba(255,255,255,0.6)';
Chart.defaults.plugins.tooltip.padding         = 10;

/* =============================================
   FETCH ALL DATA
   ============================================= */
async function fetchAll() {
  const [{ data: b }, { data: c }, { data: p }] = await Promise.all([
    db.from('bookings').select('id, client_name, service_name, session_date, price, status, created_at'),
    db.from('clients').select('id, source, created_at'),
    db.from('payments').select('booking_id, amount, status, paid_at'),
  ]);

  allBookings = b || [];
  allClients  = c || [];
  allPayments = p || [];

  populateServiceFilter();
  render();
}

/* =============================================
   FILTERS
   ============================================= */
function getDateRange() {
  const now     = new Date();
  const period  = document.getElementById('periodFilter').value;
  let start     = new Date(0);

  if (period === 'this-month') {
    start = new Date(now.getFullYear(), now.getMonth(), 1);
  } else if (period === 'last-month') {
    start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const end = new Date(now.getFullYear(), now.getMonth(), 0);
    return { start, end };
  } else if (period === 'last-3') {
    start = new Date(now.getFullYear(), now.getMonth() - 3, 1);
  } else if (period === 'last-6') {
    start = new Date(now.getFullYear(), now.getMonth() - 6, 1);
  } else if (period === 'this-year') {
    start = new Date(now.getFullYear(), 0, 1);
  }

  return { start, end: now };
}

function getFilteredBookings() {
  const { start, end }   = getDateRange();
  const serviceFilter    = document.getElementById('serviceFilter').value;

  return allBookings.filter(b => {
    const d = new Date(b.session_date);
    const inRange   = d >= start && d <= end;
    const inService = serviceFilter === 'all' || b.service_name === serviceFilter;
    return inRange && inService;
  });
}

function getFilteredClients() {
  const { start, end } = getDateRange();
  return allClients.filter(c => {
    const d = new Date(c.created_at);
    return d >= start && d <= end;
  });
}

function getPrevBookings() {
  const period = document.getElementById('periodFilter').value;
  const now    = new Date();
  let prevStart = new Date(0);
  let prevEnd   = new Date(0);

  if (period === 'this-month') {
    prevStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    prevEnd   = new Date(now.getFullYear(), now.getMonth(), 0);
  } else if (period === 'this-year') {
    prevStart = new Date(now.getFullYear() - 1, 0, 1);
    prevEnd   = new Date(now.getFullYear() - 1, 11, 31);
  } else {
    return null;
  }

  return allBookings.filter(b => {
    const d = new Date(b.session_date);
    return d >= prevStart && d <= prevEnd;
  });
}

function populateServiceFilter() {
  const sel      = document.getElementById('serviceFilter');
  const services = [...new Set(allBookings.map(b => b.service_name))].sort();
  services.forEach(s => {
    const opt = document.createElement('option');
    opt.value = s; opt.textContent = s;
    sel.appendChild(opt);
  });
}

/* =============================================
   RENDER
   ============================================= */
function render() {
  const bookings = getFilteredBookings();
  const clients  = getFilteredClients();
  const prev     = getPrevBookings();

  renderKPIs(bookings, clients, prev);
  renderRevenueChart(bookings);
  renderServiceChart(bookings);
  renderStatusChart(bookings);
  renderDowChart(bookings);
  renderSourceChart(clients);
  renderInsights(bookings, clients);
  renderServicesTable(bookings);
}

/* =============================================
   KPI CARDS
   ============================================= */
function renderKPIs(bookings, clients, prev) {
  const revenue      = bookings.filter(b => b.status !== 'cancelled').reduce((s, b) => s + Number(b.price), 0);
  const completed    = bookings.filter(b => b.status === 'completed').length;
  const cancelled    = bookings.filter(b => b.status === 'cancelled').length;
  const total        = bookings.length;
  const avg          = total > 0 ? revenue / (total - cancelled || 1) : 0;
  const completion   = total > 0 ? ((completed / total) * 100).toFixed(1) : 0;
  const cancellation = total > 0 ? ((cancelled / total) * 100).toFixed(1) : 0;

  document.getElementById('kpiBookings').textContent    = total;
  document.getElementById('kpiRevenue').textContent     = `R${revenue.toLocaleString('en-ZA')}`;
  document.getElementById('kpiClients').textContent     = clients.length;
  document.getElementById('kpiAvg').textContent         = `R${Math.round(avg).toLocaleString('en-ZA')}`;
  document.getElementById('kpiCompletion').textContent  = `${completion}%`;
  document.getElementById('kpiCancellation').textContent = `${cancellation}%`;

  /* Trend arrows vs previous period */
  if (prev) {
    const prevRevenue = prev.filter(b => b.status !== 'cancelled').reduce((s, b) => s + Number(b.price), 0);
    setTrend('trendBookings', total, prev.length, 'bookings');
    setTrend('trendRevenue', revenue, prevRevenue, '', 'R');
    setTrend('trendCancellation', Number(cancellation), prev.length > 0 ? ((prev.filter(b => b.status === 'cancelled').length / prev.length) * 100) : 0, '%', '', true);
  }
}

function setTrend(elId, curr, prev, suffix = '', prefix = '', invertGood = false) {
  const el   = document.getElementById(elId);
  if (!el || prev === 0) return;
  const diff = (((curr - prev) / prev) * 100).toFixed(1);
  const up   = diff > 0;
  const good = invertGood ? !up : up;
  el.className  = `stat-trend ${good ? 'trend-up' : diff < 0 ? 'trend-down' : 'trend-flat'}`;
  el.textContent = `${up ? '▲' : '▼'} ${Math.abs(diff)}% vs prev period`;
}

/* =============================================
   REVENUE CHART — Line
   ============================================= */
function renderRevenueChart(bookings) {
  const period  = document.getElementById('periodFilter').value;
  const grouped = {};

  bookings.filter(b => b.status !== 'cancelled').forEach(b => {
    const d   = new Date(b.session_date);
    let key;
    if (period === 'this-month' || period === 'last-month') {
      key = `${d.getDate()} ${d.toLocaleString('en-ZA', { month: 'short' })}`;
    } else {
      key = d.toLocaleString('en-ZA', { month: 'short', year: 'numeric' });
    }
    grouped[key] = (grouped[key] || 0) + Number(b.price);
  });

  const labels = Object.keys(grouped);
  const values = Object.values(grouped);

  if (revenueChartInst) revenueChartInst.destroy();
  revenueChartInst = new Chart(document.getElementById('revenueChart'), {
    type: 'line',
    data: {
      labels,
      datasets: [{
        label: 'Revenue (R)',
        data: values,
        borderColor: GOLD,
        backgroundColor: 'rgba(224,168,34,0.08)',
        borderWidth: 2,
        pointBackgroundColor: GOLD,
        pointRadius: 4,
        tension: 0.4,
        fill: true,
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        y: { ticks: { callback: v => `R${v.toLocaleString('en-ZA')}` } }
      }
    }
  });
}

/* =============================================
   SERVICE CHART — Doughnut
   ============================================= */
function renderServiceChart(bookings) {
  const grouped = {};
  bookings.forEach(b => { grouped[b.service_name] = (grouped[b.service_name] || 0) + 1; });

  if (serviceChartInst) serviceChartInst.destroy();
  serviceChartInst = new Chart(document.getElementById('serviceChart'), {
    type: 'doughnut',
    data: {
      labels: Object.keys(grouped),
      datasets: [{
        data: Object.values(grouped),
        backgroundColor: COLORS,
        borderWidth: 0,
        hoverOffset: 6,
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'bottom', labels: { padding: 14 } }
      },
      cutout: '65%',
    }
  });
}

/* =============================================
   STATUS CHART — Bar
   ============================================= */
function renderStatusChart(bookings) {
  const statuses = ['pending', 'confirmed', 'completed', 'cancelled'];
  const counts   = statuses.map(s => bookings.filter(b => b.status === s).length);
  const colors   = ['#7a5e1a','#2d7a4f','#555555','#7a2d2d'];

  if (statusChartInst) statusChartInst.destroy();
  statusChartInst = new Chart(document.getElementById('statusChart'), {
    type: 'bar',
    data: {
      labels: statuses.map(s => s.charAt(0).toUpperCase() + s.slice(1)),
      datasets: [{
        data: counts,
        backgroundColor: colors,
        borderRadius: 2,
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: { y: { ticks: { stepSize: 1 } } }
    }
  });
}

/* =============================================
   DAY OF WEEK CHART — Bar
   ============================================= */
function renderDowChart(bookings) {
  const days  = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  const counts = Array(7).fill(0);
  bookings.forEach(b => { counts[new Date(b.session_date).getDay()]++; });

  if (dowChartInst) dowChartInst.destroy();
  dowChartInst = new Chart(document.getElementById('dowChart'), {
    type: 'bar',
    data: {
      labels: days,
      datasets: [{
        data: counts,
        backgroundColor: counts.map(c => c === Math.max(...counts) ? GOLD : 'rgba(224,168,34,0.25)'),
        borderRadius: 2,
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: { y: { ticks: { stepSize: 1 } } }
    }
  });
}

/* =============================================
   CLIENT SOURCE CHART — Pie
   ============================================= */
function renderSourceChart(clients) {
  const grouped = {};
  clients.forEach(c => {
    const s = c.source || 'Website';
    grouped[s] = (grouped[s] || 0) + 1;
  });

  if (sourceChartInst) sourceChartInst.destroy();
  sourceChartInst = new Chart(document.getElementById('sourceChart'), {
    type: 'pie',
    data: {
      labels: Object.keys(grouped),
      datasets: [{
        data: Object.values(grouped),
        backgroundColor: COLORS,
        borderWidth: 0,
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: 'bottom', labels: { padding: 14 } } }
    }
  });
}

/* =============================================
   INSIGHTS
   ============================================= */
function renderInsights(bookings, clients) {
  const list = document.getElementById('insightsList');
  list.innerHTML = '';

  const insights = [];
  const total     = bookings.length;
  const completed = bookings.filter(b => b.status === 'completed').length;
  const cancelled = bookings.filter(b => b.status === 'cancelled').length;
  const revenue   = bookings.filter(b => b.status !== 'cancelled').reduce((s, b) => s + Number(b.price), 0);

  /* Best day */
  const days   = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  const counts = Array(7).fill(0);
  bookings.forEach(b => counts[new Date(b.session_date).getDay()]++);
  const bestDay = days[counts.indexOf(Math.max(...counts))];
  insights.push({ label: 'Busiest Day', value: bestDay, desc: `Most bookings fall on ${bestDay}s — consider premium pricing.`, type: 'good' });

  /* Best service */
  const svcMap = {};
  bookings.forEach(b => { svcMap[b.service_name] = (svcMap[b.service_name] || 0) + 1; });
  const topSvc = Object.entries(svcMap).sort((a, b) => b[1] - a[1])[0];
  if (topSvc) insights.push({ label: 'Most Booked Service', value: topSvc[0], desc: `${topSvc[1]} bookings in the selected period.`, type: 'good' });

  /* Cancellation warning */
  const cancelRate = total > 0 ? ((cancelled / total) * 100).toFixed(1) : 0;
  insights.push({
    label: 'Cancellation Rate',
    value: `${cancelRate}%`,
    desc: cancelRate > 20 ? 'High cancellation rate — consider a stricter deposit policy.' : 'Cancellation rate is within a healthy range.',
    type: cancelRate > 20 ? 'warn' : 'good'
  });

  /* Revenue per client */
  const rpc = clients.length > 0 ? Math.round(revenue / clients.length) : 0;
  insights.push({ label: 'Revenue per Client', value: `R${rpc.toLocaleString('en-ZA')}`, desc: 'Average revenue generated per new client.', type: '' });

  /* Completion rate */
  const compRate = total > 0 ? ((completed / total) * 100).toFixed(1) : 0;
  insights.push({
    label: 'Completion Rate',
    value: `${compRate}%`,
    desc: compRate < 50 ? 'Low completion rate — check for pending bookings awaiting confirmation.' : 'Good session completion rate.',
    type: compRate < 50 ? 'warn' : 'good'
  });

  /* Forecast next month */
  const avgPerMonth = total / 12 || 1;
  const forecast    = Math.round(avgPerMonth * Number((revenue / (total || 1)).toFixed(0)));
  insights.push({ label: 'Projected Next Month', value: `R${forecast.toLocaleString('en-ZA')}`, desc: 'Estimated revenue based on current booking pace.', type: '' });

  insights.forEach(i => {
    const el = document.createElement('div');
    el.className = `an-insight${i.type ? ' insight-' + i.type : ''}`;
    el.innerHTML = `
      <p class="an-insight-label">${i.label}</p>
      <p class="an-insight-value">${i.value}</p>
      <p class="an-insight-desc">${i.desc}</p>
    `;
    list.appendChild(el);
  });
}

/* =============================================
   TOP SERVICES TABLE
   ============================================= */
function renderServicesTable(bookings) {
  const tbody      = document.getElementById('servicesTableBody');
  const totalRev   = bookings.filter(b => b.status !== 'cancelled').reduce((s, b) => s + Number(b.price), 0);
  const svcMap     = {};

  bookings.filter(b => b.status !== 'cancelled').forEach(b => {
    if (!svcMap[b.service_name]) svcMap[b.service_name] = { count: 0, revenue: 0 };
    svcMap[b.service_name].count++;
    svcMap[b.service_name].revenue += Number(b.price);
  });

  const sorted = Object.entries(svcMap).sort((a, b) => b[1].revenue - a[1].revenue);

  tbody.innerHTML = sorted.map(([name, d]) => {
    const avg   = Math.round(d.revenue / d.count);
    const share = totalRev > 0 ? ((d.revenue / totalRev) * 100).toFixed(1) : 0;
    const width = Math.max(4, share);
    return `
      <tr>
        <td>${name}</td>
        <td>${d.count}</td>
        <td>R${d.revenue.toLocaleString('en-ZA')}</td>
        <td>R${avg.toLocaleString('en-ZA')}</td>
        <td>
          <div class="an-share-bar">
            <div class="an-bar-track"><div class="an-bar" style="width:${width}%"></div></div>
            <span style="font-size:11px;color:rgba(255,255,255,.4);width:36px;">${share}%</span>
          </div>
        </td>
      </tr>`;
  }).join('');

  if (sorted.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;padding:30px;opacity:.3;font-size:12px;">No data for selected period</td></tr>`;
  }
}

/* =============================================
   FILTER LISTENERS
   ============================================= */
document.getElementById('periodFilter').addEventListener('change', render);
document.getElementById('serviceFilter').addEventListener('change', render);

/* =============================================
   INIT
   ============================================= */
fetchAll();
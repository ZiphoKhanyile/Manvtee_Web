// =============================================
//  ManVtee Pictures — admin-dashboard.js
//  Dashboard: chart + live stats from bookings
// =============================================

// ---- Sample bookings data ----
// In a real system this would come from a backend/localStorage.
// All admin pages share this dataset via localStorage so edits persist.

const DEFAULT_BOOKINGS = [
  { id: 1, name: 'Sarah Mitchell',  service: 'Wedding Collection',  date: '2026-06-15', price: 4500, status: 'confirmed' },
  { id: 2, name: 'James Chen',      service: 'Portrait Session',    date: '2026-06-02', price: 450,  status: 'confirmed' },
  { id: 3, name: 'Emily Rodriguez', service: 'Family Session',      date: '2026-06-20', price: 650,  status: 'pending'   },
  { id: 4, name: 'Michael Park',    service: 'Brand Photography',   date: '2026-05-28', price: 1800, status: 'completed' },
];

// Seed localStorage if empty
if (!localStorage.getItem('mvt_bookings')) {
  localStorage.setItem('mvt_bookings', JSON.stringify(DEFAULT_BOOKINGS));
}

const bookings = JSON.parse(localStorage.getItem('mvt_bookings'));

// ---- Compute stats ----
const totalBookings = bookings.length;
const uniqueClients = new Set(bookings.map(b => b.name)).size;
const revenue       = bookings
  .filter(b => b.status !== 'cancelled')
  .reduce((sum, b) => sum + b.price, 0);
const pending       = bookings.filter(b => b.status === 'pending').length;

document.getElementById('statBookings').textContent = totalBookings;
document.getElementById('statClients').textContent  = uniqueClients;
document.getElementById('statRevenue').textContent  = '$' + revenue.toLocaleString();
document.getElementById('statPending').textContent  = pending;

// ---- Bookings Over Time chart ----
// Group bookings by YYYY-MM
const monthCounts = {};
bookings.forEach(b => {
  const month = b.date.slice(0, 7); // 'YYYY-MM'
  monthCounts[month] = (monthCounts[month] || 0) + 1;
});

// Sort months
const sortedMonths = Object.keys(monthCounts).sort();
const chartLabels  = sortedMonths;
const chartData    = sortedMonths.map(m => monthCounts[m]);

const ctx = document.getElementById('bookingsChart').getContext('2d');

new Chart(ctx, {
  type: 'bar',
  data: {
    labels: chartLabels,
    datasets: [{
      label: 'count',
      data: chartData,
      backgroundColor: '#e0a822',
      borderColor: '#e0a822',
      borderWidth: 0,
      borderRadius: 0,
    }]
  },
  options: {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: '#1c1c1c',
        titleColor: '#ffffff',
        bodyColor: '#e0a822',
        borderColor: 'rgba(255,255,255,0.1)',
        borderWidth: 1,
        padding: 10,
        callbacks: {
          title: ctx => ctx[0].label,
          label: ctx => `count : ${ctx.parsed.y}`
        }
      }
    },
    scales: {
      x: {
        grid: { color: 'rgba(255,255,255,0.05)' },
        ticks: { color: 'rgba(255,255,255,0.4)', font: { family: 'Montserrat', size: 11 } },
        border: { color: 'rgba(255,255,255,0.1)' }
      },
      y: {
        beginAtZero: true,
        grid: { color: 'rgba(255,255,255,0.05)' },
        ticks: {
          color: 'rgba(255,255,255,0.4)',
          font: { family: 'Montserrat', size: 11 },
          stepSize: 0.75
        },
        border: { color: 'rgba(255,255,255,0.1)' }
      }
    }
  }
});

// ---- Render recent bookings list ----
const listEl = document.getElementById('recentBookings');
listEl.innerHTML = '';

const badgeMap = {
  confirmed: 'badge-confirmed',
  pending:   'badge-pending',
  completed: 'badge-completed',
  cancelled: 'badge-cancelled',
};

// Show latest 4
const recent = [...bookings].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 4);

recent.forEach(b => {
  const row = document.createElement('div');
  row.className = 'booking-row';
  row.innerHTML = `
    <div class="booking-info">
      <p class="booking-name">${b.name}</p>
      <p class="booking-meta">${b.service} &middot; ${b.date}</p>
    </div>
    <span class="badge ${badgeMap[b.status] || 'badge-completed'}">${capitalize(b.status)}</span>
  `;
  listEl.appendChild(row);
});

function capitalize(str) {
  return str.charAt(0).toUpperCase() + str.slice(1);
}
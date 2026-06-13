/* =============================================
   ManVtee Pictures — availability.js
   Live availability calendar powered by Supabase.

   Day states (from DB bookings):
     • fully-booked  → 12h cap reached OR no valid slot fits the shortest service
     • partial        → has bookings but hours remain
     • available      → no bookings at all
     • past / today   → greyed / gold-bordered (not clickable)
   ============================================= */

const db = window.supabaseClient;

/* ---- Config (must match book.js) ---- */
const MAX_DAY_H   = 12;  // max cumulative session hours per calendar day
const DAY_START_H = 8;   // 08:00
const DAY_END_H   = 20;  // 20:00

/* ---- State ---- */
const today = new Date();
today.setHours(0, 0, 0, 0);

let currentYear  = today.getFullYear();
let currentMonth = today.getMonth();   // 0-indexed
let selectedDate = null;

/* bookingMap: { 'YYYY-MM-DD': { hoursUsed: number, count: number } } */
let bookingMap = {};
/* shortestServiceH: minimum duration_h among active services */
let shortestServiceH = 1;

/* ---- DOM refs ---- */
const calGrid  = document.getElementById('calGrid');
const calTitle = document.getElementById('calTitle');
const prevBtn  = document.getElementById('prevMonth');
const nextBtn  = document.getElementById('nextMonth');
const legend   = document.getElementById('calLegend');

const MONTHS = [
  'January','February','March','April','May','June',
  'July','August','September','October','November','December'
];

/* =============================================
   FETCH DATA FROM SUPABASE
   Loads bookings for a ±2 month window around
   current view, plus active services metadata.
   ============================================= */
async function loadCalendarData(year, month) {
  /* Date range: first day of current month to last day of month+1 */
  const rangeStart = `${year}-${String(month + 1).padStart(2,'0')}-01`;
  const endMonth   = new Date(year, month + 3, 0); // last day of 2 months ahead
  const rangeEnd   = endMonth.toISOString().split('T')[0];

  /* Fetch active services to know durations */
  const { data: services } = await db
    .from('services')
    .select('id, name, duration_h')
    .eq('is_active', true);

  if (services && services.length > 0) {
    shortestServiceH = Math.min(...services.map(s => Number(s.duration_h || 1)));
  }

  /* Build a lookup: service_name → duration_h */
  const svcDurMap = {};
  (services || []).forEach(s => { svcDurMap[s.name] = Number(s.duration_h || 1); });

  /* Fetch all non-cancelled bookings in range */
  const { data: bookings, error } = await db
    .from('bookings')
    .select('session_date, service_name, session_time')
    .gte('session_date', rangeStart)
    .lte('session_date', rangeEnd)
    .in('status', ['pending', 'confirmed', 'completed']);

  if (error) { console.error('Calendar load error:', error); return; }

  /* Aggregate per day */
  bookingMap = {};
  (bookings || []).forEach(b => {
    const d = b.session_date;
    if (!bookingMap[d]) bookingMap[d] = { hoursUsed: 0, count: 0 };
    const dur = svcDurMap[b.service_name] || 1;
    bookingMap[d].hoursUsed += dur;
    bookingMap[d].count     += 1;
  });
}

/* =============================================
   DETERMINE DAY STATUS
   Returns: 'past' | 'today' | 'available' | 'partial' | 'full'
   ============================================= */
function getDayStatus(iso, dateObj) {
  if (dateObj < today)                       return 'past';
  if (dateObj.getTime() === today.getTime()) return 'today';

  const entry = bookingMap[iso];
  if (!entry) return 'available';

  const hoursLeft = MAX_DAY_H - entry.hoursUsed;

  /* Full if cap reached OR not enough room for even the shortest service */
  if (hoursLeft <= 0 || hoursLeft < shortestServiceH) return 'full';

  return 'partial';
}

/* =============================================
   RENDER CALENDAR
   ============================================= */
function renderCalendar(year, month) {
  calGrid.innerHTML = '';
  calTitle.textContent = `${MONTHS[month]} ${year}`;

  const firstDay    = new Date(year, month, 1).getDay(); // 0=Sun
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  /* Empty leading cells */
  for (let i = 0; i < firstDay; i++) {
    const empty = document.createElement('div');
    empty.className = 'cal-day empty';
    calGrid.appendChild(empty);
  }

  /* Day cells */
  for (let d = 1; d <= daysInMonth; d++) {
    const dateObj = new Date(year, month, d);
    const iso     = `${year}-${String(month + 1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
    const status  = getDayStatus(iso, dateObj);

    const cell = document.createElement('div');
    cell.className = 'cal-day';
    cell.textContent = d;

    switch (status) {
      case 'past':
        cell.classList.add('past');
        break;

      case 'today':
        cell.classList.add('today');
        cell.title = 'Today';
        /* Today is still clickable if it has hours left */
        if (!bookingMap[iso] || (MAX_DAY_H - (bookingMap[iso]?.hoursUsed || 0)) >= shortestServiceH) {
          cell.classList.add('available');
          cell.addEventListener('click', () => selectDate(iso, cell));
        }
        break;

      case 'available':
        cell.classList.add('available');
        cell.title = 'Available — click to book';
        cell.addEventListener('click', () => selectDate(iso, cell));
        break;

      case 'partial': {
        const entry    = bookingMap[iso];
        const hoursLeft = MAX_DAY_H - entry.hoursUsed;
        cell.classList.add('partial');
        cell.title = `${entry.count} booking${entry.count > 1 ? 's' : ''} — ${hoursLeft}h remaining`;
        cell.addEventListener('click', () => selectDate(iso, cell));
        break;
      }

      case 'full':
        cell.classList.add('full');
        cell.title = 'Fully booked';
        break;
    }

    /* Re-apply selected state */
    if (selectedDate === iso) cell.classList.add('selected');

    calGrid.appendChild(cell);
  }
}

/* =============================================
   SELECT A DATE → redirect to booking page
   ============================================= */
function selectDate(iso, cell) {
  document.querySelectorAll('.cal-day.selected').forEach(el => el.classList.remove('selected'));
  selectedDate = iso;
  cell.classList.add('selected');
  setTimeout(() => { window.location.href = `book.html?date=${iso}`; }, 380);
}

/* =============================================
   LOAD + RENDER (async)
   ============================================= */
async function init() {
  /* Show loading state */
  calGrid.innerHTML = '<p style="grid-column:1/-1;text-align:center;font-size:12px;opacity:.35;padding:20px 0;">Loading…</p>';
  await loadCalendarData(currentYear, currentMonth);
  renderCalendar(currentYear, currentMonth);
}

/* =============================================
   NAVIGATION
   ============================================= */
prevBtn.addEventListener('click', async () => {
  currentMonth--;
  if (currentMonth < 0) { currentMonth = 11; currentYear--; }
  /* Don't go before current month */
  const now = new Date();
  if (currentYear < now.getFullYear() ||
     (currentYear === now.getFullYear() && currentMonth < now.getMonth())) {
    currentMonth = now.getMonth();
    currentYear  = now.getFullYear();
  }
  calGrid.innerHTML = '<p style="grid-column:1/-1;text-align:center;font-size:12px;opacity:.35;padding:20px 0;">Loading…</p>';
  await loadCalendarData(currentYear, currentMonth);
  renderCalendar(currentYear, currentMonth);
});

nextBtn.addEventListener('click', async () => {
  currentMonth++;
  if (currentMonth > 11) { currentMonth = 0; currentYear++; }
  calGrid.innerHTML = '<p style="grid-column:1/-1;text-align:center;font-size:12px;opacity:.35;padding:20px 0;">Loading…</p>';
  await loadCalendarData(currentYear, currentMonth);
  renderCalendar(currentYear, currentMonth);
});

/* ---- Init ---- */
init();
// =============================================
//  ManVtee Pictures — adminCalendar.js
//  Admin calendar: renders bookings as dots,
//  click day to see bookings in detail panel
// =============================================

// WITH THIS:
const db = window.supabaseClient;

// bookingMap and availabilityMap populated after DB fetch
let bookingMap      = {};   // 'YYYY-MM-DD' -> [bookings]
let availabilityMap = {};   // 'YYYY-MM-DD' -> { is_available, note }

async function loadData() {
  // Fetch entire bookings table (date + display fields only)
  const { data: bData, error: bErr } = await db
    .from('bookings')
    .select('id, client_name, service_name, session_date, session_time, status, price')
    .order('session_date', { ascending: true });

  if (!bErr && bData) {
    bookingMap = {};
    bData.forEach(b => {
      const iso = b.session_date; // already 'YYYY-MM-DD'
      if (!bookingMap[iso]) bookingMap[iso] = [];
      bookingMap[iso].push(b);
    });
  }

  // Fetch availability overrides
  const { data: aData, error: aErr } = await db
    .from('availability')
    .select('date, is_available, note');

  if (!aErr && aData) {
    availabilityMap = {};
    aData.forEach(a => { availabilityMap[a.date] = a; });
  }

  renderCalendar(currentYear, currentMonth);

  // Auto-select today
  const todayIso = today.toISOString().split('T')[0];
  const todayCell = document.querySelector(`.cal-cell[data-iso="${todayIso}"]`);
  if (todayCell) selectDay(todayIso, todayCell);
  else {
    detailDate.textContent = today.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
    detailList.innerHTML = '<p class="no-bookings">Select a day to view bookings</p>';
  }
}



// ---- State ----
const today = new Date();
today.setHours(0, 0, 0, 0);

let currentYear  = today.getFullYear();
let currentMonth = today.getMonth();
let selectedDate = null;

const MONTHS = ['January','February','March','April','May','June',
                'July','August','September','October','November','December'];

// ---- DOM ----
const calGrid     = document.getElementById('calGrid');
const calTitle    = document.getElementById('calTitle');
const detailDate  = document.getElementById('detailDate');
const detailList  = document.getElementById('detailBookings');

// REPLACE renderCalendar entirely:
function renderCalendar(year, month) {
  calGrid.innerHTML = '';
  calTitle.textContent = `${MONTHS[month]} ${year}`;

  const firstDay    = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  for (let i = 0; i < firstDay; i++) {
    const empty = document.createElement('div');
    empty.className = 'cal-cell empty';
    calGrid.appendChild(empty);
  }

  for (let d = 1; d <= daysInMonth; d++) {
    const iso     = `${year}-${String(month+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
    const dateObj = new Date(year, month, d);

    const hasBooking  = !!bookingMap[iso];
    const avail       = availabilityMap[iso];
    const isBlocked   = avail && !avail.is_available;

    const cell = document.createElement('div');
    cell.className  = 'cal-cell';
    cell.dataset.iso = iso;

    if (dateObj.getTime() === today.getTime()) cell.classList.add('today');
    if (iso === selectedDate)                   cell.classList.add('selected');
    if (hasBooking)                             cell.classList.add('has-booking');
    if (isBlocked)                              cell.classList.add('blocked');

    cell.innerHTML = `<span class="day-num">${d}</span>`;

    if (hasBooking) {
      const dot = document.createElement('div');
      dot.className = 'booking-dot';
      cell.appendChild(dot);
    }
    if (isBlocked) {
      const tag = document.createElement('div');
      tag.className   = 'blocked-tag';
      tag.textContent = 'Blocked';
      cell.appendChild(tag);
    }

    cell.addEventListener('click', () => selectDay(iso, cell));
    calGrid.appendChild(cell);
  }
}

// REPLACE selectDay entirely:
function selectDay(iso, cell) {
  document.querySelectorAll('.cal-cell.selected').forEach(c => c.classList.remove('selected'));
  cell.classList.add('selected');
  selectedDate = iso;

  const [y, m, d]  = iso.split('-');
  const dateObj    = new Date(parseInt(y), parseInt(m)-1, parseInt(d));
  detailDate.textContent = dateObj.toLocaleDateString('en-US', { weekday:'long', year:'numeric', month:'long', day:'numeric' });

  const dayBookings = bookingMap[iso] || [];
  const avail       = availabilityMap[iso];
  const isBlocked   = avail && !avail.is_available;
  detailList.innerHTML  = '';

  // Show blocked note if set
  if (isBlocked) {
    const note = document.createElement('p');
    note.className   = 'blocked-note';
    note.textContent = `🚫 Blocked${avail.note ? ': ' + avail.note : ''}`;
    detailList.appendChild(note);
  }

  if (dayBookings.length === 0 && !isBlocked) {
    detailList.innerHTML = '<p class="no-bookings">No bookings</p>';
    return;
  }

  const badgeMap = { confirmed:'badge-confirmed', pending:'badge-pending', completed:'badge-completed', cancelled:'badge-cancelled' };

  dayBookings.forEach(b => {
    const time = b.session_time ? b.session_time.slice(0,5) : '';
    const entry = document.createElement('div');
    entry.className = 'detail-entry';
    entry.innerHTML = `
      <p class="entry-name">${b.client_name}</p>
      <p class="entry-service">${b.service_name}${time ? ' · <span class="entry-time">' + time + '</span>' : ''}</p>
      <div class="entry-footer">
        <span class="badge ${badgeMap[b.status] || ''}">${capitalize(b.status)}</span>
        <span class="entry-price">R ${Number(b.price).toLocaleString()}</span>
      </div>
    `;
    detailList.appendChild(entry);
  });
}

// ---- Nav ----
document.getElementById('prevMonth').addEventListener('click', () => {
  currentMonth--;
  if (currentMonth < 0) { currentMonth = 11; currentYear--; }
  renderCalendar(currentYear, currentMonth);
});

document.getElementById('nextMonth').addEventListener('click', () => {
  currentMonth++;
  if (currentMonth > 11) { currentMonth = 0; currentYear++; }
  renderCalendar(currentYear, currentMonth);
});

/// REPLACE the last block (from "// ---- Init ----" to end of file):
function capitalize(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

loadData();
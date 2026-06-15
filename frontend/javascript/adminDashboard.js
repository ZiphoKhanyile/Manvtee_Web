/* =============================================
   adminDashboard.js — Morning briefing
   ============================================= */

const db = window.supabaseClient;

/* Greeting + date */
const hour = new Date().getHours();
const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
document.getElementById('briefGreeting').textContent = greeting;
document.getElementById('briefDate').textContent = new Date().toLocaleDateString('en-ZA', {
  weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
});

/* =============================================
   LOAD ALL
   ============================================= */
async function loadAll() {
  const [{ data: bookings }, { data: payments }, { data: messages }] = await Promise.all([
    db.from('bookings').select('*').order('session_date', { ascending: true }),
    db.from('payments').select('*').order('created_at', { ascending: false }),
    db.from('contact_messages').select('*').order('created_at', { ascending: false }),
  ]);

  const b = bookings || [];
  const p = payments || [];
  const m = messages || [];

  renderHeadline(b);
  renderTimeline(b);
  renderRunway(b, p);
  renderPending(b);
  renderMessages(m);
  renderPayments(p);
}

/* =============================================
   HEADLINE — sessions this week
   ============================================= */
function renderHeadline(bookings) {
  const today = new Date(); today.setHours(0,0,0,0);
  const week  = new Date(today); week.setDate(today.getDate() + 7);
  const count = bookings.filter(b => {
    const d = new Date(b.session_date);
    return d >= today && d < week && b.status !== 'cancelled';
  }).length;
  document.getElementById('headlineNum').textContent   = count;
  document.getElementById('headlineLabel').textContent =
    count === 1 ? 'upcoming session this week' : 'upcoming sessions this week';
}

/* =============================================
   TIMELINE — next 7 days
   ============================================= */
function renderTimeline(bookings) {
  const el    = document.getElementById('timeline');
  const today = new Date(); today.setHours(0,0,0,0);
  const days  = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(today); d.setDate(today.getDate() + i); return d;
  });

  el.innerHTML = '';
  days.forEach(day => {
    const isToday = day.getTime() === today.getTime();
    const dateStr = day.toISOString().slice(0, 10);
    const sessions = bookings.filter(b => b.session_date === dateStr && b.status !== 'cancelled');

    const row = document.createElement('div');
    row.className = 'timeline-day';
    row.innerHTML = `
      <div class="tl-date">
        <span class="tl-day-name">${day.toLocaleDateString('en-ZA', { weekday: 'short' })}</span>
        <span class="tl-day-num ${isToday ? 'today' : ''}">${day.getDate()}</span>
      </div>
      <div class="tl-spine"></div>
      <div class="tl-sessions">
        ${sessions.length === 0
          ? `<span class="tl-empty">No sessions</span>`
          : sessions.map(s => `
              <div class="tl-session">
                <div>
                  <p class="tl-client">${escHtml(s.client_name)}</p>
                  <p class="tl-service">${escHtml(s.service_name)}${s.session_time ? ' · ' + s.session_time.slice(0,5) : ''}</p>
                </div>
                <span class="status-pill pill-${s.status}">${s.status}</span>
              </div>`).join('')}
      </div>
    `;
    el.appendChild(row);
  });
}

/* =============================================
   RUNWAY — monthly revenue
   ============================================= */
function renderRunway(bookings, payments) {
  const now   = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  const end   = new Date(now.getFullYear(), now.getMonth() + 1, 1);

  const earned = payments
    .filter(p => p.status === 'completed' && new Date(p.paid_at) >= start && new Date(p.paid_at) < end)
    .reduce((s, p) => s + (p.amount || 0), 0);

  const target = bookings
    .filter(b => new Date(b.session_date) >= start && new Date(b.session_date) < end && b.status !== 'cancelled')
    .reduce((s, b) => s + (b.price || 0), 0);

  const pct = target > 0 ? Math.min(100, Math.round((earned / target) * 100)) : 0;

  document.getElementById('runwayEarned').textContent = 'R ' + earned.toLocaleString('en-ZA');
  document.getElementById('runwayTarget').textContent = `of R ${target.toLocaleString('en-ZA')} this month`;
  document.getElementById('runwayPct').textContent    = `${pct}% collected`;
  setTimeout(() => {
    document.getElementById('runwayFill').style.width = pct + '%';
  }, 200);
}

/* =============================================
   PENDING BOOKINGS
   ============================================= */
function renderPending(bookings) {
  const el      = document.getElementById('pendingList');
  const pending = bookings.filter(b => b.status === 'pending').slice(0, 5);

  document.getElementById('pendingCount').textContent = pending.length || '';

  if (!pending.length) {
    el.innerHTML = `<p class="empty-state">No pending bookings — all clear.</p>`;
    return;
  }

  el.innerHTML = pending.map(b => `
    <div class="side-item">
      <div class="side-item-main">
        <span class="side-name">${escHtml(b.client_name)}</span>
        <span class="side-meta">${escHtml(b.service_name)} · ${b.session_date}</span>
      </div>
      <a href="adminBookings.html" class="side-action">Confirm →</a>
    </div>
  `).join('');
}

/* =============================================
   UNREAD MESSAGES
   ============================================= */
function renderMessages(messages) {
  const el     = document.getElementById('msgList');
  const unread = messages.filter(m => !m.is_read).slice(0, 4);

  document.getElementById('msgCount').textContent = unread.length || '';

  if (!unread.length) {
    el.innerHTML = `<p class="empty-state">No unread messages.</p>`;
    return;
  }

  el.innerHTML = unread.map(m => `
    <div class="side-item">
      <div class="side-item-main">
        <span class="side-name">${escHtml(m.full_name)}</span>
        <span class="side-meta">${escHtml(m.message.slice(0, 55))}…</span>
      </div>
    </div>
  `).join('');
}

/* =============================================
   RECENT PAYMENTS
   ============================================= */
function renderPayments(payments) {
  const el     = document.getElementById('paymentList');
  const recent = payments.filter(p => p.status === 'completed').slice(0, 4);

  if (!recent.length) {
    el.innerHTML = `<p class="empty-state">No payments recorded yet.</p>`;
    return;
  }

  el.innerHTML = recent.map(p => `
    <div class="side-item">
      <div class="side-item-main">
        <span class="side-name">${escHtml(p.client_name)}</span>
        <span class="side-meta">${p.paid_at} · ${p.method || ''}</span>
      </div>
      <span class="side-value">R ${Number(p.amount).toLocaleString('en-ZA')}</span>
    </div>
  `).join('');
}

/* =============================================
   UTILS
   ============================================= */
function escHtml(s) {
  return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

loadAll();
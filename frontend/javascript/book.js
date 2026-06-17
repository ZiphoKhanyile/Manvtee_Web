/* =============================================
   ManVtee Pictures — book.js
   Dynamic booking form with Supabase + EmailJS
   - Services loaded live from DB
   - Time slots 08:00–20:00, blocked if taken
   - Duplicate same-person+service+day check
   - 12h daily cap across all bookings
   - Invoice email via EmailJS on successful submit
   ============================================= */

const db = window.supabaseClient;

/* ---- DOM refs ---- */
const submitBtn      = document.getElementById('submitBtn');
const formSuccess    = document.getElementById('formSuccess');
const nameInput      = document.getElementById('bookName');
const emailInput     = document.getElementById('bookEmail');
const phoneInput     = document.getElementById('bookPhone');
const serviceSelect  = document.getElementById('bookService');
const dateInput      = document.getElementById('bookDate');
const timeSlotsWrap  = document.getElementById('timeSlotsWrap');
const timeSlotGrid   = document.getElementById('timeSlotGrid');
const locationInput  = document.getElementById('bookLocation');
const notesInput     = document.getElementById('bookNotes');
const priceLine      = document.getElementById('priceLine');

/* ---- State ---- */
let servicesData     = [];
let selectedTime     = null;
let selectedService  = null;

/* =============================================
   OPERATING HOURS CONFIG
   ============================================= */
const DAY_START_H = 8;
const DAY_END_H   = 20;
const MAX_DAY_H   = 12;

function allSlots() {
  const slots = [];
  for (let h = DAY_START_H; h < DAY_END_H; h++) {
    slots.push(`${String(h).padStart(2,'0')}:00`);
    slots.push(`${String(h).padStart(2,'0')}:30`);
  }
  return slots;
}

function toH(t) {
  const [h, m] = t.split(':').map(Number);
  return h + m / 60;
}

/* =============================================
   VALIDATION POPUP
   ============================================= */
(function injectModal() {
  const modal = document.createElement('div');
  modal.id = 'validationModal';
  modal.innerHTML = `
    <div class="vm-backdrop"></div>
    <div class="vm-box">
      <div class="vm-icon">
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
          <circle cx="12" cy="12" r="10"/>
          <line x1="12" y1="8" x2="12" y2="12"/>
          <line x1="12" y1="16" x2="12.01" y2="16"/>
        </svg>
      </div>
      <h3 class="vm-title">Please fix the following</h3>
      <ul class="vm-list" id="vmList"></ul>
      <button class="vm-close" id="vmClose">GOT IT</button>
    </div>`;
  document.body.appendChild(modal);

  const style = document.createElement('style');
  style.textContent = `
    #validationModal { display:none; position:fixed; inset:0; z-index:9999; align-items:center; justify-content:center; }
    #validationModal.vm-open { display:flex; }
    .vm-backdrop { position:absolute; inset:0; background:rgba(0,0,0,.55); backdrop-filter:blur(3px); animation:vmFadeIn .2s ease; }
    .vm-box { position:relative; background:#1a1a1a; border:1px solid rgba(212,175,55,.25); border-radius:4px; padding:2.2rem 2.5rem 2rem; max-width:420px; width:90%; text-align:center; animation:vmSlideUp .25s ease; }
    .vm-icon { color:#d4af37; margin-bottom:1rem; }
    .vm-title { font-family:'Playfair Display',serif; font-size:1.15rem; color:#f0ede8; margin:0 0 1rem; font-weight:500; }
    .vm-list { list-style:none; padding:0; margin:0 0 1.5rem; text-align:left; }
    .vm-list li { font-family:'Montserrat',sans-serif; font-size:.82rem; color:rgba(240,237,232,.75); padding:.35rem 0 .35rem 1.2rem; position:relative; border-bottom:1px solid rgba(255,255,255,.05); }
    .vm-list li:last-child { border-bottom:none; }
    .vm-list li::before { content:'—'; position:absolute; left:0; color:#d4af37; }
    .vm-close { font-family:'Montserrat',sans-serif; font-size:.78rem; letter-spacing:.12em; color:#1a1a1a; background:#d4af37; border:none; padding:.65rem 2rem; cursor:pointer; border-radius:2px; transition:opacity .2s; }
    .vm-close:hover { opacity:.85; }
    @keyframes vmFadeIn  { from{opacity:0} to{opacity:1} }
    @keyframes vmSlideUp { from{transform:translateY(18px);opacity:0} to{transform:translateY(0);opacity:1} }
  `;
  document.head.appendChild(style);
})();

function showValidationPopup(errors) {
  const modal = document.getElementById('validationModal');
  document.getElementById('vmList').innerHTML = errors.map(e => `<li>${e}</li>`).join('');
  modal.classList.add('vm-open');
}
function closeValidationPopup() {
  document.getElementById('validationModal').classList.remove('vm-open');
}
document.addEventListener('click', e => {
  if (e.target.id === 'vmClose' || e.target.classList.contains('vm-backdrop')) closeValidationPopup();
});

/* =============================================
   LOAD SERVICES FROM DB
   ============================================= */
async function loadServices() {
  const { data, error } = await db
    .from('services')
    .select('id, name, price, duration_h, category')
    .eq('is_active', true)
    .order('name', { ascending: true });

  if (error || !data) { console.error('Services load failed', error); return; }
  servicesData = data;

  serviceSelect.innerHTML = '<option value="" disabled selected>Select a service</option>';
  data.forEach(svc => {
    const opt = document.createElement('option');
    opt.value       = svc.id;
    opt.textContent = `${svc.name} — R${Number(svc.price).toLocaleString('en-ZA')}`;
    opt.dataset.duration = svc.duration_h || 1;
    serviceSelect.appendChild(opt);
  });
}

serviceSelect.addEventListener('change', () => {
  selectedService = servicesData.find(s => s.id === serviceSelect.value) || null;
  selectedTime    = null;
  if (selectedService && priceLine) {
    priceLine.textContent = `R${Number(selectedService.price).toLocaleString('en-ZA')}`;
    priceLine.style.display = 'block';
  } else if (priceLine) {
    priceLine.style.display = 'none';
  }
  if (dateInput.value) buildTimeSlots(dateInput.value);
  setError(serviceSelect, false);
});

dateInput.addEventListener('change', () => {
  selectedTime = null;
  if (dateInput.value) buildTimeSlots(dateInput.value);
  setError(dateInput, false);
});

/* =============================================
   BUILD TIME SLOT GRID
   ============================================= */
async function buildTimeSlots(dateStr) {
  if (!dateStr) return;
  timeSlotsWrap.style.display = 'block';
  timeSlotGrid.innerHTML = '<p style="font-size:12px;opacity:.4;padding:8px 0;">Loading times…</p>';

  const duration = selectedService ? Number(selectedService.duration_h || 1) : 0;

  const { data: bookings, error } = await db
    .from('bookings')
    .select('session_time, service_name, client_email')
    .eq('session_date', dateStr)
    .in('status', ['pending', 'confirmed', 'completed']);

  if (error) { console.error(error); return; }

  const hoursUsed = bookings.reduce((sum, b) => {
    const svc = servicesData.find(s => s.name === b.service_name);
    return sum + (svc ? Number(svc.duration_h || 1) : 1);
  }, 0);

  const hoursLeft   = MAX_DAY_H - hoursUsed;
  const takenTimes  = new Set(bookings.map(b => b.session_time ? b.session_time.slice(0,5) : null).filter(Boolean));
  const emailVal    = emailInput.value.trim().toLowerCase();
  const alreadyBooked = emailVal && selectedService
    ? bookings.some(b =>
        b.client_email && b.client_email.toLowerCase() === emailVal &&
        b.service_name === selectedService.name)
    : false;

  const slots = allSlots();
  timeSlotGrid.innerHTML = '';

  if (hoursLeft <= 0) {
    timeSlotGrid.innerHTML = `<p class="slots-full-msg">Fully booked for this day. Please choose another date.</p>`;
    return;
  }

  slots.forEach(slot => {
    const btn        = document.createElement('button');
    btn.type         = 'button';
    btn.className    = 'time-slot';
    btn.textContent  = slot;

    const slotH      = toH(slot);
    const endH       = slotH + duration;
    const endsInTime = endH <= DAY_END_H;
    const notTaken   = !takenTimes.has(slot);
    const fitsInDay  = duration <= hoursLeft;
    const available  = endsInTime && notTaken && fitsInDay && !alreadyBooked;

    if (!available) {
      btn.classList.add('disabled');
      btn.disabled = true;
      if (!endsInTime)      btn.title = 'Session would end after 20:00';
      else if (!notTaken)   btn.title = 'This time is already booked';
      else if (!fitsInDay)  btn.title = 'Not enough hours left in the day';
      else if (alreadyBooked) btn.title = 'You already have this service booked today';
    } else {
      btn.addEventListener('click', () => {
        timeSlotGrid.querySelectorAll('.time-slot').forEach(b => b.classList.remove('selected'));
        btn.classList.add('selected');
        selectedTime = slot;
        setError(timeSlotsWrap, false);
      });
    }
    timeSlotGrid.appendChild(btn);
  });

  if (selectedTime) {
    timeSlotGrid.querySelectorAll('.time-slot').forEach(b => {
      if (b.textContent === selectedTime && !b.disabled) b.classList.add('selected');
    });
  }
}

/* =============================================
   FORM VALIDATION
   ============================================= */
function setError(el, hasError) {
  el.style.borderColor = hasError ? 'rgba(200,60,60,.6)' : '';
}

function validateForm() {
  const errors     = [];
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const today      = new Date(); today.setHours(0,0,0,0);

  const noName = !nameInput.value.trim();
  setError(nameInput, noName);
  if (noName) errors.push('Full name is required.');

  const noEmail  = !emailInput.value.trim();
  const badEmail = !noEmail && !emailRegex.test(emailInput.value.trim());
  setError(emailInput, noEmail || badEmail);
  if (noEmail)       errors.push('Email address is required.');
  else if (badEmail) errors.push('Please enter a valid email address.');

  const noPhone = !phoneInput.value.trim();
  setError(phoneInput, noPhone);
  if (noPhone) errors.push('Phone number is required.');

  const noService = !serviceSelect.value;
  setError(serviceSelect, noService);
  if (noService) errors.push('Please select a service.');

  const noDate = !dateInput.value;
  if (noDate) {
    setError(dateInput, true);
    errors.push('Session date is required.');
  } else {
    const chosen = new Date(dateInput.value + 'T00:00:00');
    if (chosen < today) {
      setError(dateInput, true);
      errors.push('Session date cannot be in the past.');
    }
  }

  if (!selectedTime) {
    setError(timeSlotsWrap, true);
    errors.push('Please select a time slot.');
  }

  const noLocation = !locationInput.value.trim();
  setError(locationInput, noLocation);
  if (noLocation) errors.push('Location is required.');

  return errors;
}

/* =============================================
   SUPABASE HELPERS
   ============================================= */
async function resolveClientId(fullName, email, phone) {
  const { data: existing } = await db.from('clients').select('id').eq('email', email).limit(1);
  if (existing && existing.length > 0) return existing[0].id;
  const { data: created, error } = await db.from('clients')
    .insert({ full_name: fullName, email, phone: phone || null, source: 'Website' })
    .select('id').single();
  if (error) throw error;
  return created.id;
}

/* =============================================
   GENERATE BOOKING REFERENCE
   ============================================= */
function generateRef() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let ref = 'MVT-';
  for (let i = 0; i < 6; i++) ref += chars[Math.floor(Math.random() * chars.length)];
  return ref;
}

/* =============================================
   FORMAT DATE — "15 June 2026"
   ============================================= */
function formatDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const months = ['January','February','March','April','May','June',
                  'July','August','September','October','November','December'];
  return `${d} ${months[m - 1]} ${y}`;
}

/* =============================================
   BUILD INVOICE HTML EMAIL
   ============================================= */
function buildInvoiceHtml({ ref, clientName, clientEmail, clientPhone,
                             serviceName, sessionDate, sessionTime,
                             location, duration, price, notes }) {
  const formattedDate  = formatDate(sessionDate);
  const formattedPrice = `R${Number(price).toLocaleString('en-ZA', { minimumFractionDigits: 2 })}`;
  const durationLabel  = `${duration}h session`;
  const issued         = formatDate(new Date().toISOString().split('T')[0]);

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1.0"/>
<title>Booking Invoice — ManVtee Pictures</title>
</head>
<body style="margin:0;padding:0;background:#0d0d0d;font-family:'Helvetica Neue',Arial,sans-serif;">

<table width="100%" cellpadding="0" cellspacing="0" style="background:#0d0d0d;padding:40px 20px;">
<tr><td align="center">
<table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;">

  <!-- HEADER -->
  <tr>
    <td style="background:#111111;border:1px solid rgba(212,175,55,0.2);padding:48px 48px 36px;text-align:center;">
      <p style="margin:0 0 4px;font-size:11px;letter-spacing:0.18em;color:rgba(212,175,55,0.7);text-transform:uppercase;">ManVtee Pictures</p>
      <h1 style="margin:12px 0 0;font-size:28px;font-weight:300;color:#f0ede8;letter-spacing:0.04em;">Booking Invoice</h1>
      <div style="margin:20px auto 0;width:48px;height:1px;background:rgba(212,175,55,0.4);"></div>
    </td>
  </tr>

  <!-- REF + DATE ROW -->
  <tr>
    <td style="background:#161616;border-left:1px solid rgba(212,175,55,0.2);border-right:1px solid rgba(212,175,55,0.2);padding:20px 48px;">
      <table width="100%" cellpadding="0" cellspacing="0">
        <tr>
          <td style="font-size:12px;color:rgba(255,255,255,0.4);letter-spacing:0.08em;text-transform:uppercase;">Reference</td>
          <td align="right" style="font-size:12px;color:rgba(255,255,255,0.4);letter-spacing:0.08em;text-transform:uppercase;">Date Issued</td>
        </tr>
        <tr>
          <td style="font-size:17px;font-weight:600;color:#d4af37;letter-spacing:0.06em;padding-top:4px;">${ref}</td>
          <td align="right" style="font-size:14px;color:rgba(255,255,255,0.65);padding-top:4px;">${issued}</td>
        </tr>
      </table>
    </td>
  </tr>

  <!-- GREETING -->
  <tr>
    <td style="background:#111111;border-left:1px solid rgba(212,175,55,0.2);border-right:1px solid rgba(212,175,55,0.2);padding:32px 48px 0;">
      <p style="margin:0;font-size:14px;font-weight:300;color:rgba(255,255,255,0.75);line-height:1.8;">
        Dear <strong style="color:#f0ede8;font-weight:500;">${clientName}</strong>,<br/>
        Thank you for your booking request with ManVtee Pictures. Your session details are confirmed below.
        <strong style="color:#d4af37;">To finalise your booking, please complete your payment by the due date or pay 50% of the amount due.</strong>
      </p>
    </td>
  </tr>

  <!-- SESSION DETAILS -->
  <tr>
    <td style="background:#111111;border-left:1px solid rgba(212,175,55,0.2);border-right:1px solid rgba(212,175,55,0.2);padding:32px 48px;">
      <p style="margin:0 0 16px;font-size:10px;letter-spacing:0.14em;color:rgba(255,255,255,0.35);text-transform:uppercase;">Session Details</p>
      <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">
        <tr>
          <td style="padding:12px 16px;font-size:13px;color:rgba(255,255,255,0.45);border-bottom:1px solid rgba(255,255,255,0.06);width:40%;">Service</td>
          <td style="padding:12px 16px;font-size:13px;color:#f0ede8;font-weight:500;border-bottom:1px solid rgba(255,255,255,0.06);">${serviceName}</td>
        </tr>
        <tr>
          <td style="padding:12px 16px;font-size:13px;color:rgba(255,255,255,0.45);border-bottom:1px solid rgba(255,255,255,0.06);">Date</td>
          <td style="padding:12px 16px;font-size:13px;color:#f0ede8;border-bottom:1px solid rgba(255,255,255,0.06);">${formattedDate}</td>
        </tr>
        <tr>
          <td style="padding:12px 16px;font-size:13px;color:rgba(255,255,255,0.45);border-bottom:1px solid rgba(255,255,255,0.06);">Time</td>
          <td style="padding:12px 16px;font-size:13px;color:#f0ede8;border-bottom:1px solid rgba(255,255,255,0.06);">${sessionTime}</td>
        </tr>
        <tr>
          <td style="padding:12px 16px;font-size:13px;color:rgba(255,255,255,0.45);border-bottom:1px solid rgba(255,255,255,0.06);">Duration</td>
          <td style="padding:12px 16px;font-size:13px;color:#f0ede8;border-bottom:1px solid rgba(255,255,255,0.06);">${durationLabel}</td>
        </tr>
        <tr>
          <td style="padding:12px 16px;font-size:13px;color:rgba(255,255,255,0.45);border-bottom:1px solid rgba(255,255,255,0.06);">Location</td>
          <td style="padding:12px 16px;font-size:13px;color:#f0ede8;border-bottom:1px solid rgba(255,255,255,0.06);">${location}</td>
        </tr>
        ${notes ? `
        <tr>
          <td style="padding:12px 16px;font-size:13px;color:rgba(255,255,255,0.45);">Notes</td>
          <td style="padding:12px 16px;font-size:13px;color:rgba(255,255,255,0.65);font-style:italic;">${notes}</td>
        </tr>` : ''}
      </table>
    </td>
  </tr>

  <!-- AMOUNT DUE -->
  <tr>
    <td style="background:#161616;border-left:1px solid rgba(212,175,55,0.2);border-right:1px solid rgba(212,175,55,0.2);padding:0 48px;">
      <table width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid rgba(212,175,55,0.15);padding-top:0;">
        <tr>
          <td style="padding:20px 0;font-size:12px;letter-spacing:0.1em;color:rgba(255,255,255,0.4);text-transform:uppercase;">Amount Due</td>
          <td align="right" style="padding:20px 0;font-size:26px;font-weight:600;color:#d4af37;letter-spacing:0.04em;">${formattedPrice}</td>
        </tr>
      </table>
    </td>
  </tr>

  <!-- PAYMENT INSTRUCTIONS -->
  <tr>
    <td style="background:#111111;border-left:1px solid rgba(212,175,55,0.2);border-right:1px solid rgba(212,175,55,0.2);padding:32px 48px;">
      <p style="margin:0 0 16px;font-size:10px;letter-spacing:0.14em;color:rgba(255,255,255,0.35);text-transform:uppercase;">Payment Instructions</p>

      <table width="100%" cellpadding="0" cellspacing="0" style="background:rgba(212,175,55,0.05);border:1px solid rgba(212,175,55,0.15);border-radius:2px;">
        <tr><td style="padding:24px 28px;">

          <p style="margin:0 0 12px;font-size:13px;font-weight:500;color:#d4af37;letter-spacing:0.04em;">Bank Transfer</p>
          <table cellpadding="0" cellspacing="0" style="font-size:13px;color:rgba(255,255,255,0.7);line-height:2;">
            <tr><td style="color:rgba(255,255,255,0.4);padding-right:24px;">Bank</td><td style="color:#f0ede8;font-weight:500;">Capitec Bank</td></tr>
            <tr><td style="color:rgba(255,255,255,0.4);padding-right:24px;">Account Name</td><td style="color:#f0ede8;font-weight:500;">VT Mtshali</td></tr>
            <tr><td style="color:rgba(255,255,255,0.4);padding-right:24px;">Account No.</td><td style="color:#f0ede8;font-weight:500;">1599216068</td></tr>
            <tr><td style="color:rgba(255,255,255,0.4);padding-right:24px;">Branch Code</td><td style="color:#f0ede8;font-weight:500;">470010</td></tr>
            <tr><td style="color:rgba(255,255,255,0.4);padding-right:24px;">Reference</td><td style="color:#d4af37;font-weight:700;letter-spacing:0.06em;">${clientName}</td></tr>
          </table>

          <div style="margin:20px 0;height:1px;background:rgba(255,255,255,0.06);"></div>

          <p style="margin:0 0 8px;font-size:12px;font-weight:400;color:rgba(255,255,255,0.55);line-height:1.7;">
            ⚡ <strong style="color:#f0ede8;">Use your full name</strong> — <span style="color:#d4af37;font-weight:600;">${clientName}</span> — as your payment reference so we can match your payment quickly.
          </p>
          <p style="margin:0;font-size:12px;font-weight:400;color:rgba(255,255,255,0.55);line-height:1.7;">
            📎 Once payment is made, <strong style="color:#f0ede8;">send your proof of payment</strong> to:<br/>
            <a href="mailto:vuyanimanvtee@gmail.com" style="color:#d4af37;text-decoration:none;">vuyanimanvtee@gmail.com</a>
            &nbsp;or WhatsApp <a href="https://wa.me/27665137971" style="color:#d4af37;text-decoration:none;">+27 66 513 7971</a>
          </p>

        </td></tr>
      </table>

      <p style="margin:20px 0 0;font-size:11px;color:rgba(255,255,255,0.3);line-height:1.8;">
        Your slot is reserved for <strong style="color:rgba(255,255,255,0.5);">48 hours</strong>. If payment is not received within this period, your booking may be released to other clients. Confirmation will be sent once payment is verified.
      </p>
    </td>
  </tr>

  <!-- ENQUIRIES -->
  <tr>
    <td style="background:#161616;border-left:1px solid rgba(212,175,55,0.2);border-right:1px solid rgba(212,175,55,0.2);padding:28px 48px;">
      <p style="margin:0 0 10px;font-size:10px;letter-spacing:0.14em;color:rgba(255,255,255,0.3);text-transform:uppercase;">Enquiries</p>
      <p style="margin:0;font-size:13px;color:rgba(255,255,255,0.55);line-height:1.8;">
        For any questions about your booking, please contact us:<br/>
        📧 <a href="mailto:vuyanimanvtee@gmail.com" style="color:#d4af37;text-decoration:none;">vuyanimanvtee@gmail.com</a><br/>
        📱 <a href="https://wa.me/27665137971" style="color:#d4af37;text-decoration:none;">WhatsApp: +27 66 513 7971</a><br/>
        🌐 <a href="https://www.manvteepictures.co.za" style="color:#d4af37;text-decoration:none;">www.manvteepictures.co.za</a>
      </p>
    </td>
  </tr>

  <!-- CLIENT DETAILS FOOTER -->
  <tr>
    <td style="background:#0f0f0f;border:1px solid rgba(212,175,55,0.2);border-top:none;padding:20px 48px;">
      <table width="100%" cellpadding="0" cellspacing="0">
        <tr>
          <td style="font-size:11px;color:rgba(255,255,255,0.25);line-height:1.8;">
            Billed to: ${clientName} &nbsp;|&nbsp; ${clientEmail} &nbsp;|&nbsp; ${clientPhone}<br/>
            <span style="font-size:10px;letter-spacing:0.06em;">© 2026 ManVtee Photography. All rights reserved.</span>
          </td>
          <td align="right">
            <p style="margin:0;font-size:10px;letter-spacing:0.12em;color:rgba(212,175,55,0.4);">MANVTEE PHOTOGRAPHY</p>
          </td>
        </tr>
      </table>
    </td>
  </tr>

</table>
</td></tr>
</table>
</body>
</html>`;
}

/* =============================================
   SEND INVOICE EMAIL VIA EMAILJS
   ============================================= */
async function sendInvoiceEmail(params) {
  /* EmailJS public key and IDs are set in book.html via emailjs.init()  */
  if (typeof emailjs === 'undefined') {
    console.warn('EmailJS not loaded — skipping email send.');
    return;
  }

  const htmlBody = buildInvoiceHtml(params);

  try {
    await emailjs.send(
      window.EMAILJS_SERVICE_ID  || 'YOUR_SERVICE_ID',
      window.EMAILJS_TEMPLATE_ID || 'YOUR_TEMPLATE_ID',
      {
        to_name:    params.clientName,
        to_email:   params.clientEmail,
        subject:    `Booking Invoice ${params.ref} — ManVtee Pictures`,
        html_body:  htmlBody,
        /* Plain-text fallback for clients that block HTML */
        message:
          `Hi ${params.clientName},\n\n` +
          `Your ManVtee Photography booking has been received.\n\n` +
          `Service: ${params.serviceName}\n` +
          `Date: ${formatDate(params.sessionDate)}\n` +
          `Time: ${params.sessionTime}\n` +
          `Amount Due: R${Number(params.price).toLocaleString('en-ZA', { minimumFractionDigits: 2 })}\n\n` +
          `PAYMENT DETAILS:\n` +
          `Bank: Capitec Bank\n` +
          `Account Name: VT Mtshali\n` +
          `Account No.: 1599216068\n` +
          `Branch Code: 470010\n` +
          `Reference: ${params.clientName}\n\n` +
          `Please use your name as the payment reference and send proof of payment to vuyanimanvtee@gmail.com\n\n` +
          `Your slot is held for 48 hours pending payment.\n\n` +
          `ManVtee Photography`,
      }
    );
    console.log('Invoice email sent.');
  } catch (err) {
    /* Non-fatal — booking is already in DB; just log */
    console.error('EmailJS send error:', err);
  }
}

/* =============================================
   SHOW SUCCESS
   ============================================= */
function showSuccess() {
  document.querySelectorAll('.book-form-wrap .form-row').forEach(row => {
    row.style.transition = 'opacity .3s ease';
    row.style.opacity = '0';
    setTimeout(() => { row.style.display = 'none'; }, 300);
  });
  if (timeSlotsWrap) {
    timeSlotsWrap.style.transition = 'opacity .3s ease';
    timeSlotsWrap.style.opacity = '0';
    setTimeout(() => { timeSlotsWrap.style.display = 'none'; }, 300);
  }
  if (priceLine) priceLine.style.display = 'none';
  setTimeout(() => {
    submitBtn.style.display = 'none';
    formSuccess.style.display = 'flex';
  }, 350);
}

/* =============================================
   SUBMIT
   ============================================= */
submitBtn.addEventListener('click', async () => {
  const errors = validateForm();
  if (errors.length > 0) { showValidationPopup(errors); return; }

  submitBtn.textContent = 'SENDING…';
  submitBtn.disabled    = true;

  try {
    const fullName = nameInput.value.trim();
    const email    = emailInput.value.trim();
    const phone    = phoneInput.value.trim();

    /* Double-check duplicate before inserting */
    const { data: dupCheck } = await db
      .from('bookings')
      .select('id')
      .eq('session_date', dateInput.value)
      .eq('client_email', email)
      .eq('service_name', selectedService.name)
      .in('status', ['pending','confirmed','completed'])
      .limit(1);

    if (dupCheck && dupCheck.length > 0) {
      showValidationPopup([`You already have a ${selectedService.name} booked on this date.`]);
      submitBtn.textContent = 'SUBMIT BOOKING REQUEST';
      submitBtn.disabled    = false;
      return;
    }

    const clientId = await resolveClientId(fullName, email, phone);
    const bookingRef = generateRef();

    const { error: bookingError } = await db.from('bookings').insert({
      client_id:    clientId,
      service_id:   selectedService.id,
      client_name:  fullName,
      client_email: email,
      service_name: selectedService.name,
      session_date: dateInput.value,
      session_time: selectedTime,
      location:     locationInput.value.trim() || null,
      price:        selectedService.price,
      notes:        notesInput.value.trim() || null,
      status:       'pending',
      booking_ref:  bookingRef,
    });
    if (bookingError) throw bookingError;

    /* Send invoice email (non-blocking — don't fail booking if email fails) */
    await sendInvoiceEmail({
      ref:          bookingRef,
      clientName:   fullName,
      clientEmail:  email,
      clientPhone:  phone,
      serviceName:  selectedService.name,
      sessionDate:  dateInput.value,
      sessionTime:  selectedTime,
      location:     locationInput.value.trim() || 'TBC',
      duration:     selectedService.duration_h || 1,
      price:        selectedService.price,
      notes:        notesInput.value.trim() || '',
    });

    showSuccess();

  } catch (err) {
    console.error('Booking error:', err);
    submitBtn.textContent = 'SUBMIT BOOKING REQUEST';
    submitBtn.disabled    = false;
    showValidationPopup(['Something went wrong. Please try again or contact us directly.']);
  }
});

/* =============================================
   CLEAR ERROR ON FOCUS
   ============================================= */
document.querySelectorAll('.form-input').forEach(input => {
  input.addEventListener('focus', () => { input.style.borderColor = ''; });
});

/* =============================================
   BLOCK PAST DATES
   ============================================= */
(function setMinDate() {
  const today = new Date().toISOString().split('T')[0];
  if (dateInput) dateInput.setAttribute('min', today);
})();

/* =============================================
   PRE-FILL DATE FROM ?date= PARAM
   ============================================= */
(function prefillDate() {
  const d = new URLSearchParams(window.location.search).get('date');
  if (d && dateInput) {
    dateInput.value = d;
    buildTimeSlots(d);
  }
})();

/* =============================================
   INIT
   ============================================= */
loadServices();
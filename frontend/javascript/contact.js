/* =============================================
   ManVtee Pictures — contact.js
   Saves contact messages to Supabase
   ============================================= */

const db = window.supabaseClient;

const submitBtn    = document.getElementById('contactSubmitBtn');
const successBox   = document.getElementById('contactSuccess');
const formGroups   = document.querySelectorAll('.contact-form-wrap .form-group');
const nameInput    = document.querySelector('.contact-form-wrap input[type="text"]');
const emailInput   = document.querySelector('.contact-form-wrap input[type="email"]');
const phoneInput   = document.getElementById('phoneInput');
const waHint       = document.getElementById('waHint');

phoneInput.addEventListener('focus', () => waHint.classList.add('visible'));

phoneInput.addEventListener('blur', () => {
  if (!phoneInput.value.trim()) waHint.classList.remove('visible');
});

/* Only allow digits, max 10, must start with 0 */
phoneInput.addEventListener('keypress', (e) => {
  if (!/[0-9]/.test(e.key)) { e.preventDefault(); return; }
  if (phoneInput.value.length >= 10) { e.preventDefault(); return; }
  if (phoneInput.value.length === 0 && e.key !== '0') { e.preventDefault(); return; }
});

phoneInput.addEventListener('paste', (e) => {
  e.preventDefault();
  const pasted = (e.clipboardData || window.clipboardData).getData('text');
  const digits = pasted.replace(/\D/g, '').slice(0, 10);
  if (digits && digits[0] !== '0') return;
  phoneInput.value = digits;
});
const messageInput = document.querySelector('.contact-form-wrap textarea');

submitBtn.addEventListener('click', async () => {

  /* ---- Reset borders ---- */
  [nameInput, emailInput, phoneInput, messageInput].forEach(el => {
    if (el) el.style.borderColor = '';
  });

  /* ---- Validate ---- */
  let valid = true;

  if (!nameInput.value.trim()) {
    nameInput.style.borderColor = 'rgba(200,60,60,0.6)';
    valid = false;
  }

  if (!emailInput.value.trim()) {
    emailInput.style.borderColor = 'rgba(200,60,60,0.6)';
    valid = false;
  } else {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(emailInput.value.trim())) {
      emailInput.style.borderColor = 'rgba(200,60,60,0.6)';
      valid = false;
    }
  }
/* Phone validation — optional field but must be valid if filled */
  const phone = phoneInput.value.trim();
  if (phone) {
    if (phone[0] !== '0') {
      phoneInput.style.borderColor = 'rgba(200,60,60,0.6)';
      valid = false;
    } else if (phone.length !== 10) {
      phoneInput.style.borderColor = 'rgba(200,60,60,0.6)';
      valid = false;
    }
  }

  if (!valid) return;

  /* ---- Disable button while saving ---- */
  submitBtn.textContent = 'SENDING…';
  submitBtn.disabled = true;

  /* ---- Save to Supabase ---- */
  const { error } = await db.from('contact_messages').insert({
    full_name: nameInput.value.trim(),
    email:     emailInput.value.trim(),
    phone:     phoneInput.value.trim() || null,
    message:   messageInput.value.trim()
  });

  if (error) {
    console.error('Contact save error:', error);
    submitBtn.textContent = 'SEND MESSAGE';
    submitBtn.disabled = false;
    alert('Something went wrong. Please try again.');
    return;
  }

  /* ---- Show success ---- */
  formGroups.forEach(group => {
    group.style.transition = 'opacity 0.3s ease';
    group.style.opacity = '0';
    setTimeout(() => { group.style.display = 'none'; }, 300);
  });

  submitBtn.style.transition = 'opacity 0.3s ease';
  submitBtn.style.opacity = '0';
  setTimeout(() => {
    submitBtn.style.display = 'none';
    successBox.style.display = 'flex';
  }, 320);

});

/* ---- Clear red border on focus ---- */
[nameInput, emailInput, phoneInput, messageInput].forEach(el => {
  if (el) el.addEventListener('focus', () => { el.style.borderColor = ''; });
});
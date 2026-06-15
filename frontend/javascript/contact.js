/* =============================================
   ManVtee Pictures — contact.js
   Saves contact messages to Supabase
   ============================================= */

const db = window.supabaseClient;

const submitBtn     = document.getElementById('contactSubmitBtn');
const successBox    = document.getElementById('contactSuccess');
const formGroups    = document.querySelectorAll('.contact-form-wrap .form-group');
const nameInput     = document.querySelector('.contact-form-wrap input[type="text"]');
const emailInput    = document.querySelector('.contact-form-wrap input[type="email"]');
const messageInput  = document.querySelector('.contact-form-wrap textarea');

submitBtn.addEventListener('click', async () => {

  /* ---- Reset borders ---- */
  [nameInput, emailInput, messageInput].forEach(el => {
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

  if (!valid) return;

  /* ---- Disable button while saving ---- */
  submitBtn.textContent = 'SENDING…';
  submitBtn.disabled = true;

  /* ---- Save to Supabase ---- */
  const { error } = await db.from('contact_messages').insert({
    full_name: nameInput.value.trim(),
    email:     emailInput.value.trim(),
    message:   messageInput.value.trim()
  });

  if (error) {
    console.error('Contact save error:', error);
    submitBtn.textContent = 'SEND MESSAGE';
    submitBtn.disabled = false;
    nameInput.style.borderColor = '';
    emailInput.style.borderColor = '';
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
[nameInput, emailInput, messageInput].forEach(el => {
  if (el) el.addEventListener('focus', () => { el.style.borderColor = ''; });
});
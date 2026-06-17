/* =============================================
   ManVtee Pictures — adminMessages.js
   Read contact messages + reply via WhatsApp
   ============================================= */

const db = window.supabaseClient;

let messages  = [];
let activeMsg = null;

async function loadMessages() {
  const { data, error } = await db
    .from('contact_messages')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) { console.error(error); return; }

  messages = data;
  renderMessages();
  updateBadge();
}

function renderMessages() {
  const list = document.getElementById('messagesList');
  if (!messages.length) {
    list.innerHTML = `
      <div class="messages-empty">
        <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
        No messages yet.
      </div>`;
    return;
  }

  list.innerHTML = messages.map(m => `
    <div class="msg-card ${m.is_read ? '' : 'unread'}" onclick="openReply('${m.id}')">
      <div class="msg-avatar">${m.full_name.charAt(0).toUpperCase()}</div>
      <div class="msg-card-body">
        <div class="msg-card-top">
          <span class="msg-name">${escHtml(m.full_name)}</span>
          <span class="msg-time">${timeAgo(m.created_at)}</span>
        </div>
        <div class="msg-email">${escHtml(m.email)}</div>
        <div class="msg-preview">${escHtml(m.message.substring(0, 100))}${m.message.length > 100 ? '…' : ''}</div>
      </div>
      ${!m.is_read ? '<div class="unread-dot"></div>' : ''}
    </div>
  `).join('');
}

async function openReply(id) {
  activeMsg = messages.find(m => m.id === id);
  if (!activeMsg) return;

  // Mark as read
  if (!activeMsg.is_read) {
    await db.from('contact_messages').update({ is_read: true }).eq('id', id);
    activeMsg.is_read = true;
    updateBadge();
    renderMessages();
  }

  // Populate panel header
  document.getElementById('replyAvatar').textContent = activeMsg.full_name.charAt(0).toUpperCase();
  document.getElementById('replyName').textContent   = activeMsg.full_name;
  document.getElementById('replyEmail').textContent  = activeMsg.email;

  // Load their message + any saved replies
  await loadChat(id);

  // Reset textarea
  const textarea = document.getElementById('replyText');
  textarea.value = '';

  // Build WhatsApp link
  const phone = activeMsg.phone ? activeMsg.phone.replace(/\D/g, '') : '';
  const waBtn = document.getElementById('whatsappBtn');

  function buildWaHref(text) {
    const encoded = encodeURIComponent(text || `Hi ${activeMsg.full_name}, thanks for reaching out to ManVtee Pictures! `);
    let intlPhone = phone;
    if (phone && phone.startsWith('0')) {
      intlPhone = '27' + phone.slice(1);
    }
    return intlPhone ? `https://wa.me/${intlPhone}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
  }

  waBtn.href = buildWaHref('');

  // Clone textarea to remove old listeners
  const fresh = textarea.cloneNode(true);
  textarea.parentNode.replaceChild(fresh, textarea);

  fresh.addEventListener('input', () => { waBtn.href = buildWaHref(fresh.value); });

  // Save reply when WhatsApp button is clicked (if textarea has text)
  waBtn.onclick = async (e) => {
    const text = document.getElementById('replyText')?.value.trim() ||
                 fresh.value.trim();
    if (text) await saveReply(activeMsg.id, text);
  };

  document.getElementById('replyPanel').classList.add('open');
}

async function loadChat(messageId) {
  const { data: replies, error } = await db
    .from('message_replies')
    .select('*')
    .eq('message_id', messageId)
    .order('replied_at', { ascending: true });

  if (error) { console.error('Replies fetch error:', error); return; }

  const chat = document.getElementById('replyChat');

  // Their original message bubble
  let html = `
    <div class="chat-bubble received">
      <p>${escHtml(activeMsg.message)}</p>
      <span class="bubble-time">${new Date(activeMsg.created_at).toLocaleString()}</span>
    </div>
  `;

  // All saved replies
  if (replies && replies.length) {
    html += replies.map(r => `
      <div class="chat-bubble sent">
        <p>${escHtml(r.reply_text)}</p>
        <span class="bubble-time">${new Date(r.replied_at).toLocaleString()}</span>
      </div>
    `).join('');
  }

  chat.innerHTML = html;
  chat.scrollTop = chat.scrollHeight;
}

async function saveReply(messageId, text) {
  const { error } = await db.from('message_replies').insert({
    message_id: messageId,
    reply_text: text
  });
  if (error) { console.error('Save reply error:', error); return; }

  // Reload chat to show the saved reply
  await loadChat(messageId);
  document.getElementById('replyText').value = '';
}

function closeReply() {
  document.getElementById('replyPanel').classList.remove('open');
  activeMsg = null;
}

async function markAllRead() {
  await db.from('contact_messages').update({ is_read: true }).eq('is_read', false);
  messages.forEach(m => m.is_read = true);
  updateBadge();
  renderMessages();
}

function updateBadge() {
  const count = messages.filter(m => !m.is_read).length;
  const badge = document.getElementById('unreadBadge');
  if (count > 0) {
    badge.textContent  = `${count} unread`;
    badge.style.display = 'inline-block';
  } else {
    badge.style.display = 'none';
  }
}

function timeAgo(dateStr) {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1)  return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24)  return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function escHtml(str) {
  if (!str) return '';
  return str.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

document.getElementById('markAllRead').addEventListener('click', markAllRead);
loadMessages();
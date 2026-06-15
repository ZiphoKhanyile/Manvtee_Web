/* =============================================
   ManVtee Pictures — adminMessages.js
   Read contact messages + reply via WhatsApp
   ============================================= */

const db = window.supabaseClient;

let messages = [];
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
    list.innerHTML = '<p style="opacity:0.5;padding:40px;text-align:center;">No messages yet.</p>';
    return;
  }

  list.innerHTML = messages.map(m => `
    <div class="msg-card ${m.is_read ? '' : 'unread'}" onclick="openReply('${m.id}')">
      <div class="msg-card-left">
        <div class="msg-avatar">${m.full_name.charAt(0).toUpperCase()}</div>
      </div>
      <div class="msg-card-body">
        <div class="msg-card-top">
          <span class="msg-name">${m.full_name}</span>
          <span class="msg-time">${timeAgo(m.created_at)}</span>
        </div>
        <div class="msg-email">${m.email}</div>
        <div class="msg-preview">${m.message.substring(0, 100)}${m.message.length > 100 ? '…' : ''}</div>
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

  document.getElementById('replyName').textContent = activeMsg.full_name;

  // Show their message in the chat bubble
  document.getElementById('replyChat').innerHTML = `
    <div class="chat-bubble received">
      <p>${activeMsg.message}</p>
      <span class="bubble-time">${new Date(activeMsg.created_at).toLocaleString()}</span>
    </div>
  `;

  // Build WhatsApp link — strips non-digits from phone if stored, else falls back to a generic link
  const phone = activeMsg.phone ? activeMsg.phone.replace(/\D/g, '') : '';
  const waText = encodeURIComponent(`Hi ${activeMsg.full_name}, thanks for reaching out to ManVtee Pictures! `);
  document.getElementById('whatsappBtn').href = phone
    ? `https://wa.me/${phone}?text=${waText}`
    : `https://wa.me/?text=${waText}`;

  document.getElementById('replyPanel').classList.add('open');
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
    badge.textContent = `${count} unread`;
    badge.style.display = 'inline-block';
  } else {
    badge.style.display = 'none';
  }
}

function timeAgo(dateStr) {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

document.getElementById('markAllRead').addEventListener('click', markAllRead);
loadMessages();
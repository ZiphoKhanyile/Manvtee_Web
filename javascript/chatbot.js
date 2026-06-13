/* =============================================
   ManVtee Pictures — chatbot.js
   AI Assistant — Lumière
   ============================================= */

const RESPONSES = {
  services: {
    keywords: ['service', 'offer', 'do you do', 'what do', 'shoot', 'photography', 'package'],
    reply: `We offer the following photography services:\n\n• Wedding Collection — full-day coverage of your special day\n• Portrait Sessions — individual or couple studio/outdoor shoots\n• Family Sessions — relaxed family moments captured beautifully\n• Brand Photography — professional imagery for your business\n• Event Coverage — corporate and private events\n\nVisit our Services page for full details on each package.`
  },
  pricing: {
    keywords: ['price', 'cost', 'how much', 'rate', 'fee', 'charge', 'afford', 'expensive', 'cheap', 'package'],
    reply: `Our pricing starts at:\n\n• Wedding Collection — from R4,500\n• Portrait Sessions — from R450\n• Family Sessions — from R650\n• Brand Photography — from R1,800\n• Event Coverage — custom quote\n\nFinal pricing depends on duration and specific requirements. Book a consultation and we'll find the right package for you.`
  },
  booking: {
    keywords: ['book', 'booking', 'reserve', 'appointment', 'schedule', 'how do i', 'session', 'slot'],
    reply: `Booking is simple!\n\n1. Head to our Book Now page\n2. Select your preferred service\n3. Choose a date and available time slot (08:00–20:00)\n4. Fill in your details and submit\n\nYou'll receive a confirmation email once your booking is received. We'll follow up to confirm everything is in order.`
  },
  availability: {
    keywords: ['available', 'availability', 'free', 'open', 'date', 'when', 'busy', 'calendar'],
    reply: `You can check our live availability on the Availability page — it shows which dates are open, partially booked, or fully booked in real time.\n\nIf you have a specific date in mind, head there first before booking to make sure we're free.`
  },
  location: {
    keywords: ['where', 'location', 'based', 'durban', 'address', 'studio', 'travel', 'come to'],
    reply: `We're based in Durban, KwaZulu-Natal, South Africa.\n\nSessions can take place at our studio, outdoor locations around Durban, or at a venue of your choice. We're happy to travel — just mention your preferred location when booking.`
  },
  portfolio: {
    keywords: ['portfolio', 'work', 'gallery', 'photo', 'sample', 'example', 'previous', 'see your'],
    reply: `Our portfolio is available on the Portfolio page — you'll find galleries covering weddings, portraits, family sessions, brand photography, and events.\n\nTake a look to get a feel for our style before booking!`
  },
  delivery: {
    keywords: ['deliver', 'receive', 'get my photos', 'how long', 'turnaround', 'edited', 'final', 'gallery link'],
    reply: `After your session, your fully edited gallery will be delivered digitally. Turnaround time varies by session type:\n\n• Portraits & Family — typically within 7–10 days\n• Weddings & Events — within 3–4 weeks\n\nYou'll receive a link to your private online gallery via email.`
  },
  contact: {
    keywords: ['contact', 'reach', 'email', 'call', 'phone', 'message', 'speak', 'talk', 'get in touch'],
    reply: `You can reach us through the Contact page on our website. Fill in the form and we'll get back to you as soon as possible.\n\nAlternatively, feel free to ask me anything here and I'll do my best to help!`
  },
  experience: {
    keywords: ['experience', 'years', 'how long', 'background', 'about', 'who are', 'photographer', 'eshowe'],
    reply: `ManVtee Pictures is run by a photographer with over 6 years of experience, originally from Eshowe and now based in Durban.\n\nOur approach blends fine art sensibility with documentary storytelling — capturing authentic moments with a luxury finish. You can learn more on our About page.`
  },
  greeting: {
    keywords: ['hi', 'hello', 'hey', 'good morning', 'good afternoon', 'howzit', 'sup', 'hiya'],
    reply: `Hello! Welcome to ManVtee Pictures. I'm Lumière, your photography assistant.\n\nI can help you with our services, pricing, bookings, availability, and more. What would you like to know?`
  },
  thanks: {
    keywords: ['thank', 'thanks', 'appreciate', 'helpful', 'great', 'perfect', 'awesome', 'cheers'],
    reply: `You're very welcome! If you have any other questions or are ready to book a session, don't hesitate to ask. We'd love to work with you.`
  }
};

const FALLBACK_REPLIES = [
  `I'm not quite sure about that one. For specific queries, feel free to reach out via our Contact page and a member of our team will assist you directly.`,
  `That's a great question! I'd recommend checking our Services or Contact page for more detail, or feel free to rephrase and I'll do my best to help.`,
  `I may not have that specific information, but our team is always happy to help. You can reach us through the Contact page.`
];

function getResponse(input) {
  const lower = input.toLowerCase();
  for (const key in RESPONSES) {
    const entry = RESPONSES[key];
    if (entry.keywords.some(kw => lower.includes(kw))) {
      return entry.reply;
    }
  }
  return FALLBACK_REPLIES[Math.floor(Math.random() * FALLBACK_REPLIES.length)];
}

function getDelay() {
  // Simulate realistic API response time: 800ms–2000ms
  return Math.floor(Math.random() * 1200) + 800;
}

(function () {
  /* ---- Inject CSS ---- */
  const style = document.createElement('style');
  style.textContent = `
    #mvt-chat-bubble {
      position: fixed;
      bottom: 28px;
      right: 28px;
      z-index: 9999;
      width: 52px;
      height: 52px;
      border-radius: 50%;
      background: #e0a822;
      border: none;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 4px 20px rgba(224,168,34,0.35);
      transition: transform 0.2s ease, box-shadow 0.2s ease;
    }
    #mvt-chat-bubble:hover {
      transform: scale(1.08);
      box-shadow: 0 6px 28px rgba(224,168,34,0.5);
    }
    #mvt-chat-bubble svg { pointer-events: none; }

    #mvt-chat-window {
      position: fixed;
      bottom: 92px;
      right: 28px;
      z-index: 9998;
      width: 340px;
      max-height: 500px;
      background: #111111;
      border: 1px solid rgba(224,168,34,0.2);
      border-radius: 8px;
      display: none;
      flex-direction: column;
      font-family: 'Montserrat', sans-serif;
      font-size: 13px;
      box-shadow: 0 12px 48px rgba(0,0,0,0.6);
      overflow: hidden;
    }
    #mvt-chat-window.open { display: flex; }

    #mvt-chat-header {
      background: #161616;
      border-bottom: 1px solid rgba(224,168,34,0.15);
      padding: 14px 16px;
      display: flex;
      align-items: center;
      gap: 10px;
      flex-shrink: 0;
    }
    .mvt-avatar {
      width: 32px;
      height: 32px;
      border-radius: 50%;
      background: #e0a822;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .mvt-info { flex: 1; }
    .mvt-name {
      color: #ffffff;
      font-weight: 600;
      font-size: 13px;
      letter-spacing: 0.03em;
    }
    .mvt-status {
      color: #e0a822;
      font-size: 10px;
      letter-spacing: 0.06em;
      text-transform: uppercase;
    }
    #mvt-chat-close {
      background: none;
      border: none;
      color: rgba(255,255,255,0.4);
      cursor: pointer;
      padding: 4px;
      line-height: 1;
      transition: color 0.2s;
    }
    #mvt-chat-close:hover { color: #ffffff; }

    #mvt-chat-messages {
      flex: 1;
      overflow-y: auto;
      padding: 16px;
      display: flex;
      flex-direction: column;
      gap: 12px;
      scroll-behavior: smooth;
    }
    #mvt-chat-messages::-webkit-scrollbar { width: 4px; }
    #mvt-chat-messages::-webkit-scrollbar-track { background: transparent; }
    #mvt-chat-messages::-webkit-scrollbar-thumb { background: rgba(224,168,34,0.2); border-radius: 2px; }

    .mvt-msg {
      max-width: 82%;
      line-height: 1.6;
      padding: 10px 13px;
      border-radius: 6px;
      font-size: 12.5px;
      white-space: pre-wrap;
      animation: mvtFadeIn 0.25s ease;
    }
    @keyframes mvtFadeIn {
      from { opacity: 0; transform: translateY(5px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    .mvt-msg.bot {
      background: #1a1a1a;
      border: 1px solid rgba(255,255,255,0.06);
      color: rgba(255,255,255,0.85);
      align-self: flex-start;
    }
    .mvt-msg.user {
      background: #e0a822;
      color: #0a0a0a;
      align-self: flex-end;
      font-weight: 500;
    }

    /* Typing indicator */
    .mvt-typing-bubble {
      background: #1a1a1a;
      border: 1px solid rgba(255,255,255,0.06);
      align-self: flex-start;
      padding: 12px 16px;
      border-radius: 6px;
      display: flex;
      gap: 5px;
      align-items: center;
      animation: mvtFadeIn 0.25s ease;
    }
    .mvt-typing-bubble span {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: #e0a822;
      display: inline-block;
      animation: mvtBounce 1.2s infinite ease-in-out;
    }
    .mvt-typing-bubble span:nth-child(2) { animation-delay: 0.2s; }
    .mvt-typing-bubble span:nth-child(3) { animation-delay: 0.4s; }
    @keyframes mvtBounce {
      0%, 60%, 100% { transform: translateY(0); opacity: 0.4; }
      30%            { transform: translateY(-5px); opacity: 1; }
    }

    .mvt-suggestions {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      padding: 0 16px 12px;
      flex-shrink: 0;
    }
    .mvt-chip {
      background: transparent;
      border: 1px solid rgba(224,168,34,0.3);
      color: #e0a822;
      font-family: 'Montserrat', sans-serif;
      font-size: 10.5px;
      letter-spacing: 0.04em;
      padding: 5px 10px;
      border-radius: 20px;
      cursor: pointer;
      transition: background 0.2s, color 0.2s;
    }
    .mvt-chip:hover { background: #e0a822; color: #0a0a0a; }

    #mvt-chat-footer {
      border-top: 1px solid rgba(255,255,255,0.06);
      padding: 12px;
      display: flex;
      gap: 8px;
      background: #111111;
      flex-shrink: 0;
    }
    #mvt-chat-input {
      flex: 1;
      background: #1a1a1a;
      border: 1px solid rgba(255,255,255,0.1);
      border-radius: 4px;
      color: #ffffff;
      font-family: 'Montserrat', sans-serif;
      font-size: 12.5px;
      padding: 9px 12px;
      outline: none;
      transition: border-color 0.2s;
    }
    #mvt-chat-input:focus { border-color: rgba(224,168,34,0.4); }
    #mvt-chat-input::placeholder { color: rgba(255,255,255,0.25); }
    #mvt-chat-send {
      width: 38px;
      height: 38px;
      background: #e0a822;
      border: none;
      border-radius: 4px;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      transition: background 0.2s;
    }
    #mvt-chat-send:hover { background: #f0bc3a; }
    #mvt-chat-send:disabled { background: rgba(224,168,34,0.3); cursor: not-allowed; }
  `;
  document.head.appendChild(style);

  /* ---- Inject HTML ---- */
  const wrapper = document.createElement('div');
  wrapper.innerHTML = `
    <button id="mvt-chat-bubble" aria-label="Chat with us">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#0a0a0a" stroke-width="2">
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
      </svg>
    </button>

    <div id="mvt-chat-window" role="dialog" aria-label="ManVtee chat assistant">
      <div id="mvt-chat-header">
        <div class="mvt-avatar">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#0a0a0a" stroke-width="2">
            <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/>
            <circle cx="12" cy="13" r="4"/>
          </svg>
        </div>
        <div class="mvt-info">
          <div class="mvt-name">Lumière</div>
          <div class="mvt-status">ManVtee Assistant</div>
        </div>
        <button id="mvt-chat-close" aria-label="Close chat">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <line x1="18" y1="6" x2="6" y2="18"/>
            <line x1="6" y1="6" x2="18" y2="18"/>
          </svg>
        </button>
      </div>

      <div id="mvt-chat-messages"></div>

      <div class="mvt-suggestions" id="mvt-suggestions">
        <button class="mvt-chip">What services do you offer?</button>
        <button class="mvt-chip">How do I book a session?</button>
        <button class="mvt-chip">What are your prices?</button>
        <button class="mvt-chip">Where are you based?</button>
      </div>

      <div id="mvt-chat-footer">
        <input id="mvt-chat-input" type="text" placeholder="Ask me anything…" autocomplete="off" />
        <button id="mvt-chat-send" aria-label="Send">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#0a0a0a" stroke-width="2.5">
            <line x1="22" y1="2" x2="11" y2="13"/>
            <polygon points="22 2 15 22 11 13 2 9 22 2"/>
          </svg>
        </button>
      </div>
    </div>
  `;
  document.body.appendChild(wrapper);

  /* ---- State ---- */
  let isTyping = false;

  /* ---- DOM refs ---- */
  const bubble    = document.getElementById('mvt-chat-bubble');
  const chatWin   = document.getElementById('mvt-chat-window');
  const closeBtn  = document.getElementById('mvt-chat-close');
  const messages  = document.getElementById('mvt-chat-messages');
  const input     = document.getElementById('mvt-chat-input');
  const sendBtn   = document.getElementById('mvt-chat-send');
  const suggestEl = document.getElementById('mvt-suggestions');

  /* ---- Toggle open/close ---- */
  bubble.addEventListener('click', () => {
    chatWin.classList.toggle('open');
    if (chatWin.classList.contains('open')) {
      if (messages.children.length === 0) {
        addBotMessage("Hi! I'm Lumière, ManVtee's assistant. How can I help you today?");
      }
      input.focus();
    }
  });
  closeBtn.addEventListener('click', () => chatWin.classList.remove('open'));

  /* ---- Suggestion chips ---- */
  suggestEl.querySelectorAll('.mvt-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      sendMessage(chip.textContent.trim());
      suggestEl.style.display = 'none';
    });
  });

  /* ---- Send on Enter ---- */
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); handleSend(); }
  });
  sendBtn.addEventListener('click', handleSend);

  function handleSend() {
    const text = input.value.trim();
    if (!text || isTyping) return;
    input.value = '';
    suggestEl.style.display = 'none';
    sendMessage(text);
  }

  function addBotMessage(text) {
    const el = document.createElement('div');
    el.className = 'mvt-msg bot';
    el.textContent = text;
    messages.appendChild(el);
    messages.scrollTop = messages.scrollHeight;
  }

  function addUserMessage(text) {
    const el = document.createElement('div');
    el.className = 'mvt-msg user';
    el.textContent = text;
    messages.appendChild(el);
    messages.scrollTop = messages.scrollHeight;
  }

  function showTyping() {
    const el = document.createElement('div');
    el.className = 'mvt-typing-bubble';
    el.id = 'mvt-typing';
    el.innerHTML = '<span></span><span></span><span></span>';
    messages.appendChild(el);
    messages.scrollTop = messages.scrollHeight;
  }

  function removeTyping() {
    const el = document.getElementById('mvt-typing');
    if (el) el.remove();
  }

  function sendMessage(text) {
    addUserMessage(text);
    isTyping = true;
    sendBtn.disabled = true;
    input.disabled = true;
    showTyping();

    setTimeout(() => {
      removeTyping();
      addBotMessage(getResponse(text));
      isTyping = false;
      sendBtn.disabled = false;
      input.disabled = false;
      input.focus();
    }, getDelay());
  }

})();
(function () {
  const LANGUAGES = [
    { code: 'en', label: 'English', bcp47: 'en-IN' },
    { code: 'hi', label: 'हिन्दी (Hindi)', bcp47: 'hi-IN' },
    { code: 'mr', label: 'मराठी (Marathi)', bcp47: 'mr-IN' },
    { code: 'gu', label: 'ગુજરાતી (Gujarati)', bcp47: 'gu-IN' },
    { code: 'ta', label: 'தமிழ் (Tamil)', bcp47: 'ta-IN' },
    { code: 'te', label: 'తెలుగు (Telugu)', bcp47: 'te-IN' },
    { code: 'bn', label: 'বাংলা (Bengali)', bcp47: 'bn-IN' },
    { code: 'kn', label: 'ಕನ್ನಡ (Kannada)', bcp47: 'kn-IN' }
  ];

  let configsCache = {};
  let speakEnabled = true;

  function initAssistantWidget() {
    if (document.getElementById('seva-assistant-fab')) return;

    const fab = document.createElement('button');
    fab.id = 'seva-assistant-fab';
    fab.type = 'button';
    fab.className = 'assistant-fab';
    fab.setAttribute('aria-label', 'Open Multilingual Voice Assistant');
    fab.innerHTML = '<span>🎙️</span><span>SevaSetu Sahayak</span>';
    document.body.appendChild(fab);

    const drawer = document.createElement('section');
    drawer.id = 'seva-assistant-drawer';
    drawer.className = 'assistant-drawer hidden';
    drawer.setAttribute('aria-label', 'Multilingual AI Voice Assistant');
    drawer.innerHTML = `
      <div class="assistant-header">
        <div>
          <strong style="font-size:0.95rem;">SevaSetu Sahayak</strong>
          <div class="text-xs" style="color:#CBD5E1;">8-Language Navigation & Scheme Helper</div>
        </div>
        <div class="flex gap-sm">
          <button type="button" id="asst-speak-toggle" class="btn btn-sm btn-outline" style="padding:0.25rem 0.5rem;font-size:0.75rem;" title="Toggle Voice Readout">🔊 On</button>
          <button type="button" id="asst-close-btn" class="btn btn-sm btn-outline" style="padding:0.25rem 0.5rem;font-size:0.75rem;">✕</button>
        </div>
      </div>
      <div style="padding:0.55rem 0.9rem;background:#fff;border-bottom:1px solid var(--border);display:flex;gap:0.4rem;align-items:center;">
        <label for="asst-lang-select" class="text-xs" style="font-weight:700;">Language:</label>
        <select id="asst-lang-select" class="form-control" style="padding:0.28rem 0.5rem;font-size:0.82rem;">
          ${LANGUAGES.map((l) => `<option value="${l.code}">${l.label}</option>`).join('')}
        </select>
      </div>
      <div class="assistant-messages" id="asst-messages"></div>
      <div style="padding:0.45rem 0.9rem;background:#fff;border-top:1px solid var(--border);display:flex;gap:0.35rem;flex-wrap:wrap;">
        <button type="button" class="btn btn-sm btn-outline asst-chip" data-q="How to donate via UPI and track funds?">UPI & Tracker</button>
        <button type="button" class="btn btn-sm btn-outline asst-chip" data-q="Show verified NGOs in Pune or Bengaluru">Find NGOs</button>
        <button type="button" class="btn btn-sm btn-outline asst-chip" data-q="Government welfare schemes">Govt Schemes</button>
        <button type="button" class="btn btn-sm btn-outline asst-chip" data-q="Emergency SOS helplines">Emergency SOS</button>
      </div>
      <form id="asst-form" style="padding:0.65rem 0.85rem;background:#fff;border-top:1px solid var(--border);display:flex;gap:0.4rem;">
        <button type="button" id="asst-mic-btn" class="btn btn-sm btn-gold" title="Speak your question" aria-label="Voice Microphone Input">🎤</button>
        <input id="asst-input" class="form-control" type="text" placeholder="Ask in your language..." autocomplete="off" />
        <button type="submit" class="btn btn-sm btn-primary">Send</button>
      </form>
    `;
    document.body.appendChild(drawer);

    const msgContainer = drawer.querySelector('#asst-messages');
    const langSelect = drawer.querySelector('#asst-lang-select');
    const inputEl = drawer.querySelector('#asst-input');

    // Sync initial language with global i18n
    const savedLang = window.SevaI18n?.getLang() || 'en';
    if (LANGUAGES.some((l) => l.code === savedLang)) langSelect.value = savedLang;

    function addBubble(text, who = 'bot', links = []) {
      const bubble = document.createElement('div');
      bubble.className = `chat-bubble ${who}`;
      bubble.innerHTML = `<div>${window.SevaUI.esc(text)}</div>`;
      if (links && links.length) {
        const list = document.createElement('div');
        list.style.marginTop = '0.45rem';
        list.style.display = 'flex';
        list.style.flexDirection = 'column';
        list.style.gap = '0.25rem';
        links.forEach((lk) => {
          const a = document.createElement('a');
          a.href = lk.url;
          a.textContent = `→ ${lk.label}`;
          a.style.fontSize = '0.8rem';
          a.style.fontWeight = '700';
          a.style.color = 'var(--emerald-dark)';
          if (lk.external) {
            a.target = '_blank';
            a.rel = 'noopener noreferrer';
          }
          list.appendChild(a);
        });
        bubble.appendChild(list);
      }
      msgContainer.appendChild(bubble);
      msgContainer.scrollTop = msgContainer.scrollHeight;
    }

    function speakText(text) {
      if (!speakEnabled || !('speechSynthesis' in window)) return;
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        const langMeta = LANGUAGES.find((l) => l.code === langSelect.value);
        utter.lang = langMeta ? langMeta.bcp47 : 'en-IN';
        window.speechSynthesis.speak(utter);
      } catch {}
    }

    async function loadGreeting() {
      try {
        if (!Object.keys(configsCache).length) {
          const data = await window.SevaAPI.get('/api/assistant/config');
          (data.languages || []).forEach((item) => { configsCache[item.language_code] = item; });
        }
        const cfg = configsCache[langSelect.value] || configsCache.en;
        if (cfg) {
          msgContainer.innerHTML = '';
          addBubble(cfg.welcome_message, 'bot');
        }
      } catch {
        addBubble('Namaste! Ask me how to explore NGOs, donate, volunteer, or find government portals.', 'bot');
      }
    }

    async function sendQuery(text) {
      const clean = String(text || '').trim();
      if (!clean) return;
      addBubble(clean, 'user');
      inputEl.value = '';
      try {
        const res = await window.SevaAPI.post('/api/assistant/query', {
          query: clean,
          language: langSelect.value
        });
        addBubble(res.reply, 'bot', res.links || []);
        speakText(res.reply);
      } catch {
        addBubble('Unable to reach assistant service right now. You can browse public NGOs or Emergency Helplines directly.', 'bot', [
          { label: 'Explore NGOs', url: '/pages/explore-ngos.html' },
          { label: 'Emergency SOS', url: '/pages/i-need-help.html' }
        ]);
      }
    }

    fab.addEventListener('click', () => {
      drawer.classList.toggle('hidden');
      if (!drawer.classList.contains('hidden') && !msgContainer.children.length) {
        loadGreeting();
      }
    });

    drawer.querySelector('#asst-close-btn').addEventListener('click', () => drawer.classList.add('hidden'));
    drawer.querySelector('#asst-speak-toggle').addEventListener('click', (e) => {
      speakEnabled = !speakEnabled;
      e.target.textContent = speakEnabled ? '🔊 On' : '🔇 Off';
      if (!speakEnabled && 'speechSynthesis' in window) window.speechSynthesis.cancel();
    });

    langSelect.addEventListener('change', () => {
      if (['en', 'hi', 'mr'].includes(langSelect.value)) {
        window.SevaI18n?.setLang(langSelect.value);
      }
      loadGreeting();
    });

    drawer.querySelectorAll('.asst-chip').forEach((chip) => {
      chip.addEventListener('click', () => sendQuery(chip.getAttribute('data-q')));
    });

    drawer.querySelector('#asst-form').addEventListener('submit', (e) => {
      e.preventDefault();
      sendQuery(inputEl.value);
    });

    // Browser Web Speech Recognition for Voice Input
    drawer.querySelector('#asst-mic-btn').addEventListener('click', () => {
      const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SpeechRec) {
        window.SevaUI.toast('Voice input is not supported in this browser. Please type your question.', 'warning');
        return;
      }
      const rec = new SpeechRec();
      const langMeta = LANGUAGES.find((l) => l.code === langSelect.value);
      rec.lang = langMeta ? langMeta.bcp47 : 'en-IN';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      const micBtn = drawer.querySelector('#asst-mic-btn');
      micBtn.textContent = '🔴';
      rec.onresult = (event) => {
        const transcript = event.results[0][0].transcript;
        inputEl.value = transcript;
        sendQuery(transcript);
      };
      rec.onerror = () => window.SevaUI.toast('Could not capture voice audio.', 'warning');
      rec.onend = () => { micBtn.textContent = '🎤'; };
      rec.start();
    });
  }

  document.addEventListener('DOMContentLoaded', initAssistantWidget);
})();

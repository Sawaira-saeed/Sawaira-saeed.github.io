/* ============================================================
   Sawaira Saeed — Chatbot Widget | chatbot.js
   Self-contained IIFE, prefix "sxbot-". No globals leaked.
   ============================================================ */
(function () {
  "use strict";

  const ENDPOINT = "/.netlify/functions/chat";
  const MAX_CHARS = 500;
  const MAX_HISTORY = 6;
  const TIMEOUT_MS = 30000;
  const STORAGE_KEY = "sxbot_conversation";
  const EMAIL = "sawairasaeed63@gmail.com";

  const SUGGESTIONS = [
    { label: "Projects", text: "What projects have you built?" },
    { label: "PsyTrack", text: "What is PsyTrack?" },
    { label: "Skills", text: "What are your skills?" },
    { label: "Contact", text: "How can I contact you?" },
  ];

  const GREETING = "Hi! I'm Sawaira's AI assistant. Ask me about her projects, skills, experience, or how to get in touch.";

  // ---------- DOM ----------
  const launcher = document.createElement("button");
  launcher.className = "sxbot-launcher";
  launcher.setAttribute("aria-label", "Open chat assistant");
  launcher.innerHTML = '<span class="sxbot-pulse"></span><i class="fa-solid fa-comment-dots"></i>';

  const panel = document.createElement("div");
  panel.className = "sxbot-panel";
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-modal", "false");
  panel.setAttribute("aria-label", "Chat with Sawaira's AI assistant");
  panel.innerHTML = `
    <div class="sxbot-header">
      <div class="sxbot-avatar"><i class="fa-solid fa-robot"></i></div>
      <div class="sxbot-header-info">
        <p class="sxbot-header-name">Sawaira's Assistant</p>
        <span class="sxbot-header-status"><span class="sxbot-dot"></span> AI-powered · online</span>
      </div>
      <button class="sxbot-header-btn" id="sxbotNew" title="New conversation" aria-label="New conversation"><i class="fa-solid fa-rotate"></i></button>
      <button class="sxbot-header-btn" id="sxbotClose" title="Close" aria-label="Close chat"><i class="fa-solid fa-xmark"></i></button>
    </div>
    <div class="sxbot-messages" id="sxbotMessages" aria-live="polite" aria-label="Chat messages"></div>
    <div class="sxbot-suggestions" id="sxbotSuggestions"></div>
    <div class="sxbot-input-area">
      <div class="sxbot-input-wrap">
        <textarea class="sxbot-input" id="sxbotInput" placeholder="Ask me anything..." rows="1" maxlength="${MAX_CHARS}" aria-label="Type your message"></textarea>
        <button class="sxbot-send" id="sxbotSend" aria-label="Send message"><i class="fa-solid fa-paper-plane"></i></button>
      </div>
      <div class="sxbot-char-count" id="sxbotCount"></div>
    </div>
    <div class="sxbot-note">AI-generated answers may be inaccurate. Verify with Sawaira directly.</div>
  `;

  document.body.appendChild(launcher);
  document.body.appendChild(panel);

  const $messages = panel.querySelector("#sxbotMessages");
  const $input = panel.querySelector("#sxbotInput");
  const $send = panel.querySelector("#sxbotSend");
  const $count = panel.querySelector("#sxbotCount");
  const $suggestions = panel.querySelector("#sxbotSuggestions");
  const $close = panel.querySelector("#sxbotClose");
  const $new = panel.querySelector("#sxbotNew");

  let conversation = []; // {role, content, sources?}
  let waiting = false;

  // ---------- Safe markdown render ----------
  function escapeHtml(str) {
    return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function renderMarkdown(text) {
    let html = escapeHtml(text);
    // links: [text](url) and bare http/https/mailto
    html = html.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+|mailto:[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
    html = html.replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
    html = html.replace(/mailto:([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g, '<a href="mailto:$1">$1</a>');
    // bold
    html = html.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    // bullet lists
    const lines = html.split("\n");
    let out = [], inList = false;
    for (const line of lines) {
      const trimmed = line.trim();
      if (/^- /.test(trimmed)) {
        if (!inList) { out.push("<ul>"); inList = true; }
        out.push("<li>" + trimmed.slice(2) + "</li>");
      } else {
        if (inList) { out.push("</ul>"); inList = false; }
        if (trimmed) out.push("<p>" + trimmed + "</p>");
      }
    }
    if (inList) out.push("</ul>");
    return out.join("");
  }

  // ---------- Messages ----------
  function addMessage(role, content, sources) {
    const msg = { role, content };
    if (sources) msg.sources = sources;
    conversation.push(msg);
    if (conversation.length > MAX_HISTORY * 2 + 2) {
      conversation = conversation.slice(-(MAX_HISTORY * 2 + 2));
    }
    renderMessage(role, content, sources);
    saveConversation();
  }

  function renderMessage(role, content, sources) {
    const wrap = document.createElement("div");
    wrap.className = "sxbot-msg " + role;
    const avatarIcon = role === "user" ? '<i class="fa-solid fa-user"></i>' : '<i class="fa-solid fa-robot"></i>';
    let bubbleHtml = renderMarkdown(content);
    if (sources && sources.length) {
      const titles = sources.map(s => s.title).join(", ");
      bubbleHtml += `<div class="sxbot-sources"><i class="fa-solid fa-book-bookmark"></i> ${escapeHtml(titles)}</div>`;
    }
    wrap.innerHTML = `<div class="sxbot-msg-avatar">${avatarIcon}</div><div class="sxbot-msg-bubble">${bubbleHtml}</div>`;
    $messages.appendChild(wrap);
    scrollToBottom();
  }

  function scrollToBottom() {
    $messages.scrollTop = $messages.scrollHeight;
  }

  function showTyping() {
    const wrap = document.createElement("div");
    wrap.className = "sxbot-msg bot";
    wrap.id = "sxbotTyping";
    wrap.innerHTML = '<div class="sxbot-msg-avatar"><i class="fa-solid fa-robot"></i></div><div class="sxbot-msg-bubble"><div class="sxbot-typing"><span></span><span></span><span></span></div></div>';
    $messages.appendChild(wrap);
    scrollToBottom();
  }
  function hideTyping() {
    const t = document.getElementById("sxbotTyping");
    if (t) t.remove();
  }

  // ---------- Suggestions ----------
  function renderSuggestions() {
    $suggestions.innerHTML = SUGGESTIONS.map((s, i) =>
      `<button class="sxbot-chip" data-idx="${i}" type="button">${s.label}</button>`
    ).join("");
    $suggestions.querySelectorAll(".sxbot-chip").forEach(chip => {
      chip.addEventListener("click", () => {
        const idx = parseInt(chip.dataset.idx, 10);
        $input.value = SUGGESTIONS[idx].text;
        sendMessage();
      });
    });
  }

  // ---------- Persistence ----------
  function saveConversation() {
    try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify(conversation)); } catch (e) {}
  }
  function loadConversation() {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          conversation = parsed;
          $messages.innerHTML = "";
          for (const m of conversation) renderMessage(m.role, m.content, m.sources);
          return;
        }
      }
    } catch (e) {}
    // fresh greeting
    addMessage("bot", GREETING);
  }

  // ---------- Send ----------
  function getHistory() {
    return conversation
      .filter(m => m.role === "user" || m.role === "bot")
      .map(m => ({ role: m.role === "bot" ? "assistant" : "user", content: m.content }))
      .slice(-MAX_HISTORY);
  }

  async function sendMessage() {
    const text = $input.value.trim();
    if (!text || waiting) return;
    if (text.length > MAX_CHARS) return;

    addMessage("user", text);
    $input.value = "";
    updateCount();
    autoResize();
    $suggestions.style.display = "none";

    waiting = true;
    $send.disabled = true;
    $input.disabled = true;
    showTyping();

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

    try {
      const res = await fetch(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text, history: getHistory().slice(0, -1) }),
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (!res.ok) {
        let errMsg = "Something went wrong. Please try again, or email " + EMAIL + ".";
        try {
          const errData = await res.json();
          if (res.status === 429) errMsg = "I'm getting too many questions right now. Please wait a minute and try again.";
          else if (res.status === 403) errMsg = "Access denied. If this persists, email " + EMAIL + ".";
          else if (errData?.error) errMsg = errData.error;
        } catch (e) {}
        throw new Error(errMsg);
      }

      const data = await res.json();
      hideTyping();
      addMessage("bot", data.answer || "I couldn't generate a response.", data.sources);
    } catch (e) {
      clearTimeout(timer);
      hideTyping();
      const msg = e.name === "AbortError"
        ? "The response took too long. Please try again, or email " + EMAIL + "."
        : (e.message || "Network error. Please check your connection or email " + EMAIL + ".");
      addMessage("bot", msg);
    } finally {
      waiting = false;
      $send.disabled = false;
      $input.disabled = false;
      $input.focus();
    }
  }

  // ---------- Input helpers ----------
  function updateCount() {
    const len = $input.value.length;
    if (len === 0) { $count.textContent = ""; $count.classList.remove("over"); return; }
    $count.textContent = len + " / " + MAX_CHARS;
    $count.classList.toggle("over", len >= MAX_CHARS);
  }
  function autoResize() {
    $input.style.height = "auto";
    $input.style.height = Math.min($input.scrollHeight, 80) + "px";
  }

  // ---------- Panel open/close ----------
  function openPanel() {
    panel.classList.add("open");
    launcher.style.display = "none";
    setTimeout(() => $input.focus(), 300);
  }
  function closePanel() {
    panel.classList.remove("open");
    launcher.style.display = "flex";
  }

  // ---------- Events ----------
  launcher.addEventListener("click", openPanel);
  $close.addEventListener("click", closePanel);
  $new.addEventListener("click", () => {
    conversation = [];
    $messages.innerHTML = "";
    try { sessionStorage.removeItem(STORAGE_KEY); } catch (e) {}
    addMessage("bot", GREETING);
    $suggestions.style.display = "flex";
  });
  $send.addEventListener("click", sendMessage);
  $input.addEventListener("keydown", e => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); }
    if (e.key === "Escape") closePanel();
  });
  $input.addEventListener("input", () => { updateCount(); autoResize(); });
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && panel.classList.contains("open")) closePanel();
  });

  // ---------- Init ----------
  renderSuggestions();
  loadConversation();
})();
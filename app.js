/**
 * DevQA - Frontend Core Logic Controller
 * Themes: Soft Warm Alabaster, Sand, and Sage Green (Minimalist Organic)
 */

const API_BASE_URL = window.location.origin.startsWith('http') ? `${window.location.origin}/api` : 'http://localhost:5001/api';

// Core State Management
let activePersona = 'general';
let sessions = [];
let activeSessionId = null;
let ttsEnabled = false;
let isGenerating = false;
let mediaSpeechUtterance = null; // Track active speech synthesis
let speechRecognition = null;
let isListening = false;

// DOM References
const appContainer = document.getElementById('appContainer');
const chatMessagesContainer = document.getElementById('chatMessagesContainer');
const chatInputField = document.getElementById('chatInputField');
const sendBtn = document.getElementById('sendBtn');
const speechInputBtn = document.getElementById('speechInputBtn');
const wordCounter = document.getElementById('wordCounter');
const typingIndicator = document.getElementById('typingIndicator');
const welcomeScreen = document.getElementById('welcomeScreen');
const chatTitle = document.getElementById('chatTitle');
const chatSubtitle = document.getElementById('chatSubtitle');
const engineBadge = document.getElementById('engineBadge');
const statusDot = document.getElementById('statusDot');
const statusLabel = document.getElementById('statusLabel');

// Sidebar controls
const sidebarToggleOpenBtn = document.getElementById('sidebarToggleOpenBtn');
const sidebarToggleCloseBtn = document.getElementById('sidebarToggleCloseBtn');
const sidebarContainer = document.getElementById('sidebarContainer');
const historyListContainer = document.getElementById('historyListContainer');
const clearHistoryBtn = document.getElementById('clearHistoryBtn');
const newChatBtn = document.getElementById('newChatBtn');
const soundToggleBtn = document.getElementById('soundToggleBtn');
const exportChatBtn = document.getElementById('exportChatBtn');

// Modals / Settings
const openSettingsBtn = document.getElementById('openSettingsBtn');
const settingsModal = document.getElementById('settingsModal');
const closeSettingsBtn = document.getElementById('closeSettingsBtn');
const saveKeysBtn = document.getElementById('saveKeysBtn');
const clearKeysBtn = document.getElementById('clearKeysBtn');
const geminiKeyField = document.getElementById('geminiKeyField');
const openaiKeyField = document.getElementById('openaiKeyField');
const ttsHud = document.getElementById('ttsHud');

// Setup Persona Profiles
const PERSONAS = {
  general: {
    title: "General Dev FAQ",
    subtitle: "Established secure local NLP link",
    welcome: "Welcome! Ask me general software questions about: **Git**, **CI/CD**, **APIs**, **compilers**, or developers."
  },
  systems: {
    title: "System Design FAQ",
    subtitle: "Database structures & architecture active",
    welcome: "Welcome! Ask me system design questions about: **SQL vs NoSQL**, **Docker**, **MVC**, **deadlocks**, or microservices."
  },
  practices: {
    title: "Career & Practices",
    subtitle: "Software development methods active",
    welcome: "Welcome! Ask me process questions about: **SOLID principles**, **technical debt**, **Agile sprints**, or unit testing."
  }
};

// Initializer
window.addEventListener('DOMContentLoaded', () => {
  loadSessions();
  loadSettings();
  initSpeechSynthesis();
  initSpeechRecognition();
  setupEventListeners();
  checkBackendStatus();
  renderHistory();
  
  // Set default display state
  if (activeSessionId) {
    switchSession(activeSessionId);
  } else {
    showWelcomeScreen();
  }
  
  updateWordCount();
});

// Check Backend Server Status
async function checkBackendStatus() {
  try {
    const res = await fetch(`${API_BASE_URL}/health`);
    if (res.ok) {
      const data = await res.json();
      statusDot.className = "status-dot status-active";
      statusLabel.textContent = "SYSTEM: ONLINE";
      
      // Update badge based on backend configurations
      if (data.apiKeysDetected.gemini || data.apiKeysDetected.openai || getStoredAPIKeys().gemini || getStoredAPIKeys().openai) {
        engineBadge.textContent = "LLM ACTIVE";
      } else {
        engineBadge.textContent = "SIMULATION";
      }
    } else {
      throw new Error("Server unhealthy");
    }
  } catch (err) {
    console.error("Backend status check failed:", err);
    statusDot.className = "status-dot status-inactive";
    statusLabel.textContent = "SYSTEM: OFFLINE";
    engineBadge.textContent = "OFFLINE";
  }
}

// Session Management Functions
function loadSessions() {
  try {
    const stored = localStorage.getItem('yellowchat_sessions');
    if (stored) {
      sessions = JSON.parse(stored);
    }
    const storedActive = localStorage.getItem('yellowchat_active_session_id');
    if (storedActive) {
      activeSessionId = storedActive;
    }
  } catch (e) {
    console.error("Failed to load sessions:", e);
    sessions = [];
  }
}

function saveSessionsToStorage() {
  localStorage.setItem('yellowchat_sessions', JSON.stringify(sessions));
  if (activeSessionId) {
    localStorage.setItem('yellowchat_active_session_id', activeSessionId);
  } else {
    localStorage.removeItem('yellowchat_active_session_id');
  }
}

function createNewSession(persona = activePersona) {
  const newId = 'session_' + Date.now();
  const newSession = {
    id: newId,
    title: `${PERSONAS[persona].title} ${new Date().toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}`,
    persona: persona,
    messages: [
      {
        role: 'system',
        content: PERSONAS[persona].welcome,
        timestamp: new Date().toISOString()
      }
    ],
    timestamp: new Date().toISOString()
  };
  
  sessions.unshift(newSession);
  activeSessionId = newId;
  saveSessionsToStorage();
  renderHistory();
  switchSession(newId);
}

function deleteSession(id, event) {
  if (event) event.stopPropagation();
  sessions = sessions.filter(s => s.id !== id);
  if (activeSessionId === id) {
    activeSessionId = sessions.length > 0 ? sessions[0].id : null;
  }
  saveSessionsToStorage();
  renderHistory();
  if (activeSessionId) {
    switchSession(activeSessionId);
  } else {
    showWelcomeScreen();
  }
}

function clearAllHistory() {
  if (confirm("Are you sure you want to delete all saved conversations? This cannot be undone.")) {
    stopSpeech();
    sessions = [];
    activeSessionId = null;
    saveSessionsToStorage();
    renderHistory();
    showWelcomeScreen();
  }
}

function switchSession(id) {
  stopSpeech();
  activeSessionId = id;
  saveSessionsToStorage();
  
  const session = sessions.find(s => s.id === id);
  if (!session) {
    showWelcomeScreen();
    return;
  }
  
  // Set persona
  activePersona = session.persona;
  updatePersonaUI(activePersona);
  
  // Render messages
  welcomeScreen.classList.add('hidden');
  renderMessages(session.messages);
  renderHistory();
}

function updatePersonaUI(persona) {
  // Update buttons state
  document.querySelectorAll('.persona-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.persona === persona);
  });
  
  // Update header text
  chatTitle.textContent = PERSONAS[persona].title;
  chatSubtitle.textContent = PERSONAS[persona].subtitle;
}

// Render Messages inside Window
function renderMessages(messages) {
  chatMessagesContainer.innerHTML = '';
  
  // Filter out actual API system messages that aren't meant for display,
  // but keep the first introduction greeting that acts like a bot greeting
  messages.forEach((msg, idx) => {
    // If it's a hidden system prompt, don't render. 
    // If it's the very first system role greeting, we render it as an assistant bubble
    const displayRole = msg.role === 'system' ? 'assistant' : msg.role;
    
    // Create Message Row
    const row = document.createElement('div');
    row.className = `message-row ${displayRole}-row`;
    
    // Avatar Icon
    const avatar = document.createElement('div');
    avatar.className = 'message-avatar';
    if (displayRole === 'assistant') {
      avatar.innerHTML = `<i class="fa-solid fa-microchip"></i>`;
    } else {
      avatar.innerHTML = `<i class="fa-solid fa-user"></i>`;
    }
    row.appendChild(avatar);
    
    // Bubble Wrapper
    const bubble = document.createElement('div');
    bubble.className = 'message-bubble';
    
    // Parse Markdown for output
    const parsedHTML = parseMarkdown(msg.content);
    bubble.innerHTML = parsedHTML;
    
    // Message Footer (Actions & Timestamp)
    const footer = document.createElement('div');
    footer.className = 'message-footer';
    
    const timeSpan = document.createElement('span');
    timeSpan.textContent = new Date(msg.timestamp).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'});
    footer.appendChild(timeSpan);
    
    // Copy & Audio actions for assistant responses
    if (displayRole === 'assistant') {
      const actions = document.createElement('div');
      actions.className = 'message-meta';
      
      const speakBtn = document.createElement('button');
      speakBtn.className = 'speak-msg-btn';
      speakBtn.title = 'Speak this message';
      speakBtn.innerHTML = `<i class="fa-solid fa-volume-high"></i>`;
      speakBtn.addEventListener('click', () => speakText(msg.content));
      actions.appendChild(speakBtn);
      
      const copyBtn = document.createElement('button');
      copyBtn.className = 'copy-msg-btn';
      copyBtn.title = 'Copy to clipboard';
      copyBtn.innerHTML = `<i class="fa-regular fa-copy"></i>`;
      copyBtn.addEventListener('click', () => {
        navigator.clipboard.writeText(msg.content).then(() => {
          copyBtn.innerHTML = `<i class="fa-solid fa-check" style="color: var(--accent-color)"></i>`;
          setTimeout(() => {
            copyBtn.innerHTML = `<i class="fa-regular fa-copy"></i>`;
          }, 1500);
        });
      });
      actions.appendChild(copyBtn);
      
      footer.appendChild(actions);
    }
    
    bubble.appendChild(footer);
    row.appendChild(bubble);
    chatMessagesContainer.appendChild(row);
  });
  
  // Scroll to bottom
  scrollToBottom();
}

function scrollToBottom() {
  chatMessagesContainer.scrollTop = chatMessagesContainer.scrollHeight;
}

function showWelcomeScreen() {
  welcomeScreen.classList.remove('hidden');
  chatMessagesContainer.innerHTML = '';
  chatMessagesContainer.appendChild(welcomeScreen);
  
  // Reset header UI to active persona default
  updatePersonaUI(activePersona);
}

// Render the Sidebar Session History
function renderHistory() {
  historyListContainer.innerHTML = '';
  
  if (sessions.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'history-empty';
    empty.textContent = 'No saved sessions';
    historyListContainer.appendChild(empty);
    return;
  }
  
  sessions.forEach(session => {
    const item = document.createElement('button');
    item.className = `history-item ${session.id === activeSessionId ? 'active' : ''}`;
    item.addEventListener('click', () => switchSession(session.id));
    
    // Icon based on persona
    let iconClass = 'fa-code-branch';
    if (session.persona === 'systems') iconClass = 'fa-server';
    if (session.persona === 'practices') iconClass = 'fa-circle-check';
    
    const textSpan = document.createElement('span');
    textSpan.className = 'history-item-text';
    textSpan.innerHTML = `<i class="fa-solid ${iconClass}" style="margin-right: 6px; font-size: 0.7rem;"></i> ${session.title}`;
    item.appendChild(textSpan);
    
    const deleteBtn = document.createElement('button');
    deleteBtn.className = 'history-item-delete';
    deleteBtn.title = 'Delete conversation';
    deleteBtn.innerHTML = `<i class="fa-solid fa-trash"></i>`;
    deleteBtn.addEventListener('click', (e) => deleteSession(session.id, e));
    item.appendChild(deleteBtn);
    
    historyListContainer.appendChild(item);
  });
}

// UI Helpers
function setInputAndFocus(text) {
  chatInputField.value = text;
  chatInputField.focus();
  updateWordCount();
  // Auto-trigger submit after setting
  sendMessage();
}
// Export setInputAndFocus to global window so HTML inline onclick handlers work
window.setInputAndFocus = setInputAndFocus;

function updateWordCount() {
  const chars = chatInputField.value.length;
  wordCounter.textContent = `${chars} / 2000 chars`;
}

// Send Message Operation
async function sendMessage() {
  const text = chatInputField.value.trim();
  if (!text || isGenerating) return;
  
  // If no session exists, create a new one first
  if (!activeSessionId) {
    createNewSession(activePersona);
  }
  
  // Find current session object
  const session = sessions.find(s => s.id === activeSessionId);
  if (!session) return;
  
  // Append user message
  const userMsg = {
    role: 'user',
    content: text,
    timestamp: new Date().toISOString()
  };
  session.messages.push(userMsg);
  session.timestamp = new Date().toISOString();
  
  // If session title was default, name it based on user prompt
  if (session.messages.length === 3) { // system greet + user msg + assistant resp
    session.title = text.length > 25 ? text.substring(0, 25) + '...' : text;
  }
  
  saveSessionsToStorage();
  renderMessages(session.messages);
  
  // Clear input
  chatInputField.value = '';
  chatInputField.style.height = 'auto';
  updateWordCount();
  
  // Show Typing Indicator
  isGenerating = true;
  typingIndicator.classList.remove('hidden');
  scrollToBottom();
  disableInputState(true);
  
  // Request to API Backend
  try {
    const keys = getStoredAPIKeys();
    
    // Only pass what is visible in active display history, filtering out system definitions
    const chatPayload = session.messages.map(m => ({
      role: m.role,
      content: m.content
    }));
    
    const response = await fetch(`${API_BASE_URL}/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        messages: chatPayload,
        persona: session.persona,
        apiKeyGemini: keys.gemini,
        apiKeyOpenAI: keys.openai
      })
    });
    
    if (!response.ok) {
      throw new Error(`API Error: ${response.status}`);
    }
    
    const data = await response.json();
    
    // Add Assistant Response
    const botMsg = {
      role: 'assistant',
      content: data.response,
      timestamp: new Date().toISOString()
    };
    session.messages.push(botMsg);
    saveSessionsToStorage();
    renderMessages(session.messages);
    
    // Check Engine badge
    if (data.engine) {
      engineBadge.textContent = data.engine.toUpperCase();
    }
    
    // Speak response if TTS is toggled on
    if (ttsEnabled) {
      speakText(data.response);
    }
    
  } catch (err) {
    console.error("Failed to fetch response:", err);
    // Add systems failure response to logs
    const failMsg = {
      role: 'assistant',
      content: `⚠️ **SYSTEM TRANSMISSION ERROR**\n\nFailed to establish API response stream. Please verify your local backend server is running on \`http://localhost:5001\` and execute check diagnostics.\n\n*Error details:* \`${err.message}\``,
      timestamp: new Date().toISOString()
    };
    session.messages.push(failMsg);
    saveSessionsToStorage();
    renderMessages(session.messages);
  } finally {
    isGenerating = false;
    typingIndicator.classList.add('hidden');
    disableInputState(false);
    renderHistory();
    chatInputField.focus();
  }
}

function disableInputState(disabled) {
  chatInputField.disabled = disabled;
  sendBtn.disabled = disabled;
  if (disabled) {
    sendBtn.classList.add('disabled');
  } else {
    sendBtn.classList.remove('disabled');
  }
}

// Local Storage configurations
function loadSettings() {
  const tts = localStorage.getItem('yellowchat_tts_enabled');
  ttsEnabled = tts === 'true';
  updateSoundButtonUI();
}

function updateSoundButtonUI() {
  if (ttsEnabled) {
    soundToggleBtn.classList.add('active');
    soundToggleBtn.innerHTML = `<i class="fa-solid fa-volume-high"></i>`;
    soundToggleBtn.title = "Mute Voice (TTS)";
  } else {
    soundToggleBtn.classList.remove('active');
    soundToggleBtn.innerHTML = `<i class="fa-solid fa-volume-xmark"></i>`;
    soundToggleBtn.title = "Read Aloud (TTS)";
  }
}

function getStoredAPIKeys() {
  return {
    gemini: sessionStorage.getItem('yellowchat_gemini_key') || '',
    openai: sessionStorage.getItem('yellowchat_openai_key') || ''
  };
}

function storeAPIKeys(gemini, openai) {
  if (gemini) sessionStorage.setItem('yellowchat_gemini_key', gemini);
  if (openai) sessionStorage.setItem('yellowchat_openai_key', openai);
  checkBackendStatus();
}

function clearAPIKeys() {
  sessionStorage.removeItem('yellowchat_gemini_key');
  sessionStorage.removeItem('yellowchat_openai_key');
  geminiKeyField.value = '';
  openaiKeyField.value = '';
  checkBackendStatus();
}

// Text-to-Speech (TTS)
function initSpeechSynthesis() {
  if (!('speechSynthesis' in window)) {
    soundToggleBtn.style.display = 'none';
    console.log("TTS not supported in this browser.");
  }
}

function speakText(text) {
  if (!('speechSynthesis' in window)) return;
  
  stopSpeech(); // Stop any active speaker
  
  // Clean markdown syntax elements for speech output
  let speechText = text
    .replace(/[#*`~_]/g, '') // remove markdown indicators
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1') // link parsing
    .replace(/```[\s\S]*?```/g, '[Code block skipped]'); // skip speaking block code
    
  mediaSpeechUtterance = new SpeechSynthesisUtterance(speechText);
  
  // Try selecting a professional-sounding default voice
  const voices = window.speechSynthesis.getVoices();
  const preferredVoice = voices.find(v => v.name.includes('Google US English') || v.name.includes('Samantha') || v.lang.startsWith('en'));
  if (preferredVoice) {
    mediaSpeechUtterance.voice = preferredVoice;
  }
  
  mediaSpeechUtterance.rate = 1.05; // slightly faster readback rate
  mediaSpeechUtterance.pitch = 0.95;
  
  mediaSpeechUtterance.onstart = () => {
    ttsHud.classList.remove('hidden');
  };
  
  mediaSpeechUtterance.onend = () => {
    ttsHud.classList.add('hidden');
  };
  
  mediaSpeechUtterance.onerror = (e) => {
    console.error("Speech Synthesis Error:", e);
    ttsHud.classList.add('hidden');
  };
  
  window.speechSynthesis.speak(mediaSpeechUtterance);
}

function stopSpeech() {
  if ('speechSynthesis' in window && window.speechSynthesis.speaking) {
    window.speechSynthesis.cancel();
    ttsHud.classList.add('hidden');
  }
}

// Speech-to-Text (STT)
function initSpeechRecognition() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    speechInputBtn.style.display = 'none';
    console.log("STT not supported in this browser.");
    return;
  }
  
  speechRecognition = new SpeechRecognition();
  speechRecognition.continuous = false;
  speechRecognition.interimResults = false;
  speechRecognition.lang = 'en-US';
  
  speechRecognition.onstart = () => {
    isListening = true;
    speechInputBtn.classList.add('listening');
    speechInputBtn.innerHTML = `<i class="fa-solid fa-stop"></i>`;
    chatInputField.placeholder = "Listening to vocal input stream...";
  };
  
  speechRecognition.onresult = (event) => {
    const transcript = event.results[0][0].transcript;
    chatInputField.value = (chatInputField.value + ' ' + transcript).trim();
    updateWordCount();
  };
  
  speechRecognition.onerror = (event) => {
    console.error("Speech Recognition Error:", event.error);
    stopListening();
  };
  
  speechRecognition.onend = () => {
    stopListening();
  };
}

function stopListening() {
  isListening = false;
  speechInputBtn.classList.remove('listening');
  speechInputBtn.innerHTML = `<i class="fa-solid fa-microphone"></i>`;
  chatInputField.placeholder = "Type your transmission to the chatbot...";
  if (speechRecognition) {
    speechRecognition.stop();
  }
}

// Export Chat Logs
function exportChatLog() {
  const session = sessions.find(s => s.id === activeSessionId);
  if (!session || session.messages.length <= 1) {
    alert("No content available to export.");
    return;
  }
  
  let mdContent = `# Chat Log: ${session.title}\n`;
  mdContent += `Persona: ${session.persona.toUpperCase()}\n`;
  mdContent += `Date: ${new Date(session.timestamp).toLocaleString()}\n`;
  mdContent += `=========================================\n\n`;
  
  session.messages.forEach(msg => {
    if (msg.role === 'system' && msg.content === PERSONAS[session.persona].welcome) {
      mdContent += `**[Assistant Welcome]**\n${msg.content}\n\n`;
    } else if (msg.role !== 'system') {
      const roleName = msg.role === 'user' ? 'User' : 'Assistant';
      mdContent += `**[${roleName}]** (${new Date(msg.timestamp).toLocaleTimeString()})\n${msg.content}\n\n`;
    }
  });
  
  const blob = new Blob([mdContent], { type: 'text/markdown;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `yellowchat_log_${session.id}.md`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

// Bespoke Markdown-to-HTML parser function
function parseMarkdown(text) {
  if (!text) return '';
  
  // 1. Escape basic HTML tags to avoid security problems (XSS protection)
  let html = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
    
  // 2. Parse fenced code blocks: ```lang code ```
  const codeBlocks = [];
  html = html.replace(/```(\w*)\n([\s\S]*?)\n```/g, (match, lang, code) => {
    const id = `code_block_${codeBlocks.length}`;
    const displayLang = lang || 'code';
    // Store code structure in array and place a temporary placeholder in html string
    codeBlocks.push({
      id: id,
      html: `
        <div class="code-block-wrapper">
          <div class="code-block-header">
            <span>${displayLang.toUpperCase()}</span>
            <button class="code-block-copy-btn" onclick="copyCodeBlock('${id}')">
              <i class="fa-regular fa-copy"></i> Copy
            </button>
          </div>
          <pre><code id="${id}_raw">${code}</code></pre>
        </div>
      `
    });
    return `__CODE_BLOCK_PLACEHOLDER_${codeBlocks.length - 1}__`;
  });
  
  // 3. Parse headers: ### title
  html = html.replace(/^### (.*?)$/gm, '<h3>$1</h3>');
  html = html.replace(/^## (.*?)$/gm, '<h2>$1</h2>');
  html = html.replace(/^# (.*?)$/gm, '<h1>$1</h1>');
  
  // 4. Parse bold: **text**
  html = html.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
  
  // 5. Parse italic: *text* or _text_
  html = html.replace(/\*(.*?)\*/g, '<em>$1</em>');
  html = html.replace(/_(.*?)_/g, '<em>$1</em>');
  
  // 6. Parse inline code: `code`
  html = html.replace(/`(.*?)`/g, '<code>$1</code>');
  
  // 7. Parse lists
  // Unordered list items: * item or - item
  html = html.replace(/^\s*[-*]\s+(.*?)$/gm, '<li>$1</li>');
  // Wrap consecutive list items in <ul>. Simple regex hack for lines containing <li>
  html = html.replace(/((?:<li>.*?<\/li>\s*)+)/gs, '<ul>$1</ul>');
  
  // Ordered list items: 1. item
  html = html.replace(/^\s*\d+\.\s+(.*?)$/gm, '<li>$1</li>');
  // Wrap ordered lists in <ol>. We match sequences of list items that weren't wrapped in <ul>
  // To keep it simple, we don't distinguish from ul styling as they look identical in minimal setups.
  
  // 8. Parse links: [label](href)
  html = html.replace(/\[(.*?)\]\((.*?)\)/g, '<a href="$2" target="_blank" class="chat-link">$1</a>');
  
  // 9. Split paragraphs by double newlines
  const lines = html.split(/\n\n+/);
  html = lines.map(line => {
    // If it's a structural tag, don't wrap it in <p>
    if (line.startsWith('<h') || line.startsWith('<ul') || line.startsWith('<ol') || line.startsWith('<div') || line.startsWith('__CODE_BLOCK_PLACEHOLDER_')) {
      return line;
    }
    // Replace single newlines with break tags inside paragraphs
    const formattedLine = line.trim().replace(/\n/g, '<br>');
    return formattedLine ? `<p>${formattedLine}</p>` : '';
  }).join('\n');
  
  // 10. Put the code blocks back in place of placeholders
  codeBlocks.forEach((block, idx) => {
    html = html.replace(`__CODE_BLOCK_PLACEHOLDER_${idx}__`, block.html);
  });
  
  return html;
}

// Global scope copy codeblock handler
function copyCodeBlock(id) {
  const codeEl = document.getElementById(`${id}_raw`);
  if (!codeEl) return;
  
  navigator.clipboard.writeText(codeEl.textContent).then(() => {
    const copyBtn = document.querySelector(`[onclick="copyCodeBlock('${id}')"]`);
    if (copyBtn) {
      copyBtn.innerHTML = `<i class="fa-solid fa-check" style="color: var(--accent-color)"></i> Done`;
      setTimeout(() => {
        copyBtn.innerHTML = `<i class="fa-regular fa-copy"></i> Copy`;
      }, 1500);
    }
  });
}
window.copyCodeBlock = copyCodeBlock;

// Event Listeners Setup
function setupEventListeners() {
  // Toggle Sidebars
  sidebarToggleOpenBtn.addEventListener('click', () => {
    sidebarContainer.classList.add('open');
  });
  
  sidebarToggleCloseBtn.addEventListener('click', () => {
    sidebarContainer.classList.remove('open');
  });
  
  // Close sidebar on item click for mobile layouts
  historyListContainer.addEventListener('click', (e) => {
    if (window.innerWidth <= 900) {
      sidebarContainer.classList.remove('open');
    }
  });

  // Sound Synth Toggle
  soundToggleBtn.addEventListener('click', () => {
    ttsEnabled = !ttsEnabled;
    localStorage.setItem('yellowchat_tts_enabled', ttsEnabled);
    updateSoundButtonUI();
    if (!ttsEnabled) {
      stopSpeech();
    }
  });

  // Export Button
  exportChatBtn.addEventListener('click', exportChatLog);

  // New Chat Session Button
  newChatBtn.addEventListener('click', () => {
    createNewSession(activePersona);
  });

  // Clear Session History button
  clearHistoryBtn.addEventListener('click', clearAllHistory);

  // Persona Selection Buttons
  document.querySelectorAll('.persona-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const selected = btn.dataset.persona;
      activePersona = selected;
      
      // If we are on the welcome screen, just update the header
      // If there's an active chat, but it's empty/new, switch persona of current session
      // Otherwise, create a brand new session with this persona
      const session = sessions.find(s => s.id === activeSessionId);
      if (!activeSessionId || !session || session.messages.length <= 1) {
        createNewSession(selected);
      } else {
        createNewSession(selected);
      }
    });
  });

  // Textarea input listeners (Auto-growth and enter key submit)
  chatInputField.addEventListener('input', () => {
    chatInputField.style.height = 'auto';
    chatInputField.style.height = (chatInputField.scrollHeight) + 'px';
    updateWordCount();
  });

  chatInputField.addEventListener('keydown', (e) => {
    // Send on Enter, allow shift+enter for new lines
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  });

  // Send Button Click
  sendBtn.addEventListener('click', sendMessage);

  // Speech Recognition (STT) Button
  speechInputBtn.addEventListener('click', () => {
    if (!speechRecognition) return;
    
    if (isListening) {
      stopListening();
    } else {
      speechRecognition.start();
    }
  });

  // API Configuration Modal Triggers
  openSettingsBtn.addEventListener('click', () => {
    const keys = getStoredAPIKeys();
    geminiKeyField.value = keys.gemini;
    openaiKeyField.value = keys.openai;
    settingsModal.classList.remove('hidden');
  });

  closeSettingsBtn.addEventListener('click', () => {
    settingsModal.classList.add('hidden');
  });

  // Close modal on click outside card
  settingsModal.addEventListener('click', (e) => {
    if (e.target === settingsModal) {
      settingsModal.classList.add('hidden');
    }
  });

  // Save Settings Modal Button
  saveKeysBtn.addEventListener('click', () => {
    storeAPIKeys(geminiKeyField.value.trim(), openaiKeyField.value.trim());
    settingsModal.classList.add('hidden');
    
    // Add success toast indicator in chat area
    if (activeSessionId) {
      const session = sessions.find(s => s.id === activeSessionId);
      if (session) {
        session.messages.push({
          role: 'system',
          content: '⚡️ **System Configuration Updated**: API keys stored in active session registry. Connected engine has updated.',
          timestamp: new Date().toISOString()
        });
        saveSessionsToStorage();
        renderMessages(session.messages);
      }
    }
  });

  // Clear Settings Modal Button
  clearKeysBtn.addEventListener('click', () => {
    clearAPIKeys();
    settingsModal.classList.add('hidden');
    
    if (activeSessionId) {
      const session = sessions.find(s => s.id === activeSessionId);
      if (session) {
        session.messages.push({
          role: 'system',
          content: '⚡️ **System Configuration Cleared**: API key references removed. Fallen back to Simulation Engine.',
          timestamp: new Date().toISOString()
        });
        saveSessionsToStorage();
        renderMessages(session.messages);
      }
    }
  });
}

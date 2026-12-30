// A small, kid-friendly chat panel shared by the Socratic tutor and the AI
// "classmate" defense. Big readable bubbles, type OR tap-to-talk (Web Speech
// dictation where supported), and optional read-aloud for early readers.
import { el, esc, refreshIcons } from './ui.js';
import { speechSupported } from './recorder.js';

const ttsSupported = () => typeof window !== 'undefined' && 'speechSynthesis' in window;

export function speak(text) {
  if (!ttsSupported() || !text) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 0.95;
    u.lang = navigator.language || 'en-US';
    window.speechSynthesis.speak(u);
  } catch {}
}
export function stopSpeaking() { try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch {} }

// One-shot dictation: resolves with the recognized phrase ('' if nothing heard).
function dictateOnce(onInterim) {
  return new Promise(resolve => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { resolve(''); return; }
    const rec = new SR();
    rec.lang = navigator.language || 'en-US';
    rec.interimResults = true;
    rec.continuous = false;
    let finalText = '';
    rec.onresult = e => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) finalText += r[0].transcript + ' ';
        else interim += r[0].transcript;
      }
      onInterim && onInterim((finalText + interim).trim());
    };
    rec.onerror = () => {};
    rec.onend = () => resolve(finalText.trim());
    try { rec.start(); } catch { resolve(''); }
  });
}

// opts: { botName, botIcon, botColor, kidName, placeholder, readAloud (bool) }
// Returns { node, addMessage(role, text), setThinking(bool), setEnabled(bool), onSend(fn), focus(), destroy() }
export function chatPanel(opts = {}) {
  const botColor = opts.botColor || '#3f7d5e';
  const node = el(`<div class="flex flex-col">
    <div class="msgs flex-1 overflow-y-auto space-y-3 px-4 py-4 bg-paper min-h-[240px] max-h-[48vh]" aria-live="polite"></div>
    <div class="border-t border-paper-line p-3 bg-paper-card">
      <form class="f flex items-end gap-2">
        <textarea rows="1" class="inp flex-1 px-3.5 py-2.5 rounded-xl border border-paper-line bg-paper focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand resize-none text-[15px] leading-snug max-h-32" placeholder="${esc(opts.placeholder || 'Type your answer…')}"></textarea>
        ${speechSupported() ? `<button type="button" class="mic shrink-0 w-11 h-11 rounded-xl border border-paper-line bg-paper flex items-center justify-center text-ink-soft hover:border-brand/40 transition-colors" title="Tap and talk"><i data-lucide="mic" class="w-5 h-5"></i></button>` : ''}
        <button class="send shrink-0 w-11 h-11 rounded-xl text-white flex items-center justify-center transition-opacity hover:opacity-90" style="background:${botColor}" title="Send"><i data-lucide="send-horizontal" class="w-5 h-5"></i></button>
      </form>
      <div class="flex items-center justify-between mt-2">
        <p class="hint text-[11px] text-ink-faint">${speechSupported() ? 'Type, or tap the mic and say your answer.' : 'Type your answer and press Enter.'}</p>
        ${ttsSupported() ? `<label class="flex items-center gap-1.5 text-[11px] text-ink-soft cursor-pointer select-none"><input type="checkbox" class="ra accent-[#3f7d5e]" ${opts.readAloud ? 'checked' : ''}/>Read aloud</label>` : ''}
      </div>
    </div>
  </div>`);
  const msgs = node.querySelector('.msgs');
  const form = node.querySelector('.f');
  const inp = node.querySelector('.inp');
  const mic = node.querySelector('.mic');
  const send = node.querySelector('.send');
  const ra = node.querySelector('.ra');
  let handler = null, enabled = true, thinkingEl = null, listening = false;

  const autosize = () => { inp.style.height = 'auto'; inp.style.height = Math.min(128, inp.scrollHeight) + 'px'; };
  inp.addEventListener('input', autosize);
  inp.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } });

  function scroll() { msgs.scrollTop = msgs.scrollHeight; }

  function addMessage(role, text, { silent = false } = {}) {
    const bot = role !== 'user';
    const bubble = el(bot
      ? `<div class="flex items-start gap-2.5 max-w-[92%]">
          <span class="w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-white" style="background:${botColor}"><i data-lucide="${opts.botIcon || 'sparkles'}" class="w-4 h-4"></i></span>
          <div><p class="text-[11px] font-600 text-ink-faint mb-0.5">${esc(opts.botName || 'Tutor')}</p>
          <div class="rounded-2xl rounded-tl-md bg-paper-card border border-paper-line px-3.5 py-2.5 text-[15px] leading-relaxed whitespace-pre-wrap"></div></div>
        </div>`
      : `<div class="flex justify-end"><div class="max-w-[85%] rounded-2xl rounded-tr-md px-3.5 py-2.5 text-[15px] leading-relaxed text-white whitespace-pre-wrap" style="background:${botColor}"></div></div>`);
    // textContent keeps model/child text inert (no HTML injection).
    (bot ? bubble.querySelector('.rounded-2xl') : bubble.firstElementChild).textContent = text;
    msgs.appendChild(bubble);
    refreshIcons();
    scroll();
    if (bot && !silent && ra && ra.checked) speak(text);
  }

  function setThinking(on) {
    if (on && !thinkingEl) {
      thinkingEl = el(`<div class="flex items-center gap-2 text-sm text-ink-faint pl-10"><span class="flex gap-1"><span class="w-1.5 h-1.5 rounded-full bg-ink-faint animate-bounce"></span><span class="w-1.5 h-1.5 rounded-full bg-ink-faint animate-bounce" style="animation-delay:.15s"></span><span class="w-1.5 h-1.5 rounded-full bg-ink-faint animate-bounce" style="animation-delay:.3s"></span></span>${esc(opts.botName || 'Tutor')} is thinking…</div>`);
      msgs.appendChild(thinkingEl);
      scroll();
    } else if (!on && thinkingEl) { thinkingEl.remove(); thinkingEl = null; }
  }

  function setEnabled(on) {
    enabled = on;
    inp.disabled = !on; send.disabled = !on; if (mic) mic.disabled = !on;
    node.querySelector('form').classList.toggle('opacity-60', !on);
  }

  form.onsubmit = e => {
    e.preventDefault();
    const text = inp.value.trim();
    if (!text || !enabled || !handler) return;
    inp.value = ''; autosize();
    stopSpeaking();
    handler(text);
  };

  if (mic) mic.onclick = async () => {
    if (listening || !enabled) return;
    listening = true;
    stopSpeaking();
    mic.classList.add('bg-[#b0413a]', 'text-white', 'border-transparent');
    const hint = node.querySelector('.hint');
    const prevHint = hint.textContent;
    hint.textContent = 'Listening… say your answer.';
    const heard = await dictateOnce(t => { inp.value = t; autosize(); });
    listening = false;
    mic.classList.remove('bg-[#b0413a]', 'text-white', 'border-transparent');
    hint.textContent = prevHint;
    if (heard) { inp.value = heard; autosize(); inp.focus(); }
  };

  return {
    node, addMessage, setThinking, setEnabled,
    onSend(fn) { handler = fn; },
    focus() { setTimeout(() => inp.focus(), 50); },
    destroy() { stopSpeaking(); },
  };
}

// LEARN — the Socratic tutor. A child-facing chat that never gives the answer:
// it asks one guiding question at a time, hints when stuck, and tracks how close
// the child is to real understanding. Detected misconceptions flow into the
// existing misconception log; a breakthrough counts as evidence toward mastery.
import * as store from '../store.js';
import { SUBJECTS } from '../data.js';
import { el, esc, refreshIcons, toast, openModal } from '../ui.js';
import { aiSocraticTurn } from '../ai.js';
import { chatPanel, stopSpeaking } from '../chat.js';
import { award } from '../game.js';
import { openMasteryTest } from './masterytest.js';

function stage(u) {
  if (u >= 85) return { label: 'Got it!', color: '#3f7d5e' };
  if (u >= 60) return { label: 'Almost there', color: '#3d6b93' };
  if (u >= 30) return { label: 'Getting closer', color: '#c08a2e' };
  return { label: 'Exploring', color: '#8a847a' };
}

// Run fn once the node leaves the DOM (modal closed by button, overlay or Esc).
export function onRemoved(node, fn) {
  const obs = new MutationObserver(() => { if (!node.isConnected) { obs.disconnect(); fn(); } });
  obs.observe(document.body, { childList: true, subtree: true });
}

export function openTutor(topic) {
  const student = store.activeStudent();
  if (!student) { toast('Add a student first', 'error'); return; }
  const meta = SUBJECTS[topic.subject] || { color: '#3f7d5e', icon: 'book' };
  const age = store.studentAge(student) || topic.ageRangeStart;

  const body = el(`<div>
    <div class="sticky top-0 z-10 bg-paper-card border-b border-paper-line px-5 py-4">
      <div class="flex items-center gap-3">
        <span class="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style="background:${meta.color}18"><i data-lucide="messages-square" class="w-5 h-5" style="color:${meta.color}"></i></span>
        <div class="flex-1 min-w-0">
          <h3 class="font-display text-lg font-600 leading-tight">Socratic tutor</h3>
          <p class="text-xs text-ink-faint truncate">${esc(topic.name)} · asks questions, never gives the answer</p>
        </div>
        <button class="restart text-xs font-medium text-ink-faint hover:text-ink-soft flex items-center gap-1" title="Start a fresh session"><i data-lucide="rotate-ccw" class="w-3.5 h-3.5"></i>Start over</button>
        <button class="x w-8 h-8 rounded-lg hover:bg-paper flex items-center justify-center text-ink-faint" aria-label="Close"><i data-lucide="x" class="w-4.5 h-4.5"></i></button>
      </div>
      <div class="mt-3 flex items-center gap-2.5">
        <span class="text-[11px] font-600 uppercase tracking-wide text-ink-faint shrink-0">Understanding</span>
        <div class="h-2 rounded-full bg-paper-line overflow-hidden flex-1"><div class="meter h-full rounded-full transition-all duration-700" style="width:0%"></div></div>
        <span class="mlabel text-xs font-600 shrink-0 w-24 text-right"></span>
      </div>
    </div>
    <div class="banner"></div>
    <div class="chat"></div>
    <details class="px-5 py-3 border-t border-paper-line group">
      <summary class="text-xs text-ink-faint cursor-pointer select-none flex items-center gap-1 list-none"><i data-lucide="chevron-right" class="w-3.5 h-3.5 transition-transform group-open:rotate-90"></i>For parents: how this works</summary>
      <p class="text-xs text-ink-soft leading-relaxed mt-2">The tutor leads ${esc(student.name)} to discover the idea through questions, using their learner profile and any known misconceptions. It won't hand over answers — that's the point. When they explain it in their own words and handle a twist, it marks a <strong>breakthrough</strong> (the topic moves to <em>Practicing</em>); the topic test still certifies mastery. Errors it spots are added to Insights → Watch areas.</p>
    </details>
  </div>`);

  const m = openModal(body, { wide: true });
  const chat = chatPanel({ botName: 'Tutor', botIcon: 'lightbulb', botColor: meta.color, placeholder: 'Type your answer…', readAloud: age <= 7 });
  body.querySelector('.chat').appendChild(chat.node);
  body.querySelector('.x').onclick = () => m.close();
  onRemoved(body, () => { chat.destroy(); stopSpeaking(); });

  const meter = body.querySelector('.meter');
  const mlabel = body.querySelector('.mlabel');
  const banner = body.querySelector('.banner');

  let session = store.tutorSession(student.id, topic.id) || { messages: [], understanding: 0, breakthrough: false, loggedCats: [] };
  let messages = [...(session.messages || [])];
  let loggedCats = new Set(session.loggedCats || []);
  let busy = false;

  function setMeter(u) {
    const s = stage(u);
    meter.style.width = Math.max(4, u) + '%';
    meter.style.background = s.color;
    mlabel.textContent = s.label;
    mlabel.style.color = s.color;
  }

  function showBreakthrough(fresh) {
    banner.innerHTML = '';
    const status = store.statusOf(student.id, topic.id);
    const b = el(`<div class="mx-4 mt-4 rounded-xl border border-brand/30 bg-brand-light/60 p-3.5 flex items-start gap-3">
      <i data-lucide="party-popper" class="w-5 h-5 text-brand-dark shrink-0 mt-0.5"></i>
      <div class="flex-1">
        <p class="font-600 text-sm">${fresh ? 'Breakthrough!' : 'Breakthrough reached'}</p>
        <p class="text-xs text-ink-soft mt-0.5">${esc(student.name)} explained the idea in their own words. ${status === 'mastered' ? 'This topic is already mastered — try the challenge or keep exploring.' : 'Ready to prove it? The topic test certifies mastery.'}</p>
      </div>
      ${status !== 'mastered' ? `<button class="tt shrink-0 px-3 py-2 rounded-lg text-white text-xs font-medium" style="background:${meta.color}">Take topic test</button>` : ''}
    </div>`);
    const tt = b.querySelector('.tt');
    if (tt) tt.onclick = () => { m.close(); openMasteryTest(topic.subject, null, topic); };
    banner.appendChild(b);
    refreshIcons();
  }

  function save(extra = {}) {
    session = store.saveTutorSession(student.id, topic.id, {
      messages, understanding: session.understanding || 0, breakthrough: !!session.breakthrough,
      loggedCats: [...loggedCats], ...extra,
    });
  }

  async function turn() {
    if (busy) return;
    busy = true;
    chat.setEnabled(false);
    chat.setThinking(true);
    try {
      const misconceptions = store.openMisconceptions(student.id)
        .filter(mc => mc.topicId === topic.id || (!mc.topicId && mc.subject === topic.subject));
      const r = await aiSocraticTurn({
        topic, age, studentName: student.name, profile: store.getProfile(student.id), misconceptions, messages,
      });
      if (!body.isConnected) return;
      chat.setThinking(false);
      messages.push({ role: 'assistant', content: r.reply });
      chat.addMessage('assistant', r.reply);
      // Understanding never drops below a breakthrough once reached.
      const u = session.breakthrough ? Math.max(85, r.understanding) : r.understanding;
      session.understanding = u;
      setMeter(u);

      if (r.misconception) {
        const cat = String(r.misconception.category || r.misconception.label).toLowerCase();
        if (!loggedCats.has(cat)) {
          loggedCats.add(cat);
          const lastKid = [...messages].reverse().find(x => x.role === 'user');
          store.addMisconception(student.id, {
            topicId: topic.id, subject: topic.subject, domain: topic.domain,
            category: r.misconception.category, label: r.misconception.label, why: r.misconception.why,
            evidence: lastKid ? `Said to the tutor: "${lastKid.content.slice(0, 160)}"` : '', source: 'tutor',
          });
        }
      }

      const fresh = r.done && !session.breakthrough;
      if (fresh) {
        session.breakthrough = true;
        session.understanding = Math.max(85, u);
        setMeter(session.understanding);
        const st = store.statusOf(student.id, topic.id);
        if (st === 'none' || st === 'learning') store.setStatus(student.id, topic.id, 'practicing');
        save({ breakthroughAt: Date.now() });
        showBreakthrough(true);
        setTimeout(() => award(student.id, 'tutor'), 300);
      } else {
        save();
      }
    } catch (e) {
      console.warn('tutor turn failed', e);
      if (!body.isConnected) return;
      chat.setThinking(false);
      // Drop the unanswered message from history so a resend doesn't duplicate it.
      if (messages.length && messages[messages.length - 1].role === 'user') { messages.pop(); save(); }
      chat.addMessage('assistant', "Oops — I couldn't think of my next question. Try sending that again?", { silent: true });
    } finally {
      busy = false;
      if (body.isConnected) { chat.setEnabled(true); chat.focus(); }
    }
  }

  chat.onSend(text => {
    messages.push({ role: 'user', content: text.slice(0, 800) });
    chat.addMessage('user', text);
    save();
    turn();
  });

  body.querySelector('.restart').onclick = () => {
    if (messages.length && !confirm('Start a fresh tutoring session? This clears the conversation (a breakthrough already reached is kept on the topic).')) return;
    store.clearTutorSession(student.id, topic.id);
    m.close();
    setTimeout(() => openTutor(topic), 220);
  };

  // Restore or start.
  setMeter(session.understanding || 0);
  if (session.breakthrough) showBreakthrough(false);
  messages.forEach(x => chat.addMessage(x.role, x.content, { silent: true }));
  if (!messages.length || messages[messages.length - 1].role === 'user') turn();
  else chat.focus();
}

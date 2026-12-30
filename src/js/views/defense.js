// PROVE — the "defense of learning" ("Teach me"). The child teaches a whole unit
// back to the parent (or, solo, to an AI classmate). The parent gets an AI
// question card (naive / why / what-if / misconception probes), taps live scores
// on a four-part fluency rubric while the session is recorded + transcribed, and
// the AI scores the transcript as a second opinion. Passing marks the unit
// "Defended"; gaps flow into the misconception log so the loop closes back to
// the Socratic tutor.
import * as store from '../store.js';
import { SUBJECTS } from '../data.js';
import { el, esc, refreshIcons, toast, openModal, fmtDate } from '../ui.js';
import { aiDefenseQuestions, aiClassmateTurn, aiDefenseScore } from '../ai.js';
import { pickMime, makeTranscriber, speechSupported, saveAudio, fmtDur, audioPlayer } from '../recorder.js';
import { chatPanel, stopSpeaking } from '../chat.js';
import { award, confetti } from '../game.js';
import { LEVELS } from './project.js';
import { onRemoved } from './tutor.js';

export const DEFENSE_RUBRIC = [
  { key: 'accuracy', label: 'Accuracy', desc: 'Says the ideas correctly' },
  { key: 'clarity', label: 'Clarity', desc: 'Explains so a beginner gets it' },
  { key: 'transfer', label: 'Transfer', desc: 'Applies it to a new "what if"' },
  { key: 'questions', label: 'Handles questions', desc: 'Answers follow-ups with reasons' },
];
const KIND_LABEL = { naive: 'Beginner question', why: 'Why?', whatif: 'What if…', misconception: 'Trap check', connect: 'Connect it' };
const PURPLE = '#7a5a9e';

export function defensePassed(scores) {
  return DEFENSE_RUBRIC.every(r => (scores || {})[r.key] >= store.DEFENSE_PASS);
}
export function scoresComplete(scores) {
  return DEFENSE_RUBRIC.every(r => (scores || {})[r.key] >= 1);
}

export function openDefense(section, { projectId = null } = {}) {
  const student = store.activeStudent();
  if (!student) { toast('Add a student first', 'error'); return; }
  const meta = SUBJECTS[section.subject] || { color: PURPLE, icon: 'book' };
  const age = store.studentAge(student) || section.age;
  let project = projectId ? store.getProject(student.id, projectId) : null;
  if (!project) {
    const sp = store.sectionProject(student.id, section.id);
    if (sp && sp.status === 'complete') project = sp;
  }

  const body = el(`<div>
    <div class="sticky top-0 z-10 bg-paper-card border-b border-paper-line px-5 py-4 flex items-center gap-3">
      <span class="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style="background:${PURPLE}18"><i data-lucide="presentation" class="w-5 h-5" style="color:${PURPLE}"></i></span>
      <div class="flex-1 min-w-0">
        <h3 class="font-display text-lg font-600 leading-tight">Teach me</h3>
        <p class="text-xs text-ink-faint truncate">Defense of learning · ${esc(section.domain)} · Age ${section.age}</p>
      </div>
      <button class="x w-8 h-8 rounded-lg hover:bg-paper flex items-center justify-center text-ink-faint" aria-label="Close"><i data-lucide="x" class="w-4.5 h-4.5"></i></button>
    </div>
    <div class="main px-5 py-5"></div>
  </div>`);
  const main = body.querySelector('.main');
  const m = openModal(body, { wide: true });
  body.querySelector('.x').onclick = () => m.close();

  // Recording state (parent mode).
  let stream = null, recorder = null, chunks = [], mime = '', startTs = 0, timerId = null, blob = null, duration = 0;
  let transcriber = null, transcript = '';
  let chat = null;
  const cleanup = () => {
    if (timerId) { clearInterval(timerId); timerId = null; }
    if (transcriber) { try { transcriber.stop(); } catch {} transcriber = null; }
    if (recorder && recorder.state === 'recording') { try { recorder.onstop = null; recorder.stop(); } catch {} }
    if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; }
    if (chat) chat.destroy();
    stopSpeaking();
  };
  onRemoved(body, cleanup);

  // Shared session data.
  let card = null;      // { opener, tip, questions }
  let scores = {};      // parent's live scores
  let notes = '';

  renderSetup();

  // ---------- 1. Setup ----------
  function renderSetup() {
    main.innerHTML = '';
    const past = store.defensesFor(student.id, { sectionId: section.id });
    const defended = past.some(d => d.passed);
    main.appendChild(el(`<div class="rounded-xl border p-4 mb-4" style="border-color:${PURPLE}33;background:${PURPLE}0a">
      <p class="font-600 text-sm mb-1">The best test of understanding is teaching it.</p>
      <p class="text-sm text-ink-soft leading-relaxed">${esc(student.name)} teaches you the whole <strong>${esc(section.domain)}</strong> unit${project ? ` using their project <strong>“${esc(project.title)}”</strong>` : ''}. You play a curious beginner. You'll get a question card, and you tap scores on four things as they go: accuracy, clarity, transfer and handling questions. Every score at <strong>“Got it”</strong> or higher = unit <strong>Defended</strong>.</p>
    </div>`));
    if (past.length) {
      const last = past[0];
      main.appendChild(el(`<p class="text-xs text-ink-faint mb-4 flex items-center gap-1.5"><i data-lucide="${defended ? 'shield-check' : 'history'}" class="w-3.5 h-3.5" style="color:${defended ? PURPLE : ''}"></i>${defended ? 'Already defended.' : 'Not defended yet.'} Last attempt ${fmtDate(last.createdAt)} (${last.mode === 'classmate' ? 'AI classmate' : 'parent'}): ${last.passed ? 'passed' : 'not yet'}.</p>`));
    }
    const modes = el(`<div class="grid sm:grid-cols-2 gap-3">
      <button class="pm text-left rounded-2xl border-2 p-4 hover:shadow-sm transition-shadow" style="border-color:${PURPLE}">
        <span class="w-10 h-10 rounded-xl flex items-center justify-center mb-2.5 text-white" style="background:${PURPLE}"><i data-lucide="users" class="w-5 h-5"></i></span>
        <p class="font-600">Teach me <span class="text-[10px] font-600 uppercase tracking-wide ml-1 px-1.5 py-0.5 rounded-full text-white" style="background:${PURPLE}">Best</span></p>
        <p class="text-xs text-ink-soft mt-1 leading-relaxed">You listen and ask questions from a card. Recorded and transcribed, with an AI second opinion.</p>
      </button>
      <button class="cm text-left rounded-2xl border border-paper-line p-4 hover:border-ink-faint/40 transition-colors">
        <span class="w-10 h-10 rounded-xl flex items-center justify-center mb-2.5 bg-paper border border-paper-line"><i data-lucide="bot" class="w-5 h-5 text-ink-soft"></i></span>
        <p class="font-600">Teach Sam (AI classmate)</p>
        <p class="text-xs text-ink-soft mt-1 leading-relaxed">No grown-up free? ${esc(student.name)} teaches a confused AI classmate by typing or talking. The AI scores it.</p>
      </button>
    </div>`);
    modes.querySelector('.pm').onclick = renderPrep;
    modes.querySelector('.cm').onclick = renderClassmate;
    main.appendChild(modes);
    if (past.length) main.appendChild(historyList(past));
    refreshIcons();
  }

  function historyList(past) {
    const wrap = el(`<details class="mt-5 group"><summary class="text-xs text-ink-faint cursor-pointer select-none flex items-center gap-1 list-none"><i data-lucide="chevron-right" class="w-3.5 h-3.5 transition-transform group-open:rotate-90"></i>Past defenses (${past.length})</summary><div class="space-y-2 mt-2"></div></details>`);
    const list = wrap.querySelector('div');
    past.forEach(d => {
      const row = el(`<div class="rounded-xl border border-paper-line bg-paper p-3">
        <div class="flex items-center gap-2 text-xs">
          <span class="font-600" style="color:${d.passed ? PURPLE : '#b0603a'}">${d.passed ? 'Defended' : 'Not yet'}</span>
          <span class="text-ink-faint">· ${d.mode === 'classmate' ? 'AI classmate' : 'Parent'}${d.duration ? ' · ' + fmtDur(d.duration) : ''}</span>
          <span class="text-ink-faint ml-auto">${fmtDate(d.createdAt)}</span>
          <button class="del text-ink-faint hover:text-[#b0413a]" aria-label="Delete"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>
        </div>
        <p class="text-[11px] text-ink-soft mt-1">${DEFENSE_RUBRIC.map(r => `${r.label}: ${(d.scores || {})[r.key] || '–'}/4`).join(' · ')}</p>
        ${d.aiScore && d.aiScore.summary ? `<p class="text-xs text-ink-soft mt-1 leading-relaxed">${esc(d.aiScore.summary)}</p>` : ''}
      </div>`);
      if (d.audioPath) row.appendChild(audioPlayer(d.audioPath, d.duration));
      row.querySelector('.del').onclick = () => { if (confirm('Delete this defense record?')) { store.removeDefense(student.id, d.id); renderSetup(); } };
      list.appendChild(row);
    });
    return wrap;
  }

  // ---------- 2a. Parent mode: question card ----------
  async function renderPrep() {
    main.innerHTML = `<div class="flex items-center gap-2 text-sm text-ink-soft py-6 justify-center"><div class="w-4 h-4 border-2 border-[#7a5a9e] border-t-transparent rounded-full animate-spin"></div>Writing your question card…</div>`;
    try {
      const misconceptions = store.openMisconceptions(student.id).filter(mc => mc.subject === section.subject);
      card = await aiDefenseQuestions({ section, age, studentName: student.name, project, misconceptions, profile: store.getProfile(student.id) });
      if (!body.isConnected) return;
      if (!card.questions.length) throw new Error('empty');
    } catch (e) {
      if (!body.isConnected) return;
      main.innerHTML = '';
      main.appendChild(el(`<p class="text-sm text-[#b0413a] mb-3">Couldn't write the question card right now.</p>`));
      const retry = el(`<button class="px-4 py-2 rounded-lg bg-paper border border-paper-line text-sm font-medium">Try again</button>`);
      retry.onclick = renderPrep;
      main.appendChild(retry);
      return;
    }
    main.innerHTML = '';
    main.appendChild(el(`<div class="mb-4">
      <p class="text-[11px] font-600 uppercase tracking-wide text-ink-faint mb-1">Start by saying</p>
      <p class="font-display text-lg leading-snug">“${esc(card.opener || `Can you teach me about ${section.domain}?`)}”</p>
      ${card.tip ? `<p class="text-xs text-ink-soft mt-2 flex items-start gap-1.5"><i data-lucide="lightbulb" class="w-3.5 h-3.5 text-[#c08a2e] shrink-0 mt-px"></i>${esc(card.tip)}</p>` : ''}
    </div>`));
    const qs = el(`<div class="space-y-2 mb-5"></div>`);
    card.questions.forEach((q, i) => qs.appendChild(el(`<div class="rounded-xl border border-paper-line bg-paper p-3">
      <p class="text-[10px] font-600 uppercase tracking-wide" style="color:${PURPLE}">${i + 1} · ${esc(KIND_LABEL[q.kind] || 'Question')}</p>
      <p class="text-sm font-medium mt-0.5">${esc(q.q)}</p>
      ${q.lookFor ? `<p class="text-xs text-ink-faint mt-1"><span class="font-600">Listen for:</span> ${esc(q.lookFor)}</p>` : ''}
    </div>`)));
    main.appendChild(qs);
    const go = el(`<div class="flex flex-col sm:flex-row gap-2">
      <button class="rec flex-1 px-4 py-3 rounded-xl text-white font-medium flex items-center justify-center gap-2" style="background:${PURPLE}"><i data-lucide="mic" class="w-4 h-4"></i>Start &amp; record</button>
      <button class="norec px-4 py-3 rounded-xl bg-paper border border-paper-line text-sm font-medium hover:border-ink-faint/40">Start without recording</button>
    </div>
    <p class="text-[11px] text-ink-faint mt-2">${speechSupported() ? 'Recording adds a transcript so the AI can give a second opinion.' : "This browser can't transcribe live — you can still record audio and type notes."}</p>`);
    go.querySelector('.rec').onclick = () => startLive(true);
    go.querySelector('.norec').onclick = () => startLive(false);
    main.appendChild(go);
    refreshIcons();
  }

  // ---------- 2b. Parent mode: live session ----------
  async function startLive(record) {
    blob = null; duration = 0; transcript = '';
    if (record) {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mime = pickMime();
        try { recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream); } catch { recorder = new MediaRecorder(stream); }
        chunks = [];
        recorder.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
        recorder.start();
        transcriber = makeTranscriber(full => {
          const box = main.querySelector('.livecap');
          if (box) { box.textContent = full || 'Listening…'; box.scrollTop = box.scrollHeight; }
        });
        if (transcriber) transcriber.start();
      } catch (e) {
        toast('No microphone — continuing without recording', 'error');
        record = false;
        if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; }
      }
    }
    if (!body.isConnected) { cleanup(); return; }
    startTs = Date.now();
    renderLive(record);
  }

  function renderLive(recording) {
    main.innerHTML = '';
    let qi = 0;
    const top = el(`<div class="flex items-center gap-3 mb-4">
      ${recording ? `<span class="flex items-center gap-1.5 text-sm font-medium text-[#b0413a]"><span class="w-2 h-2 rounded-full bg-[#b0413a] animate-pulse"></span>Recording</span>` : `<span class="text-sm text-ink-faint">Not recording</span>`}
      <span class="timer font-display text-xl font-700 tabular-nums ml-auto">0:00</span>
    </div>`);
    main.appendChild(top);
    const timerEl = top.querySelector('.timer');
    timerId = setInterval(() => { timerEl.textContent = fmtDur((Date.now() - startTs) / 1000); }, 250);

    // Question carousel
    const qbox = el(`<div class="rounded-2xl border-2 p-4 mb-4" style="border-color:${PURPLE}55;background:${PURPLE}08">
      <div class="flex items-center gap-2 mb-1.5"><p class="kind text-[10px] font-600 uppercase tracking-wide" style="color:${PURPLE}"></p><span class="pos text-[11px] text-ink-faint ml-auto"></span></div>
      <p class="q font-display text-lg leading-snug"></p>
      <p class="lf text-xs text-ink-faint mt-1.5"></p>
      <div class="flex gap-2 mt-3">
        <button class="prev px-3 py-2 rounded-lg bg-paper-card border border-paper-line text-sm font-medium flex items-center gap-1"><i data-lucide="chevron-left" class="w-4 h-4"></i>Back</button>
        <button class="next flex-1 px-3 py-2 rounded-lg text-white text-sm font-medium flex items-center justify-center gap-1" style="background:${PURPLE}">Next question<i data-lucide="chevron-right" class="w-4 h-4"></i></button>
      </div>
    </div>`);
    const showQ = () => {
      const q = card.questions[qi];
      qbox.querySelector('.kind').textContent = KIND_LABEL[q.kind] || 'Question';
      qbox.querySelector('.pos').textContent = `${qi + 1} of ${card.questions.length}`;
      qbox.querySelector('.q').textContent = q.q;
      qbox.querySelector('.lf').textContent = q.lookFor ? 'Listen for: ' + q.lookFor : '';
      qbox.querySelector('.prev').disabled = qi === 0;
      qbox.querySelector('.prev').classList.toggle('opacity-40', qi === 0);
      qbox.querySelector('.next').classList.toggle('opacity-40', qi === card.questions.length - 1);
    };
    qbox.querySelector('.prev').onclick = () => { if (qi > 0) { qi--; showQ(); } };
    qbox.querySelector('.next').onclick = () => { if (qi < card.questions.length - 1) { qi++; showQ(); } };
    showQ();
    main.appendChild(qbox);

    main.appendChild(rubricEditor('Score as you listen', 'Tap a level for each. You can adjust these at the end.'));

    if (recording && speechSupported()) {
      main.appendChild(el(`<details class="mb-4 group"><summary class="text-xs text-ink-faint cursor-pointer select-none flex items-center gap-1 list-none"><i data-lucide="chevron-right" class="w-3.5 h-3.5 transition-transform group-open:rotate-90"></i>Live transcript</summary><div class="livecap mt-2 text-sm text-ink-soft bg-paper border border-paper-line rounded-xl p-3 h-24 overflow-y-auto leading-relaxed">Listening…</div></details>`));
    }
    const nt = el(`<textarea rows="2" class="w-full px-3 py-2 rounded-lg border border-paper-line bg-paper text-sm resize-none mb-4 focus:outline-none focus:ring-2 focus:ring-brand/30" placeholder="Quick notes (a great explanation, a mix-up, a quote)…"></textarea>`);
    nt.value = notes;
    nt.oninput = () => { notes = nt.value; };
    main.appendChild(nt);

    const fin = el(`<button class="w-full px-4 py-3 rounded-xl bg-ink hover:bg-ink-soft text-white font-medium flex items-center justify-center gap-2"><i data-lucide="square" class="w-4 h-4 fill-current"></i>Finish &amp; review</button>`);
    fin.onclick = () => {
      if (timerId) { clearInterval(timerId); timerId = null; }
      duration = (Date.now() - startTs) / 1000;
      if (transcriber) { transcript = transcriber.stop(); transcriber = null; }
      if (recorder && recorder.state === 'recording') {
        recorder.onstop = () => {
          blob = new Blob(chunks, { type: mime || 'audio/webm' });
          if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; }
          renderReview();
        };
        recorder.stop();
      } else {
        renderReview();
      }
    };
    main.appendChild(fin);
    refreshIcons();
  }

  // Four rubric rows × four levels, bound to `scores`.
  function rubricEditor(title, sub, ai = null) {
    const box = el(`<div class="rounded-2xl border border-paper-line bg-paper-card p-4 mb-4">
      <p class="font-600 text-sm">${esc(title)}</p>
      ${sub ? `<p class="text-xs text-ink-faint mb-2">${esc(sub)}</p>` : ''}
      <div class="rows"></div>
    </div>`);
    const rows = box.querySelector('.rows');
    DEFENSE_RUBRIC.forEach(r => {
      const row = el(`<div class="py-2 border-b border-paper-line last:border-0">
        <div class="flex items-baseline gap-2"><p class="text-sm font-600">${r.label}</p><p class="text-[11px] text-ink-faint">${r.desc}</p>
        ${ai ? `<span class="ml-auto text-[11px] text-ink-faint shrink-0 flex items-center gap-1"><i data-lucide="sparkles" class="w-3 h-3"></i>AI: <span class="font-600" style="color:${LEVELS[ai.scores[r.key] - 1].color}">${LEVELS[ai.scores[r.key] - 1].label}</span></span>` : ''}</div>
        <div class="lv grid grid-cols-4 gap-1.5 mt-1.5"></div>
      </div>`);
      const lv = row.querySelector('.lv');
      const paint = () => {
        lv.innerHTML = '';
        LEVELS.forEach(L => {
          const on = scores[r.key] === L.n;
          const b = el(`<button class="px-1.5 py-2 rounded-lg border text-[11px] font-medium leading-tight transition-colors ${on ? 'text-white border-transparent' : 'bg-paper text-ink-soft border-paper-line hover:border-ink-faint/40'}" ${on ? `style="background:${L.color}"` : ''}>${L.label}</button>`);
          b.onclick = () => { scores[r.key] = L.n; paint(); box.dispatchEvent(new CustomEvent('scored')); };
          lv.appendChild(b);
        });
      };
      paint();
      rows.appendChild(row);
    });
    return box;
  }

  // ---------- 2c. Parent mode: review + AI second opinion ----------
  function renderReview() {
    main.innerHTML = '';
    let ai = null, aiState = 'idle';
    const gapsKeep = new Set();

    if (blob) {
      const url = URL.createObjectURL(blob);
      main.appendChild(el(`<div class="rounded-xl border border-paper-line bg-paper p-3 mb-4">
        <div class="flex items-center gap-2 mb-2 text-sm font-600"><i data-lucide="audio-lines" class="w-4 h-4" style="color:${PURPLE}"></i>Recording · ${fmtDur(duration)}</div>
        <audio class="w-full" controls src="${url}"></audio>
      </div>`));
    }

    const tbox = el(`<div class="mb-4">
      <label class="text-sm font-medium mb-1.5 flex items-center gap-1.5"><i data-lucide="captions" class="w-4 h-4" style="color:${PURPLE}"></i>Transcript <span class="text-ink-faint font-normal">(edit if needed — the AI scores from this)</span></label>
      <textarea rows="4" class="w-full px-3 py-2 rounded-lg border border-paper-line bg-paper text-sm resize-none focus:outline-none focus:ring-2 focus:ring-brand/30" placeholder="No speech captured. Type a summary of what ${esc(student.name)} explained to get an AI second opinion."></textarea>
    </div>`);
    const ta = tbox.querySelector('textarea');
    ta.value = transcript;
    main.appendChild(tbox);

    const aiWrap = el(`<div class="mb-4"></div>`);
    main.appendChild(aiWrap);
    const rubricWrap = el(`<div></div>`);
    main.appendChild(rubricWrap);
    const verdictWrap = el(`<div></div>`);
    main.appendChild(verdictWrap);

    const paintRubric = () => {
      rubricWrap.innerHTML = '';
      const ed = rubricEditor('Your scores', 'Score all four. Your call is final — the AI is a second opinion.', ai);
      ed.addEventListener('scored', paintVerdict);
      rubricWrap.appendChild(ed);
      refreshIcons();
    };

    const paintAi = () => {
      aiWrap.innerHTML = '';
      if (aiState === 'loading') {
        aiWrap.appendChild(el(`<div class="flex items-center gap-2 text-sm text-ink-soft"><div class="w-4 h-4 border-2 border-[#7a5a9e] border-t-transparent rounded-full animate-spin"></div>Getting the AI's second opinion…</div>`));
        return;
      }
      if (aiState === 'done' && ai) {
        const card2 = el(`<div class="rounded-xl border p-3.5" style="border-color:${PURPLE}33;background:${PURPLE}08">
          <p class="text-[11px] font-600 uppercase tracking-wide mb-1 flex items-center gap-1.5" style="color:${PURPLE}"><i data-lucide="sparkles" class="w-3.5 h-3.5"></i>AI second opinion</p>
          ${ai.summary ? `<p class="text-sm text-ink-soft leading-relaxed">${esc(ai.summary)}</p>` : ''}
          ${ai.strengths.length ? `<p class="text-xs text-ink-soft mt-2"><span class="font-600 text-ink">Strengths:</span> ${ai.strengths.map(esc).join(' · ')}</p>` : ''}
          ${ai.nextStep ? `<p class="text-xs text-ink-soft mt-1"><span class="font-600 text-ink">Next step:</span> ${esc(ai.nextStep)}</p>` : ''}
          <div class="gaps mt-2"></div>
        </div>`);
        if (ai.gaps.length) {
          const g = card2.querySelector('.gaps');
          g.appendChild(el(`<p class="text-xs font-600 text-ink mb-1">Gaps spotted <span class="font-normal text-ink-faint">(checked ones go to Insights → Watch areas)</span></p>`));
          ai.gaps.forEach((gap, i) => {
            gapsKeep.add(i);
            const row = el(`<label class="flex items-start gap-2 text-xs text-ink-soft py-0.5 cursor-pointer"><input type="checkbox" checked class="mt-0.5 accent-[#7a5a9e]"/><span><span class="font-600">${esc(gap.label || gap.category)}</span>${gap.why ? ` — ${esc(gap.why)}` : ''}</span></label>`);
            row.querySelector('input').onchange = e => { if (e.target.checked) gapsKeep.add(i); else gapsKeep.delete(i); };
            g.appendChild(row);
          });
        }
        aiWrap.appendChild(card2);
        const redo = el(`<button class="mt-1.5 text-xs text-ink-faint hover:text-ink-soft flex items-center gap-1"><i data-lucide="refresh-cw" class="w-3 h-3"></i>Re-score from the edited transcript</button>`);
        redo.onclick = runAi;
        aiWrap.appendChild(redo);
      } else {
        const btn = el(`<button class="flex items-center gap-1.5 text-sm font-medium" style="color:${PURPLE}"><i data-lucide="sparkles" class="w-4 h-4"></i>${aiState === 'error' ? "Couldn't score — try again" : 'Get an AI second opinion'}</button>`);
        btn.onclick = runAi;
        aiWrap.appendChild(btn);
      }
      refreshIcons();
    };

    async function runAi() {
      const text = ta.value.trim();
      if (text.length < 30) { toast('Add a bit more transcript first', 'error'); return; }
      aiState = 'loading'; paintAi();
      try {
        ai = await aiDefenseScore({ section, age, studentName: student.name, project, transcript: text, questions: card ? card.questions : [], mode: 'parent' });
        aiState = 'done';
      } catch (e) { aiState = 'error'; ai = null; }
      if (!body.isConnected) return;
      paintAi(); paintRubric();
    }

    function paintVerdict() {
      verdictWrap.innerHTML = '';
      const complete = scoresComplete(scores);
      const pass = complete && defensePassed(scores);
      if (complete) {
        verdictWrap.appendChild(el(`<div class="rounded-xl p-3.5 mb-3 flex items-center gap-2.5 ${pass ? 'text-white' : 'bg-[#fbf1e6] border border-[#e6cbae]'}" ${pass ? `style="background:${PURPLE}"` : ''}>
          <i data-lucide="${pass ? 'shield-check' : 'sprout'}" class="w-5 h-5 shrink-0 ${pass ? '' : 'text-[#b0603a]'}"></i>
          <p class="text-sm ${pass ? '' : 'text-[#8a4a20]'}">${pass ? `<strong>Defended!</strong> ${esc(student.name)} can teach this unit.` : `<strong>Not yet</strong> — every area needs “Got it” to defend. That's useful info, not a failure.`}</p>
        </div>`));
      }
      const save = el(`<button class="w-full px-4 py-3 rounded-xl text-white font-medium flex items-center justify-center gap-2 ${complete ? '' : 'opacity-50 cursor-not-allowed'}" style="background:${PURPLE}" ${complete ? '' : 'disabled'}><i data-lucide="save" class="w-4 h-4"></i>Save defense</button>`);
      save.onclick = () => saveDefense(save);
      verdictWrap.appendChild(save);
      refreshIcons();
    }

    async function saveDefense(btn) {
      btn.disabled = true;
      btn.innerHTML = '<div class="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>Saving…';
      const id = 'df_' + Math.random().toString(36).slice(2, 9);
      let audioPath = null;
      if (blob) {
        const ext = mime.includes('mp4') ? 'm4a' : mime.includes('ogg') ? 'ogg' : 'webm';
        try { audioPath = await saveAudio(id, blob, ext); } catch (e) { toast('Audio could not be saved — saving scores only', 'error'); }
      }
      const gaps = ai ? ai.gaps.filter((_, i) => gapsKeep.has(i)) : [];
      finish({
        id, mode: 'parent', scores: { ...scores }, aiScore: ai, gaps,
        questions: card ? card.questions : [], transcript: ta.value.trim().slice(0, 8000), notes: notes.slice(0, 2000),
        audioPath, duration,
      });
    }

    paintAi();
    paintRubric();
    paintVerdict();
    if (ta.value.trim().length >= 30) runAi();
  }

  // ---------- 3. Solo mode: teach the AI classmate ----------
  function renderClassmate() {
    main.innerHTML = '';
    main.classList.remove('px-5', 'py-5');
    const SAM_TURNS = 5;
    let samTurns = 0, busy = false, over = false;
    const messages = [];
    main.appendChild(el(`<div class="px-5 pt-4 pb-3 border-b border-paper-line">
      <p class="text-sm text-ink-soft">${esc(student.name)}, <strong>Sam</strong> is a classmate who doesn't get <strong>${esc(section.domain)}</strong> yet. Teach Sam! Explain, give examples, and answer Sam's questions.${project ? ` You can use your project “${esc(project.title)}”.` : ''}</p>
    </div>`));
    chat = chatPanel({ botName: 'Sam', botIcon: 'smile', botColor: PURPLE, placeholder: 'Explain it to Sam…', readAloud: age <= 7 });
    main.appendChild(chat.node);
    const foot = el(`<div class="px-5 py-3 border-t border-paper-line flex items-center gap-2">
      <span class="prog text-xs text-ink-faint flex-1"></span>
      <button class="end text-xs font-medium text-ink-faint hover:text-ink-soft">End &amp; score now</button>
    </div>`);
    main.appendChild(foot);
    const prog = () => { foot.querySelector('.prog').textContent = `Sam's questions: ${Math.min(samTurns, SAM_TURNS)} of ${SAM_TURNS}`; };
    prog();

    async function samTurn() {
      if (busy || over) return;
      busy = true;
      chat.setEnabled(false); chat.setThinking(true);
      try {
        const r = await aiClassmateTurn({ section, age, studentName: student.name, project, messages, turnsLeft: SAM_TURNS - samTurns });
        if (!body.isConnected) return;
        chat.setThinking(false);
        samTurns++;
        messages.push({ role: 'assistant', content: r.reply });
        chat.addMessage('assistant', r.reply);
        prog();
        if (r.done || samTurns >= SAM_TURNS) { over = true; setTimeout(scoreSolo, 900); return; }
      } catch (e) {
        if (!body.isConnected) return;
        chat.setThinking(false);
        if (messages.length && messages[messages.length - 1].role === 'user') messages.pop();
        chat.addMessage('assistant', "Sorry, I zoned out! Can you say that again?", { silent: true });
      } finally {
        busy = false;
        if (body.isConnected && !over) { chat.setEnabled(true); chat.focus(); }
      }
    }
    chat.onSend(text => { messages.push({ role: 'user', content: text.slice(0, 1000) }); chat.addMessage('user', text); samTurn(); });
    foot.querySelector('.end').onclick = () => {
      if (!messages.some(x => x.role === 'user')) { toast('Teach Sam something first!', 'error'); return; }
      over = true; scoreSolo();
    };

    async function scoreSolo() {
      chat.setEnabled(false);
      main.classList.add('px-5', 'py-5');
      const convo = messages.map(x => `${x.role === 'user' ? student.name : 'Sam'}: ${x.content}`).join('\n');
      const kidWords = messages.filter(x => x.role === 'user').map(x => x.content).join(' ');
      main.innerHTML = `<div class="flex items-center gap-2 text-sm text-ink-soft py-8 justify-center"><div class="w-4 h-4 border-2 border-[#7a5a9e] border-t-transparent rounded-full animate-spin"></div>Seeing how well you taught Sam…</div>`;
      if (chat) { chat.destroy(); chat = null; }
      if (kidWords.trim().length < 20) {
        finish({ mode: 'classmate', scores: { accuracy: 1, clarity: 1, transfer: 1, questions: 1 }, aiScore: { summary: 'Too short to judge — try teaching Sam a bit more next time.', strengths: [], gaps: [], nextStep: '' }, gaps: [], transcript: convo.slice(0, 8000) });
        return;
      }
      try {
        const ai = await aiDefenseScore({ section, age, studentName: student.name, project, transcript: convo, mode: 'classmate' });
        if (!body.isConnected) return;
        finish({ mode: 'classmate', scores: ai.scores, aiScore: ai, gaps: ai.gaps, transcript: convo.slice(0, 8000) });
      } catch (e) {
        if (!body.isConnected) return;
        main.innerHTML = '';
        main.appendChild(el(`<p class="text-sm text-[#b0413a] mb-3">Couldn't score that session right now.</p>`));
        const retry = el(`<button class="px-4 py-2 rounded-lg bg-paper border border-paper-line text-sm font-medium">Try scoring again</button>`);
        retry.onclick = scoreSolo;
        main.appendChild(retry);
      }
    }

    samTurn();
  }

  // ---------- 4. Save + result ----------
  function finish(def) {
    const passed = defensePassed(def.scores);
    const firstPass = passed && !store.sectionDefended(student.id, section.id);
    const saved = store.addDefense(student.id, {
      ...def, passed,
      sectionId: section.id, subject: section.subject, domain: section.domain, age: section.age,
      projectId: project ? project.id : null, projectTitle: project ? project.title : null,
    });
    // Gaps → misconception log (closes the loop back to Learn).
    (def.gaps || []).forEach(g => store.addMisconception(student.id, {
      subject: section.subject, domain: section.domain, category: g.category || g.label, label: g.label || g.category, why: g.why,
      evidence: `From a "Teach me" defense of ${section.domain}`, source: 'defense',
    }));
    if (firstPass) setTimeout(() => award(student.id, 'defense'), 300);
    else if (passed) confetti(60);
    renderResult(saved, firstPass);
  }

  function renderResult(d, firstPass) {
    main.classList.add('px-5', 'py-5');
    main.innerHTML = '';
    const ai = d.aiScore;
    main.appendChild(el(`<div class="text-center py-4">
      <div class="w-20 h-20 rounded-full mx-auto mb-3 flex items-center justify-center ${d.passed ? 'text-white' : ''}" style="background:${d.passed ? PURPLE : '#fbf1e6'}"><i data-lucide="${d.passed ? 'shield-check' : 'sprout'}" class="w-10 h-10 ${d.passed ? '' : 'text-[#b0603a]'}"></i></div>
      <p class="font-display text-2xl font-700">${d.passed ? (firstPass ? 'Unit defended!' : 'Defended again!') : 'Not yet — and that\u2019s OK'}</p>
      <p class="text-sm text-ink-soft mt-1 max-w-sm mx-auto">${d.passed
        ? `${esc(student.name)} taught <strong>${esc(section.domain)}</strong> well enough to show real fluency. It's now marked <strong>Defended</strong> on the timeline and in the portfolio report.`
        : `Teaching it showed exactly what to strengthen. ${d.gaps && d.gaps.length ? 'The gaps were added to Insights → Watch areas.' : ''} Try the Socratic tutor on the shaky topics, then teach it again.`}</p>
    </div>`));
    main.appendChild(el(`<div class="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4">${DEFENSE_RUBRIC.map(r => {
      const n = (d.scores || {})[r.key] || 1; const L = LEVELS[n - 1];
      return `<div class="rounded-xl border border-paper-line bg-paper p-2.5 text-center"><p class="text-[11px] text-ink-faint">${r.label}</p><p class="text-sm font-600 mt-0.5" style="color:${L.color}">${L.label}</p></div>`;
    }).join('')}</div>`));
    if (ai && (ai.summary || ai.nextStep)) {
      main.appendChild(el(`<div class="rounded-xl border border-paper-line bg-paper p-3.5 mb-4 text-sm text-ink-soft">
        ${ai.summary ? `<p>${esc(ai.summary)}</p>` : ''}
        ${ai.nextStep ? `<p class="mt-1.5"><span class="font-600 text-ink">Next step:</span> ${esc(ai.nextStep)}</p>` : ''}
      </div>`));
    }
    const done = el(`<button class="w-full px-4 py-3 rounded-xl text-white font-medium" style="background:${PURPLE}">Done</button>`);
    done.onclick = () => m.close();
    main.appendChild(done);
    refreshIcons();
  }
}

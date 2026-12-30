// Shared UI for the Learn → Show → Prove tier: the "Show & prove" block used on
// timeline section cards and the topic page, the Defended badge, and the
// Socratic tutor call-to-action.
import * as store from '../store.js';
import { el, esc } from '../ui.js';
import { openProject, projectStatusLine } from './project.js';
import { openDefense } from './defense.js';
import { openTutor } from './tutor.js';
import { sectionTestReady, topicsMasteryStats } from '../mastery.js';

const PURPLE = '#7a5a9e';

export function defendedBadge() {
  return `<span class="text-[11px] font-medium px-1.5 py-0.5 rounded-full text-white inline-flex items-center gap-1" style="background:${PURPLE}"><i data-lucide="shield-check" class="w-3 h-3"></i>Defended</span>`;
}

// Two buttons: the unit project and the "Teach me" defense, with live status.
// variant: 'row' (timeline footer) | 'card' (topic sidebar body)
export function showProveBlock(sec, student, { variant = 'row' } = {}) {
  const proj = student ? store.sectionProject(student.id, sec.id) : null;
  const defended = student ? store.sectionDefended(student.id, sec.id) : false;
  const ready = student ? (sectionTestReady(student.id, sec) || store.sectionPassed(student.id, sec.id)) : false;
  const stats = student ? topicsMasteryStats(student.id, sec.topics) : { mastered: 0, total: sec.topics.length };
  const projLabel = !proj ? 'Start a project' : proj.status === 'complete' ? 'Project done' : 'Continue project';
  const projSub = proj ? projectStatusLine(proj) : 'Build something real';
  const teachSub = defended ? 'Unit defended' : 'Teach the unit back';

  const help = defended
    ? `${esc(student?.name || 'They')} defended this unit by teaching it — real fluency.`
    : ready
      ? 'Unit mastered. Next: <strong>show</strong> it with a project, then <strong>prove</strong> it by teaching it back.'
      : `Optional fluency tier — best after all ${stats.total} topics are mastered (${stats.mastered} so far).`;

  const node = el(variant === 'row'
    ? `<div class="px-4 pb-4 border-t border-paper-line pt-4">
        <div class="flex items-center gap-2 mb-2">
          <p class="text-sm font-600 flex items-center gap-1.5"><i data-lucide="presentation" class="w-4 h-4" style="color:${PURPLE}"></i>Show &amp; prove</p>
          ${defended ? defendedBadge() : ''}
        </div>
        <p class="text-xs text-ink-soft mb-2.5">${help}</p>
        <div class="grid grid-cols-2 gap-2 btns"></div>
      </div>`
    : `<div>
        <p class="text-xs text-ink-soft mb-3 leading-relaxed">${help}</p>
        <div class="grid grid-cols-1 gap-2 btns"></div>
      </div>`);
  const btns = node.querySelector('.btns');
  const mk = (icon, label, sub, primary, color) => el(`<button class="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-left transition-colors ${primary ? 'text-white' : 'bg-paper border border-paper-line hover:border-ink-faint/40'}" ${primary ? `style="background:${color}"` : ''}>
      <i data-lucide="${icon}" class="w-4.5 h-4.5 shrink-0" ${primary ? '' : `style="color:${color}"`}></i>
      <span class="min-w-0"><span class="block text-sm font-medium leading-tight">${label}</span><span class="block text-[11px] ${primary ? 'opacity-80' : 'text-ink-faint'} truncate">${esc(sub)}</span></span>
    </button>`);
  const pb = mk(proj && proj.status === 'complete' ? 'check-circle-2' : 'hammer', projLabel, projSub, ready && !proj, '#b0603a');
  const tb = mk(defended ? 'shield-check' : 'presentation', defended ? 'Teach it again' : 'Teach me', teachSub, ready && !defended && !!(proj && proj.status === 'complete'), PURPLE);
  pb.onclick = e => { e.stopPropagation(); openProject(sec); };
  tb.onclick = e => { e.stopPropagation(); openDefense(sec); };
  btns.appendChild(pb);
  btns.appendChild(tb);
  return node;
}

// Prominent "Socratic tutor" card for the topic page.
export function tutorCta(topic, student, color) {
  const s = student ? store.tutorSession(student.id, topic.id) : null;
  const status = !s ? `Instead of telling ${esc(student?.name || 'your child')} the answer, it asks guiding questions until they figure it out.`
    : s.breakthrough ? 'Breakthrough reached — they explained it in their own words. Revisit anytime.'
    : `Session in progress · understanding ~${Math.round(s.understanding || 0)}%. Pick up where you left off.`;
  const node = el(`<div class="rounded-2xl border p-4 sm:p-5 mb-5 flex flex-col sm:flex-row sm:items-center gap-3" style="border-color:${color}40;background:${color}0d">
    <span class="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 text-white" style="background:${color}"><i data-lucide="messages-square" class="w-5.5 h-5.5"></i></span>
    <div class="flex-1">
      <p class="font-600 flex items-center gap-2">Socratic tutor ${s && s.breakthrough ? `<span class="text-[11px] font-medium px-1.5 py-0.5 rounded-full bg-brand text-white">Breakthrough</span>` : ''}</p>
      <p class="text-sm text-ink-soft leading-relaxed">${status}</p>
    </div>
    <button class="go shrink-0 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-white font-medium transition-opacity hover:opacity-90" style="background:${color}"><i data-lucide="lightbulb" class="w-4 h-4"></i>${s ? 'Continue' : 'Start learning'}</button>
  </div>`);
  node.querySelector('.go').onclick = () => openTutor(topic);
  return node;
}

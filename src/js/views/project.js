// SHOW — project-based learning for a unit (section). The AI proposes projects
// tied to the unit's topics and the child's interests; the family picks one,
// works through milestones, attaches evidence (photos, files, notes) and scores a
// rubric that maps back to specific topics. Completed projects go into the
// year-end portfolio report and lead straight into a "Teach me" defense.
import * as store from '../store.js';
import { SUBJECTS } from '../data.js';
import { el, esc, refreshIcons, toast, openModal, fmtDate } from '../ui.js';
import { aiProjectIdeas } from '../ai.js';
import { sectionTestReady, topicsMasteryStats } from '../mastery.js';
import { award } from '../game.js';
import { openDefense } from './defense.js';

export const LEVELS = [
  { n: 1, label: 'Not yet', color: '#b0603a' },
  { n: 2, label: 'Getting there', color: '#c08a2e' },
  { n: 3, label: 'Got it', color: '#3d6b93' },
  { n: 4, label: 'Could teach it', color: '#3f7d5e' },
];
const MAX_FILE = 25 * 1024 * 1024;

const urlCache = new Map();
async function fileUrl(path) {
  if (urlCache.has(path)) return urlCache.get(path);
  const blob = await puter.fs.read(path);
  const url = URL.createObjectURL(blob);
  urlCache.set(path, url);
  return url;
}

// Shrink phone photos before upload (faster, and keeps the parent's storage small).
async function downscaleImage(file, max = 1600) {
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
    if (scale === 1 && file.size < 1.5 * 1024 * 1024) return file;
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.85));
    return blob || file;
  } catch { return file; }
}

export function projectStatusLine(p) {
  if (!p) return null;
  const done = (p.milestones || []).filter(m => m.done).length;
  const total = (p.milestones || []).length;
  return p.status === 'complete' ? `Complete · ${fmtDate(p.completedAt)}` : `${done}/${total} milestones`;
}

export function openProject(section) {
  const student = store.activeStudent();
  if (!student) { toast('Add a student first', 'error'); return; }
  const meta = SUBJECTS[section.subject] || { color: '#3f7d5e', icon: 'book' };
  const age = store.studentAge(student) || section.age;

  const body = el(`<div>
    <div class="sticky top-0 z-10 bg-paper-card border-b border-paper-line px-5 py-4 flex items-center gap-3">
      <span class="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style="background:${meta.color}18"><i data-lucide="hammer" class="w-5 h-5" style="color:${meta.color}"></i></span>
      <div class="flex-1 min-w-0">
        <h3 class="font-display text-lg font-600 leading-tight">Unit project</h3>
        <p class="text-xs text-ink-faint truncate">${esc(section.domain)} · Age ${section.age} · show what you know by making something real</p>
      </div>
      <button class="x w-8 h-8 rounded-lg hover:bg-paper flex items-center justify-center text-ink-faint" aria-label="Close"><i data-lucide="x" class="w-4.5 h-4.5"></i></button>
    </div>
    <div class="main px-5 py-5"></div>
  </div>`);
  const main = body.querySelector('.main');
  const m = openModal(body, { wide: true });
  body.querySelector('.x').onclick = () => m.close();

  const existing = store.sectionProject(student.id, section.id);
  if (existing) renderProject(existing.id); else renderPicker();

  // ---------- Pick a project ----------
  function renderPicker(ideas = null) {
    main.innerHTML = '';
    const stats = topicsMasteryStats(student.id, section.topics);
    const ready = sectionTestReady(student.id, section) || store.sectionPassed(student.id, section.id);
    const done = store.projectsFor(student.id, { sectionId: section.id, status: 'complete' });

    main.appendChild(el(`<div class="rounded-xl bg-brand-light/40 border border-brand/20 p-3.5 mb-4 flex items-start gap-2.5">
      <i data-lucide="route" class="w-4 h-4 text-brand-dark shrink-0 mt-0.5"></i>
      <p class="text-xs text-ink-soft leading-relaxed"><span class="font-600 text-ink">Learn → Show → Prove.</span> A project lets ${esc(student.name)} <strong>show</strong> the whole unit by building or doing something real. Then they <strong>prove</strong> fluency by teaching it back ("Teach me").
      ${ready ? '' : `<br/><span class="text-[#b0603a] font-medium">Best started once the unit's topics are mastered (${stats.mastered}/${stats.total} so far) — but you can begin anytime.</span>`}</p>
    </div>`));

    if (done.length) {
      main.appendChild(el(`<p class="text-xs text-ink-faint mb-3">${done.length} completed project${done.length > 1 ? 's' : ''} for this unit: ${done.map(p => esc(p.title)).join(', ')}.</p>`));
    }

    const ask = el(`<div class="grid sm:grid-cols-2 gap-3 mb-5">
      <div class="rounded-xl border border-paper-line bg-paper p-4 flex flex-col">
        <p class="font-600 text-sm flex items-center gap-1.5"><i data-lucide="sparkles" class="w-4 h-4 text-brand-dark"></i>Suggest projects</p>
        <p class="text-xs text-ink-soft mt-1 mb-3 flex-1">Three ideas built around this unit's topics${store.hasProfile(student.id) ? ` and ${esc(student.name)}'s interests` : ''}: a hands-on build, a real-world project and a creative one.</p>
        <button class="gen w-full px-4 py-2.5 rounded-xl text-white text-sm font-medium flex items-center justify-center gap-2" style="background:${meta.color}"><i data-lucide="wand-2" class="w-4 h-4"></i>${ideas ? 'More ideas' : 'Get 3 ideas'}</button>
      </div>
      <div class="rounded-xl border border-paper-line bg-paper p-4 flex flex-col">
        <p class="font-600 text-sm flex items-center gap-1.5"><i data-lucide="pencil-line" class="w-4 h-4 text-brand-dark"></i>Use your own idea</p>
        <textarea class="own mt-2 mb-3 flex-1 px-3 py-2 rounded-lg border border-paper-line bg-paper-card text-sm resize-none focus:outline-none focus:ring-2 focus:ring-brand/30" rows="2" placeholder="e.g. Build a lemonade stand and track the money"></textarea>
        <button class="shape w-full px-4 py-2.5 rounded-xl bg-paper-card border border-paper-line text-sm font-medium flex items-center justify-center gap-2 hover:border-brand/40"><i data-lucide="layout-list" class="w-4 h-4"></i>Shape it into a project</button>
      </div>
    </div>`);
    main.appendChild(ask);
    const out = el(`<div class="space-y-3"></div>`);
    main.appendChild(out);

    const run = async (customIdea = '') => {
      out.innerHTML = `<div class="flex items-center gap-2 text-sm text-ink-soft py-3"><div class="w-4 h-4 border-2 border-brand border-t-transparent rounded-full animate-spin"></div>${customIdea ? 'Shaping your idea into a project…' : 'Dreaming up projects…'}</div>`;
      ask.querySelectorAll('button').forEach(b => { b.disabled = true; });
      try {
        const list = await aiProjectIdeas({ section, age, studentName: student.name, profile: store.getProfile(student.id), customIdea });
        if (!body.isConnected) return;
        if (!list.length) throw new Error('empty');
        renderPicker(list);
      } catch (e) {
        if (!body.isConnected) return;
        out.innerHTML = `<p class="text-sm text-[#b0413a]">Couldn't come up with projects right now. Please try again.</p>`;
        ask.querySelectorAll('button').forEach(b => { b.disabled = false; });
      }
    };
    ask.querySelector('.gen').onclick = () => run();
    ask.querySelector('.shape').onclick = () => {
      const v = ask.querySelector('.own').value.trim();
      if (!v) { toast('Describe your idea first', 'error'); return; }
      run(v);
    };

    (ideas || []).forEach(idea => out.appendChild(ideaCard(idea)));
    refreshIcons();
  }

  function ideaCard(idea) {
    const rubric = Array.isArray(idea.rubric) ? idea.rubric : [];
    const card = el(`<div class="rounded-2xl border border-paper-line bg-paper-card p-4">
      <div class="flex items-start gap-3">
        <div class="flex-1 min-w-0">
          <p class="font-display text-base font-600 leading-snug">${esc(idea.title)}</p>
          <p class="text-sm text-ink-soft mt-1 leading-relaxed">${esc(idea.pitch || '')}</p>
        </div>
        ${idea.duration ? `<span class="shrink-0 text-[11px] px-2 py-0.5 rounded-full bg-paper border border-paper-line text-ink-faint">${esc(idea.duration)}</span>` : ''}
      </div>
      <div class="grid sm:grid-cols-2 gap-3 mt-3 text-xs">
        <div><p class="font-600 uppercase tracking-wide text-ink-faint text-[10px] mb-1">Steps</p><ol class="list-decimal pl-4 space-y-0.5 text-ink-soft">${(idea.milestones || []).map(s => `<li>${esc(s)}</li>`).join('')}</ol></div>
        <div><p class="font-600 uppercase tracking-wide text-ink-faint text-[10px] mb-1">Shows mastery of</p><ul class="space-y-0.5 text-ink-soft">${rubric.map(r => `<li class="flex gap-1.5"><i data-lucide="check" class="w-3.5 h-3.5 text-brand shrink-0 mt-px"></i>${esc(r.criterion)}</li>`).join('')}</ul></div>
      </div>
      ${(idea.materials || []).length ? `<p class="text-[11px] text-ink-faint mt-3"><span class="font-600">You'll need:</span> ${(idea.materials || []).map(esc).join(', ')}</p>` : ''}
      <button class="pick mt-3 w-full sm:w-auto px-4 py-2.5 rounded-xl text-white text-sm font-medium flex items-center justify-center gap-2" style="background:${meta.color}"><i data-lucide="rocket" class="w-4 h-4"></i>Start this project</button>
    </div>`);
    card.querySelector('.pick').onclick = () => {
      const p = store.addProject(student.id, {
        sectionId: section.id, subject: section.subject, domain: section.domain, age: section.age,
        title: String(idea.title).slice(0, 120), pitch: idea.pitch || '', duration: idea.duration || '',
        materials: (idea.materials || []).map(String).slice(0, 15),
        milestones: (idea.milestones || []).map(String).slice(0, 8),
        rubric: rubric.slice(0, 6).map(r => ({ criterion: String(r.criterion || ''), topics: (r.topics || []).map(String).slice(0, 6), lookFor: String(r.lookFor || '') })),
        showcase: idea.showcase || '',
      });
      toast('Project started', 'success');
      renderProject(p.id);
    };
    return card;
  }

  // ---------- Work on a project ----------
  function renderProject(id) {
    const p = store.getProject(student.id, id);
    if (!p) { renderPicker(); return; }
    main.innerHTML = '';
    const done = p.milestones.filter(x => x.done).length;
    const total = p.milestones.length || 1;
    const complete = p.status === 'complete';

    main.appendChild(el(`<div class="mb-5">
      <div class="flex items-start gap-3">
        <div class="flex-1 min-w-0">
          <p class="font-display text-xl font-600 leading-snug">${esc(p.title)}</p>
          ${p.pitch ? `<p class="text-sm text-ink-soft mt-1 leading-relaxed">${esc(p.pitch)}</p>` : ''}
        </div>
        <span class="shrink-0 text-[11px] font-medium px-2 py-1 rounded-full ${complete ? 'text-white' : 'bg-paper border border-paper-line text-ink-soft'}" ${complete ? `style="background:${meta.color}"` : ''}>${complete ? 'Complete' : 'In progress'}</span>
      </div>
      <div class="flex items-center gap-2 mt-3">
        <div class="h-2 rounded-full bg-paper-line overflow-hidden flex-1"><div class="h-full rounded-full" style="width:${Math.round(done / total * 100)}%;background:${meta.color}"></div></div>
        <span class="text-xs text-ink-faint shrink-0">${done}/${p.milestones.length} milestones</span>
      </div>
    </div>`));

    // Milestones
    const ms = block('list-checks', 'Milestones');
    p.milestones.forEach((x, i) => {
      const row = el(`<label class="flex items-start gap-2.5 py-1.5 cursor-pointer select-none">
        <input type="checkbox" class="mt-0.5 w-4 h-4 accent-[#3f7d5e]" ${x.done ? 'checked' : ''} ${complete ? 'disabled' : ''}/>
        <span class="text-sm ${x.done ? 'line-through text-ink-faint' : 'text-ink-soft'}">${esc(x.text)}</span>
      </label>`);
      row.querySelector('input').onchange = () => { store.toggleMilestone(student.id, p.id, i); renderProject(p.id); };
      ms.body.appendChild(row);
    });
    if ((p.materials || []).length) ms.body.appendChild(el(`<p class="text-[11px] text-ink-faint mt-2"><span class="font-600">Materials:</span> ${p.materials.map(esc).join(', ')}</p>`));
    main.appendChild(ms.node);

    // Evidence
    const ev = block('camera', 'Evidence', `${(p.artifacts || []).length} item${(p.artifacts || []).length === 1 ? '' : 's'}`);
    const tools = el(`<div class="flex flex-wrap gap-2 mb-3">
      <label class="cursor-pointer flex items-center gap-1.5 px-3 py-2 rounded-lg bg-paper border border-paper-line text-sm font-medium hover:border-brand/40"><i data-lucide="image-plus" class="w-4 h-4"></i>Add photo<input type="file" accept="image/*" capture="environment" class="hidden photo"/></label>
      <label class="cursor-pointer flex items-center gap-1.5 px-3 py-2 rounded-lg bg-paper border border-paper-line text-sm font-medium hover:border-brand/40"><i data-lucide="paperclip" class="w-4 h-4"></i>Add file<input type="file" class="hidden file"/></label>
      <button class="note flex items-center gap-1.5 px-3 py-2 rounded-lg bg-paper border border-paper-line text-sm font-medium hover:border-brand/40"><i data-lucide="sticky-note" class="w-4 h-4"></i>Add note</button>
    </div>`);
    ev.body.appendChild(tools);
    const upload = async (file, kind) => {
      if (!file) return;
      if (file.size > MAX_FILE) { toast('That file is over 25 MB', 'error'); return; }
      const label = tools.querySelector(kind === 'photo' ? '.photo' : '.file').parentElement;
      label.classList.add('opacity-60', 'pointer-events-none');
      try {
        const blob = kind === 'photo' ? await downscaleImage(file) : file;
        const ext = kind === 'photo' && blob !== file ? 'jpg' : ((file.name.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8) || 'bin');
        const fid = 'af_' + Math.random().toString(36).slice(2, 9);
        const path = `homestead/projects/${p.id}/${fid}.${ext}`;
        await puter.fs.write(path, blob, { createMissingParents: true });
        store.addArtifact(student.id, p.id, { id: fid, kind, path, name: file.name, size: blob.size, mime: blob.type || file.type });
        toast(kind === 'photo' ? 'Photo added' : 'File added', 'success');
        if (body.isConnected) renderProject(p.id);
      } catch (e) {
        console.warn('upload failed', e);
        toast('Could not upload that file', 'error');
        if (body.isConnected) renderProject(p.id);
      }
    };
    tools.querySelector('.photo').onchange = e => upload(e.target.files[0], 'photo');
    tools.querySelector('.file').onchange = e => upload(e.target.files[0], 'file');
    tools.querySelector('.note').onclick = () => {
      const text = prompt('Add a note (what happened, a quote, an observation):');
      if (text && text.trim()) { store.addArtifact(student.id, p.id, { kind: 'note', note: text.trim().slice(0, 1000) }); renderProject(p.id); }
    };
    const grid = el(`<div class="grid grid-cols-2 sm:grid-cols-3 gap-2.5"></div>`);
    (p.artifacts || []).forEach(a => grid.appendChild(artifactTile(p, a)));
    if (!(p.artifacts || []).length) ev.body.appendChild(el(`<p class="text-xs text-ink-faint mb-1">Snap photos as you go — the finished thing, the messy middle, a sketch. They become portfolio evidence.</p>`));
    else ev.body.appendChild(grid);
    main.appendChild(ev.node);

    // Rubric
    const rb = block('clipboard-check', 'Rubric', 'tap a level for each');
    (p.rubric || []).forEach((r, i) => {
      const cur = (p.scores || {})[i] || 0;
      const row = el(`<div class="py-2.5 border-b border-paper-line last:border-0">
        <p class="text-sm font-600">${esc(r.criterion)}</p>
        ${r.lookFor ? `<p class="text-xs text-ink-soft mt-0.5">${esc(r.lookFor)}</p>` : ''}
        ${(r.topics || []).length ? `<div class="flex flex-wrap gap-1 mt-1.5">${r.topics.map(t => `<span class="text-[10px] px-1.5 py-0.5 rounded bg-paper border border-paper-line text-ink-faint">${esc(t)}</span>`).join('')}</div>` : ''}
        <div class="lv grid grid-cols-4 gap-1.5 mt-2"></div>
      </div>`);
      LEVELS.forEach(L => {
        const on = cur === L.n;
        const b = el(`<button class="px-1.5 py-2 rounded-lg border text-[11px] font-medium leading-tight transition-colors ${on ? 'text-white border-transparent' : 'bg-paper text-ink-soft border-paper-line hover:border-ink-faint/40'}" ${on ? `style="background:${L.color}"` : ''}>${L.label}</button>`);
        b.onclick = () => { store.updateProject(student.id, p.id, { scores: { ...(p.scores || {}), [i]: L.n } }); renderProject(p.id); };
        row.querySelector('.lv').appendChild(b);
      });
      rb.body.appendChild(row);
    });
    if (!(p.rubric || []).length) rb.body.appendChild(el(`<p class="text-xs text-ink-faint">No rubric for this project.</p>`));
    main.appendChild(rb.node);

    // Reflection + showcase
    const rf = block('message-circle-heart', 'Reflection');
    if (p.showcase) rf.body.appendChild(el(`<p class="text-xs text-ink-soft mb-2"><span class="font-600 text-ink">Showcase:</span> ${esc(p.showcase)}</p>`));
    const ta = el(`<textarea rows="3" class="w-full px-3 py-2 rounded-lg border border-paper-line bg-paper text-sm resize-none focus:outline-none focus:ring-2 focus:ring-brand/30" placeholder="In ${esc(student.name)}'s own words: What did you make? What was hardest? What would you change next time?"></textarea>`);
    ta.value = p.reflection || '';
    ta.onblur = () => { if (ta.value !== (p.reflection || '')) { store.updateProject(student.id, p.id, { reflection: ta.value.slice(0, 2000) }); toast('Reflection saved', 'success'); } };
    rf.body.appendChild(ta);
    main.appendChild(rf.node);

    // Actions
    const actions = el(`<div class="flex flex-col sm:flex-row gap-2 mt-2"></div>`);
    if (!complete) {
      const fin = el(`<button class="flex-1 px-4 py-3 rounded-xl text-white font-medium flex items-center justify-center gap-2" style="background:${meta.color}"><i data-lucide="flag" class="w-4 h-4"></i>Mark project complete</button>`);
      fin.onclick = () => {
        const left = p.milestones.filter(x => !x.done).length;
        if (left && !confirm(`${left} milestone${left > 1 ? 's are' : ' is'} still unchecked. Mark the project complete anyway?`)) return;
        if (ta.value !== (p.reflection || '')) store.updateProject(student.id, p.id, { reflection: ta.value.slice(0, 2000) });
        store.completeProject(student.id, p.id);
        setTimeout(() => award(student.id, 'project'), 300);
        renderProject(p.id);
      };
      actions.appendChild(fin);
    } else {
      const defended = store.sectionDefended(student.id, section.id);
      const teach = el(`<button class="flex-1 px-4 py-3 rounded-xl text-white font-medium flex items-center justify-center gap-2" style="background:#7a5a9e"><i data-lucide="presentation" class="w-4 h-4"></i>${defended ? 'Teach it again' : 'Now prove it: Teach me'}</button>`);
      teach.onclick = () => { m.close(); setTimeout(() => openDefense(section, { projectId: p.id }), 220); };
      const again = el(`<button class="px-4 py-3 rounded-xl bg-paper border border-paper-line font-medium text-sm flex items-center justify-center gap-2 hover:border-brand/40"><i data-lucide="plus" class="w-4 h-4"></i>New project</button>`);
      again.onclick = () => renderPicker();
      actions.appendChild(teach);
      actions.appendChild(again);
      main.insertBefore(el(`<div class="rounded-xl border border-[#7a5a9e]/30 bg-[#7a5a9e]/5 p-3.5 mb-4 flex items-start gap-2.5">
        <i data-lucide="party-popper" class="w-4.5 h-4.5 text-[#7a5a9e] shrink-0 mt-0.5"></i>
        <p class="text-sm text-ink-soft">Project finished ${fmtDate(p.completedAt)}! ${defended ? 'This unit is already <strong>Defended</strong>.' : `Last step: have ${esc(student.name)} <strong>teach you</strong> the unit using the project.`}</p>
      </div>`), main.children[1]);
    }
    main.appendChild(actions);
    const del = el(`<button class="mt-4 text-xs text-ink-faint hover:text-[#b0413a] flex items-center gap-1"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i>Delete this project</button>`);
    del.onclick = () => {
      if (!confirm(`Delete "${p.title}" and its evidence? This can't be undone.`)) return;
      store.removeProject(student.id, p.id);
      toast('Project deleted');
      renderPicker();
    };
    main.appendChild(del);
    refreshIcons();
  }

  function artifactTile(p, a) {
    const tile = el(`<div class="relative rounded-xl border border-paper-line bg-paper overflow-hidden group">
      <button class="del absolute top-1.5 right-1.5 z-10 w-7 h-7 rounded-lg bg-paper-card/90 border border-paper-line flex items-center justify-center text-ink-faint hover:text-[#b0413a] opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity" aria-label="Remove"><i data-lucide="x" class="w-3.5 h-3.5"></i></button>
      <div class="c"></div>
    </div>`);
    const c = tile.querySelector('.c');
    if (a.kind === 'photo') {
      c.innerHTML = `<div class="aspect-square flex items-center justify-center text-ink-faint"><div class="w-4 h-4 border-2 border-brand border-t-transparent rounded-full animate-spin"></div></div>`;
      fileUrl(a.path).then(url => {
        c.innerHTML = '';
        const img = el(`<a target="_blank" rel="noopener"><img class="w-full aspect-square object-cover" alt=""/></a>`);
        img.href = url; img.querySelector('img').src = url; img.querySelector('img').alt = a.name || 'Project photo';
        c.appendChild(img);
      }).catch(() => { c.innerHTML = `<div class="aspect-square flex items-center justify-center text-xs text-ink-faint p-2 text-center">Couldn't load photo</div>`; });
    } else if (a.kind === 'file') {
      c.innerHTML = `<button class="open w-full aspect-square flex flex-col items-center justify-center gap-1.5 p-2 text-center hover:bg-paper-card"><i data-lucide="file" class="w-7 h-7 text-ink-faint"></i><span class="text-[11px] text-ink-soft break-all clamp-2"></span></button>`;
      c.querySelector('span').textContent = a.name || 'File';
      c.querySelector('.open').onclick = async () => { try { window.open(await fileUrl(a.path), '_blank'); } catch { toast("Couldn't open that file", 'error'); } };
    } else {
      c.innerHTML = `<div class="aspect-square p-3 overflow-y-auto"><i data-lucide="sticky-note" class="w-4 h-4 text-[#c08a2e] mb-1"></i><p class="text-xs text-ink-soft whitespace-pre-wrap leading-relaxed"></p></div>`;
      c.querySelector('p').textContent = a.note || '';
    }
    tile.querySelector('.del').onclick = () => {
      if (!confirm('Remove this evidence?')) return;
      store.removeArtifact(student.id, p.id, a.id);
      renderProject(p.id);
    };
    return tile;
  }

  function block(icon, title, extra = '') {
    const node = el(`<div class="rounded-2xl border border-paper-line bg-paper-card p-4 mb-4">
      <div class="flex items-center justify-between mb-2.5"><p class="font-600 text-sm flex items-center gap-2"><i data-lucide="${icon}" class="w-4 h-4 text-brand-dark"></i>${title}</p><span class="text-[11px] text-ink-faint">${esc(extra)}</span></div>
      <div class="b"></div>
    </div>`);
    return { node, body: node.querySelector('.b') };
  }
}

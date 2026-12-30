// App state + persistence. Auth and data via Puter (scoped to the signed-in parent).

const KEY = 'homestead:v1';

export const MASTERY = {
  none:       { label: 'Not started', rank: 0, color: '#c9c3b8' },
  learning:   { label: 'Learning',    rank: 1, color: '#d99b45' },
  practicing: { label: 'Practicing',  rank: 2, color: '#3d6b93' },
  mastered:   { label: 'Mastered',    rank: 3, color: '#3f7d5e' },
};

const listeners = new Set();

// Every per-student map, so a student can be fully removed and a backup can be
// serialized/restored from one place (keeps the two in lock-step).
const PER_STUDENT_KEYS = [
  'progress', 'records', 'tests', 'plan', 'challenges', 'adaptations',
  'suggestions', 'recall', 'practice', 'activity', 'game',
  'profiles', 'misconceptions', 'projects', 'defenses', 'tutor',
];
// All persisted top-level keys (per-student maps + account-wide state).
const PERSIST_KEYS = [
  'students', 'activeStudentId', ...PER_STUDENT_KEYS, 'notifications', 'curriculumSnapshot',
];

let state = {
  user: null,
  students: [],       // {id, name, birthYear, avatar, color}
  activeStudentId: null,
  progress: {},       // studentId -> { topicId -> { status, updatedAt } }
  records: {},        // studentId -> [ {id, topicId, type, title, note, rating, questions, createdAt} ]
  tests: {},          // studentId -> [ {id, subject, mode, score, total, pct, passed, createdAt} ]
  plan: {},           // studentId -> { moves:{topicId:dateKey}, done:{dateKey:true}, extras:{dateKey:[items]} }
  challenges: {},     // studentId -> [ {id, topicId, subject, domain, correct, total, seconds, createdAt} ]
  adaptations: {},    // studentId -> { 'Subject|Domain': { level:'advanced', since } }
  suggestions: {},    // studentId -> [ {id, kind, subject, domain, reason, status, createdAt} ]
  notifications: [],  // account-wide: [ {id, type, title, body, meta, read, createdAt} ]
  curriculumSnapshot: null, // {version, generatedAt, topicIds:[...], count}
  recall: {},         // studentId -> { cardId -> { topicId, box, due, reps, lapses, last } }
  practice: {},       // studentId -> { itemId -> { topicId, subject, q, type, options, answer, box, due, reps, lapses, last } }
  activity: {},       // studentId -> { 'yyyy-mm-dd': true }  (days with recall/lesson/mastery activity)
  game: {},           // studentId -> { xp, badges: {badgeId: ts} }
  profiles: {},       // studentId -> { modality, pace, readingLevel, interests, attention, notes }
  misconceptions: {}, // studentId -> { id -> { topicId, subject, category, label, why, count, status, plan, createdAt, lastSeen } }
  projects: {},       // studentId -> { id -> { sectionId, subject, domain, age, title, pitch, materials, milestones, rubric, scores, artifacts, reflection, status, createdAt, completedAt } }
  defenses: {},       // studentId -> { id -> { sectionId, subject, domain, age, projectId, mode, questions, scores, aiScore, transcript, audioPath, passed, createdAt } }
  tutor: {},          // studentId -> { topicId -> { messages:[{role,content}], understanding, breakthrough, updatedAt } }
};

export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function emit() { listeners.forEach(fn => fn(state)); }
export function get() { return state; }

// ---- Auth ----
export async function refreshAuth() {
  try {
    if (puter.auth.isSignedIn()) {
      state.user = await puter.auth.getUser();
    } else {
      state.user = null;
    }
  } catch { state.user = null; }
  return state.user;
}

export async function signIn() {
  await puter.auth.signIn();
  await refreshAuth();
  await loadAll();
  emit();
}

export async function signOut() {
  try { await puter.auth.signOut(); } catch {}
  state.user = null;
  state.students = [];
  state.activeStudentId = null;
  state.progress = {};
  state.records = {};
  state.tests = {};
  state.plan = {};
  state.challenges = {};
  state.adaptations = {};
  state.suggestions = {};
  state.notifications = [];
  state.curriculumSnapshot = null;
  state.recall = {};
  state.practice = {};
  state.activity = {};
  state.game = {};
  state.profiles = {};
  state.misconceptions = {};
  state.projects = {};
  state.defenses = {};
  state.tutor = {};
  emit();
}

// ---- Persistence ----
export async function loadAll() {
  if (!state.user) return;
  try {
    const raw = await puter.kv.get(KEY);
    if (raw) {
      const data = typeof raw === 'string' ? JSON.parse(raw) : raw;
      state.students = data.students || [];
      state.activeStudentId = data.activeStudentId || (state.students[0] && state.students[0].id) || null;
      state.progress = data.progress || {};
      state.records = data.records || {};
      state.tests = data.tests || {};
      state.plan = data.plan || {};
      state.challenges = data.challenges || {};
      state.adaptations = data.adaptations || {};
      state.suggestions = data.suggestions || {};
      state.notifications = data.notifications || [];
      state.curriculumSnapshot = data.curriculumSnapshot || null;
      state.recall = data.recall || {};
      state.practice = data.practice || {};
      state.activity = data.activity || {};
      state.game = data.game || {};
      state.profiles = data.profiles || {};
      state.misconceptions = data.misconceptions || {};
      state.projects = data.projects || {};
      state.defenses = data.defenses || {};
      state.tutor = data.tutor || {};
    }
  } catch (e) { console.warn('load failed', e); }
}

// The snapshot that gets written to KV (and exported as a backup).
function serialize() {
  const out = {};
  for (const k of PERSIST_KEYS) out[k] = state[k];
  return out;
}

let saveTimer = null;
function writeState() {
  clearTimeout(saveTimer);
  saveTimer = null;
  return puter.kv.set(KEY, JSON.stringify(serialize()))
    .catch(e => console.warn('save failed', e));
}
export function persist() {
  if (!state.user) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(writeState, 400);
}

// Write any pending debounced save immediately. Used before the tab is hidden or
// closed so a just-made change (a grade, a note, a passed test) isn't lost inside
// the 400ms debounce window.
export function flushPending() {
  if (saveTimer && state.user) writeState();
}
if (typeof window !== 'undefined') {
  const flush = () => { try { flushPending(); } catch {} };
  window.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
  window.addEventListener('pagehide', flush);
}

// ---- Students ----
const PALETTE = ['#3f7d5e', '#b0603a', '#3d6b93', '#7a5a9e', '#c08a2e', '#a3486b'];
export function addStudent(name, birthYear) {
  const id = 's_' + Math.random().toString(36).slice(2, 9);
  const color = PALETTE[state.students.length % PALETTE.length];
  const now = new Date();
  const startDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  state.students.push({ id, name, birthYear, color, createdAt: Date.now(), startDate });
  state.progress[id] = state.progress[id] || {};
  state.records[id] = state.records[id] || [];
  state.activeStudentId = id;
  persist(); emit();
  return id;
}
export function updateStudent(id, patch) {
  const s = state.students.find(s => s.id === id);
  if (s) Object.assign(s, patch);
  persist(); emit();
}
export function removeStudent(id) {
  state.students = state.students.filter(s => s.id !== id);
  // Best-effort cleanup of files that live outside the KV blob.
  for (const p of Object.values(state.projects[id] || {})) deleteProjectFiles(p);
  for (const d of Object.values(state.defenses[id] || {})) { if (d.audioPath) puter.fs.delete(d.audioPath).catch(() => {}); }
  // Remove the student from every per-student map so no orphaned data lingers
  // in the saved payload (progress, tests, plan, recall, game, activity, …).
  for (const k of PER_STUDENT_KEYS) { if (state[k]) delete state[k][id]; }
  if (state.activeStudentId === id) state.activeStudentId = state.students[0]?.id || null;
  persist(); emit();
}
export function setActiveStudent(id) { state.activeStudentId = id; persist(); emit(); }
export function activeStudent() { return state.students.find(s => s.id === state.activeStudentId) || null; }

export function studentAge(s) {
  if (!s || !s.birthYear) return null;
  return new Date().getFullYear() - s.birthYear;
}

// ---- Progress / mastery ----
export function progressFor(studentId) { return state.progress[studentId] || {}; }
export function statusOf(studentId, topicId) {
  return (state.progress[studentId] && state.progress[studentId][topicId]?.status) || 'none';
}
export function setStatus(studentId, topicId, status) {
  state.progress[studentId] = state.progress[studentId] || {};
  state.progress[studentId][topicId] = { status, updatedAt: Date.now() };
  markActivity(studentId);
  persist(); emit();
}

// ---- Records (notes / observations / questions) ----
export function recordsFor(studentId, topicId = null) {
  const list = state.records[studentId] || [];
  return topicId ? list.filter(r => r.topicId === topicId) : list;
}
export function recordingsFor(studentId, { sectionId = null, topicId = null } = {}) {
  const list = (state.records[studentId] || []).filter(r => r.type === 'recording');
  if (topicId) return list.filter(r => r.topicId === topicId);
  if (sectionId) return list.filter(r => r.sectionId === sectionId);
  return list;
}
export function addRecord(studentId, rec) {
  state.records[studentId] = state.records[studentId] || [];
  const full = { id: 'r_' + Math.random().toString(36).slice(2, 9), createdAt: Date.now(), ...rec };
  state.records[studentId].unshift(full);
  persist(); emit();
  return full;
}
export function updateRecord(studentId, recId, patch) {
  const list = state.records[studentId] || [];
  const r = list.find(x => x.id === recId);
  if (r) Object.assign(r, patch);
  persist(); emit();
}
export function removeRecord(studentId, recId) {
  const rec = (state.records[studentId] || []).find(r => r.id === recId);
  if (rec && rec.audioPath) {
    puter.fs.delete(rec.audioPath).catch(() => {});
  }
  state.records[studentId] = (state.records[studentId] || []).filter(r => r.id !== recId);
  persist(); emit();
}

// ---- Mastery tests ----
// A test result has: { scope: 'subject'|'section', subject, sectionId?, mode, score, total, pct, passed }
export function testsFor(studentId, subject = null) {
  const list = state.tests[studentId] || [];
  return subject ? list.filter(t => t.subject === subject) : list;
}
export function lastTest(studentId, subject) {
  return (state.tests[studentId] || []).filter(t => (t.scope || 'subject') === 'subject' && t.subject === subject)
    .sort((a, b) => b.createdAt - a.createdAt)[0] || null;
}
export function lastSectionTest(studentId, sectionId) {
  return (state.tests[studentId] || []).filter(t => t.scope === 'section' && t.sectionId === sectionId)
    .sort((a, b) => b.createdAt - a.createdAt)[0] || null;
}
export function sectionPassed(studentId, sectionId) {
  const t = lastSectionTest(studentId, sectionId);
  return !!(t && t.passed);
}
export function lastTopicTest(studentId, topicId) {
  return (state.tests[studentId] || []).filter(t => t.scope === 'topic' && t.topicId === topicId)
    .sort((a, b) => b.createdAt - a.createdAt)[0] || null;
}
export function topicTestPassed(studentId, topicId) {
  const t = lastTopicTest(studentId, topicId);
  return !!(t && t.passed);
}
export function addTestResult(studentId, result) {
  state.tests[studentId] = state.tests[studentId] || [];
  const full = { id: 't_' + Math.random().toString(36).slice(2, 9), createdAt: Date.now(), scope: 'subject', ...result };
  state.tests[studentId].unshift(full);
  markActivity(studentId);
  persist(); emit();
  return full;
}

// ---- Adaptive plan overrides (moves, completed days, extra practice items) ----
function planOf(studentId) {
  if (!state.plan[studentId]) state.plan[studentId] = { moves: {}, done: {}, extras: {} };
  const p = state.plan[studentId];
  p.moves = p.moves || {}; p.done = p.done || {}; p.extras = p.extras || {};
  return p;
}
export function planOverrides(studentId) { return planOf(studentId); }
// Move a scheduled topic to a specific date (or clear with null).
export function moveTopic(studentId, topicId, dateKey) {
  const p = planOf(studentId);
  if (dateKey) p.moves[topicId] = dateKey; else delete p.moves[topicId];
  persist(); emit();
}
export function toggleDayDone(studentId, dateKey) {
  const p = planOf(studentId);
  if (p.done[dateKey]) delete p.done[dateKey]; else p.done[dateKey] = Date.now();
  persist(); emit();
}
export function isDayDone(studentId, dateKey) { return !!planOf(studentId).done[dateKey]; }
// Extra practice items a parent adds to a day: {id, kind, topicId, topicName, subject, title}
export function addExtra(studentId, dateKey, item) {
  const p = planOf(studentId);
  p.extras[dateKey] = p.extras[dateKey] || [];
  p.extras[dateKey].push({ id: 'x_' + Math.random().toString(36).slice(2, 9), ...item });
  persist(); emit();
}
export function removeExtra(studentId, dateKey, itemId) {
  const p = planOf(studentId);
  p.extras[dateKey] = (p.extras[dateKey] || []).filter(x => x.id !== itemId);
  persist(); emit();
}
export function extrasOn(studentId, dateKey) { return planOf(studentId).extras[dateKey] || []; }

// ---- Challenge (timed "hard" quiz) results ----
export function addChallenge(studentId, result) {
  state.challenges[studentId] = state.challenges[studentId] || [];
  const full = { id: 'c_' + Math.random().toString(36).slice(2, 9), createdAt: Date.now(), ...result };
  state.challenges[studentId].unshift(full);
  markActivity(studentId);
  persist(); emit();
  return full;
}
export function challengesFor(studentId, topicId = null) {
  const list = state.challenges[studentId] || [];
  return topicId ? list.filter(c => c.topicId === topicId) : list;
}

// ---- Adaptations: difficulty level per (subject|domain) ----
export function adaptationKey(subject, domain) { return `${subject}|${domain}`; }
export function adaptationLevel(studentId, subject, domain) {
  const a = (state.adaptations[studentId] || {})[adaptationKey(subject, domain)];
  return a ? a.level : 'standard';
}
export function setAdaptation(studentId, subject, domain, level) {
  state.adaptations[studentId] = state.adaptations[studentId] || {};
  if (level === 'standard') delete state.adaptations[studentId][adaptationKey(subject, domain)];
  else state.adaptations[studentId][adaptationKey(subject, domain)] = { level, since: Date.now() };
  persist(); emit();
}
export function allAdaptations(studentId) { return state.adaptations[studentId] || {}; }

// ---- Adaptive suggestions the parent can approve or dismiss ----
export function addSuggestion(studentId, sug) {
  state.suggestions[studentId] = state.suggestions[studentId] || [];
  // Avoid duplicate pending suggestions for the same subject/domain/kind.
  const dup = state.suggestions[studentId].some(s =>
    s.status === 'pending' && s.kind === sug.kind && s.subject === sug.subject && s.domain === sug.domain);
  if (dup) return null;
  const full = { id: 'g_' + Math.random().toString(36).slice(2, 9), status: 'pending', createdAt: Date.now(), ...sug };
  state.suggestions[studentId].unshift(full);
  persist(); emit();
  return full;
}
export function pendingSuggestions(studentId) {
  return (state.suggestions[studentId] || []).filter(s => s.status === 'pending');
}
export function resolveSuggestion(studentId, id, status) {
  const s = (state.suggestions[studentId] || []).find(x => x.id === id);
  if (s) s.status = status;
  persist(); emit();
}

// ---- Active recall / spaced repetition ----
// Leitner-style boxes with increasing intervals (days). Box 0 = new/relearning.
const RECALL_INTERVALS = [0, 1, 2, 4, 8, 16, 32];
function recallOf(studentId) {
  if (!state.recall[studentId]) state.recall[studentId] = {};
  return state.recall[studentId];
}
function dayStart(ts) { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); }
const DAY = 86400000;

// Ensure a scheduling record exists for a card; new cards are due immediately.
export function ensureRecallCard(studentId, cardId, topicId) {
  const r = recallOf(studentId);
  if (!r[cardId]) { r[cardId] = { topicId, box: 0, due: dayStart(Date.now()), reps: 0, lapses: 0, last: null }; persist(); }
  return r[cardId];
}
export function recallState(studentId, cardId) { return recallOf(studentId)[cardId] || null; }

// Grade a card: 'again' (forgot) drops to box 0; 'good' advances; 'easy' skips ahead.
export function gradeRecall(studentId, cardId, topicId, grade) {
  const r = recallOf(studentId);
  const c = r[cardId] || { topicId, box: 0, reps: 0, lapses: 0 };
  c.topicId = topicId;
  if (grade === 'again') { c.box = 0; c.lapses = (c.lapses || 0) + 1; }
  else if (grade === 'good') { c.box = Math.min(RECALL_INTERVALS.length - 1, (c.box || 0) + 1); }
  else if (grade === 'easy') { c.box = Math.min(RECALL_INTERVALS.length - 1, (c.box || 0) + 2); }
  c.reps = (c.reps || 0) + 1;
  c.last = Date.now();
  const interval = RECALL_INTERVALS[c.box] || 1;
  c.due = dayStart(Date.now()) + interval * DAY;
  r[cardId] = c;
  markActivity(studentId);
  persist(); emit();
  return c;
}

// Cards due today (optionally filtered to a set of card ids / topic).
export function dueRecallCards(studentId, { cardIds = null, topicId = null } = {}) {
  const r = recallOf(studentId);
  const today = dayStart(Date.now());
  return Object.entries(r)
    .filter(([id, c]) => c.due <= today
      && (!cardIds || cardIds.includes(id))
      && (!topicId || c.topicId === topicId))
    .map(([id, c]) => ({ id, ...c }));
}
export function recallStatsForTopic(studentId, cardIds) {
  const r = recallOf(studentId);
  const today = dayStart(Date.now());
  let started = 0, due = 0, learned = 0;
  cardIds.forEach(id => {
    const c = r[id];
    if (!c) return;
    started++;
    if (c.due <= today) due++;
    if ((c.box || 0) >= 3) learned++;
  });
  return { total: cardIds.length, started, due, learned };
}
export function recallDueCount(studentId) {
  return dueRecallCards(studentId).length;
}

// ---- Spaced practice for missed mastery-test questions ----
// Extends the same expanding-interval ladder to problem-solving, not just facts.
// Unlike recall cards (stable per-topic content, cached and reusable), a test
// question is AI-generated per attempt and can't be regenerated identically —
// so the question content itself is stored on the queued item.
function practiceOf(studentId) {
  if (!state.practice[studentId]) state.practice[studentId] = {};
  return state.practice[studentId];
}

// Queue a missed question for spaced retry. Skips duplicates for the same
// topic + question text so retaking a test doesn't pile up repeats.
export function enqueuePracticeItem(studentId, item) {
  const p = practiceOf(studentId);
  const dup = Object.values(p).some(x => x.topicId === item.topicId && x.q === item.q);
  if (dup) return null;
  const id = 'p_' + Math.random().toString(36).slice(2, 9);
  p[id] = { ...item, box: 0, due: dayStart(Date.now()), reps: 0, lapses: 0, last: null, createdAt: Date.now() };
  persist(); emit();
  return p[id];
}

// Grade a retry: correct advances the interval; incorrect resets to box 0.
// A question graduates out of the queue once answered correctly at the top
// of the ladder — durable retention has been demonstrated, so it retires.
export function gradePracticeItem(studentId, itemId, correct) {
  const p = practiceOf(studentId);
  const item = p[itemId];
  if (!item) return null;
  item.reps = (item.reps || 0) + 1;
  item.last = Date.now();
  if (correct) {
    const nextBox = (item.box || 0) + 1;
    if (nextBox >= RECALL_INTERVALS.length) { delete p[itemId]; markActivity(studentId); persist(); emit(); return null; }
    item.box = nextBox;
  } else {
    item.box = 0;
    item.lapses = (item.lapses || 0) + 1;
  }
  item.due = dayStart(Date.now()) + (RECALL_INTERVALS[item.box] || 1) * DAY;
  markActivity(studentId);
  persist(); emit();
  return item;
}

export function duePracticeItems(studentId) {
  const p = practiceOf(studentId);
  const today = dayStart(Date.now());
  return Object.entries(p)
    .filter(([, c]) => c.due <= today)
    .map(([id, c]) => ({ id, ...c }));
}
export function practiceDueCount(studentId) {
  return duePracticeItems(studentId).length;
}

// ---- Activity streak ----
function activityOf(studentId) {
  if (!state.activity[studentId]) state.activity[studentId] = {};
  return state.activity[studentId];
}
function dateKeyLocal(ts) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
// Record that the student did something today (recall, a lesson test, mastery, etc.).
export function markActivity(studentId) {
  if (!studentId) return;
  const a = activityOf(studentId);
  const k = dateKeyLocal(Date.now());
  if (!a[k]) { a[k] = true; persist(); emit(); }
}
// Consecutive-day streak counting back from today (or yesterday, so a day isn't
// "lost" until it's fully missed).
export function activityStreak(studentId) {
  const a = state.activity[studentId] || {};
  let streak = 0;
  const cur = new Date(); cur.setHours(0, 0, 0, 0);
  // If today isn't done yet but yesterday was, start counting from yesterday.
  if (!a[dateKeyLocal(cur.getTime())]) cur.setDate(cur.getDate() - 1);
  while (a[dateKeyLocal(cur.getTime())]) {
    streak++;
    cur.setDate(cur.getDate() - 1);
  }
  return streak;
}
export function activeToday(studentId) {
  const a = state.activity[studentId] || {};
  return !!a[dateKeyLocal(Date.now())];
}

// ---- Gamification: XP, levels, badges ----
function gameOf(studentId) {
  if (!state.game[studentId]) state.game[studentId] = { xp: 0, badges: {} };
  const g = state.game[studentId];
  g.xp = g.xp || 0; g.badges = g.badges || {};
  return g;
}
// Level curve: level N needs a growing amount of XP (gentle early on).
export function levelForXp(xp) {
  let level = 1, need = 100, total = 0;
  while (xp >= total + need) { total += need; level++; need = Math.round(need * 1.35); }
  return { level, into: xp - total, need, floor: total };
}
export function gameState(studentId) {
  const g = gameOf(studentId);
  const lv = levelForXp(g.xp);
  return { xp: g.xp, badges: g.badges, ...lv, pct: Math.round((lv.into / lv.need) * 100) };
}
export function awardXp(studentId, amount) {
  if (!studentId || !amount) return null;
  const g = gameOf(studentId);
  const before = levelForXp(g.xp).level;
  g.xp += amount;
  const after = levelForXp(g.xp).level;
  persist(); emit();
  return { amount, leveledUp: after > before, level: after };
}
export function hasBadge(studentId, badgeId) { return !!gameOf(studentId).badges[badgeId]; }
export function grantBadge(studentId, badgeId) {
  const g = gameOf(studentId);
  if (g.badges[badgeId]) return false;
  g.badges[badgeId] = Date.now();
  persist(); emit();
  return true;
}
export function earnedBadges(studentId) { return gameOf(studentId).badges; }

// ---- Notifications (account-wide) ----
export function notifications() { return state.notifications; }
export function unreadCount() { return state.notifications.filter(n => !n.read).length; }
export function addNotification(n) {
  const full = { id: 'n_' + Math.random().toString(36).slice(2, 9), read: false, createdAt: Date.now(), ...n };
  state.notifications.unshift(full);
  // keep the list from growing without bound
  if (state.notifications.length > 100) state.notifications = state.notifications.slice(0, 100);
  persist(); emit();
  return full;
}
export function markNotificationRead(id) {
  const n = state.notifications.find(x => x.id === id);
  if (n) n.read = true;
  persist(); emit();
}
export function markAllNotificationsRead() {
  state.notifications.forEach(n => { n.read = true; });
  persist(); emit();
}
export function clearNotifications() { state.notifications = []; persist(); emit(); }

// ---- Learner profile (how a child learns best) ----
// A small, optional model of the child used to personalize AI-generated lessons,
// explanations, tests and remediation. Every field is optional.
const PROFILE_FIELDS = ['modality', 'pace', 'readingLevel', 'interests', 'attention', 'notes'];
export function getProfile(studentId) { return state.profiles[studentId] || {}; }
export function hasProfile(studentId) {
  const p = state.profiles[studentId];
  if (!p) return false;
  return PROFILE_FIELDS.some(f => { const v = p[f]; return Array.isArray(v) ? v.length > 0 : (v != null && v !== ''); });
}
export function setProfile(studentId, patch) {
  state.profiles[studentId] = { ...(state.profiles[studentId] || {}), ...patch };
  persist(); emit();
  return state.profiles[studentId];
}
// A compact signature so personalized lessons cache per-profile instead of colliding.
export function profileSignature(studentId) {
  const p = state.profiles[studentId];
  if (!p) return '0';
  const s = PROFILE_FIELDS.map(f => Array.isArray(p[f]) ? p[f].join(',') : (p[f] ?? '')).join('|');
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36);
}

// ---- Misconceptions (error-pattern diagnosis + remediation) ----
function misconceptionsOf(studentId) {
  if (!state.misconceptions[studentId]) state.misconceptions[studentId] = {};
  return state.misconceptions[studentId];
}
function catKey(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
// Record a detected error pattern. Repeats of the same category on the same
// subject + topic merge into one rising-count pattern, so a recurring mistake
// reads as a trend. Subject is part of the key because section/subject tests log
// with no topicId — without it, the same category across two subjects would
// wrongly collapse into one.
export function addMisconception(studentId, m) {
  const map = misconceptionsOf(studentId);
  const category = catKey(m.category || m.label);
  if (!category) return null;
  const existing = Object.values(map).find(x => x.status !== 'resolved'
    && (x.topicId || null) === (m.topicId || null)
    && (x.subject || null) === (m.subject || null)
    && x.category === category);
  if (existing) {
    existing.count = (existing.count || 1) + 1;
    existing.lastSeen = Date.now();
    if (m.why && !existing.why) existing.why = m.why;
    persist(); emit();
    return existing;
  }
  const id = 'mc_' + Math.random().toString(36).slice(2, 9);
  map[id] = {
    id, topicId: m.topicId || null, subject: m.subject || null, domain: m.domain || null,
    category, label: m.label || m.category || 'Misconception', why: m.why || '', evidence: m.evidence || '',
    count: 1, status: 'open', plan: null, createdAt: Date.now(), lastSeen: Date.now(),
  };
  // Keep storage bounded: if the log gets large, drop the oldest resolved items
  // (history), never open ones the parent may still act on.
  const ids = Object.keys(map);
  if (ids.length > 80) {
    const resolved = ids.map(k => map[k]).filter(x => x.status === 'resolved')
      .sort((a, b) => (a.resolvedAt || a.lastSeen || 0) - (b.resolvedAt || b.lastSeen || 0));
    for (let i = 0; i < resolved.length && Object.keys(map).length > 80; i++) delete map[resolved[i].id];
  }
  persist(); emit();
  return map[id];
}
export function misconceptionsFor(studentId, { status = null, topicId = null } = {}) {
  const map = state.misconceptions[studentId] || {};
  return Object.values(map)
    .filter(m => (!status || m.status === status) && (!topicId || (m.topicId || null) === topicId))
    .sort((a, b) => (b.lastSeen || 0) - (a.lastSeen || 0));
}
export function openMisconceptions(studentId) { return misconceptionsFor(studentId, { status: 'open' }); }
export function openMisconceptionCount(studentId) { return openMisconceptions(studentId).length; }
export function resolveMisconception(studentId, id) {
  const m = (state.misconceptions[studentId] || {})[id];
  if (m) { m.status = 'resolved'; m.resolvedAt = Date.now(); persist(); emit(); }
}
export function setMisconceptionPlan(studentId, id, plan) {
  const m = (state.misconceptions[studentId] || {})[id];
  if (m) { m.plan = plan; persist(); emit(); }
}

// ---- Learn → Show → Prove ----------------------------------------------------
// Learn: a Socratic tutor session per topic. Show: a project per unit (section).
// Prove: a "defense of learning" — the child teaches the unit back. A unit is
// "Defended" once a defense passes. These sit ABOVE topic/section mastery as an
// optional fluency tier; they never block progression.

function uid(prefix) { return prefix + Math.random().toString(36).slice(2, 9); }

// -- Socratic tutor sessions (bounded so the single KV blob stays small) --
const TUTOR_MAX_MESSAGES = 30;
const TUTOR_MAX_SESSIONS = 15;
function tutorOf(studentId) {
  if (!state.tutor[studentId]) state.tutor[studentId] = {};
  return state.tutor[studentId];
}
export function tutorSession(studentId, topicId) { return (state.tutor[studentId] || {})[topicId] || null; }
export function saveTutorSession(studentId, topicId, patch) {
  const t = tutorOf(studentId);
  const cur = t[topicId] || { messages: [], understanding: 0, breakthrough: false };
  const next = { ...cur, ...patch, updatedAt: Date.now() };
  if (Array.isArray(next.messages) && next.messages.length > TUTOR_MAX_MESSAGES) {
    next.messages = next.messages.slice(-TUTOR_MAX_MESSAGES);
  }
  t[topicId] = next;
  const ids = Object.keys(t);
  if (ids.length > TUTOR_MAX_SESSIONS) {
    ids.sort((a, b) => (t[a].updatedAt || 0) - (t[b].updatedAt || 0));
    for (let i = 0; i < ids.length - TUTOR_MAX_SESSIONS; i++) if (ids[i] !== topicId) delete t[ids[i]];
  }
  markActivity(studentId);
  persist(); emit();
  return next;
}
export function clearTutorSession(studentId, topicId) {
  const t = state.tutor[studentId];
  if (t && t[topicId]) { delete t[topicId]; persist(); emit(); }
}

// -- Projects (one active project per unit; completed ones are kept as portfolio) --
function projectsOf(studentId) {
  if (!state.projects[studentId]) state.projects[studentId] = {};
  return state.projects[studentId];
}
function deleteProjectFiles(p) {
  for (const a of (p && p.artifacts) || []) { if (a.path) puter.fs.delete(a.path).catch(() => {}); }
}
export function projectsFor(studentId, { sectionId = null, status = null } = {}) {
  return Object.values(state.projects[studentId] || {})
    .filter(p => (!sectionId || p.sectionId === sectionId) && (!status || p.status === status))
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}
export function getProject(studentId, id) { return (state.projects[studentId] || {})[id] || null; }
// The project to show for a unit: the in-progress one, else the latest completed one.
export function sectionProject(studentId, sectionId) {
  const list = projectsFor(studentId, { sectionId });
  return list.find(p => p.status === 'active') || list[0] || null;
}
export function addProject(studentId, proj) {
  const id = uid('pj_');
  const full = {
    id, status: 'active', artifacts: [], scores: {}, reflection: '', createdAt: Date.now(), completedAt: null,
    ...proj,
    milestones: (proj.milestones || []).map(m => (typeof m === 'string' ? { text: m, done: false } : { text: m.text, done: !!m.done })),
  };
  projectsOf(studentId)[id] = full;
  markActivity(studentId);
  persist(); emit();
  return full;
}
export function updateProject(studentId, id, patch) {
  const p = getProject(studentId, id);
  if (!p) return null;
  Object.assign(p, patch);
  persist(); emit();
  return p;
}
export function toggleMilestone(studentId, id, idx) {
  const p = getProject(studentId, id);
  if (!p || !p.milestones[idx]) return;
  p.milestones[idx].done = !p.milestones[idx].done;
  markActivity(studentId);
  persist(); emit();
}
export function addArtifact(studentId, id, artifact) {
  const p = getProject(studentId, id);
  if (!p) return null;
  const full = { id: uid('af_'), createdAt: Date.now(), ...artifact };
  p.artifacts = [full, ...(p.artifacts || [])];
  markActivity(studentId);
  persist(); emit();
  return full;
}
export function removeArtifact(studentId, id, artifactId) {
  const p = getProject(studentId, id);
  if (!p) return;
  const a = (p.artifacts || []).find(x => x.id === artifactId);
  if (a && a.path) puter.fs.delete(a.path).catch(() => {});
  p.artifacts = (p.artifacts || []).filter(x => x.id !== artifactId);
  persist(); emit();
}
export function completeProject(studentId, id) {
  const p = getProject(studentId, id);
  if (!p) return null;
  p.status = 'complete';
  p.completedAt = Date.now();
  markActivity(studentId);
  persist(); emit();
  return p;
}
export function removeProject(studentId, id) {
  const map = state.projects[studentId];
  if (!map || !map[id]) return;
  deleteProjectFiles(map[id]);
  delete map[id];
  persist(); emit();
}

// -- Defenses of learning ("Teach me") --
export const DEFENSE_PASS = 3; // every rubric score must reach "Got it" (3 of 4)
function defensesOf(studentId) {
  if (!state.defenses[studentId]) state.defenses[studentId] = {};
  return state.defenses[studentId];
}
export function defensesFor(studentId, { sectionId = null } = {}) {
  return Object.values(state.defenses[studentId] || {})
    .filter(d => !sectionId || d.sectionId === sectionId)
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}
export function lastDefense(studentId, sectionId) { return defensesFor(studentId, { sectionId })[0] || null; }
export function sectionDefended(studentId, sectionId) {
  return defensesFor(studentId, { sectionId }).some(d => d.passed);
}
export function addDefense(studentId, def) {
  const id = def.id || uid('df_');
  const full = { createdAt: Date.now(), ...def, id };
  defensesOf(studentId)[id] = full;
  markActivity(studentId);
  persist(); emit();
  return full;
}
export function removeDefense(studentId, id) {
  const map = state.defenses[studentId];
  if (!map || !map[id]) return;
  if (map[id].audioPath) puter.fs.delete(map[id].audioPath).catch(() => {});
  delete map[id];
  persist(); emit();
}

// ---- Backup: export / import the whole account ----
// A backup is the same serialized shape we persist to KV, wrapped with a little
// metadata so an import can sanity-check what it's restoring.
export const BACKUP_FORMAT = 'homestead-backup/v1';
export function exportData() {
  return {
    format: BACKUP_FORMAT,
    exportedAt: Date.now(),
    app: 'Homestead',
    data: serialize(),
  };
}
// Restore a previously exported backup. Returns { ok, error?, students } without
// mutating anything unless the payload is valid. The caller is expected to reload
// afterward so every cached view (plan cache, etc.) is rebuilt cleanly.
export async function importData(payload) {
  if (!state.user) return { ok: false, error: 'Sign in before importing.' };
  const data = payload && (payload.data && payload.format ? payload.data : payload);
  if (!data || typeof data !== 'object' || !Array.isArray(data.students)) {
    return { ok: false, error: 'This file is not a valid Homestead backup.' };
  }
  for (const k of PERSIST_KEYS) {
    if (k === 'students' || k === 'notifications') state[k] = data[k] || [];
    else if (k === 'activeStudentId' || k === 'curriculumSnapshot') state[k] = data[k] ?? null;
    else state[k] = data[k] || {};
  }
  if (!state.activeStudentId || !state.students.some(s => s.id === state.activeStudentId)) {
    state.activeStudentId = state.students[0]?.id || null;
  }
  await writeState();
  emit();
  return { ok: true, students: state.students.length };
}

// ---- Curriculum snapshot (for detecting repo updates) ----
export function getCurriculumSnapshot() { return state.curriculumSnapshot; }
export function setCurriculumSnapshot(snap) { state.curriculumSnapshot = snap; persist(); }

// ---- Lesson cache (shared per parent account, not student-specific) ----
// Lessons are reusable teaching material keyed by topic/activity, cached in KV.
const lessonCache = new Map();
function lessonKey(id) { return 'homestead:lesson:' + id; }

export async function getCachedLesson(id) {
  if (lessonCache.has(id)) return lessonCache.get(id);
  try {
    const raw = await puter.kv.get(lessonKey(id));
    if (raw) {
      const data = typeof raw === 'string' ? JSON.parse(raw) : raw;
      lessonCache.set(id, data);
      return data;
    }
  } catch {}
  return null;
}

export async function saveCachedLesson(id, data) {
  lessonCache.set(id, data);
  try { await puter.kv.set(lessonKey(id), JSON.stringify(data)); } catch {}
}

export { emit };

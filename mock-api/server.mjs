// A stand-in for the Laravel API so the front end can be previewed on its own.
// It follows the same rules and response shapes as GameEngine (config/game.php),
// keeps everything in memory, and is NOT used in production.
//
//   npm run mock                       (listens on :8787)
//   VITE_API_TARGET=http://localhost:8787 npm run dev
import http from 'node:http';
import { readFileSync } from 'node:fs';

const PORT = process.env.PORT || 8787;
const CFG = { initial: 60000, maxBank: 90000, bonus: { 1: 2000, 2: 3500, 3: 5000 }, penalty: 3000, points: { 1: 10, 2: 20, 3: 30 }, comboStep: 3, maxMult: 5, sudden: 10000, grace: 500, mediumFrom: 5, hardFrom: 12, divisor: 10, maxQuestions: 150 };
const DIFF = { easy: 1, medium: 2, hard: 3 };

const categories = [
  { id: 1, slug: 'crypto', name: 'Crypto', description: 'Blockchain, coins and how it all works.', icon: 'bitcoin' },
  { id: 2, slug: 'football', name: 'Football', description: 'Clubs, players, tournaments and records.', icon: 'football' },
  { id: 3, slug: 'general-knowledge', name: 'General Knowledge', description: 'Geography, science, history and everyday facts.', icon: 'globe' },
];

// Real starter questions, plus generated filler so a round can run long enough to see the difficulty ramp.
const questions = [];
let qid = 0;
const addQ = (category, difficulty, body, correct, incorrect) => {
  qid += 1;
  const opts = [correct, ...incorrect].map((b, i) => ({ id: qid * 10 + i, body: b, is_correct: i === 0 }));
  questions.push({ id: qid, category, difficulty, body, options: opts, explanation: null });
};
for (const r of JSON.parse(readFileSync(new URL('./questions.json', import.meta.url)))) addQ(r.category, DIFF[r.difficulty], r.question, r.correct, r.incorrect);
for (const c of categories) {
  for (let i = 1; i <= 36; i++) {
    const d = i <= 14 ? 1 : i <= 26 ? 2 : 3;
    addQ(c.slug, d, `Practice question ${i} for ${c.name} (preview data)?`, 'The right answer', ['A wrong answer', 'Another wrong answer', 'A third wrong answer']);
  }
}
questions.find((q) => q.body.startsWith('What is the capital city of Nigeria')).explanation = 'Abuja became the capital in 1991, replacing Lagos.';

const users = new Map(); // email -> user
const tokens = new Map(); // token -> user
const sessions = new Map();
let nextUser = 1;
let nextSession = 1;

const now = () => Date.now();
const json = (res, status, body) => {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
};
const publicUser = (u) => ({ id: u.id, name: u.name, username: u.username, email: u.email, xp: u.xp, level: u.level, points: u.points });
const levelFor = (xp) => 1 + Math.floor(Math.sqrt(xp / 100));
const multiplierFor = (streak) => Math.min(CFG.maxMult, 1 + Math.floor(streak / CFG.comboStep));
const remaining = (s) => s.bank - (now() - s.issuedAt);
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

function state(s) {
  let question = null;
  if (s.status === 'active' && s.qid) {
    const q = questions.find((x) => x.id === s.qid);
    question = { id: q.id, body: q.body, difficulty: q.difficulty, options: s.order.map((id) => ({ id, body: q.options.find((o) => o.id === id).body })) };
  }
  return {
    id: s.id, status: s.status, end_reason: s.endReason, category: s.category, score: s.score, streak: s.streak, best_streak: s.best,
    multiplier: multiplierFor(s.streak), correct_count: s.correct, wrong_count: s.wrong,
    time_remaining_ms: s.status === 'active' ? Math.max(0, remaining(s)) : 0, question, xp_awarded: s.xpAwarded, points_awarded: s.pointsAwarded,
  };
}

function issue(s) {
  const target = s.correct >= CFG.hardFrom ? 3 : s.correct >= CFG.mediumFrom ? 2 : 1;
  const order = { 3: [3, 2, 1], 2: [2, 1, 3], 1: [1, 2, 3] }[target];
  for (const d of order) {
    const pool = questions.filter((q) => q.category === s.category && q.difficulty === d && !s.asked.has(q.id));
    if (pool.length) {
      const q = pool[Math.floor(Math.random() * pool.length)];
      s.qid = q.id; s.order = shuffle(q.options.map((o) => o.id)); s.issuedAt = now();
      return true;
    }
  }
  return false;
}

function finish(s, reason) {
  if (s.status === 'finished') return;
  s.status = 'finished'; s.endReason = reason; s.qid = null;
  s.xpAwarded = s.score; s.pointsAwarded = Math.floor(s.score / CFG.divisor);
  const u = s.user;
  u.xp += s.xpAwarded; u.points += s.pointsAwarded; u.level = levelFor(u.xp);
}

function readBody(req) {
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (c) => (raw += c));
    req.on('end', () => { try { resolve(raw ? JSON.parse(raw) : {}); } catch { resolve({}); } });
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const path = url.pathname.replace(/^\/api/, '');
  const body = req.method === 'POST' ? await readBody(req) : {};
  const user = tokens.get((req.headers.authorization || '').replace('Bearer ', ''));
  const needAuth = () => { if (!user) { json(res, 401, { message: 'Unauthenticated.' }); return false; } return true; };
  const invalid = (errors) => json(res, 422, { message: 'The given data was invalid.', errors });
  const mk = (u) => { const t = 'mock_' + Math.random().toString(36).slice(2); tokens.set(t, u); return t; };

  if (req.method === 'POST' && path === '/auth/register') {
    const errors = {};
    const username = String(body.username || '').toLowerCase();
    if (!body.name) errors.name = ['The name field is required.'];
    if (!/^[a-z0-9_-]{3,20}$/.test(username)) errors.username = ['The username must be 3 to 20 letters, numbers, dashes or underscores.'];
    else if ([...users.values()].some((u) => u.username === username)) errors.username = ['The username has already been taken.'];
    if (!/^\S+@\S+\.\S+$/.test(body.email || '')) errors.email = ['The email field must be a valid email address.'];
    else if (users.has(body.email)) errors.email = ['The email has already been taken.'];
    if (String(body.password || '').length < 8) errors.password = ['The password field must be at least 8 characters.'];
    else if (body.password !== body.password_confirmation) errors.password = ['The password field confirmation does not match.'];
    if (Object.keys(errors).length) return invalid(errors);
    const u = { id: nextUser++, name: body.name, username, email: body.email, password: body.password, xp: 0, level: 1, points: 0 };
    users.set(u.email, u);
    return json(res, 201, { user: publicUser(u), token: mk(u) });
  }
  if (req.method === 'POST' && path === '/auth/login') {
    const u = users.get(body.email);
    if (!u || u.password !== body.password) return invalid({ email: ['These credentials do not match our records.'] });
    return json(res, 200, { user: publicUser(u), token: mk(u) });
  }
  if (req.method === 'POST' && path === '/auth/logout') {
    if (!needAuth()) return;
    return json(res, 200, { message: 'Logged out.' });
  }
  if (req.method === 'GET' && path === '/me') {
    if (!needAuth()) return;
    return json(res, 200, { data: publicUser(user) });
  }
  if (req.method === 'GET' && path === '/categories') {
    if (process.env.EMPTY_CATEGORIES) return json(res, 200, { data: [] }); // simulates an unseeded database
    return json(res, 200, { data: categories.map((c) => ({ ...c, questions_count: questions.filter((q) => q.category === c.slug).length })) });
  }

  if (path.startsWith('/sessions')) {
    if (!needAuth()) return;
    const mine = [...sessions.values()].find((s) => s.user === user && s.status === 'active');

    if (req.method === 'POST' && path === '/sessions/start') {
      const cat = categories.find((c) => c.slug === body.category);
      if (!cat) return json(res, 422, { error: 'unknown_category', message: 'That category does not exist.' });
      if (mine) {
        if (remaining(mine) > 0) return json(res, 409, { error: 'round_in_progress', message: 'You already have a round in progress.', session: state(mine) });
        finish(mine, 'time_up');
      }
      const s = { id: nextSession++, user, category: cat.slug, status: 'active', endReason: null, bank: CFG.initial, issuedAt: now(), qid: null, order: [], score: 0, streak: 0, best: 0, correct: 0, wrong: 0, xpAwarded: 0, pointsAwarded: 0, asked: new Set() };
      if (!issue(s)) return json(res, 422, { error: 'no_questions', message: 'This category has no questions yet.' });
      sessions.set(s.id, s);
      return json(res, 201, { data: state(s) });
    }
    if (req.method === 'GET' && path === '/sessions/active') {
      if (mine && remaining(mine) <= 0) finish(mine, 'time_up');
      return json(res, 200, { data: mine ? state(mine) : null });
    }

    const m = path.match(/^\/sessions\/(\d+)\/(answer|finish)$/);
    if (req.method === 'POST' && m) {
      const s = sessions.get(Number(m[1]));
      if (!s || s.user !== user) return json(res, 404, { message: 'Not found.' });

      if (m[2] === 'finish') { finish(s, 'quit'); return json(res, 200, { data: state(s) }); }

      if (s.status !== 'active') return json(res, 409, { error: 'round_over', message: 'This round has already ended.' });
      if (s.qid !== Number(body.question_id)) return json(res, 409, { error: 'stale_question', message: 'That is not the current question.' });
      if (!s.order.includes(Number(body.option_id))) return json(res, 422, { error: 'invalid_option', message: 'That option does not belong to this question.' });

      const elapsed = Math.max(0, now() - s.issuedAt);
      let rem = s.bank - elapsed;
      if (rem < -CFG.grace) { finish(s, 'time_up'); return json(res, 200, { data: { result: null, session: state(s) } }); }
      rem = Math.max(0, rem);

      const q = questions.find((x) => x.id === s.qid);
      const correct = q.options.find((o) => o.id === Number(body.option_id)).is_correct;
      const mult = multiplierFor(s.streak);
      let points = 0, delta, sd = false;
      if (correct) {
        sd = rem <= CFG.sudden;
        points = CFG.points[q.difficulty] * mult * (sd ? 2 : 1);
        delta = CFG.bonus[q.difficulty];
        s.streak++; s.best = Math.max(s.best, s.streak); s.correct++; s.score += points;
      } else { delta = -CFG.penalty; s.streak = 0; s.wrong++; }
      s.asked.add(q.id);
      const newBank = Math.min(CFG.maxBank, rem + delta);
      s.bank = Math.max(0, newBank);

      if (newBank <= 0) finish(s, 'time_up');
      else if (s.correct + s.wrong >= CFG.maxQuestions) finish(s, 'round_cap');
      else if (!issue(s)) finish(s, 'pool_exhausted');

      return json(res, 200, { data: { result: { correct, correct_option_id: q.options.find((o) => o.is_correct).id, explanation: q.explanation, points_awarded: points, multiplier: correct ? mult : 1, sudden_death: sd, time_delta_ms: delta }, session: state(s) } });
    }
  }
  json(res, 404, { message: 'Not found.' });
});

server.listen(PORT, () => console.log(`Mock API on http://localhost:${PORT}`));

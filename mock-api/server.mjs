// A stand-in for the Laravel API so the front end can be previewed on its own.
// It follows the same rules and response shapes as GameEngine (config/game.php),
// keeps everything in memory, and is NOT used in production.
//
//   npm run mock                       (listens on :8787)
//   VITE_API_TARGET=http://localhost:8787 npm run dev
import http from 'node:http';
import nacl from 'tweetnacl';
import { readFileSync } from 'node:fs';
import { createHash, randomBytes } from 'node:crypto';
const MOCK_SECRET = randomBytes(16).toString('hex');

const PORT = process.env.PORT || 8787;
// The admin's wallet switch. MOCK_WALLET_LIVE=0 starts in practice mode.
let walletLive = process.env.MOCK_WALLET_LIVE !== '0';
const CFG = { initial: 60000, maxBank: 90000, bonus: { 1: 2000, 2: 3500, 3: 5000 }, penalty: 3000, points: { 1: 10, 2: 20, 3: 30 }, comboStep: 3, maxMult: 5, sudden: 10000, grace: 500, mediumFrom: 5, hardFrom: 12, divisor: 10, maxQuestions: 150 };
const DIFF = { easy: 1, medium: 2, hard: 3 };

const categories = [
  { id: 1, slug: 'crypto', name: 'Crypto', description: 'Blockchain, coins and how it all works.', icon: 'bitcoin' },
  { id: 2, slug: 'football', name: 'Football', description: 'Clubs, players, tournaments and records.', icon: 'football' },
  { id: 3, slug: 'general-knowledge', name: 'General Knowledge', description: 'Geography, science, history and everyday facts.', icon: 'globe' },
  { id: 4, slug: 'history', name: 'History', description: 'Empires, leaders, wars and turning points.', icon: 'landmark' },
];

// Real starter questions, plus generated filler so a round can run long enough to see the difficulty ramp.
const questions = [];
let qid = 0;
const addQ = (category, difficulty, body, correct, incorrect, status = 'published') => {
  qid += 1;
  const opts = [correct, ...incorrect].map((b, i) => ({ id: qid * 10 + i, body: b, is_correct: i === 0 }));
  questions.push({ id: qid, category, difficulty, body, options: opts, explanation: null, status });
};
for (const r of JSON.parse(readFileSync(new URL('./questions.json', import.meta.url)))) addQ(r.category, DIFF[r.difficulty], r.question, r.correct, r.incorrect);
for (const c of categories) {
  for (let i = 1; i <= 36; i++) {
    const d = i <= 14 ? 1 : i <= 26 ? 2 : 3;
    addQ(c.slug, d, `Practice question ${i} for ${c.name} (preview data)?`, 'The right answer', ['A wrong answer', 'Another wrong answer', 'A third wrong answer']);
  }
}
// Draft questions, so the review screen has something to work on.
for (const c of categories) {
  for (let i = 1; i <= 27; i++) {
    addQ(c.slug, (i % 3) + 1, `Draft question ${i} for ${c.name}: which answer is correct?`, 'The correct answer', ['A wrong answer', 'Another wrong answer', 'A third wrong answer'], 'draft');
    questions[questions.length - 1].explanation = 'This is preview data for the review screen.';
  }
}
questions.find((q) => q.body.startsWith('What is the capital city of Nigeria')).explanation = 'Abuja became the capital in 1991, replacing Lagos.';

const WEB = process.env.MOCK_WEB || 'http://localhost:5173';
const users = new Map(); // key -> user
const nonces = new Map();
let nextLedger = 1;
const feeLog = [];
let refPercent = Number(process.env.REFERRAL_PERCENT ?? 20);
const REF_MAX = 50;
const refLog = [];
const REF_ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const refCodeFor = (u) => (u.refCode ??= Array.from({ length: 8 }, () => REF_ALPHA[Math.floor(Math.random() * REF_ALPHA.length)]).join(''));
const refAttach = (u, code) => {
  const c = String(code || '').toUpperCase().slice(0, 16);
  if (!c || u.referredBy || refPercent <= 0) return;
  const r = [...users.values()].find((x) => x.refCode === c);
  if (!r || r === u || r.guest) return;
  u.referredBy = r; u.referredAt = new Date().toISOString();
};
// The referrer gets a share of the fee this player's stake paid. The friend pays nothing extra.
function refCommission(u, feeShare, type, id) {
  const r = u.referredBy;
  if (!r || refPercent <= 0 || u.isBot) return;
  const amount = Math.floor((feeShare * refPercent) / 100);
  if (amount <= 0 || refLog.some((x) => x.friend === u && x.type === type && x.id === id)) return;
  refLog.push({ referrer: r, friend: u, type, id, amount, at: new Date().toISOString() });
  money.credit(r, amount, 'referral', 'Referral commission');
}
const houseFeesTotal = () => feeLog.reduce((a, f) => a + f.amount, 0);
function recordFee(amount, source, id, label, at = Date.now()) { if (amount > 0) feeLog.push({ id: feeLog.length + 1, amount, source, game_id: id, label, created_at: new Date(at).toISOString() }); }
// Sample history for trying the Earnings page: MOCK_SEED_FEES=1
if (process.env.MOCK_SEED_FEES) {
  const day = 86400000; const now0 = Date.now();
  [[20, 'duel', 11, '1v1 duel, stake 100', 0], [50, 'room', 4, 'Room, Football, stake 500', 0], [100, 'duel', 12, '1v1 duel, stake 500', 2], [95, 'tournament', 3, 'Daily tournament, stake 500', 3], [20, 'duel', 13, '1v1 duel, stake 100', 9], [250, 'room', 5, 'Room, Crypto, stake 1,000', 14], [500, 'tournament', 2, 'Weekly tournament, stake 5,000', 21]].forEach(([a, s2, id, l, d]) => recordFee(a, s2, id, l, now0 - d * day - 3600000));
}
const stakeRows = { duel: [100, 500, 1000, 5000].map((amount) => ({ amount, enabled: true })), room: [100, 500, 1000, 5000].map((amount) => ({ amount, enabled: true })) };
const activeStakes = (kind) => { const a = stakeRows[kind].filter((x) => x.enabled).map((x) => x.amount); return kind === 'duel' ? [0, ...a] : a; };
const roomLimits = { min: 5, max: 10 };
let mode = process.env.COMPETITION_MODE || 'both';
const money = {
  debit(u, n, type, note) { if (n <= 0) return true; if ((u.balance ?? 0) < n) return false; u.balance -= n; (u.ledger ??= []).unshift({ id: nextLedger++, type, amount: -n, balance_after: u.balance, note, at: new Date().toISOString() }); return true; },
  credit(u, n, type, note) { if (n <= 0 || u.isBot) return; u.balance = (u.balance ?? 0) + n; (u.ledger ??= []).unshift({ id: nextLedger++, type, amount: n, balance_after: u.balance, note, at: new Date().toISOString() }); },
};
const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function b58decode(str) {
  let n = 0n; for (const ch of str) { const v = B58.indexOf(ch); if (v < 0) throw new Error('bad'); n = n * 58n + BigInt(v); }
  const out = []; while (n > 0n) { out.unshift(Number(n & 255n)); n >>= 8n; }
  for (const ch of str) { if (ch === '1') out.unshift(0); else break; }
  return new Uint8Array(out);
}
const tokens = new Map(); // token -> user
const sessions = new Map();
let nextUser = 1;
let nextSession = 1;

const now = () => Date.now();
// MOCK_LATENCY_MS=600 makes every request take that long there and back (half each way), like a far-away server.
const LATENCY = Number(process.env.MOCK_LATENCY_MS || 0);
// Send the next question ahead, like the real API's PREFETCH_NEXT. MOCK_PREFETCH=off to compare.
const PREFETCH = process.env.MOCK_PREFETCH !== 'off';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const json = (res, status, body) => {
  const send = () => {
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(body));
  };
  if (LATENCY) setTimeout(send, LATENCY / 2);
  else send();
};
const isAdmin = (u) => u.username === 'admin' || (!!process.env.MOCK_ADMIN_WALLET && u.wallet === process.env.MOCK_ADMIN_WALLET); // in this mock, a player named "admin" is an admin
const publicUser = (u) => ({ id: u.id, name: u.name, username: u.username, email: u.email ?? null, wallet_address: u.wallet ?? null, is_guest: u.guest === true, xp: u.xp, level: u.level, points: u.points, balance: u.balance ?? 0, is_admin: isAdmin(u), duel_rating: u.duelRating, duels_won: u.won, duels_lost: u.lost, duels_drawn: u.drawn });
const levelFor = (xp) => 1 + Math.floor(Math.sqrt(xp / 100));
const multiplierFor = (streak) => Math.min(CFG.maxMult, 1 + Math.floor(streak / CFG.comboStep));
const remaining = (s) => Math.min(s.bank - (now() - s.issuedAt), s.deadline ? s.deadline - now() : Infinity);
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

function present(s, qid, order) {
  const q = questions.find((x) => x.id === qid);
  const question = { id: q.id, body: q.body, difficulty: q.difficulty, options: order.map((id) => ({ id, body: q.options.find((o) => o.id === id).body })) };
  // Instant feedback, as the real API does it: sha256("salt:question:correct option").
  const salt = createHash('sha256').update(`${MOCK_SECRET}:${s.id}:${q.id}`).digest('hex').slice(0, 16);
  question.answer_salt = salt;
  question.answer_key = createHash('sha256').update(`${salt}:${q.id}:${q.options.find((o) => o.is_correct).id}`).digest('hex');
  return question;
}

const RULES = { max_bank_ms: CFG.maxBank, bonus_ms: CFG.bonus, penalty_ms: CFG.penalty, points: CFG.points, combo_step: CFG.comboStep, max_multiplier: CFG.maxMult, sudden_death_ms: CFG.sudden };

function state(s) {
  let question = null, nextQuestion = null;
  const startsIn = s.duel ? Math.max(0, s.duel.startsAt - now()) : null;
  if (s.status === 'active' && s.qid && !startsIn) {
    question = present(s, s.qid, s.order);
    if (PREFETCH && s.nextQid) nextQuestion = present(s, s.nextQid, s.nextOrder);
  }
  return {
    question_elapsed_ms: s.status === 'active' && s.issuedAt ? Math.max(0, now() - s.issuedAt) : 0, next_question: nextQuestion, rules: RULES,
    id: s.id, status: s.status, end_reason: s.endReason, category: s.category, score: s.score, streak: s.streak, best_streak: s.best,
    multiplier: multiplierFor(s.streak), correct_count: s.correct, wrong_count: s.wrong,
    time_remaining_ms: s.status === 'active' ? Math.max(0, s.duel ? duelRem(s, now()) : remaining(s)) : 0, question, xp_awarded: s.xpAwarded, points_awarded: s.pointsAwarded,
    ...(s.duel ? { duel_id: s.duel.id, starts_in_ms: startsIn } : {}),
    ...(s.tournament ? { tournament_id: s.tournament.id } : {}),
    ...(s.tournament && s.status !== 'active' ? { room_id: s.tournament.room ? s.tournament.room.id : null } : {}),
  };
}

const shuffledOptions = (id) => shuffle(questions.find((x) => x.id === id).options.map((o) => o.id));

function pickSolo(s, correctCount, exclude = null) {
  const target = correctCount >= CFG.hardFrom ? 3 : correctCount >= CFG.mediumFrom ? 2 : 1;
  const order = { 3: [3, 2, 1], 2: [2, 1, 3], 1: [1, 2, 3] }[target];
  for (const d of order) {
    const pool = questions.filter((q) => q.category === s.category && q.status === 'published' && q.difficulty === d && !s.asked.has(q.id) && q.id !== exclude);
    if (pool.length) return pool[Math.floor(Math.random() * pool.length)].id;
  }
  return null;
}

// Mirrors GameEngine::issueNext: the question sent ahead becomes current, the one after it is
// picked, and with prefetch on the new question's clock starts at `startAt` (the answer's arrival).
function issue(s, startAt) {
  const list = s.tournament ? s.tournament.qids : s.duel ? s.duel.qids : null;
  const idx = s.correct + s.wrong;
  let id, order = null;
  if (list) {
    id = list[idx];
    if (id === undefined) return false;
    if (s.nextQid === id) order = s.nextOrder;
  } else if (s.nextQid) {
    id = s.nextQid; order = s.nextOrder;
  } else {
    id = pickSolo(s, s.correct);
    if (id === null) return false;
  }
  s.qid = id; s.order = order ?? shuffledOptions(id);
  const nextId = !PREFETCH ? null : list ? (list[idx + 1] ?? null) : pickSolo(s, s.correct + 1, id);
  s.nextQid = nextId; s.nextOrder = nextId !== null ? shuffledOptions(nextId) : null;
  s.issuedAt = PREFETCH && startAt !== undefined ? startAt : now();
  if (s.duel) s.issuedAt = Math.max(s.issuedAt, s.duel.startsAt);
  return true;
}

/** An answer to the question sent ahead got here first: wait for the one before it, like the real API. */
async function waitForTurn(s, questionId) {
  for (let waited = 0; s.status === 'active' && s.nextQid === questionId && s.qid !== questionId && waited < 2000; waited += 30) await sleep(30);
}

function finish(s, reason) {
  if (s.status === 'finished') return;
  s.status = 'finished'; s.endReason = reason; s.qid = null; s.nextQid = null; s.nextOrder = null;
  if (s.duel) { settle(s.duel); return; }
  s.xpAwarded = s.score; s.pointsAwarded = s.tournament ? 0 : Math.floor(s.score / CFG.divisor);
  if (s.tournament) recordAttempt(s);
  if (s.tournament?.room) roomMaybeSettle(s.tournament.room);
  const u = s.user;
  u.xp += s.xpAwarded; u.points += s.pointsAwarded; u.level = levelFor(u.xp);
  questRound(u, s);
  evalBadges(u);
}

// ---------------------------------------------------------------------------
// Leaderboard and profiles. A few pretend players fill the boards so there is
// something to look at; real users are mixed in with their real numbers.
const LB_FAKES = [
  { username: 'nova_k', level: 9, xp: 4100, week: 410, month: 1300, rating: 1240, w: 12, l: 4 },
  { username: 'lagos_ace', level: 7, xp: 3600, week: 360, month: 1100, rating: 1180, w: 9, l: 6 },
  { username: 'mira', level: 11, xp: 5200, week: 250, month: 900, rating: 1310, w: 20, l: 5 },
  { username: 'zed', level: 4, xp: 1900, week: 300, month: 640, rating: 1020, w: 3, l: 3 },
  { username: 'tobi', level: 5, xp: 2100, week: 140, month: 420, rating: 990, w: 2, l: 4 },
  { username: 'hana', level: 2, xp: 700, week: 90, month: 200, rating: 0, w: 0, l: 0 },
];
function lbRows(period, me) {
  const rows = LB_FAKES.map((f, i) => ({ id: -(i + 1), username: f.username, level: f.level, xp: f.xp, week: f.week, month: f.month, rating: f.rating, played: f.w + f.l }));
  for (const u of users.values()) {
    const xp = [...sessions.values()].filter((x) => x.user === u && x.status === 'finished' && !x.duel).reduce((a, x) => a + x.xpAwarded, 0);
    rows.push({ id: u.id, username: u.username, level: u.level, xp: u.xp, week: xp, month: xp, rating: u.duelRating, played: u.won + u.lost + u.drawn });
  }
  const key = { week: 'week', month: 'month', all: 'xp', duels: 'rating' }[period];
  return rows.filter((r) => r[key] > 0 && (period !== 'duels' || r.played > 0)).sort((a, b) => b[key] - a[key] || a.id - b.id).map((r, i) => ({ ...r, rank: i + 1, score: r[key] }));
}
function lbRoute(user, path, url) {
  if (path === '/leaderboard') {
    const period = url.searchParams.get('period') || 'week';
    if (!['week', 'month', 'all', 'duels'].includes(period)) return [422, { message: 'Unknown leaderboard.' }];
    const all = lbRows(period, user);
    const mine = all.find((r) => r.id === user.id);
    return [200, { data: { period, metric: period === 'duels' ? 'rating' : 'xp', resets_at: null, entries: all.slice(0, 50).map((r) => ({ rank: r.rank, user_id: r.id, username: r.username, level: r.level, score: r.score })), me: mine ? { rank: mine.rank, score: mine.score } : null } }];
  }
  const name = decodeURIComponent(path.split('/')[2]).toLowerCase();
  const fake = LB_FAKES.find((f) => f.username === name);
  const real = [...users.values()].find((u) => u.username.toLowerCase() === name);
  if (!fake && !real) return [404, { message: 'That player does not exist.' }];
  if (real) evalBadges(real);
  const rank = (p) => lbRows(p).find((r) => r.username.toLowerCase() === name)?.rank ?? null;
  const mine = real ? [...sessions.values()].filter((x) => x.user === real && x.status === 'finished') : [];
  const answers = mine.reduce((a, x) => a + x.correct + x.wrong, 0), right = mine.reduce((a, x) => a + x.correct, 0);
  const won = fake ? fake.w : real.won, lost = fake ? fake.l : real.lost, drawn = fake ? 0 : real.drawn, played = won + lost + drawn;
  return [200, { data: {
    username: fake ? fake.username : real.username, level: fake ? fake.level : real.level, xp: fake ? fake.xp : real.xp, joined_at: '2026-10-12',
    rank_all_time: rank('all'), rank_this_week: rank('week'),
    rounds_played: fake ? 42 : mine.length, answers: fake ? 520 : answers, accuracy: fake ? 78 : answers ? Math.round((100 * right) / answers) : null,
    best_score: fake ? 640 : Math.max(0, ...mine.map((x) => x.score)), best_combo: fake ? 14 : Math.max(0, ...mine.map((x) => x.best)),
    favourite_category: fake ? 'Football' : mine.length ? 'Crypto' : null, best_streak_days: fake ? 6 : real.streak?.best ?? 0,
    badges: fake ? { unlocked: 3, total: BADGES.length, items: BADGES.slice(0, 3).map((b) => ({ key: b.key, title: b.title, icon: b.icon })) } : badgesFor(real),
    duels: { rating: fake ? fake.rating || 1000 : real.duelRating, played, won, lost, drawn, win_rate: played ? Math.round((100 * won) / played) : null },
  } }];
}

// ---------------------------------------------------------------------------
// Achievements (mirrors AchievementService; a shorter list than the real config).
const BADGES = [
  { key: 'first_round', title: 'First steps', description: 'Finish your first round.', metric: 'rounds', target: 1, reward: 5, icon: 'play' },
  { key: 'rounds_10', title: 'Warming up', description: 'Finish 10 rounds.', metric: 'rounds', target: 10, reward: 10, icon: 'play' },
  { key: 'correct_100', title: 'Sharp mind', description: 'Give 100 right answers.', metric: 'correct', target: 100, reward: 15, icon: 'target' },
  { key: 'score_300', title: 'On a roll', description: 'Score 300 in one round.', metric: 'best_score', target: 300, reward: 10, icon: 'zap' },
  { key: 'combo_10', title: 'Hot hands', description: 'Answer 10 in a row correctly.', metric: 'best_combo', target: 10, reward: 10, icon: 'flame' },
  { key: 'level_5', title: 'Rising', description: 'Reach level 5.', metric: 'level', target: 5, reward: 15, icon: 'trending-up' },
  { key: 'streak_3', title: 'Habit forming', description: 'Play 3 days in a row.', metric: 'streak', target: 3, reward: 10, icon: 'calendar' },
  { key: 'duel_win_1', title: 'First blood', description: 'Win a 1v1 duel.', metric: 'duels_won', target: 1, reward: 10, icon: 'swords' },
  { key: 'tournament_1', title: 'Contender', description: 'Play a tournament round.', metric: 'tournaments', target: 1, reward: 10, icon: 'trophy' },
  { key: 'quests_10', title: 'Quest taker', description: 'Claim 10 daily quests.', metric: 'quests', target: 10, reward: 20, icon: 'check' },
];
function badgeMetrics(u) {
  const mine = [...sessions.values()].filter((x) => x.user === u && x.status === 'finished' && (x.correct + x.wrong) >= QUEST_MIN_ANSWERS);
  return {
    rounds: mine.length, correct: mine.reduce((a, x) => a + x.correct, 0), best_score: Math.max(0, ...mine.map((x) => x.score)),
    best_combo: Math.max(0, ...mine.map((x) => x.best)), level: u.level, streak: u.streak?.best ?? 0, duels_won: u.won,
    tournaments: mine.filter((x) => x.tournament).length, quests: (u.quests ?? []).filter((q) => q.claimed).length,
  };
}
function evalBadges(u) {
  u.badges ??= new Map();
  const m = badgeMetrics(u);
  for (const b of BADGES) {
    if (u.badges.has(b.key) || (m[b.metric] ?? 0) < b.target) continue;
    u.badges.set(b.key, { at: new Date().toISOString(), seen: false });
    u.points += b.reward;
  }
}
function badgeOverview(u) {
  evalBadges(u);
  const m = badgeMetrics(u);
  const items = BADGES.map((b) => {
    const got = u.badges.get(b.key);
    return { key: b.key, title: b.title, description: b.description, icon: b.icon, reward_points: b.reward, target: b.target, progress: Math.min(b.target, m[b.metric] ?? 0), unlocked: !!got, unlocked_at: got ? got.at : null, is_new: !!got && !got.seen };
  });
  return { unlocked: items.filter((i) => i.unlocked).length, total: items.length, items };
}
function badgesFor(u) {
  const got = u ? [...(u.badges ?? new Map())].reverse() : [];
  return { unlocked: got.length, total: BADGES.length, items: got.map(([key]) => { const b = BADGES.find((x) => x.key === key); return { key, title: b.title, icon: b.icon }; }) };
}

// ---------------------------------------------------------------------------
// Daily quests and streak (mirrors QuestService, simplified: one fixed day).
const QUEST_MIN_ANSWERS = 3, QUEST_BONUS = 25;
const QUEST_POOL = [
  { type: 'answers', title: 'Answer {target} questions', target: 20, reward: 20 },
  { type: 'correct', title: 'Get {target} answers right', target: 15, reward: 15 },
  { type: 'rounds', title: 'Finish {target} rounds', target: 3, reward: 10 },
];
function questsFor(u) {
  if (!u.quests) {
    u.quests = QUEST_POOL.map((q, i) => ({ id: nextQuest++, type: q.type, title: q.title.replace('{target}', q.target), target: q.target, reward_points: q.reward, progress: 0, completed: false, claimed: false }));
    u.streak = { days: 0, best: 0, today: false };
  }
  return u.quests;
}
let nextQuest = 1;
const contactMessages = [];
let nextMessage = 1;
function questRound(u, s) {
  const answers = s.correct + s.wrong;
  if (answers < QUEST_MIN_ANSWERS) return;
  const qs = questsFor(u);
  if (!u.streak.today) { u.streak.today = true; u.streak.days++; u.streak.best = Math.max(u.streak.best, u.streak.days); }
  const add = { answers, correct: s.correct, rounds: 1 };
  for (const q of qs) {
    if (q.completed) continue;
    q.progress += add[q.type] ?? 0;
    if (q.progress >= q.target) q.completed = true;
  }
}
function questOverview(u) {
  const qs = questsFor(u), st = u.streak;
  const next = [3, 7, 14, 30].find((d) => d > st.days) ?? 30;
  return {
    date: '2026-11-07', resets_in_ms: 5 * 3600000 + 12 * 60000, complete_bonus: QUEST_BONUS,
    quests: qs.map((q) => ({ ...q, progress: Math.min(q.progress, q.target) })),
    streak: { days: st.days, best: st.best, active_today: st.today, at_risk: st.days > 0 && !st.today, next_milestone: { days: next, bonus: { 3: 15, 7: 50, 14: 120, 30: 300 }[next] } },
  };
}


// ---------------------------------------------------------------------------
// 1v1 duels (mirrors DuelEngine). If nobody turns up within BOT_AFTER_MS, a bot
// opponent joins so the screen can be tried with a single browser.
// ---------------------------------------------------------------------------
const DCFG = { bank: 45000, countdown: Number(process.env.DUEL_COUNTDOWN_MS || 5000), maxDuration: 120000, minQuestions: 10, seq: [[1, 12], [2, 24], [3, 24]], k: 32, bonusXp: 25, bonusPts: 5, base: 150, step: 50, stepSec: 5, stale: 8000, botAfter: Number(process.env.BOT_AFTER_MS || 4000) };
const BOT = { id: 0, username: 'rival_bot', level: 3, duelRating: 1000, isBot: true };
const queue = new Map(); // user id -> { user, category, rating, queuedAt, lastSeen }
const duels = new Map();
let nextDuel = 1;

const duelRem = (s, at) => Math.min(s.bank - Math.max(0, at - s.issuedAt), s.duel.deadline - at);
const windowAfter = (waitedMs) => DCFG.base + Math.floor(waitedMs / 1000 / DCFG.stepSec) * DCFG.step;

const issueDuel = (s, at = now()) => issue(s, at);

function applyAnswer(s, q, correct, rem) {
  const mult = multiplierFor(s.streak);
  let points = 0, delta, sd = false;
  if (correct) {
    sd = rem <= CFG.sudden;
    points = CFG.points[q.difficulty] * mult * (sd ? 2 : 1);
    delta = CFG.bonus[q.difficulty];
    s.streak++; s.best = Math.max(s.best, s.streak); s.correct++; s.score += points;
  } else { delta = -CFG.penalty; s.streak = 0; s.wrong++; }
  const newBank = Math.min(CFG.maxBank, rem + delta);
  s.bank = Math.max(0, newBank);
  return { points, delta, sd, mult: correct ? mult : 1, newBank };
}

function createDuel(a, b, category, stake = 0) {
  const qids = [];
  for (const [d, n] of DCFG.seq) qids.push(...shuffle(questions.filter((q) => q.category === category && q.status === 'published' && q.difficulty === d)).slice(0, n).map((q) => q.id));
  const startsAt = now() + DCFG.countdown;
  const d = { id: nextDuel++, category, stake, fee: Math.floor(stake * 0.1) * 2, startsAt, deadline: startsAt + DCFG.maxDuration, qids, runs: [], settled: false };
  for (const user of [a, b]) {
    const run = { id: nextSession++, user, duel: d, category, status: 'active', endReason: null, bank: DCFG.bank, issuedAt: 0, qid: null, order: [], score: 0, streak: 0, best: 0, correct: 0, wrong: 0, xpAwarded: 0, pointsAwarded: 0, ratingBefore: user.duelRating, nextAt: 0 };
    issueDuel(run);
    d.runs.push(run);
  }
  duels.set(d.id, d);
  return d;
}

function tryMatch(user) {
  const me = queue.get(user.id);
  if (!me) return null;
  const t = now();
  let best = null, gap = Infinity;
  for (const o of queue.values()) {
    if (o === me || o.category !== me.category || o.stake !== me.stake) continue;
    if (t - o.lastSeen > DCFG.stale) { money.credit(o.user, o.stake, 'refund', 'Left the queue'); queue.delete(o.user.id); continue; }
    const g = Math.abs(o.rating - me.rating);
    if (g <= Math.max(windowAfter(t - me.queuedAt), windowAfter(t - o.queuedAt)) && g < gap) { best = o; gap = g; }
  }
  if (!best && t - me.queuedAt >= DCFG.botAfter) { queue.delete(user.id); return createDuel(user, BOT, me.category, me.stake); }
  if (!best) return null;
  queue.delete(me.user.id); queue.delete(best.user.id);
  return createDuel(me.user, best.user, me.category, me.stake);
}

// The bot answers a question every few seconds, right about 70% of the time.
function advanceBot(d) {
  const b = d.runs.find((r) => r.user.isBot);
  if (!b) return;
  while (b.status === 'active' && now() >= d.startsAt) {
    if (!b.nextAt) b.nextAt = b.issuedAt + 2500 + Math.random() * 2500;
    if (b.nextAt > now()) break;
    const at = b.nextAt;
    const rem = duelRem(b, at);
    if (rem <= 0) { finish(b, 'time_up'); break; }
    const q = questions.find((x) => x.id === b.qid);
    const r = applyAnswer(b, q, Math.random() < 0.7, rem);
    if (r.newBank <= 0) finish(b, 'time_up');
    else if (!issueDuel(b, at)) finish(b, 'pool_exhausted');
    else b.nextAt = at + 2500 + Math.random() * 2500;
  }
}

function refreshDuel(d) {
  if (d.settled) return;
  advanceBot(d);
  for (const r of d.runs) if (r.status === 'active' && duelRem(r, now()) <= 0) finish(r, 'time_up');
}

function settle(d) {
  if (d.settled || d.runs.some((r) => r.status !== 'finished')) return;
  const [a, b] = d.runs;
  const cmp = a.score !== b.score ? Math.sign(a.score - b.score) : Math.sign(a.correct - b.correct);
  const score1 = cmp > 0 ? 1 : cmp < 0 ? 0 : 0.5;
  const expected = 1 / (1 + 10 ** ((b.user.duelRating - a.user.duelRating) / 400));
  const delta1 = Math.round(DCFG.k * (score1 - expected));
  for (const [run, frac, delta] of [[a, score1, delta1], [b, 1 - score1, -delta1]]) {
    const won = frac === 1;
    const u = run.user;
    run.outcome = won ? 'win' : frac === 0 ? 'loss' : 'draw';
    run.xpAwarded = run.score + (won ? DCFG.bonusXp : 0);
    run.pointsAwarded = Math.floor(run.score / CFG.divisor) + (won ? DCFG.bonusPts : 0);
    run.ratingAfter = run.ratingBefore + delta;
    if (u.isBot) continue;
    u.xp += run.xpAwarded; u.points += run.pointsAwarded; u.level = levelFor(u.xp); u.duelRating = run.ratingAfter;
    if (run.outcome === 'win') u.won++; else if (run.outcome === 'loss') u.lost++; else u.drawn++;
  }
  // Stakes are held until the duel ends: the winner takes both minus the fee; a draw returns each stake minus its share of the fee.
  if (d.stake > 0) {
    recordFee(d.fee, 'duel', d.id, `1v1 duel, stake ${d.stake.toLocaleString()}`);
    if (cmp === 0) { for (const r of d.runs) money.credit(r.user, d.stake - d.fee / 2, 'refund', 'Duel drawn'); }
    else money.credit((cmp > 0 ? a : b).user, d.stake * 2 - d.fee, 'prize', 'Duel won');
    for (const r of d.runs) refCommission(r.user, d.fee / 2, 'duel', d.id);
  }
  d.settled = true;
}

function duelState(d, user) {
  refreshDuel(d);
  const me = d.runs.find((r) => r.user === user);
  const opp = d.runs.find((r) => r !== me);
  const t = now();
  const active = opp.status === 'active';
  return {
    id: d.id, stake: d.stake, fee_percent: 10, status: d.settled ? 'finished' : t < d.startsAt ? 'countdown' : 'active', category: d.category, starts_in_ms: Math.max(0, d.startsAt - t),
    me: state(me),
    opponent: { username: opp.user.username, level: opp.user.level, rating: opp.ratingBefore, score: opp.score, streak: opp.streak, correct_count: opp.correct, wrong_count: opp.wrong, finished: !active, time_remaining_ms: active ? Math.max(0, duelRem(opp, t)) : 0 },
    result: d.settled ? { outcome: me.outcome, my_score: me.score, opponent_score: opp.score, rating_before: me.ratingBefore, rating_after: me.ratingAfter, rating_delta: me.ratingAfter - me.ratingBefore, xp_awarded: me.xpAwarded, points_awarded: me.pointsAwarded, stake: d.stake, payout: me.outcome === 'win' ? d.stake * 2 - d.fee : me.outcome === 'draw' ? d.stake - d.fee / 2 : 0, fee: d.fee } : null,
  };
}

const activeDuelOf = (user) => {
  for (const d of duels.values()) {
    if (d.settled || !d.runs.some((r) => r.user === user)) continue;
    refreshDuel(d);
    if (!d.settled) return d;
  }
  return null;
};

function snapshot(user) {
  const d = activeDuelOf(user);
  if (d) return { queue: null, duel: duelState(d, user) };
  const entry = queue.get(user.id);
  if (!entry) return { queue: null, duel: null };
  entry.lastSeen = now();
  const m = tryMatch(user);
  if (m) return { queue: null, duel: duelState(m, user) };
  const waited = Math.floor((now() - entry.queuedAt) / 1000);
  return { queue: { category: entry.category, stake: entry.stake, waited_seconds: waited, rating: entry.rating, rating_window: windowAfter(waited * 1000) }, duel: null };
}

// ---------------------------------------------------------------------------
// Tournaments (mirrors TournamentService). Three open ones plus a finished daily,
// each with a few pretend players so the leaderboard has something on it.
// ---------------------------------------------------------------------------
const TTYPES = { daily: { name: 'Daily Rush', max: 3, pool: 500 }, weekly: { name: 'Weekly Showdown', max: 5, pool: 3000 }, monthly: { name: 'Monthly Championship', max: 10, pool: 10000 } };
const SHARES = [30, 20, 12, 8, 6, 5, 5, 5, 5, 4];
const FAKES = [['nova_k', 9, 410, 21], ['lagos_ace', 7, 360, 19], ['zed', 4, 300, 16], ['mira', 11, 250, 14], ['quickfingers', 3, 190, 11], ['tobi', 5, 140, 9], ['hana', 2, 90, 6]];
const tournaments = [];
let nextTournament = 1;
const T_FEE_PCT = 5;
const tEntry = { daily: { stake: 0, min_players: 5, max_players: 0 }, weekly: { stake: 0, min_players: 5, max_players: 0 }, monthly: { stake: 0, min_players: 5, max_players: 0 } };
const tFee = (stake) => Math.floor((stake * T_FEE_PCT) / 100);
function applyEntry(t) { const c = tEntry[t.type]; t.stake = c.stake; t.minP = c.min_players; t.maxP = c.max_players; }

function makeTournament(type, startsAt, endsAt, settled = false) {
  const cat = categories.find((c) => questions.filter((q) => q.category === c.slug && q.status === 'published').length >= 20) ?? categories[0];
  const qids = [];
  for (const [d, n] of [[1, 15], [2, 20], [3, 20]]) qids.push(...shuffle(questions.filter((q) => q.category === cat.slug && q.status === 'published' && q.difficulty === d)).slice(0, n).map((q) => q.id));
  const t = { id: nextTournament++, type, name: TTYPES[type].name, category: cat, startsAt, endsAt, qids, max: TTYPES[type].max, pool: TTYPES[type].pool, settled, entries: new Map(), fakes: FAKES.map(([username, level, best, correct], i) => ({ username, level, best: best - i * 3, correct, bestAt: startsAt + i * 1000 })) };
  t.joined = new Map(); applyEntry(t);
  tournaments.push(t);
  return t;
}
{
  const d = new Date(); const day = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const week = new Date(day); week.setDate(day.getDate() + ((8 - day.getDay()) % 7 || 7));
  const month = new Date(d.getFullYear(), d.getMonth() + 1, 1);
  const dayMs = 86400000;
  makeTournament('daily', day.getTime(), day.getTime() + dayMs);
  makeTournament('weekly', week.getTime() - 7 * dayMs, week.getTime());
  makeTournament('monthly', new Date(d.getFullYear(), d.getMonth(), 1).getTime(), month.getTime());
  makeTournament('daily', day.getTime() - dayMs, day.getTime(), true);
}

function standings(t) {
  const rows = [
    ...(t.stake > 0 ? [] : t.fakes).map((f) => ({ ...f, e: null })),
    ...[...t.entries.values()].filter((e) => e.best > 0).map((e) => ({ username: e.user.username, level: e.user.level, best: e.best, correct: e.correct, bestAt: e.bestAt, e })),
  ];
  return rows.sort((a, b) => b.best - a.best || b.correct - a.correct || a.bestAt - b.bestAt);
}

function prizeFor(t, index, placed) {
  if (!t.settled || placed < 3) return 0;
  const shares = SHARES.slice(0, placed); const total = shares.reduce((a, b) => a + b, 0);
  const prizes = shares.map((x) => Math.floor((t.pool * x) / total));
  prizes[0] += t.pool - prizes.reduce((a, b) => a + b, 0);
  return prizes[index] ?? 0;
}

const coinPrizes = (t) => {
  const pool = t.joined.size * (t.stake - tFee(t.stake));
  const p = [50, 30, 20].map((x) => Math.floor((pool * x) / 100));
  p[0] += pool - p.reduce((a, b) => a + b, 0);
  return p;
};
const tStarted = (t) => t.stake <= 0 || t.joined.size >= t.minP;

function settleStaked(t) {
  if (t.settled || t.stake <= 0) return;
  t.settled = true;
  const rows = standings(t);
  if (t.joined.size < t.minP || rows.length < 2) {
    for (const [, j] of t.joined) money.credit(j.user, t.stake, 'refund', `${t.name} cancelled`);
    t.refunded = true;
    return;
  }
  recordFee(tFee(t.stake) * t.joined.size, 'tournament', t.id, `${t.type[0].toUpperCase()}${t.type.slice(1)} tournament, stake ${t.stake.toLocaleString()}`);
  for (const [, j] of t.joined) refCommission(j.user, tFee(t.stake), 'tournament', t.id);
  const prizes = coinPrizes(t);
  t.paid = new Map();
  rows.slice(0, 3).forEach((r, i) => { const amt = prizes[i] ?? 0; if (r.e) { money.credit(r.e.user, amt, 'prize', `${t.name}, rank ${i + 1}`); t.paid.set(r.e.user.id, amt); } });
}

function tSummary(t, user) {
  if (t.stake > 0 && !t.settled && now() >= t.endsAt) settleStaked(t);
  const rows = standings(t);
  const e = t.entries.get(user.id);
  const idx = e ? rows.findIndex((r) => r.e === e) : -1;
  const j = t.joined.get(user.id);
  const staked = t.stake > 0;
  const meBase = e ? { attempts_used: e.attempts, attempts_left: Math.max(0, t.max - e.attempts), best_score: e.best, rank: idx >= 0 ? idx + 1 : null, prize_points: !staked && idx >= 0 ? prizeFor(t, idx, rows.length) : 0 } : staked && j ? { attempts_used: 0, attempts_left: t.max, best_score: 0, rank: null, prize_points: 0 } : null;
  return {
    stake: t.stake, entry_fee: tFee(t.stake), min_players: t.minP, max_players: t.maxP,
    joined: staked ? t.joined.size : null, started: tStarted(t), coin_prizes: staked ? coinPrizes(t) : [],
    id: t.id, type: t.type, name: t.name, category: { slug: t.category.slug, name: t.category.name },
    starts_at: new Date(t.startsAt).toISOString(), ends_at: new Date(t.endsAt).toISOString(),
    status: t.settled ? 'closed' : now() >= t.endsAt ? 'closing' : 'open', ends_in_ms: Math.max(0, t.endsAt - now()),
    max_attempts: t.max, prize_pool: t.pool, prizes: SHARES.slice(0, 3).map((x) => Math.floor((t.pool * x) / 100)), entrants: rows.length,
    me: meBase ? { ...meBase, joined: !!j, prize_coins: t.paid?.get(user.id) ?? 0 } : null,
  };
}

function recordAttempt(s) {
  const e = s.tournament.entries.get(s.user.id);
  if (!e || s.tournament.settled) return;
  if (s.score > e.best || (s.score === e.best && s.correct > e.correct)) { e.best = s.score; e.correct = s.correct; e.bestAt = now(); }
}

// ---------------------------------------------------------------------------
// Prize rooms (mirrors RoomService). Bots fill a room so one browser can try it, and a room
// settles as soon as every human in it has finished their round (the real server waits for the timer).
const RCFG = { fill: Number(process.env.ROOM_FILL_MS || 8000), play: Number(process.env.ROOM_PLAY_MS || 90000), feePct: 5, shares: [50, 30, 20], minScorers: 2 };
const rooms = [];
let nextRoom = 1;
const roomBots = ['rival_bot', 'quickfingers', 'nova_k', 'lagos_ace', 'zed', 'mira', 'tobi', 'hana', 'kemi', 'dayo'];

const entryFee = (stake) => Math.floor((stake * RCFG.feePct) / 100);
const activeRoomOf = (u) => rooms.find((r) => (r.status === 'open' || r.status === 'running') && r.players.some((p) => p.user === u));

function roomSplit(total, shares) {
  const sum = shares.reduce((a, b) => a + b, 0);
  const parts = shares.map((x) => Math.floor((total * x) / sum));
  parts[0] += total - parts.reduce((a, b) => a + b, 0);
  return parts;
}

function roomStart(r) {
  const cat = r.category;
  const qids = [];
  for (const [d, n] of [[1, 15], [2, 20], [3, 20]]) qids.push(...shuffle(questions.filter((q) => q.category === cat.slug && q.status === 'published' && q.difficulty === d)).slice(0, n).map((q) => q.id));
  r.status = 'running'; r.endsAt = now() + RCFG.play; r.pool = (r.stake - entryFee(r.stake)) * r.players.length;
  r.t = { id: nextTournament++, type: 'room', category: cat, qids, max: 1, endsAt: r.endsAt, settled: false, entries: new Map(), fakes: [], room: r };
  for (const p of r.players) if (!p.bot) r.t.entries.set(p.user.id, { user: p.user, attempts: 0, best: 0, correct: 0, bestAt: 0 });
  for (const p of r.players) if (p.bot) p.score = 80 + Math.floor(Math.random() * 400);
}

function roomCancel(r, why) {
  for (const p of r.players) if (!p.bot) money.credit(p.user, r.stake, 'refund', why);
  r.status = 'cancelled';
}

function roomSettle(r) {
  if (r.status !== 'running') return;
  const humans = r.players.filter((p) => !p.bot).map((p) => ({ p, e: r.t.entries.get(p.user.id) }));
  for (const { p, e } of humans) p.score = e.best;
  const ranked = r.players.filter((p) => p.score > 0).sort((a, b) => b.score - a.score);
  r.t.settled = true;
  if (ranked.length < RCFG.minScorers) { roomCancel(r, 'Not enough players finished a round'); return; }
  r.fee = entryFee(r.stake) * r.players.length; recordFee(r.fee, 'room', r.id, `Room, ${r.category.name}, stake ${r.stake.toLocaleString()}`);
  for (const p of r.players) if (!p.bot) refCommission(p.user, entryFee(r.stake), 'room', r.id);
  const prizes = roomSplit((r.stake - entryFee(r.stake)) * r.players.length, RCFG.shares.slice(0, ranked.length));
  ranked.forEach((p, i) => { p.rank = i + 1; p.payout = prizes[i] ?? 0; if (!p.bot) money.credit(p.user, p.payout, 'prize', `Room prize, rank ${i + 1}`); });
  r.status = 'settled';
}

function roomMaybeSettle(r) {
  const allDone = [...r.t.entries.values()].every((e) => e.attempts > 0 && ![...sessions.values()].some((s) => s.tournament === r.t && s.user === e.user && s.status === 'active'));
  if (allDone) roomSettle(r);
}

function roomTick() {
  for (const r of rooms) {
    if (r.status === 'open') {
      // Bots wander in, one every couple of seconds, until the room has its minimum.
      const want = Math.min(roomLimits.min, r.min, 1 + Math.floor((now() - r.createdAt) / 1500));
      while (r.players.length < want) { const name = roomBots[r.players.length % roomBots.length]; r.players.push({ bot: true, user: { id: -r.players.length - 1, username: name, level: 3 }, score: 0 }); }
      if (r.players.length >= r.max) roomStart(r);
      else if (now() >= r.fillEnds) (r.players.length >= r.min ? roomStart(r) : roomCancel(r, 'Not enough players'));
    } else if (r.status === 'running' && now() >= r.endsAt + 500) {
      for (const s of sessions.values()) if (s.tournament === r.t && s.status === 'active') finish(s, 'time_up');
      roomSettle(r);
    }
  }
}

function roomSummary(r, user) {
  const t = now();
  const mine = r.players.find((p) => p.user === user);
  const e = r.t?.entries.get(user.id);
  const pool = r.status === 'open' ? (r.stake - entryFee(r.stake)) * r.players.length : r.pool ?? 0;
  return {
    id: r.id, status: r.status, stake: r.stake, category: { slug: r.category?.slug ?? null, name: r.category?.name ?? null },
    min_players: r.min, max_players: r.max, player_count: r.players.length, fee_percent: RCFG.feePct, pool, fee: r.fee ?? 0, entry_fee: entryFee(r.stake),
    prizes: roomSplit(pool, RCFG.shares.slice(0, Math.max(1, Math.min(3, r.players.length)))),
    fill_ends_in_ms: r.status === 'open' ? Math.max(0, r.fillEnds - t) : 0, play_ends_in_ms: r.status === 'running' ? Math.max(0, r.endsAt - t) : 0,
    players: r.players.map((p) => ({ username: p.user.username, level: p.user.level ?? 1, you: p.user === user, played: p.bot ? r.status !== 'open' : (r.t?.entries.get(p.user.id)?.attempts ?? 0) > 0, score: r.status === 'settled' || p.user === user ? (p.bot ? p.score : (r.t?.entries.get(p.user.id)?.best ?? 0)) : null, rank: p.rank ?? null, payout: r.status === 'settled' ? (p.payout ?? 0) : null }))
      .sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99)),
    me: mine ? { joined: true, can_play: r.status === 'running' && !!e && e.attempts === 0 && t < r.endsAt, played: !!e && e.attempts > 0, score: e?.best ?? 0, rank: mine.rank ?? null, payout: mine.payout ?? 0 } : null,
  };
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
  const body = ['POST', 'PATCH', 'PUT'].includes(req.method) ? await readBody(req) : {};
  if (LATENCY) await sleep(LATENCY / 2);
  const user = tokens.get((req.headers.authorization || '').replace('Bearer ', ''));
  const needAuth = () => { if (!user) { json(res, 401, { message: 'Unauthenticated.' }); return false; } return true; };
  const invalid = (errors) => json(res, 422, { message: 'The given data was invalid.', errors });
  const mk = (u) => { const t = 'mock_' + Math.random().toString(36).slice(2); tokens.set(t, u); return t; };

  // Wallet login, same contract as the Laravel API: guest, nonce, verify.
  if (req.method === 'POST' && path === '/auth/guest') {
    const id = nextUser++;
    const u = { id, name: 'Guest', username: 'guest_' + id, email: null, wallet: null, guest: true, xp: 0, level: 1, points: 0, balance: 0, ledger: [], duelRating: 1000, won: 0, lost: 0, drawn: 0 };
    users.set('guest:' + id, u);
    return json(res, 201, { user: publicUser(u), token: mk(u) });
  }
  if (req.method === 'POST' && path === '/auth/wallet/nonce') {
    const addr = String(body.address || '');
    let ok = false; try { ok = b58decode(addr).length === 32; } catch {}
    if (!ok) return invalid({ address: ['That is not a valid Solana wallet address.'] });
    const nonce = Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
    const message = `wikkiRush sign-in\n\nWallet: ${addr}\nNonce: ${nonce}\n\nSigning is free and does not move any funds.`;
    nonces.set(nonce, { addr, message });
    return json(res, 200, { nonce, message });
  }
  if (req.method === 'POST' && path === '/auth/wallet/verify') {
    const n = nonces.get(body.nonce); nonces.delete(body.nonce);
    if (!n || n.addr !== body.address) return invalid({ nonce: ['This sign-in request expired. Try connecting again.'] });
    const sig = Buffer.from(String(body.signature || ''), 'base64');
    if (!nacl.sign.detached.verify(new TextEncoder().encode(n.message), new Uint8Array(sig), b58decode(body.address))) return invalid({ signature: ['The signature did not match this wallet.'] });
    let u = [...users.values()].find((x) => x.wallet === body.address);
    let fresh = false;
    if (!u && user && user.guest) { fresh = true; u = user; u.wallet = body.address; u.guest = false; u.name = body.address.slice(0, 4) + '…' + body.address.slice(-4); if (/^guest_/.test(u.username)) u.username = body.address.slice(0, 4).toLowerCase() + '_' + Math.random().toString(36).slice(2, 7); }
    if (!u) {
      u = { id: nextUser++, name: body.address.slice(0, 4) + '…' + body.address.slice(-4), username: body.address.slice(0, 4).toLowerCase() + '_' + Math.random().toString(36).slice(2, 7), email: null, wallet: body.address, guest: false, xp: 0, level: 1, points: 0, balance: 0, ledger: [], duelRating: 1000, won: 0, lost: 0, drawn: 0 };
      users.set(body.address, u); fresh = true;
    }
    if (fresh) refAttach(u, body.ref);
    if (!(u.ledger ?? []).length) { u.balance = Number(process.env.MOCK_START_BALANCE ?? 1000); (u.ledger ??= []).push({ id: nextLedger++, type: 'credit', amount: u.balance, balance_after: u.balance, note: 'Test balance', at: new Date().toISOString() }); }
    return json(res, 200, { user: publicUser(u), token: mk(u) });
  }
  const walletOnly = () => { if (user && user.guest) { json(res, 403, { error: 'wallet_required', message: 'Connect your wallet to play duels and tournaments.' }); return false; } return true; };
  if (req.method === 'POST' && path === '/auth/logout') {
    if (!needAuth()) return;
    return json(res, 200, { message: 'Logged out.' });
  }
  if (req.method === 'GET' && path === '/me') {
    if (!needAuth()) return;
    return json(res, 200, { data: publicUser(user) });
  }
  if (req.method === 'PATCH' && path === '/me') {
    if (!needAuth()) return;
    const name = String(body.username ?? '').trim().toLowerCase();
    if (name === user.username) return json(res, 200, { data: publicUser(user) });
    const bad = !name ? 'Enter a name.' : !/^[a-z0-9_-]+$/.test(name) ? 'Use only letters, numbers, - and _.' : name.length < 3 ? 'Use at least 3 characters.' : name.length > 20 ? 'Use 20 characters or fewer.'
      : /^guest([_-]|$)/.test(name) ? 'That name is reserved. Try another.' // the real API also reserves staff names; "admin" is how you open the review screen here
      : [...users.values(), ...LB_FAKES].some((x) => x !== user && x.username === name) ? 'That name is taken. Try another.' : null;
    if (bad) return invalid({ username: [bad] });
    user.username = name;
    return json(res, 200, { data: publicUser(user) });
  }
  if (req.method === 'GET' && path === '/categories') {
    if (process.env.EMPTY_CATEGORIES) return json(res, 200, { data: [] }); // simulates an unseeded database
    return json(res, 200, { data: categories.map((c) => ({ ...c, questions_count: questions.filter((q) => q.category === c.slug && q.status === 'published').length })) });
  }


  if (path.startsWith('/admin') && !path.startsWith('/admin/settings') && !path.startsWith('/admin/earnings')) {
    if (!needAuth()) return;
    if (!isAdmin(user)) return json(res, 403, { error: 'forbidden', message: 'Admins only.' });
    const adminShape = (q) => ({
      id: q.id, body: q.body, difficulty: q.difficulty, explanation: q.explanation, source: 'own', status: q.status,
      category: { slug: q.category, name: categories.find((c) => c.slug === q.category).name },
      options: q.options.map((o, i) => ({ id: o.id, body: o.body, is_correct: o.is_correct, position: i })),
    });

    if (req.method === 'GET' && path === '/admin/stats') {
      const rows = {};
      for (const q of questions) { const k = q.category + '|' + q.status; rows[k] = (rows[k] || 0) + 1; }
      return json(res, 200, { data: Object.entries(rows).map(([k, total]) => { const [category, status] = k.split('|'); return { category, status, total }; }) });
    }
    if (req.method === 'GET' && path === '/admin/questions') {
      const status = url.searchParams.get('status') || 'draft';
      const category = url.searchParams.get('category');
      const search = (url.searchParams.get('search') || '').toLowerCase();
      const page = Math.max(1, Number(url.searchParams.get('page') || 1));
      const per = Math.min(100, Math.max(5, Number(url.searchParams.get('per_page') || 20)));
      const all = questions.filter((q) => q.status === status && (!category || q.category === category) && (!search || q.body.toLowerCase().includes(search)));
      const last = Math.max(1, Math.ceil(all.length / per));
      return json(res, 200, { data: all.slice((page - 1) * per, page * per).map(adminShape), meta: { current_page: page, last_page: last, total: all.length } });
    }
    if (req.method === 'POST' && path === '/admin/questions/bulk-status') {
      if (!['draft', 'published', 'retired'].includes(body.status)) return invalid({ status: ['The selected status is invalid.'] });
      let n = 0;
      for (const q of questions) if ((body.ids || []).includes(q.id)) { q.status = body.status; n++; }
      return json(res, 200, { data: { updated: n } });
    }
    const m = path.match(/^\/admin\/questions\/(\d+)$/);
    if (req.method === 'PATCH' && m) {
      const q = questions.find((x) => x.id === Number(m[1]));
      if (!q) return json(res, 404, { message: 'Not found.' });
      if (body.options) {
        if (body.options.filter((o) => o.is_correct).length !== 1) return invalid({ options: ['Mark exactly one option as correct.'] });
        const bodies = body.options.map((o) => String(o.body).trim().toLowerCase());
        if (new Set(bodies).size !== bodies.length) return invalid({ options: ['Every option must be different.'] });
        for (const o of body.options) { const t = q.options.find((x) => x.id === o.id); if (t) { t.body = o.body.trim(); t.is_correct = !!o.is_correct; } }
      }
      if (body.body !== undefined) {
        if (questions.some((x) => x.id !== q.id && x.body.toLowerCase() === String(body.body).trim().toLowerCase())) return invalid({ body: ['Another question already has this text.'] });
        q.body = String(body.body).trim();
      }
      if (body.difficulty) q.difficulty = Number(body.difficulty);
      if ('explanation' in body) q.explanation = body.explanation || null;
      if (body.status) q.status = body.status;
      return json(res, 200, { data: adminShape(q) });
    }
  }

  if (path === '/leaderboard' || path.startsWith('/players/')) {
    if (!needAuth()) return;
    const [st, body] = lbRoute(user, path, url);
    return json(res, st, body);
  }

  // ---- Public pages: live numbers, contact form, admin inbox ----
  if (req.method === 'GET' && path === '/stats') {
    const online = [...users.values()].length + 11; // the mock's real users plus pretend visitors
    return json(res, 200, { data: { players_online: online, players_total: users.size + 128, questions_total: questions.filter((q) => q.status === 'published').length, rounds_played: 2310 + sessions.size } });
  }
  if (req.method === 'POST' && path === '/contact') {
    const b = body || {};
    const errors = {};
    if (!b.name || !String(b.name).trim()) errors.name = ['The name field is required.'];
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(b.email || '')) errors.email = ['The email field must be a valid email address.'];
    if (!b.message || String(b.message).trim().length < 10) errors.message = ['The message field must be at least 10 characters.'];
    if (Object.keys(errors).length) return json(res, 422, { message: 'The given data was invalid.', errors });
    if (!b.website) contactMessages.unshift({ id: nextMessage++, name: b.name.trim(), email: b.email, message: b.message.trim(), created_at: new Date().toISOString(), read: false });
    return json(res, 201, { data: { received: true } });
  }
  if (path === '/admin/earnings' || path === '/admin/earnings/export') {
    if (!needAuth()) return;
    if (!isAdmin(user)) return json(res, 403, { message: 'Forbidden.' });
    const src = url.searchParams.get('source'), from = url.searchParams.get('from'), to = url.searchParams.get('to');
    const view = feeLog.filter((f) => (!src || f.source === src) && (!from || f.created_at >= new Date(from).toISOString()) && (!to || f.created_at <= new Date(`${to}T23:59:59`).toISOString())).sort((a, b) => b.id - a.id);
    if (path.endsWith('/export')) {
      res.writeHead(200, { 'Content-Type': 'text/csv', 'Access-Control-Allow-Origin': '*' });
      return res.end(['id,date_utc,source,game_id,game,fee_coins', ...view.map((f) => [f.id, f.created_at, f.source, f.game_id, `"${f.label}"`, f.amount].join(','))].join('\n') + '\n');
    }
    const sum = (a) => a.reduce((x, f) => x + f.amount, 0);
    const since = (days) => feeLog.filter((f) => Date.parse(f.created_at) >= new Date().setHours(0, 0, 0, 0) - (days - 1) * 86400000);
    const daily = Array.from({ length: 30 }, (_, i) => { const day = new Date(Date.now() - (29 - i) * 86400000).toISOString().slice(0, 10); return { date: day, total: sum(feeLog.filter((f) => f.created_at.slice(0, 10) === day)) }; });
    const page = Math.max(1, Number(url.searchParams.get('page')) || 1), per = 25;
    const by = (s) => ({ total: sum(view.filter((f) => f.source === s)), games: view.filter((f) => f.source === s).length });
    return json(res, 200, { data: { symbol: process.env.COIN_SYMBOL || 'coins', totals: { all_time: sum(feeLog), today: sum(since(1)), last_7_days: sum(since(7)), last_30_days: sum(since(30)), filtered: sum(view), referrals_all_time: refLog.reduce((a, x) => a + x.amount, 0), referrals_last_30_days: refLog.filter((x) => Date.parse(x.at) >= Date.now() - 30 * 86400000).reduce((a, x) => a + x.amount, 0) }, by_source: { duel: by('duel'), room: by('room'), tournament: by('tournament') }, daily, entries: view.slice((page - 1) * per, page * per), meta: { page, last_page: Math.max(1, Math.ceil(view.length / per)), total: view.length } } });
  }

  if (path.startsWith('/admin/messages')) {
    if (!needAuth()) return;
    if (!isAdmin(user)) return json(res, 403, { message: "This action is unauthorized." });
    const mm = path.match(/^\/admin\/messages\/(\d+)\/read$/);
    if (req.method === 'POST' && mm) {
      const m = contactMessages.find((x) => x.id === Number(mm[1]));
      if (!m) return json(res, 404, { message: 'Not found.' });
      m.read = true;
      return json(res, 200, { data: m });
    }
    if (req.method === 'GET') return json(res, 200, { data: contactMessages.slice(0, 20), meta: { current_page: 1, last_page: 1, total: contactMessages.length }, unread: contactMessages.filter((m) => !m.read).length });
  }

  if (path.startsWith('/achievements')) {
    if (!needAuth()) return;
    if (req.method === 'GET' && path === '/achievements') return json(res, 200, { data: badgeOverview(user) });
    if (req.method === 'POST' && path === '/achievements/seen') {
      for (const v of (user.badges ?? new Map()).values()) v.seen = true;
      return json(res, 200, { data: { ok: true } });
    }
    return json(res, 404, { message: 'Not found.' });
  }

  if (path.startsWith('/quests')) {
    if (!needAuth()) return;
    if (req.method === 'GET' && path === '/quests') return json(res, 200, { data: questOverview(user) });
    const qm = path.match(/^\/quests\/(\d+)\/claim$/);
    if (req.method === 'POST' && qm) {
      const q = questsFor(user).find((x) => x.id === Number(qm[1]));
      if (!q) return json(res, 404, { message: 'Not found.' });
      if (q.claimed) return json(res, 409, { message: 'You already claimed that reward.', code: 'already_claimed' });
      if (!q.completed) return json(res, 409, { message: 'Finish the quest first.', code: 'quest_not_complete' });
      q.claimed = true; user.points += q.reward_points; evalBadges(user);
      let bonus = 0;
      if (questsFor(user).every((x) => x.claimed)) { bonus = QUEST_BONUS; user.points += bonus; }
      return json(res, 200, { data: { reward_points: q.reward_points, bonus_points: bonus, points: user.points, overview: questOverview(user) } });
    }
    return json(res, 404, { message: 'Not found.' });
  }

  if (path.startsWith('/tournaments')) {
    if (!needAuth()) return;
    if (req.method === 'GET' && path === '/tournaments') {
      if (mode === 'rooms') return json(res, 200, { data: { open: [], closed: [] } });
      return json(res, 200, { data: { open: tournaments.filter((t) => !t.settled).map((t) => tSummary(t, user)), closed: tournaments.filter((t) => t.settled).map((t) => tSummary(t, user)) } });
    }
    const tm = path.match(/^\/tournaments\/(\d+)(?:\/(play|join|leave))?$/);
    const t = tm && tournaments.find((x) => x.id === Number(tm[1]));
    if (!t) return json(res, 404, { message: 'Not found.' });

    if (req.method === 'GET' && !tm[2]) {
      const rows = standings(t);
      return json(res, 200, { data: { ...tSummary(t, user), leaderboard: rows.slice(0, 25).map((r, i) => ({ rank: i + 1, user_id: r.e ? r.e.user.id : -(i + 1), username: r.username, level: r.level, best_score: r.best, best_correct: r.correct, prize_points: t.stake > 0 ? 0 : prizeFor(t, i, rows.length), prize_coins: t.stake > 0 ? t.paid?.get(r.e?.user.id) ?? 0 : 0 })) } });
    }
    if (req.method === 'POST' && tm[2] === 'join') {
      if (!walletOnly()) return;
      if (t.stake <= 0) return json(res, 409, { error: 'free_tournament', message: 'This tournament is free. Just play.' });
      if (t.settled || now() >= t.endsAt) return json(res, 409, { error: 'tournament_not_open', message: 'This tournament is not open.' });
      if (t.joined.has(user.id)) return json(res, 409, { error: 'already_joined', message: 'You have already joined.' });
      if (t.maxP > 0 && t.joined.size >= t.maxP) return json(res, 409, { error: 'tournament_full', message: 'This tournament is full.' });
      if (!money.debit(user, t.stake, 'stake', `${t.name} entry`)) return json(res, 402, { error: 'insufficient_balance', message: 'Your balance is too low for this stake.' });
      t.joined.set(user.id, { user });
      return json(res, 200, { data: tSummary(t, user) });
    }
    if (req.method === 'POST' && tm[2] === 'leave') {
      if (!walletOnly()) return;
      if (!t.joined.has(user.id)) return json(res, 409, { error: 'not_joined', message: 'You have not joined this tournament.' });
      if (tStarted(t) || t.entries.has(user.id)) return json(res, 409, { error: 'already_started', message: 'This tournament has started, so you can no longer leave.' });
      t.joined.delete(user.id);
      money.credit(user, t.stake, 'refund', `Left ${t.name}`);
      return json(res, 200, { data: tSummary(t, user) });
    }
    if (req.method === 'POST' && tm[2] === 'play') {
      if (!walletOnly()) return;
      if (t.stake > 0 && !t.joined.has(user.id)) return json(res, 403, { error: 'join_first', message: 'Join this tournament to play it.' });
      if (t.stake > 0 && !tStarted(t)) return json(res, 409, { error: 'waiting_for_players', message: 'Waiting for more players to join before it starts.' });
      if (mode === 'rooms') return json(res, 409, { error: 'tournaments_off', message: 'Tournaments are switched off right now. Try a prize room.' });
      if (t.settled || now() >= t.endsAt) return json(res, 409, { error: 'tournament_not_open', message: 'This tournament is not open.' });
      if (activeDuelOf(user)) return json(res, 409, { error: 'duel_in_progress', message: 'Finish your duel before starting a solo round.' });
      const open = [...sessions.values()].find((x) => x.user === user && x.status === 'active');
      if (open) {
        if (remaining(open) > 0) return json(res, 409, { error: 'round_in_progress', message: 'You already have a round in progress.', session: state(open) });
        finish(open, 'time_up');
      }
      let e = t.entries.get(user.id);
      if (!e) { e = { user, attempts: 0, best: 0, correct: 0, bestAt: 0 }; t.entries.set(user.id, e); }
      if (e.attempts >= t.max) return json(res, 409, { error: 'no_attempts_left', message: 'You have used all your attempts in this tournament.' });
      e.attempts++;
      const sess = { id: nextSession++, user, category: t.category.slug, status: 'active', endReason: null, bank: CFG.initial, issuedAt: now(), qid: null, order: [], score: 0, streak: 0, best: 0, correct: 0, wrong: 0, xpAwarded: 0, pointsAwarded: 0, asked: new Set(), tournament: t, deadline: t.endsAt };
      issue(sess);
      sessions.set(sess.id, sess);
      return json(res, 201, { data: state(sess) });
    }
  }

  if (req.method === 'GET' && path === '/wallet') {
    if (!needAuth()) return;
    return json(res, 200, { data: { balance: user.balance ?? 0, symbol: process.env.COIN_SYMBOL || 'coins', stakes: { duel: activeStakes('duel'), room: activeStakes('room') }, fees: { duel_percent: 10, room_percent: RCFG.feePct }, history: (user.ledger ?? []).slice(0, 30) } });
  }

  if (path.startsWith('/rooms')) {
    if (!needAuth()) return;
    roomTick();
    if (req.method === 'GET' && path === '/rooms') {
      const mine = activeRoomOf(user);
      return json(res, 200, { data: {
        mine: mine ? roomSummary(mine, user) : null,
        open: rooms.filter((r) => r.status === 'open').map((r) => roomSummary(r, user)),
        recent: rooms.filter((r) => (r.status === 'settled' || r.status === 'cancelled') && r.players.some((p) => p.user === user)).slice(-5).reverse().map((r) => roomSummary(r, user)),
        stakes: activeStakes('room'), limits: { min_players: roomLimits.min, max_players: roomLimits.max }, fee_percent: RCFG.feePct, prize_shares: RCFG.shares,
      } });
    }
    if (req.method === 'POST' && path === '/rooms/join') {
      if (!walletOnly()) return;
      const stake = Number(body.stake);
      if (!activeStakes('room').includes(stake)) return json(res, 422, { error: 'invalid_stake', message: 'Pick one of the available stakes.' });
      const rcat = categories.find((c) => c.slug === body.category);
      if (!rcat) return json(res, 422, { error: 'unknown_category', message: 'That category does not exist.' });
      if (questions.filter((q) => q.category === rcat.slug && q.status === 'published').length < DCFG.minQuestions) return json(res, 422, { error: 'not_enough_questions', message: 'There are not enough questions in that category to open a room yet.' });
      if (activeRoomOf(user)) return json(res, 409, { error: 'already_in_room', message: 'You are already in a room. Finish it before joining another.' });
      if (!money.debit(user, stake, 'stake', 'Joined a room')) return json(res, 402, { error: 'insufficient_balance', message: 'Your balance is too low for this stake.' });
      if (mode === 'tournaments') { money.credit(user, stake, 'refund', 'Rooms are off'); return json(res, 409, { error: 'rooms_off', message: 'Prize rooms are switched off right now.' }); }
      let r = rooms.find((x) => x.status === 'open' && x.stake === stake && x.category.slug === rcat.slug && x.players.length < x.max && now() < x.fillEnds);
      if (!r) { r = { id: nextRoom++, stake, category: rcat, min: roomLimits.min, max: roomLimits.max, status: 'open', players: [], createdAt: now(), fillEnds: now() + RCFG.fill }; rooms.push(r); }
      r.players.push({ user, bot: false });
      if (r.players.length >= r.max) roomStart(r);
      return json(res, 201, { data: roomSummary(r, user) });
    }
    const rm = path.match(/^\/rooms\/(\d+)(?:\/(leave|play))?$/);
    const room = rm && rooms.find((x) => x.id === Number(rm[1]));
    if (!room) return json(res, 404, { message: 'Not found.' });
    if (req.method === 'GET' && !rm[2]) return json(res, 200, { data: roomSummary(room, user) });
    if (!walletOnly()) return;
    if (req.method === 'POST' && rm[2] === 'leave') {
      if (room.status !== 'open') return json(res, 409, { error: 'room_started', message: 'This room has already started, so the stake cannot be returned.' });
      const i = room.players.findIndex((p) => p.user === user);
      if (i >= 0) { room.players.splice(i, 1); money.credit(user, room.stake, 'refund', 'Left the room'); if (!room.players.some((p) => !p.bot)) room.status = 'cancelled'; }
      return json(res, 200, { data: { left: true } });
    }
    if (req.method === 'POST' && rm[2] === 'play') {
      if (!room.players.some((p) => p.user === user)) return json(res, 403, { error: 'not_in_room', message: 'You are not in this room.' });
      if (room.status !== 'running' || now() >= room.endsAt) return json(res, 409, { error: 'room_not_running', message: 'This room is not running.' });
      const e = room.t.entries.get(user.id);
      if (e.attempts >= 1) return json(res, 409, { error: 'no_attempts_left', message: 'You have used all your attempts in this tournament.' });
      e.attempts++;
      const sess = { id: nextSession++, user, category: room.category.slug, status: 'active', endReason: null, bank: CFG.initial, issuedAt: now(), qid: null, order: [], score: 0, streak: 0, best: 0, correct: 0, wrong: 0, xpAwarded: 0, pointsAwarded: 0, asked: new Set(), tournament: room.t, deadline: room.endsAt };
      issue(sess);
      sessions.set(sess.id, sess);
      return json(res, 201, { data: state(sess) });
    }
  }

  if (req.method === 'GET' && path === '/referrals') {
    if (!needAuth()) return;
    if (!walletOnly()) return;
    const mine = refLog.filter((x) => x.referrer === user);
    const friends = [...users.values()].filter((x) => x.referredBy === user);
    return json(res, 200, { data: { code: refCodeFor(user), percent: refPercent, enabled: refPercent > 0,
      stats: { friends: friends.length, earned: mine.reduce((a, x) => a + x.amount, 0), games: mine.length },
      friends: friends.map((f) => ({ username: f.username, joined_at: f.referredAt, games: mine.filter((x) => x.friend === f).length, earned: mine.filter((x) => x.friend === f).reduce((a, x) => a + x.amount, 0) })),
      recent: mine.slice(-20).reverse().map((x) => ({ amount: x.amount, source: x.type, friend: x.friend.username, created_at: x.at })) } });
  }

  if (req.method === 'GET' && path === '/settings') {
    if (!needAuth()) return;
    return json(res, 200, { data: { wallet_live: walletLive, competition_mode: mode, rooms: { min_players: roomLimits.min, max_players: roomLimits.max }, fees: { duel_percent: 10, room_percent: RCFG.feePct, tournament_percent: T_FEE_PCT }, prize_shares: [50, 30, 20], referral_percent: refPercent } });
  }

  if (path === '/admin/settings' || path === '/admin/settings/wallet' || path === '/admin/settings/rooms' || path === '/admin/settings/mode' || path === '/admin/settings/tournaments' || path === '/admin/settings/stakes' || path === '/admin/settings/referral') {
    if (!needAuth()) return;
    if (!isAdmin(user)) return json(res, 403, { error: 'forbidden', message: 'Admins only.' });
    if (req.method === 'PUT' && path === '/admin/settings/wallet') {
      walletLive = body.live === true; // answered with the full settings below, like the real API
    } else if (req.method === 'PUT' && path === '/admin/settings/mode') {
      if (!['rooms', 'tournaments', 'both'].includes(body.mode)) return invalid({ mode: ['The selected mode is invalid.'] });
      mode = body.mode;
    } else if (req.method === 'PUT' && path === '/admin/settings/stakes') {
      const kind = body.kind; const list = body.stakes;
      if (!['duel', 'room'].includes(kind) || !Array.isArray(list)) return invalid({ stakes: ['Check the stake list.'] });
      const amounts = list.map((x) => Number(x.amount));
      if (amounts.some((a) => !Number.isInteger(a) || a < 1)) return invalid({ stakes: ['Each amount must be a whole number of 1 or more.'] });
      if (new Set(amounts).size !== amounts.length) return invalid({ stakes: ['Each amount can only be listed once.'] });
      if (kind === 'room' && !list.some((x) => x.enabled !== false)) return invalid({ stakes: ['Keep at least one room stake switched on.'] });
      stakeRows[kind] = list.map((x) => ({ amount: Number(x.amount), enabled: x.enabled !== false })).sort((a, b) => a.amount - b.amount);
    } else if (req.method === 'PUT' && path === '/admin/settings/referral') {
      const pc = Number(body.percent);
      if (!Number.isInteger(pc) || pc < 0 || pc > REF_MAX) return invalid({ percent: [`Pick a whole number from 0 to ${REF_MAX}.`] });
      refPercent = pc;
    } else if (req.method === 'PUT' && path === '/admin/settings/tournaments') {
      for (const k of ['daily', 'weekly', 'monthly']) {
        const c = body[k] ?? {}; const stake = Number(c.stake), mn = Number(c.min_players), mx = Number(c.max_players ?? 0);
        if (!(stake >= 0) || !(mn >= 2) || !(mx >= 0)) return invalid({ [k]: ['Check the stake and player numbers.'] });
        if (mx > 0 && mx < mn) return invalid({ [k]: ['The player limit cannot be lower than the players needed.'] });
        tEntry[k] = { stake, min_players: mn, max_players: mx };
      }
      for (const t of tournaments) if (!t.settled && t.joined.size === 0) applyEntry(t);
    } else if (req.method === 'PUT') {
      const min = Number(body.min_players), max = Number(body.max_players);
      if (!(min >= 2 && max >= 2 && min <= 50 && max <= 50) || min > max) return invalid({ min_players: ['The minimum cannot be higher than the maximum.'] });
      roomLimits.min = min; roomLimits.max = max;
    }
    return json(res, 200, { data: { stakes: stakeRows, referral: { percent: refPercent, max_percent: REF_MAX }, tournament_entry: tEntry, tournament_fee_percent: T_FEE_PCT, wallet_live: walletLive, competition_mode: mode, rooms: { min_players: roomLimits.min, max_players: roomLimits.max, hard_min: 2, hard_max: 50 }, fees: { duel_percent: 10, room_percent: RCFG.feePct }, house_fees_total: houseFeesTotal(), rooms_open: rooms.filter((r) => r.status === 'open' || r.status === 'running').length, symbol: process.env.COIN_SYMBOL || 'coins' } });
  }

  if (path.startsWith('/duels')) {
    if (!needAuth()) return;

    if (req.method === 'POST' && path === '/duels/queue') {
      if (!walletOnly()) return;
      const cat = categories.find((c) => c.slug === body.category);
      if (!cat) return json(res, 422, { error: 'unknown_category', message: 'That category does not exist.' });
      if (activeDuelOf(user)) return json(res, 409, { error: 'duel_in_progress', message: 'You are already in a duel.' });
      const solo = [...sessions.values()].find((x) => x.user === user && x.status === 'active');
      if (solo && remaining(solo) > 0) return json(res, 409, { error: 'round_in_progress', message: 'Finish your solo round first.' });
      if (questions.filter((q) => q.category === cat.slug && q.status === 'published').length < DCFG.minQuestions) return json(res, 422, { error: 'not_enough_questions', message: 'This category does not have enough questions for a duel yet.' });
      const stake = Number(body.stake ?? 0);
      if (!activeStakes('duel').includes(stake)) return json(res, 422, { error: 'invalid_stake', message: 'Pick one of the available stakes.' });
      const old = queue.get(user.id); if (old) money.credit(user, old.stake, 'refund', 'Left the queue');
      if (!money.debit(user, stake, 'stake', 'Duel queue')) return json(res, 402, { error: 'insufficient_balance', message: 'Your balance is too low for this stake.' });
      queue.set(user.id, { user, category: cat.slug, stake, rating: user.duelRating, queuedAt: now(), lastSeen: now() });
      return json(res, 200, { data: snapshot(user) });
    }
    if (req.method === 'DELETE' && path === '/duels/queue') { const q = queue.get(user.id); if (q) money.credit(user, q.stake, 'refund', 'Left the queue'); queue.delete(user.id); return json(res, 200, { data: { queue: null, duel: null } }); }
    if (req.method === 'GET' && path === '/duels/active') return json(res, 200, { data: snapshot(user) });

    const dm = path.match(/^\/duels\/(\d+)(?:\/(answer|leave))?$/);
    if (dm) {
      const d = duels.get(Number(dm[1]));
      const me = d?.runs.find((r) => r.user === user);
      if (!me) return json(res, 404, { message: 'Not found.' });

      if (req.method === 'GET' && !dm[2]) return json(res, 200, { data: duelState(d, user) });
      if (req.method === 'POST' && dm[2] === 'leave') { refreshDuel(d); finish(me, 'quit'); return json(res, 200, { data: duelState(d, user) }); }
      if (req.method === 'POST' && dm[2] === 'answer') {
        refreshDuel(d);
        if (d.settled || me.status !== 'active') return json(res, 409, { error: 'round_over', message: 'This duel has already ended.' });
        const at = now();
        if (at < d.startsAt) return json(res, 409, { error: 'not_started', message: 'The duel has not started yet.' });
        await waitForTurn(me, Number(body.question_id));
        if (me.nextQid === Number(body.question_id) && me.qid !== Number(body.question_id)) return json(res, 409, { error: 'out_of_order', message: 'The answer before this one has not arrived yet.' });
        if (me.qid !== Number(body.question_id)) return json(res, 409, { error: 'stale_question', message: 'That is not the current question.' });
        if (!me.order.includes(Number(body.option_id))) return json(res, 422, { error: 'invalid_option', message: 'That option does not belong to this question.' });
        let rem = duelRem(me, at);
        if (rem < -CFG.grace) { finish(me, 'time_up'); return json(res, 200, { data: { result: null, duel: duelState(d, user) } }); }
        const q = questions.find((x) => x.id === me.qid);
        const correct = q.options.find((o) => o.id === Number(body.option_id)).is_correct;
        const r = applyAnswer(me, q, correct, Math.max(0, rem));
        if (r.newBank <= 0) finish(me, 'time_up');
        else if (!issueDuel(me, at)) finish(me, 'pool_exhausted');
        return json(res, 200, { data: { result: { correct, correct_option_id: q.options.find((o) => o.is_correct).id, explanation: q.explanation, points_awarded: r.points, multiplier: r.mult, sudden_death: r.sd, time_delta_ms: r.delta }, duel: duelState(d, user) } });
      }
    }
  }

  if (path.startsWith('/sessions')) {
    if (!needAuth()) return;
    const mine = [...sessions.values()].find((s) => s.user === user && s.status === 'active');

    if (req.method === 'POST' && path === '/sessions/start') {
      const cat = categories.find((c) => c.slug === body.category);
      if (!cat) return json(res, 422, { error: 'unknown_category', message: 'That category does not exist.' });
      if (activeDuelOf(user)) return json(res, 409, { error: 'duel_in_progress', message: 'Finish your duel before starting a solo round.' });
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

      const arrived = now();
      await waitForTurn(s, Number(body.question_id));
      if (s.status !== 'active') return json(res, 409, { error: 'round_over', message: 'This round has already ended.' });
      if (s.nextQid === Number(body.question_id) && s.qid !== Number(body.question_id)) return json(res, 409, { error: 'out_of_order', message: 'The answer before this one has not arrived yet.' });
      if (s.qid !== Number(body.question_id)) return json(res, 409, { error: 'stale_question', message: 'That is not the current question.' });
      if (!s.order.includes(Number(body.option_id))) return json(res, 422, { error: 'invalid_option', message: 'That option does not belong to this question.' });

      const elapsed = Math.max(0, arrived - s.issuedAt);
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
      else if (!issue(s, arrived)) finish(s, 'pool_exhausted');

      return json(res, 200, { data: { result: { correct, correct_option_id: q.options.find((o) => o.is_correct).id, explanation: q.explanation, points_awarded: points, multiplier: correct ? mult : 1, sudden_death: sd, time_delta_ms: delta }, session: state(s) } });
    }
  }
  json(res, 404, { message: 'Not found.' });
});

server.listen(PORT, () => console.log(`Mock API on http://localhost:${PORT}`));

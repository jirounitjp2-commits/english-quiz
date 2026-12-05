const KEYS = {
  stats: "quizStats",
  wrong: "wrongQuestions",
  settings: "settings",
  questionProgress: "questionProgress",
};

const EMPTY_STATS = {
  totalAnswered: 0,
  totalCorrect: 0,
  xp: 0,
  streak: 0,
  lastStudyDate: null,
};

const memoryStore = new Map();

// プライベートブラウズ等で localStorage が使えない場合は、メモリ上に保存する
const storage = {
  getItem(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return memoryStore.has(key) ? memoryStore.get(key) : null;
    }
  },
  setItem(key, value) {
    memoryStore.set(key, value);
    try {
      localStorage.setItem(key, value);
    } catch {
      // メモリ保存のみで続行する
    }
  },
};

function read(key, fallback) {
  let value = storage.getItem(key);
  let parsed = null;
  try {
    parsed = value === null ? null : JSON.parse(value);
  } catch {
    value = null;
  }
  if (value !== null) return parsed;
  if (Array.isArray(fallback)) return [...fallback];
  if (fallback && typeof fallback === "object") return { ...fallback };
  return fallback;
}

function localDate(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getStats() {
  return { ...EMPTY_STATS, ...read(KEYS.stats, EMPTY_STATS) };
}

export function saveStats(stats) {
  storage.setItem(KEYS.stats, JSON.stringify(stats));
}

export function getWrongQuestions() {
  return read(KEYS.wrong, []);
}

export function saveWrongQuestions(ids) {
  storage.setItem(KEYS.wrong, JSON.stringify([...new Set(ids)]));
}

export function getSettings() {
  return { sound: true, ...read(KEYS.settings, { sound: true }) };
}

export function saveSettings(settings) {
  storage.setItem(KEYS.settings, JSON.stringify(settings));
}

function getQuestionProgress() {
  const progress = read(KEYS.questionProgress, {});
  return progress && typeof progress === "object" && !Array.isArray(progress) ? progress : {};
}

export function getSeenQuestionIds(scope) {
  const ids = getQuestionProgress()[scope];
  return Array.isArray(ids) ? ids : [];
}

export function getSeenQuestionIdsForGrade(grade) {
  const prefix = `${grade}:`;
  return [...new Set(Object.entries(getQuestionProgress())
    .filter(([scope, ids]) => scope.startsWith(prefix) && Array.isArray(ids))
    .flatMap(([, ids]) => ids.filter((id) => typeof id === "string")))];
}

export function markQuestionSeen(scope, questionId) {
  const progress = getQuestionProgress();
  progress[scope] = [...new Set([
    ...(Array.isArray(progress[scope]) ? progress[scope] : []),
    questionId,
  ])];
  storage.setItem(KEYS.questionProgress, JSON.stringify(progress));
}

export function getLevel(xp) {
  return Math.floor(xp / 100) + 1;
}

export function recordAnswer(wasCorrect, isReview = false) {
  const stats = getStats();
  const previousLevel = getLevel(stats.xp);
  stats.totalAnswered += 1;
  if (wasCorrect) {
    stats.totalCorrect += 1;
    stats.xp += isReview ? 15 : 10;
  }

  const today = localDate();
  if (stats.lastStudyDate !== today) {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayString = localDate(yesterday);
    stats.streak = stats.lastStudyDate === yesterdayString ? stats.streak + 1 : 1;
    stats.lastStudyDate = today;
  }

  saveStats(stats);
  return { stats, leveledUp: getLevel(stats.xp) > previousLevel };
}


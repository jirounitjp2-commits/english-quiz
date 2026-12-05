import { celebrate, shake, vibrate } from "./animation.js";
import {
  QUIZ_LENGTH,
  checkAnswer,
  createGrammarQuestions,
  createQuiz,
  createVocabularyQuestions,
} from "./quizEngine.js";
import { createReviewQuestions } from "./reviewEngine.js";
import {
  getLevel,
  getGradePuzzleProgress,
  getSeenQuestionIds,
  getSettings,
  getStats,
  getWrongQuestions,
  markQuestionMastered,
  markQuestionSeen,
  recordAnswer,
  resetSeenQuestionIds,
  saveSettings,
  saveStats,
  saveWrongQuestions,
  startNextGradePuzzleRound,
} from "./storage.js";
import { speak, unlockSpeech } from "./speech.js";
import { playEffect, unlockAudio } from "./sound.js";
import { renderTextbook } from "./textbook.js";
import { textbookUnits } from "./textbook-data.js";

const $ = (selector) => document.querySelector(selector);
const WALLPAPER_LEVELS = [2, 3, 4, 5, 10];
const VOCABULARY_MODES = ["meaning", "reading", "spelling", "listening"];
const PUZZLE_PIECE_COUNT = 6;
const GRADE_PUZZLE_IMAGES = {
  1: ["grade-1-puzzle-round-1.webp", "grade-1-puzzle-round-2.webp"],
  2: ["grade-2-puzzle-round-1.webp", "grade-2-puzzle-round-2.webp"],
  3: ["grade-3-puzzle-round-1.webp", "grade-3-puzzle-round-2.webp"],
};
const elements = {
  tabs: [...document.querySelectorAll(".mode-tab")],
  gradeTabs: [...document.querySelectorAll(".grade-tab")],
  vocabModes: [...document.querySelectorAll(".vocab-mode")],
  startPanel: $("#start-panel"),
  questionPanel: $("#question-panel"),
  resultPanel: $("#result-panel"),
  startTitle: $("#start-title"),
  startDescription: $("#start-description"),
  startButton: $("#start-button"),
  startBackButton: $("#start-back-button"),
  questionBackButton: $("#question-back-button"),
  resultBackButton: $("#result-back-button"),
  questionCount: $("#question-count"),
  questionText: $("#question-text"),
  questionHint: $("#question-hint"),
  questionKicker: $("#question-kicker"),
  unitLabel: $("#unit-label"),
  progressLabel: $("#progress-label"),
  progressBar: $("#progress-bar"),
  progressTrack: $(".progress-track"),
  choices: $("#choices"),
  feedback: $("#answer-feedback"),
  nextButton: $("#next-button"),
  speakButton: $("#speak-button"),
  resultEmoji: $("#result-emoji"),
  resultTitle: $("#result-title"),
  resultScore: $("#result-score"),
  resultXp: $("#result-xp"),
  resultWallpaper: $("#result-wallpaper"),
  resultWallpaperButton: $("#result-wallpaper-button"),
  againButton: $("#again-button"),
  appMessage: $("#app-message"),
  soundToggle: $("#sound-toggle"),
  soundIcon: $("#sound-icon"),
  reviewCount: $("#review-count"),
  testButton: $("#device-test"),
  mascot: $(".mascot"),
  textbookPanel: $("#textbook-panel"),
  wallpaperCollectionButton: $("#wallpaper-collection-button"),
  wallpaperDialog: $("#wallpaper-dialog"),
  wallpaperDialogClose: $("#wallpaper-dialog-close"),
  wallpaperGrid: $("#wallpaper-grid"),
  gradeProgressOpen: $("#grade-progress-open"),
  gradeProgressDialog: $("#grade-progress-dialog"),
  gradeProgressClose: $("#grade-progress-close"),
  gradeProgressLabel: $("#grade-progress-label"),
  gradeProgressCount: $("#grade-progress-count"),
  gradeProgressPercent: $("#grade-progress-percent"),
  gradePuzzle: $("#grade-puzzle"),
  gradeProgressStatus: $("#grade-progress-status"),
  nextPuzzleRoundButton: $("#next-puzzle-round-button"),
};

const state = {
  grammar: [],
  vocabulary: [],
  allGrammar: [],
  allVocabulary: [],
  grade: 1,
  mode: "grammar",
  previousMode: null,
  vocabularyMode: "meaning",
  questions: [],
  answers: [],
  questionIndex: 0,
  correctAnswers: 0,
  sessionXp: 0,
  settings: { sound: true },
  hasAnswered: false,
  bonusAwarded: false,
  bonusXp: 0,
  bonusWallpaperLevel: null,
};

function showMessage(message, isError = false) {
  elements.appMessage.textContent = message;
  elements.appMessage.classList.toggle("is-error", isError);
}

function updateStats() {
  const stats = getStats();
  const level = getLevel(stats.xp);
  const accuracy = stats.totalAnswered
    ? Math.round((stats.totalCorrect / stats.totalAnswered) * 100)
    : null;
  $("#accuracy-value").textContent = accuracy === null ? "--%" : `${accuracy}%`;
  $("#answered-count").textContent = `${stats.totalAnswered}問チャレンジ`;
  $("#level-value").textContent = `Lv.${level}`;
  elements.wallpaperCollectionButton.setAttribute("aria-label", `レベル Lv.${level}。壁紙コレクションを開く`);
  $("#xp-value").textContent = `${stats.xp} XP`;
  $("#streak-count").textContent = stats.streak;
  elements.reviewCount.textContent = getWrongQuestions().length;
}

function getGradeQuestionIds(grade) {
  const gradeData = state.gradeData[grade];
  return [
    ...gradeData.grammar.map((question) => `grammar:${question.id}`),
    ...gradeData.vocabulary.map((word) => `vocabulary:${word.id}`),
  ];
}

function getGradePuzzleStatus(grade) {
  const questionIds = getGradeQuestionIds(grade);
  const progress = getGradePuzzleProgress(grade);
  const masteredIds = new Set(progress.masteredIds);
  const completed = questionIds.filter((questionId) => masteredIds.has(questionId)).length;
  return {
    questionIds,
    completed,
    round: progress.round,
    isComplete: questionIds.length > 0 && completed === questionIds.length,
  };
}

function isGradePuzzleComplete(grade) {
  return getGradePuzzleStatus(grade).isComplete;
}

function updateGradeProgress() {
  const { questionIds, completed, round, isComplete } = getGradePuzzleStatus(state.grade);
  const percent = questionIds.length ? (completed / questionIds.length) * 100 : 0;
  const filledPieces = Math.floor((percent / 100) * PUZZLE_PIECE_COUNT);
  const puzzleImages = GRADE_PUZZLE_IMAGES[state.grade];
  const imageRound = ((round - 1) % puzzleImages.length) + 1;

  elements.gradeProgressLabel.textContent = `中学${state.grade}年生のパズル（${round}周目）`;
  elements.gradeProgressCount.textContent = `${completed} / ${questionIds.length}問`;
  elements.gradeProgressPercent.textContent = `${Math.floor(percent)}% 正解済み`;
  elements.gradePuzzle.dataset.grade = String(state.grade);
  elements.gradePuzzle.dataset.round = String(imageRound);
  elements.gradePuzzle.setAttribute("aria-valuenow", String(Math.floor(percent)));
  elements.gradePuzzle.setAttribute(
    "aria-valuetext",
    `中学${state.grade}年生の${round}周目、${completed} / ${questionIds.length}問正解`,
  );
  elements.gradePuzzle.replaceChildren(...Array.from({ length: PUZZLE_PIECE_COUNT }, (_, index) => {
    const piece = document.createElement("span");
    piece.className = "puzzle-piece";
    piece.setAttribute("aria-hidden", "true");
    if (index < filledPieces) piece.classList.add("is-filled");
    return piece;
  }));
  elements.gradeProgressStatus.textContent = isComplete
    ? `🎉 ${round}周目クリア！画像が完成しました`
    : `あと ${questionIds.length - completed}問 正解すると完成`;
  elements.nextPuzzleRoundButton.hidden = !isComplete;
  elements.nextPuzzleRoundButton.disabled = !isComplete
    || !elements.questionPanel.hidden
    || !elements.resultPanel.hidden;
  elements.nextPuzzleRoundButton.textContent = `${round + 1}周目にチャレンジ`;
}

function openGradeProgress() {
  updateGradeProgress();
  elements.gradeProgressDialog.showModal();
}

function openWallpaperCollection() {
  const currentLevel = getLevel(getStats().xp);
  const items = WALLPAPER_LEVELS.map((level) => {
    const item = document.createElement("article");
    item.className = "wallpaper-item";
    const title = document.createElement("h3");
    title.textContent = `レベル ${level}`;
    item.append(title);

    if (level <= currentLevel) {
      const preview = document.createElement("img");
      preview.className = "wallpaper-preview";
      preview.src = `./assets/wallpaper-level-${level}.svg`;
      preview.alt = `レベル${level}の壁紙プレビュー`;
      const download = document.createElement("a");
      download.className = "wallpaper-download";
      download.href = preview.src;
      download.download = `english-quiz-wallpaper-level-${level}.svg`;
      download.textContent = "ダウンロード";
      item.append(preview, download);
    } else {
      const locked = document.createElement("div");
      locked.className = "wallpaper-preview wallpaper-locked";
      locked.textContent = "🔒";
      locked.setAttribute("aria-label", "ロック中");
      const status = document.createElement("p");
      status.className = "wallpaper-locked-label";
      status.textContent = `レベル ${level} で解放`;
      item.append(locked, status);
    }
    return item;
  });
  elements.wallpaperGrid.replaceChildren(...items);
  elements.wallpaperDialog.showModal();
}

function setMode(mode) {
  if (mode !== state.mode) state.previousMode = state.mode;
  state.mode = mode;
  elements.tabs.forEach((tab) => {
    const selected = tab.dataset.mode === mode;
    tab.classList.toggle("is-active", selected);
    tab.setAttribute("aria-selected", String(selected));
  });
  elements.textbookPanel.hidden = mode !== "textbook";
  elements.startPanel.hidden = mode === "textbook";
  elements.questionPanel.hidden = true;
  elements.resultPanel.hidden = true;
  updateGradeProgress();
  if (mode === "textbook") {
    elements.questionCount.textContent = `${textbookUnits.filter((unit) => unit.grade === state.grade).length}単元`;
    renderTextbook(
      elements.textbookPanel,
      state.grade,
      state.gradeData[state.grade].grammar,
      () => setMode(state.previousMode || "grammar"),
      () => { if (state.settings.sound) playEffect("correct"); },
    );
    showMessage("");
    return;
  }
  elements.vocabModes.forEach((button) => {
    button.closest(".vocab-modes").hidden = mode !== "vocabulary";
  });

  const descriptions = {
    grammar: ["文法クイズ", `中学${state.grade}年生の英文法にチャレンジしよう！`],
    vocabulary: ["単語クイズ", `中学${state.grade}年生の単語の意味や読み方を楽しく覚えよう！`],
    review: ["まちがい復習", "まちがえた問題にもう一度チャレンジ！"],
  };
  [elements.startTitle.textContent, elements.startDescription.textContent] = descriptions[mode];
  elements.startBackButton.disabled = !state.previousMode;
  const reviewLength = getWrongQuestions().length;
  const gradeComplete = getGradePuzzleStatus(state.grade).isComplete;
  const finishedCourse = gradeComplete && ["grammar", "vocabulary"].includes(mode);
  const noReviewQuestions = mode === "review" && reviewLength === 0;
  elements.startButton.disabled = finishedCourse || noReviewQuestions;
  elements.startButton.replaceChildren();
  elements.startButton.append(document.createTextNode(
    finishedCourse
      ? "パズル完成！次の周回へ進んでね"
      : noReviewQuestions
        ? "復習する問題はありません ✓"
        : "クイズをはじめる ",
  ));
  if (!elements.startButton.disabled) {
    const arrow = document.createElement("span");
    arrow.setAttribute("aria-hidden", "true");
    arrow.textContent = "→";
    elements.startButton.append(arrow);
  }
  elements.questionCount.textContent = mode === "review"
    ? `${reviewLength}問`
    : `全${QUIZ_LENGTH}問`;
  showMessage("");
}

function setGrade(grade) {
  state.grade = grade;
  state.grammar = state.gradeData[grade].grammar;
  state.vocabulary = state.gradeData[grade].vocabulary;
  document.body.dataset.grade = String(grade);
  if (grade === 1) {
    elements.mascot.innerHTML = '<img src="./assets/cat.webp" alt="" class="mascot-img">';
  } else {
    elements.mascot.textContent = { 2: "🐰", 3: "🦄" }[grade];
  }
  elements.gradeTabs.forEach((tab) => {
    const selected = Number(tab.dataset.grade) === grade;
    tab.classList.toggle("is-active", selected);
    tab.setAttribute("aria-pressed", String(selected));
  });
  setMode(state.mode);
}

function getQuizScope() {
  const mode = state.mode === "vocabulary" ? state.vocabularyMode : state.mode;
  return `${state.grade}:${mode}`;
}

function getMasteryId(question) {
  if (question.kind === "grammar") return question.id;
  if (question.kind === "vocabulary") return `vocabulary:${question.id.split(":").pop()}`;
  return null;
}

function getQuestionGrade(question) {
  for (const [grade, gradeData] of Object.entries(state.gradeData)) {
    if (question.kind === "grammar") {
      const questionId = question.id.slice("grammar:".length);
      if (gradeData.grammar.some((item) => String(item.id) === questionId)) return Number(grade);
    }
    if (question.kind === "vocabulary") {
      const wordId = question.id.split(":").pop();
      if (gradeData.vocabulary.some((word) => String(word.id) === wordId)) return Number(grade);
    }
  }
  return null;
}

function createNonRepeatingQuiz(questions, scope) {
  if (questions.length === 0) return [];
  const seenIds = getSeenQuestionIds(scope);
  const unseenQuestions = questions.filter((question) => !seenIds.includes(question.id));
  if (unseenQuestions.length === 0) {
    resetSeenQuestionIds(scope);
    return createQuiz(questions);
  }
  return createQuiz(unseenQuestions);
}

function buildQuestionSet() {
  const masteredIds = new Set(getGradePuzzleProgress(state.grade).masteredIds);
  const scope = getQuizScope();
  if (state.mode === "grammar") {
    const questions = createGrammarQuestions(state.grammar)
      .filter((question) => !masteredIds.has(question.id));
    return createNonRepeatingQuiz(questions, scope);
  }
  if (state.mode === "vocabulary") {
    const words = state.vocabulary.filter((word) => !masteredIds.has(`vocabulary:${word.id}`));
    return createNonRepeatingQuiz(createVocabularyQuestions(words, state.vocabularyMode), scope);
  }
  return createReviewQuestions(state.allGrammar, state.allVocabulary, getWrongQuestions());
}

function startQuiz() {
  state.questions = buildQuestionSet();
  if (state.questions.length === 0) {
    showMessage("出題できる問題がありません。データを確認してください。", true);
    return;
  }
  elements.questionCount.textContent = `全${state.questions.length}問`;
  state.questionIndex = 0;
  state.answers = Array(state.questions.length).fill(null);
  state.correctAnswers = 0;
  state.sessionXp = 0;
  state.bonusAwarded = false;
  state.bonusXp = 0;
  state.bonusWallpaperLevel = null;
  elements.startPanel.hidden = true;
  elements.resultPanel.hidden = true;
  elements.questionPanel.hidden = false;
  renderQuestion();
}

function renderQuestion() {
  const question = state.questions[state.questionIndex];
  const previousAnswer = state.answers[state.questionIndex];
  state.hasAnswered = Boolean(previousAnswer);
  elements.questionBackButton.textContent = state.questionIndex > 0
    ? "← 前の問題へ"
    : "← クイズメニューへ";
  elements.progressLabel.textContent = `${state.questionIndex + 1} / ${state.questions.length}`;
  elements.questionKicker.textContent = `QUESTION ${String(state.questionIndex + 1).padStart(2, "0")}`;
  elements.unitLabel.textContent = question.kind === "grammar"
    ? question.unit
    : ({ meaning: "意味", reading: "読み方", spelling: "つづり", listening: "リスニング" }[question.unit] || "復習");
  elements.questionText.textContent = question.prompt;
  elements.questionHint.textContent = question.hint;
  elements.progressBar.style.width = `${(state.questionIndex / state.questions.length) * 100}%`;
  elements.progressTrack.setAttribute("aria-valuemax", String(state.questions.length));
  elements.progressTrack.setAttribute("aria-valuenow", String(state.questionIndex));
  elements.choices.replaceChildren();
  elements.feedback.hidden = true;
  elements.nextButton.hidden = true;
  elements.speakButton.hidden = !question.speechText;
  elements.speakButton.setAttribute(
    "aria-label",
    question.unit === "listening" ? "単語をもう一度聞く" : "問題を読み上げる",
  );

  question.choices.forEach((choice, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "choice-button";
    button.dataset.answer = choice;
    const letter = document.createElement("span");
    letter.className = "choice-letter";
    letter.textContent = String.fromCharCode(65 + index);
    const text = document.createElement("span");
    text.className = "choice-text";
    text.textContent = choice;
    button.append(letter, text);
    if (previousAnswer) {
      button.disabled = true;
      if (choice === previousAnswer.answer) {
        button.classList.add(previousAnswer.correct ? "is-correct" : "is-wrong");
      }
      if (choice === question.answer) button.classList.add("show-correct");
    } else {
      button.addEventListener("click", () => submitAnswer(choice, button));
    }
    elements.choices.append(button);
  });

  if (previousAnswer) {
    renderAnswerFeedback(
      question,
      previousAnswer.answer,
      previousAnswer.correct,
      previousAnswer.leveledUp,
      previousAnswer.wallpaperLevel,
    );
    elements.nextButton.hidden = false;
    elements.nextButton.textContent = state.questionIndex + 1 === state.questions.length
      ? "結果を見る →"
      : "次の問題へ →";
  }

  if (question.unit === "listening" && state.settings.sound) playQuestionAudio();
}

function renderAnswerFeedback(question, answer, correct, leveledUp = false, wallpaperLevel = null) {
  elements.feedback.hidden = false;
  elements.feedback.className = `answer-feedback ${correct ? "is-correct" : "is-wrong"}`;
  const feedbackTitle = document.createElement("strong");
  feedbackTitle.textContent = correct ? "🎉 正解！すばらしい！" : "😢 おしい！もう一度おぼえよう";
  elements.feedback.replaceChildren(feedbackTitle);
  if (!correct) {
    const answerLine = document.createElement("span");
    answerLine.className = "feedback-answer";
    answerLine.textContent = `あなたの答え：${answer}　→　正解：${question.answer}`;
    elements.feedback.append(answerLine);
  }
  if (question.explanation) {
    const explanation = document.createElement("span");
    explanation.className = "feedback-explanation";
    explanation.textContent = `💡 ${question.explanation}`;
    elements.feedback.append(explanation);
  }
  if (question.example) {
    const example = document.createElement("span");
    example.className = "feedback-example";
    example.textContent = `📝 例文：${question.example}`;
    elements.feedback.append(example);
  }
  if (leveledUp) {
    const levelUp = document.createElement("span");
    levelUp.className = "level-up";
    levelUp.textContent = "⭐ レベルアップ！";
    elements.feedback.append(levelUp);
    if (WALLPAPER_LEVELS.includes(wallpaperLevel)) {
      const reward = document.createElement("button");
      reward.className = "wallpaper-reward-button";
      reward.type = "button";
      reward.textContent = `🎁 レベル${wallpaperLevel}の壁紙をゲット！`;
      reward.addEventListener("click", openWallpaperCollection);
      elements.feedback.append(reward);
    }
  }
}

function playQuestionAudio() {
  const question = state.questions[state.questionIndex];
  if (!question?.speechText) return;
  speak(question.speechText, {
    onError: () => showMessage("音声を再生できませんでした。端末の音量・マナーモードを確認してね。", true),
  });
  showMessage("");
}

function submitAnswer(answer, selectedButton) {
  if (state.hasAnswered) return;
  state.hasAnswered = true;
  const question = state.questions[state.questionIndex];
  const correct = checkAnswer(question, answer);
  const isReview = state.mode === "review";
  const questionGrade = getQuestionGrade(question);

  try {
    const result = recordAnswer(correct, isReview);
    state.answers[state.questionIndex] = {
      answer,
      correct,
      leveledUp: result.leveledUp,
      wallpaperLevel: result.leveledUp ? getLevel(result.stats.xp) : null,
    };
    state.sessionXp += correct ? (isReview ? 15 : 10) : 0;
    const wrongIds = getWrongQuestions();
    const wrongIdsToRemove = new Set([question.id]);
    if (correct && question.kind === "vocabulary") {
      const wordId = question.id.split(":").pop();
      VOCABULARY_MODES.forEach((mode) => wrongIdsToRemove.add(`vocabulary:${mode}:${wordId}`));
    }
    saveWrongQuestions(correct
      ? wrongIds.filter((id) => !wrongIdsToRemove.has(id))
      : [...wrongIds, question.id]);
    if (questionGrade !== null) {
      const scopeMode = question.kind === "grammar" ? "grammar" : question.unit;
      markQuestionSeen(`${questionGrade}:${scopeMode}`, question.id);
      if (correct) markQuestionMastered(questionGrade, getMasteryId(question));
      if (questionGrade === state.grade) updateGradeProgress();
    }
    if (correct) state.correctAnswers += 1;
    updateStats();
    selectedButton.classList.add(correct ? "is-correct" : "is-wrong");
    if (correct) {
      celebrate(selectedButton);
      vibrate([60, 40, 60]);
      if (state.settings.sound) playEffect("correct");
    } else {
      shake(selectedButton);
      if (state.settings.sound) playEffect("wrong");
    }

    [...elements.choices.children].forEach((button) => {
      button.disabled = true;
      if (button.dataset.answer === question.answer) button.classList.add("show-correct");
    });

    renderAnswerFeedback(
      question,
      answer,
      correct,
      result.leveledUp,
      result.leveledUp ? getLevel(result.stats.xp) : null,
    );
    elements.nextButton.hidden = false;
    elements.nextButton.textContent = state.questionIndex + 1 === state.questions.length
      ? "結果を見る →"
      : "次の問題へ →";
    showMessage("");
  } catch (error) {
    [...elements.choices.children].forEach((button) => { button.disabled = true; });
    showMessage(`学習データを保存できませんでした: ${error.message}`, true);
  }
}

// 更新による再読み込みは1セッションに1回だけにする
function consumeReloadFlag() {
  try {
    if (sessionStorage.getItem("swReloaded")) return true;
    sessionStorage.setItem("swReloaded", "1");
  } catch {
    return true;
  }
  return false;
}

function runDeviceTest() {
  const results = [];
  const soundOk = playEffect("clear");
  results.push(soundOk ? "効果音：再生しました（聞こえない場合はマナーモードと音量を確認）" : "効果音：この端末では使えません");
  try {
    speak("hello", {
      onError: () => showMessage("読み上げ：再生に失敗しました。音量・マナーモードを確認してね。", true),
    });
    results.push("読み上げ：「hello」を再生しました（聞こえない場合はマナーモードと音量を確認）");
  } catch (error) {
    results.push(`読み上げ：${error.message}`);
  }
  const canVibrate = typeof navigator.vibrate === "function";
  if (canVibrate) vibrate([200, 100, 200]);
  results.push(canVibrate ? "バイブ：送信しました（機種や設定によっては振動しません）" : "バイブ：このブラウザーは非対応です（iPhoneのSafariは非対応）");
  showMessage(results.join(" ／ "));
}

function showResults() {
  elements.resultWallpaper.hidden = true;
  const perfect = state.correctAnswers === state.questions.length;
  let bonus = state.bonusXp;
  if (perfect && state.questions.length > 0 && !state.bonusAwarded) {
    try {
      const stats = getStats();
      const previousLevel = getLevel(stats.xp);
      stats.xp += 50;
      saveStats(stats);
      bonus = 50;
      state.bonusAwarded = true;
      state.bonusXp = bonus;
      updateStats();
      const newLevel = getLevel(stats.xp);
      if (newLevel > previousLevel && WALLPAPER_LEVELS.includes(newLevel)) {
        state.bonusWallpaperLevel = newLevel;
      }
    } catch (error) {
      showMessage(`ボーナスXPを保存できませんでした: ${error.message}`, true);
    }
  }
  if (state.bonusWallpaperLevel !== null) {
    elements.resultWallpaper.hidden = false;
    elements.resultWallpaperButton.textContent = `🎁 レベル${state.bonusWallpaperLevel}の壁紙をゲット！`;
  }
  elements.questionPanel.hidden = true;
  elements.resultPanel.hidden = false;
  updateGradeProgress();
  elements.resultEmoji.textContent = perfect ? "🏆" : state.correctAnswers >= state.questions.length / 2 ? "🎉" : "🌱";
  elements.resultTitle.textContent = perfect ? "全問正解！すごいね！" : "よくがんばったね！";
  elements.resultScore.textContent = `${state.questions.length}問中 ${state.correctAnswers}問正解`;
  elements.resultXp.textContent = `今回の獲得 XP：${state.sessionXp + bonus} XP`;
  const puzzleComplete = isGradePuzzleComplete(state.grade);
  const againLabel = document.createElement("span");
  againLabel.setAttribute("aria-hidden", "true");
  againLabel.textContent = puzzleComplete ? "→" : "↻";
  elements.againButton.replaceChildren(
    document.createTextNode(puzzleComplete ? "パズルを確認する " : "もう一度チャレンジ "),
    againLabel,
  );
  elements.progressBar.style.width = "100%";
  vibrate(perfect ? [100, 50, 100, 50, 100, 50, 250] : [80, 50, 80]);
  if (state.settings.sound) playEffect(perfect ? "perfect" : "clear");
  elements.progressTrack.setAttribute("aria-valuenow", String(state.questions.length));
}

function nextQuestion() {
  if (!state.hasAnswered) return;
  if (state.questionIndex + 1 >= state.questions.length) {
    showResults();
    return;
  }

  state.questionIndex += 1;
  renderQuestion();
}

function goBackFromQuestion() {
  if (state.questionIndex > 0) {
    state.questionIndex -= 1;
    renderQuestion();
    return;
  }
  elements.questionPanel.hidden = true;
  elements.startPanel.hidden = false;
  updateGradeProgress();
}

function goBackFromResults() {
  elements.resultPanel.hidden = true;
  elements.questionPanel.hidden = false;
  updateGradeProgress();
}

async function initialize() {
  try {
    const grades = [1, 2, 3];
    const suffix = (grade) => (grade === 1 ? "" : String(grade));
    const responses = await Promise.all(grades.flatMap((grade) => [
      fetch(`./data/grammar${suffix(grade)}.json`),
      fetch(`./data/vocabulary${suffix(grade)}.json`),
    ]));
    if (responses.some((response) => !response.ok)) {
      throw new Error("問題データを読み込めませんでした。");
    }
    const loaded = await Promise.all(responses.map((response) => response.json()));
    state.gradeData = {};
    grades.forEach((grade, index) => {
      state.gradeData[grade] = { grammar: loaded[index * 2], vocabulary: loaded[index * 2 + 1] };
    });
    state.allGrammar = grades.flatMap((grade) => state.gradeData[grade].grammar);
    state.allVocabulary = grades.flatMap((grade) => state.gradeData[grade].vocabulary);
    state.settings = getSettings();
    elements.soundIcon.textContent = state.settings.sound ? "🔊" : "🔈";
    elements.soundToggle.setAttribute("aria-label", state.settings.sound ? "音声をオフにする" : "音声をオンにする");
    updateStats();
    setGrade(1);
    elements.gradeTabs.forEach((tab) => tab.addEventListener("click", () => setGrade(Number(tab.dataset.grade))));
    elements.startButton.addEventListener("click", startQuiz);
    elements.startBackButton.addEventListener("click", () => {
      if (state.previousMode) setMode(state.previousMode);
    });
    elements.questionBackButton.addEventListener("click", goBackFromQuestion);
    elements.resultBackButton.addEventListener("click", goBackFromResults);
    elements.nextButton.addEventListener("click", nextQuestion);
    elements.againButton.addEventListener("click", () => {
      if (isGradePuzzleComplete(state.grade)) {
        setMode(state.mode);
        return;
      }
      elements.resultPanel.hidden = true;
      elements.startPanel.hidden = false;
      startQuiz();
    });
    elements.nextPuzzleRoundButton.addEventListener("click", () => {
      startNextGradePuzzleRound(state.grade);
      setMode(state.mode);
      showMessage(`中学${state.grade}年生の${getGradePuzzleProgress(state.grade).round}周目を始めよう！`);
    });
    elements.wallpaperCollectionButton.addEventListener("click", openWallpaperCollection);
    elements.wallpaperDialogClose.addEventListener("click", () => elements.wallpaperDialog.close());
    elements.resultWallpaperButton.addEventListener("click", openWallpaperCollection);
    elements.gradeProgressOpen.addEventListener("click", openGradeProgress);
    elements.gradeProgressClose.addEventListener("click", () => elements.gradeProgressDialog.close());
    elements.tabs.forEach((tab) => tab.addEventListener("click", () => setMode(tab.dataset.mode)));
    elements.vocabModes.forEach((button) => {
      button.addEventListener("click", () => {
        state.vocabularyMode = button.dataset.vocabMode;
        elements.vocabModes.forEach((modeButton) => {
          const active = modeButton === button;
          modeButton.classList.toggle("is-active", active);
          modeButton.setAttribute("aria-pressed", String(active));
        });
      });
    });
    document.addEventListener("pointerdown", () => { unlockSpeech(); unlockAudio(); }, { once: true });
    elements.testButton.addEventListener("click", runDeviceTest);
    elements.speakButton.addEventListener("click", playQuestionAudio);
    elements.soundToggle.addEventListener("click", () => {
      try {
        state.settings.sound = !state.settings.sound;
        saveSettings(state.settings);
        elements.soundIcon.textContent = state.settings.sound ? "🔊" : "🔈";
        elements.soundToggle.setAttribute("aria-label", state.settings.sound ? "音声をオフにする" : "音声をオンにする");
        showMessage(state.settings.sound ? "音声をオンにしました。" : "音声をオフにしました。");
      } catch (error) {
        showMessage(`設定を保存できませんでした: ${error.message}`, true);
      }
    });
    if ("serviceWorker" in navigator && location.protocol !== "file:") {
      // 古い版が動いていた場合、新しい版に切り替わったら一度だけ読み込み直す
      const hadController = Boolean(navigator.serviceWorker.controller);
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (hadController && !elements.startPanel.hidden && !consumeReloadFlag()) location.reload();
      });
      navigator.serviceWorker.register("./sw.js").catch((error) => {
        showMessage(`オフライン機能を有効にできませんでした: ${error.message}`, true);
      });
    }
  } catch (error) {
    showMessage(`アプリを起動できませんでした: ${error.message}`, true);
    elements.startButton.disabled = true;
  }
}

initialize();
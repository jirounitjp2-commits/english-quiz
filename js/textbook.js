import { textbookUnits } from "./textbook-data.js";
import { getTextbookMasteredUnitIds, setTextbookUnitMastered } from "./storage.js";

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function button(text, onClick, className = "textbook-button") {
  const element = node("button", className, text);
  element.type = "button";
  element.addEventListener("click", onClick);
  return element;
}

function heading(panel, title) {
  const element = node("h3", "", title);
  element.tabIndex = -1;
  panel.append(element);
  return element;
}

export function renderTextbook(panel, grade, grammar, onBack, onCorrect) {
  panel.replaceChildren();
  const units = textbookUnits.filter((unit) => unit.grade === grade);
  panel.append(button("← 前の画面へ", onBack, "textbook-back"));
  heading(panel, `中学${grade}年の参考書`);
  if (units.length === 0) {
    panel.append(node("p", "", "この学年の参考書はまだありません。"));
    return;
  }
  panel.append(node("p", "textbook-intro", "気になるところから読んでみよう！ポイントを見たら、クイズに挑戦！"));
  const validUnitIds = new Set(units.map((unit) => unit.id));
  const masteredIds = new Set(getTextbookMasteredUnitIds(grade).filter((id) => validUnitIds.has(id)));
  const progress = node("section", "textbook-progress-summary");
  progress.setAttribute("aria-label", "参考書の学習状況");
  const progressLabel = node("p", "textbook-progress-label", `${masteredIds.size} / ${units.length} 単元を覚えた`);
  const progressBar = node("progress", "textbook-progress-bar");
  progressBar.max = units.length;
  progressBar.value = masteredIds.size;
  progressBar.setAttribute("aria-label", "覚えた単元数");
  progress.append(progressLabel, progressBar);
  panel.append(progress);
  const search = node("input", "textbook-search");
  search.type = "search";
  search.placeholder = "単元名やキーワードで検索";
  search.setAttribute("aria-label", "参考書の単元を検索");
  panel.append(search);
  const filters = node("div", "textbook-filters");
  filters.setAttribute("role", "group");
  filters.setAttribute("aria-label", "単元の表示条件");
  const list = node("div", "textbook-list");
  let filter = "all";
  const filterButtons = [
    ["all", "すべて"],
    ["unmastered", "これから"],
    ["mastered", "覚えた"],
  ].map(([value, label]) => {
    const filterButton = button(label, () => {
      filter = value;
      filterButtons.forEach(([buttonValue, element]) => {
        element.setAttribute("aria-pressed", String(buttonValue === filter));
      });
      updateList();
    }, "textbook-filter");
    filterButton.setAttribute("aria-pressed", String(value === filter));
    return [value, filterButton];
  });
  filters.append(...filterButtons.map(([, element]) => element));
  panel.append(filters, list);

  function updateList() {
    const query = search.value.trim().toLocaleLowerCase();
    const visibleUnits = units.filter((unit) => {
      const isMastered = masteredIds.has(unit.id);
      const matchesFilter = filter === "all"
        || (filter === "mastered" ? isMastered : !isMastered);
      const matchesQuery = `${unit.title} ${unit.summary}`.toLocaleLowerCase().includes(query);
      return matchesFilter && matchesQuery;
    });
    const items = visibleUnits.map((unit) => {
      const index = units.indexOf(unit);
      const unitButton = button("", () => showUnit(panel, unit, grammar, onBack, onCorrect));
      unitButton.append(node("span", "textbook-unit-icon", unit.icon));
      const text = node("span", "textbook-unit-text");
      text.append(node("span", "textbook-unit-title", `${String(index + 1).padStart(2, "0")}　${unit.title}`));
      text.append(node("span", "textbook-summary", unit.summary));
      if (masteredIds.has(unit.id)) {
        text.append(node("span", "textbook-mastered-badge", "✓ 覚えた"));
      }
      unitButton.append(text);
      return unitButton;
    });
    list.replaceChildren(...items);
    if (!items.length) list.append(node("p", "textbook-empty", "見つかる単元がありません。検索や表示条件を変えてみてね。"));
  }

  search.addEventListener("input", updateList);
  updateList();
}

function showUnit(panel, unit, grammar, onBack, onCorrect) {
  panel.replaceChildren();
  panel.append(button(
    "← 単元をえらび直す",
    () => renderTextbook(panel, unit.grade, grammar, onBack, onCorrect),
    "textbook-back",
  ));
  panel.append(node("p", "textbook-unit-label", `中学${unit.grade}年のレッスン`));
  const title = heading(panel, unit.title);
  const takeaway = node("div", "textbook-takeaway");
  takeaway.append(node("strong", "", "今日の一言"), node("p", "", unit.summary));
  panel.append(takeaway);
  const isMastered = getTextbookMasteredUnitIds(unit.grade).includes(unit.id);
  const masteryStatus = node("p", "textbook-mastery-status");
  masteryStatus.setAttribute("role", "status");
  masteryStatus.textContent = isMastered
    ? "この単元は「覚えた」に記録されています。"
    : "何も見ずに説明できたら、「覚えた」にしよう。";
  const masteryButton = button(
    isMastered ? "✓ 覚えた（タップで取り消す）" : "□ 覚えた！",
    () => {
      const nextMastered = masteryButton.getAttribute("aria-pressed") !== "true";
      setTextbookUnitMastered(unit.grade, unit.id, nextMastered);
      masteryButton.setAttribute("aria-pressed", String(nextMastered));
      masteryButton.textContent = nextMastered ? "✓ 覚えた（タップで取り消す）" : "□ 覚えた！";
      masteryButton.classList.toggle("is-mastered", nextMastered);
      masteryStatus.textContent = nextMastered
        ? "覚えた単元に記録しました。"
        : "記録を取り消しました。";
    },
    "textbook-mastery-button",
  );
  masteryButton.setAttribute("aria-pressed", String(isMastered));
  masteryButton.classList.toggle("is-mastered", isMastered);
  panel.append(masteryButton, masteryStatus);
  panel.append(node("p", "textbook-recall-instruction", "覚えるコツ：まず頭の中で答えを思い出してから、カードをタップして確認しよう。"));
  const sections = [
    ["まずはここをおぼえよう", unit.points, "textbook-points"],
    ["テストで気をつけよう", unit.tips, "textbook-tips"],
  ];
  sections.forEach(([label, items, className]) => {
    const section = node("section", `textbook-section ${className}`);
    section.append(node("h4", "", label));
    items.forEach((item, index) => {
      const card = node("details", "textbook-card textbook-point");
      const prompt = node("summary", "textbook-point-prompt");
      const number = node("span", "textbook-number", String(index + 1));
      number.setAttribute("aria-hidden", "true");
      prompt.append(number, node("span", "", `ポイント ${index + 1} を思い出す`));
      card.append(prompt);
      const answer = node("div", "textbook-point-answer");
      answer.append(node("p", "", item));
      card.append(answer);
      section.append(card);
    });
    panel.append(section);
  });
  const questions = grammar.filter((question) => question.unit === unit.quizUnit);
  const practice = node("section", "textbook-section");
  practice.append(node("h4", "", "問題にチャレンジ"));
  const checkQuestions = questions.slice(0, Math.min(2, questions.length));
  const testQuestions = questions.length > 2 ? questions.slice(2) : questions;
  practice.append(node("p", "textbook-intro", "まずは確認問題！終わったら単元テストにも挑戦してみよう。結果は成績や復習リストには記録されないよ。"));
  practice.append(button(`🌱 確認問題（${checkQuestions.length}問）`, () => showTest(panel, unit, grammar, checkQuestions, "確認問題", onBack, onCorrect)));
  practice.append(button(`🏆 単元テスト（${testQuestions.length}問）`, () => showTest(panel, unit, grammar, testQuestions, "単元テスト", onBack, onCorrect)));
  panel.append(practice);
  title.focus();
}

function showTest(panel, unit, grammar, questions, label, onBack, onCorrect) {
  if (!questions.length) {
    panel.append(node("p", "textbook-error", "問題データがありません。"));
    return;
  }
  let index = 0;
  let correct = 0;
  function render() {
    panel.replaceChildren();
    panel.append(button("← 単元にもどる", () => showUnit(panel, unit, grammar, onBack, onCorrect), "textbook-back"));
    const title = heading(panel, `${unit.title}：${label}`);
    const question = questions[index];
    panel.append(node("p", "textbook-progress", `${index + 1} / ${questions.length}`));
    panel.append(node("p", "textbook-card textbook-question", question.question));
    const choices = node("div", "choices");
    const feedback = node("div", "answer-feedback");
    feedback.hidden = true;
    feedback.setAttribute("role", "status");
    const next = button(index === questions.length - 1 ? "結果を見る →" : "次の問題へ →", () => {
      index += 1;
      if (index < questions.length) {
        render();
      } else {
        panel.replaceChildren();
        panel.append(button("← 単元にもどる", () => showUnit(panel, unit, grammar, onBack, onCorrect), "textbook-back"));
        const result = heading(panel, `${label}の結果`);
        panel.append(node("p", "textbook-card", `${questions.length}問中 ${correct}問正解！`));
        panel.append(button("もう一度挑戦", () => showTest(panel, unit, grammar, questions, label, onBack, onCorrect), "primary-button"));
        result.focus();
      }
    }, "primary-button next-button");
    next.hidden = true;
    question.choices.forEach((choice, choiceIndex) => {
      const option = button(choice, () => {
        const isCorrect = choiceIndex === question.answer;
        if (isCorrect) {
          correct += 1;
          onCorrect();
        }
        [...choices.children].forEach((item, i) => {
          item.disabled = true;
          if (i === question.answer) item.classList.add("show-correct");
        });
        if (!isCorrect) option.classList.add("is-wrong");
        feedback.className = `answer-feedback ${isCorrect ? "is-correct" : "is-wrong"}`;
        feedback.append(node("strong", "", isCorrect ? "正解！" : `正解：${question.choices[question.answer]}`));
        feedback.append(node("span", "", question.explanation));
        feedback.hidden = false;
        next.hidden = false;
      }, "choice-button");
      choices.append(option);
    });
    panel.append(choices, feedback, next);
    title.focus();
  }
  render();
}

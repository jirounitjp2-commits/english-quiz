import { textbookUnits } from "./textbook-data.js";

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
  panel.append(node("p", "textbook-notice", `クイズにある${units.length}単元を掲載中。1つずつマスターしよう！`));
  const list = node("div", "textbook-list");
  units.forEach((unit, index) => {
    const unitButton = button("", () => showUnit(panel, unit, grammar, onBack, onCorrect));
    unitButton.append(node("span", "textbook-unit-icon", unit.icon));
    const text = node("span", "textbook-unit-text");
    text.append(node("span", "textbook-unit-title", `${String(index + 1).padStart(2, "0")}　${unit.title}`));
    text.append(node("span", "textbook-summary", unit.summary));
    unitButton.append(text);
    list.append(unitButton);
  });
  panel.append(list);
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
  const sections = [
    ["まずはここをおぼえよう", unit.points, "textbook-points"],
    ["テストで気をつけよう", unit.tips, "textbook-tips"],
  ];
  sections.forEach(([label, items, className]) => {
    const section = node("section", `textbook-section ${className}`);
    section.append(node("h4", "", label));
    items.forEach((item, index) => {
      const card = node("div", "textbook-card textbook-point");
      const number = node("span", "textbook-number", String(index + 1));
      number.setAttribute("aria-hidden", "true");
      card.append(number, node("p", "", item));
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

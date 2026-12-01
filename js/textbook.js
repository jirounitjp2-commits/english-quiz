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

export function renderTextbook(panel, grade, grammar) {
  panel.replaceChildren();
  heading(panel, "参考書モード");
  if (grade !== 1) {
    panel.append(node("p", "", "参考書は中1向けです。中1を選んでね。"));
    return;
  }
  panel.append(node("p", "textbook-intro", "気になる単元を選ぼう。解説と例文を読んだら、問題にチャレンジ！"));
  panel.append(node("p", "textbook-notice", "現在は be動詞・一般動詞・三人称単数現在の3単元を収録しています。ほかの中1単元は未収録です。"));
  const list = node("div", "textbook-list");
  textbookUnits.forEach((unit) => {
    list.append(button(`${unit.title}　→`, () => showUnit(panel, unit, grammar)));
  });
  panel.append(list);
}

function showUnit(panel, unit, grammar) {
  panel.replaceChildren();
  panel.append(button("← 単元一覧へ", () => renderTextbook(panel, 1, grammar), "textbook-back"));
  const title = heading(panel, unit.title);
  const sections = [
    ["ポイント解説", unit.points],
    ["テスト頻出事項", unit.tips],
  ];
  sections.forEach(([label, items]) => {
    const section = node("section", "textbook-section");
    section.append(node("h4", "", label));
    items.forEach((item) => section.append(node("p", "textbook-card", item)));
    panel.append(section);
  });
  const examples = node("section", "textbook-section");
  examples.append(node("h4", "", `例文と和訳（${unit.examples.length}）`));
  unit.examples.forEach(([english, japanese], index) => {
    const card = node("article", "textbook-card textbook-example");
    card.append(node("span", "textbook-number", String(index + 1)), node("p", "textbook-english", english), node("p", "", japanese));
    examples.append(card);
  });
  panel.append(examples);
  const questions = grammar.filter((question) => question.unit === unit.quizUnit);
  const practice = node("section", "textbook-section");
  practice.append(node("h4", "", "問題にチャレンジ"));
  practice.append(node("p", "", "確認問題と単元テストは別の問題です。成績・復習リストには記録されません。"));
  practice.append(button(`確認問題（${Math.min(2, questions.length)}問）`, () => showTest(panel, unit, grammar, questions.slice(0, 2), "確認問題")));
  practice.append(button(`単元テスト（${Math.max(0, questions.length - 2)}問）`, () => showTest(panel, unit, grammar, questions.slice(2), "単元テスト")));
  panel.append(practice);
  title.focus();
}

function showTest(panel, unit, grammar, questions, label) {
  if (!questions.length) {
    panel.append(node("p", "textbook-error", "問題データがありません。"));
    return;
  }
  let index = 0;
  let correct = 0;
  function render() {
    panel.replaceChildren();
    panel.append(button("← 単元に戻る", () => showUnit(panel, unit, grammar), "textbook-back"));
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
        panel.append(button("← 単元に戻る", () => showUnit(panel, unit, grammar), "textbook-back"));
        const result = heading(panel, `${label}の結果`);
        panel.append(node("p", "textbook-card", `${questions.length}問中 ${correct}問正解！`));
        panel.append(button("もう一度挑戦", () => showTest(panel, unit, grammar, questions, label), "primary-button"));
        result.focus();
      }
    }, "primary-button next-button");
    next.hidden = true;
    question.choices.forEach((choice, choiceIndex) => {
      const option = button(choice, () => {
        const isCorrect = choiceIndex === question.answer;
        if (isCorrect) correct += 1;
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

export const QUIZ_LENGTH = 5;

export function shuffle(items) {
  const shuffled = [...items];
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

function getEditDistance(left, right) {
  const previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let leftIndex = 1; leftIndex <= left.length; leftIndex += 1) {
    const current = [leftIndex];
    for (let rightIndex = 1; rightIndex <= right.length; rightIndex += 1) {
      current[rightIndex] = Math.min(
        current[rightIndex - 1] + 1,
        previous[rightIndex] + 1,
        previous[rightIndex - 1] + (left[leftIndex - 1] === right[rightIndex - 1] ? 0 : 1),
      );
    }
    previous.splice(0, previous.length, ...current);
  }
  return previous[right.length];
}

function getListeningDistractors(word, words) {
  const normalizeReading = (reading) => reading.replace(/[\s・]/g, "");
  const correctReading = normalizeReading(word.reading || word.word);
  return shuffle(words)
    .filter((candidate) => candidate.id !== word.id)
    .map((candidate) => ({
      answer: candidate.word,
      reading: normalizeReading(candidate.reading || candidate.word),
    }))
    .filter((candidate) => candidate.reading !== correctReading)
    .map((candidate) => ({
      answer: candidate.answer,
      distance: getEditDistance(correctReading, candidate.reading)
        / Math.max(correctReading.length, candidate.reading.length, 1),
    }))
    .sort((left, right) => left.distance - right.distance)
    .slice(0, 3)
    .map((candidate) => candidate.answer);
}

export function createVocabularyQuestions(words, mode) {
  const definitions = {
    meaning: { prompt: (word) => word.word, answer: (word) => word.meaning, hint: "この英単語の意味は？" },
    reading: { prompt: (word) => word.word, answer: (word) => word.reading, hint: "この英単語の読み方は？" },
    spelling: { prompt: (word) => word.meaning, answer: (word) => word.word, hint: "英語でどう書くかな？" },
    listening: {
      prompt: () => "音声を聞いて、聞こえた単語を選ぼう",
      answer: (word) => word.word,
      hint: "ボタンを押すともう一度聞けるよ",
    },
  };
  const definition = definitions[mode];
  if (!definition) throw new Error(`Unknown vocabulary mode: ${mode}`);

  return words.map((word) => {
    const correct = definition.answer(word);
    const distractors = mode === "listening"
      ? getListeningDistractors(word, words)
      : shuffle(words.filter((candidate) => candidate.id !== word.id))
        .map(definition.answer)
        .filter((answer, index, answers) => answer !== correct && answers.indexOf(answer) === index)
        .slice(0, 3);
    return {
      id: `vocabulary:${mode}:${word.id}`,
      kind: "vocabulary",
      unit: mode,
      prompt: definition.prompt(word),
      hint: definition.hint,
      answer: correct,
      choices: shuffle([correct, ...distractors]),
      speechText: word.word,
      explanation: `${word.word}（${word.reading}）は「${word.meaning}」という意味です。`,
      example: word.example,
    };
  });
}

export function createGrammarQuestions(questions) {
  return questions.map((question) => ({
    id: `grammar:${question.id}`,
    kind: "grammar",
    unit: question.unit,
    prompt: question.question,
    hint: "正しい答えを選んでね",
    answer: question.choices[question.answer],
    choices: question.choices,
    explanation: question.explanation,
    example: question.example,
  }));
}

export function createQuiz(questions, limit = QUIZ_LENGTH) {
  return shuffle(questions).slice(0, limit);
}

export function createQuizFromUnseen(questions, seenIds, limit = QUIZ_LENGTH) {
  const seen = new Set(seenIds);
  const unseenQuestions = questions.filter((question) => !seen.has(question.id));
  return createQuiz(unseenQuestions.length ? unseenQuestions : questions, limit);
}

export function checkAnswer(question, answer) {
  return question.answer === answer;
}

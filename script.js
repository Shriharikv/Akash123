(() => {
  const HIGH_SCORE_KEY = "akash_quiz_high_score";
  const SEEN_QUESTIONS_KEY = "akash_quiz_seen_questions";
  const QUIZ_SIZE = 10;
  const QUESTION_TIME_SECONDS = 20;
  const OPTION_LETTERS = ["A", "B", "C", "D"];

  // Screens
  const startScreen = document.getElementById("start-screen");
  const quizScreen = document.getElementById("quiz-screen");
  const resultsScreen = document.getElementById("results-screen");

  // Start screen elements
  const highScoreValueEl = document.getElementById("high-score-value");
  const timerCheckbox = document.getElementById("timer-checkbox");
  const startBtn = document.getElementById("start-btn");

  // Quiz screen elements
  const progressTextEl = document.getElementById("progress-text");
  const timerDisplayEl = document.getElementById("timer-display");
  const progressBarTrack = document.getElementById("progress-bar-track");
  const progressBarFill = document.getElementById("progress-bar-fill");
  const questionStage = document.getElementById("question-stage");
  const questionTextEl = document.getElementById("question-text");
  const optionsListEl = document.getElementById("options-list");
  const feedbackTextEl = document.getElementById("feedback-text");
  const nextBtn = document.getElementById("next-btn");

  // Results screen elements
  const finalScoreEl = document.getElementById("final-score");
  const totalQuestionsEl = document.getElementById("total-questions");
  const finalPercentageEl = document.getElementById("final-percentage");
  const performanceMessageEl = document.getElementById("performance-message");
  const newHighScoreBadge = document.getElementById("new-high-score-badge");
  const retryBtn = document.getElementById("retry-btn");

  // State
  let quizQuestions = [];
  let currentIndex = 0;
  let score = 0;
  let timerEnabled = true;
  let timeLeft = QUESTION_TIME_SECONDS;
  let timerIntervalId = null;
  let answeredCurrent = false;

  /**
   * Fisher-Yates shuffle returning a new array.
   */
  function shuffleArray(items) {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function getSeenQuestions() {
    try {
      const raw = localStorage.getItem(SEEN_QUESTIONS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveSeenQuestions(seenList) {
    try {
      localStorage.setItem(SEEN_QUESTIONS_KEY, JSON.stringify(seenList));
    } catch {
      // Ignore storage errors in restricted environments
    }
  }

  /**
   * Pick 10 unseen questions first so each attempt has different questions.
   * Resets the seen pool once all questions have been asked.
   */
  function prepareShuffledQuestions() {
    const count = Math.min(QUIZ_SIZE, QUESTIONS.length);
    let seen = getSeenQuestions();
    let unseen = QUESTIONS.filter((q) => !seen.includes(q.question));

    let selectedQuestions;
    if (unseen.length >= count) {
      selectedQuestions = shuffleArray(unseen).slice(0, count);
      seen = [...seen, ...selectedQuestions.map((q) => q.question)];
    } else {
      const remainingFromPool = shuffleArray(unseen);
      const needed = count - remainingFromPool.length;
      const usedTexts = new Set(remainingFromPool.map((q) => q.question));
      const refillPool = shuffleArray(QUESTIONS.filter((q) => !usedTexts.has(q.question))).slice(0, needed);
      selectedQuestions = [...remainingFromPool, ...refillPool];
      seen = selectedQuestions.map((q) => q.question);
    }

    saveSeenQuestions(seen);

    return selectedQuestions.map((q) => {
      const taggedOptions = q.options.map((text, idx) => ({
        text,
        isCorrect: idx === q.answer
      }));
      const shuffledOptions = shuffleArray(taggedOptions);
      return {
        question: q.question,
        options: shuffledOptions.map((opt) => opt.text),
        answer: shuffledOptions.findIndex((opt) => opt.isCorrect)
      };
    });
  }

  function getStoredHighScore() {
    try {
      const saved = Number.parseInt(localStorage.getItem(HIGH_SCORE_KEY) || "0", 10);
      return Number.isNaN(saved) ? 0 : Math.max(0, saved);
    } catch {
      return 0;
    }
  }

  function saveHighScore(newScore) {
    try {
      localStorage.setItem(HIGH_SCORE_KEY, String(newScore));
    } catch {
      // Ignore storage errors in restricted environments
    }
  }

  function updateStartHighScore() {
    const total = Math.min(QUESTIONS.length, 10);
    const high = getStoredHighScore();
    const pct = total > 0 ? Math.round((high / total) * 100) : 0;
    highScoreValueEl.textContent = `${high} / ${total} (${pct}%)`;
  }

  function showScreen(screenToShow) {
    [startScreen, quizScreen, resultsScreen].forEach((screen) => {
      screen.hidden = screen !== screenToShow;
    });
  }

  function clearTimer() {
    if (timerIntervalId !== null) {
      clearInterval(timerIntervalId);
      timerIntervalId = null;
    }
  }

  function updateTimerUI() {
    timerDisplayEl.textContent = `${timeLeft}s`;
    timerDisplayEl.classList.toggle("warning", timeLeft <= 5);
  }

  function startTimer() {
    clearTimer();
    if (!timerEnabled) {
      timerDisplayEl.hidden = true;
      return;
    }

    timerDisplayEl.hidden = false;
    timeLeft = QUESTION_TIME_SECONDS;
    updateTimerUI();

    timerIntervalId = setInterval(() => {
      timeLeft -= 1;
      updateTimerUI();
      if (timeLeft <= 0) {
        clearTimer();
        advanceToNext();
      }
    }, 1000);
  }

  function renderQuestion() {
    answeredCurrent = false;
    nextBtn.hidden = true;
    feedbackTextEl.textContent = "";

    const total = quizQuestions.length;
    const currentQ = quizQuestions[currentIndex];
    const questionNumber = currentIndex + 1;

    progressTextEl.textContent = `Question ${questionNumber} of ${total}`;
    progressBarTrack.setAttribute("aria-valuemax", String(total));
    progressBarTrack.setAttribute("aria-valuenow", String(questionNumber));
    progressBarFill.style.width = `${(questionNumber / total) * 100}%`;

    questionTextEl.textContent = currentQ.question;
    optionsListEl.innerHTML = "";

    currentQ.options.forEach((optionText, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "option-btn";
      btn.dataset.index = String(idx);

      const prefix = document.createElement("span");
      prefix.className = "option-prefix";
      prefix.setAttribute("aria-hidden", "true");
      prefix.textContent = OPTION_LETTERS[idx] || String(idx + 1);

      const label = document.createElement("span");
      label.textContent = optionText;

      btn.append(prefix, label);
      btn.addEventListener("click", () => handleOptionSelect(idx));
      optionsListEl.appendChild(btn);
    });

    startTimer();
  }

  function handleOptionSelect(selectedIndex) {
    if (answeredCurrent) return;
    answeredCurrent = true;
    clearTimer();

    const currentQ = quizQuestions[currentIndex];
    const optionButtons = optionsListEl.querySelectorAll(".option-btn");

    optionButtons.forEach((btn, idx) => {
      btn.disabled = true;
      if (idx === currentQ.answer) {
        btn.classList.add("correct");
      } else if (idx === selectedIndex) {
        btn.classList.add("wrong");
      }
    });

    if (selectedIndex === currentQ.answer) {
      score += 1;
      feedbackTextEl.textContent = "Correct!";
    } else {
      feedbackTextEl.textContent = `Incorrect. Correct answer: ${currentQ.options[currentQ.answer]}`;
    }

    nextBtn.hidden = false;
    nextBtn.focus();
  }

  function advanceToNext() {
    clearTimer();
    if (currentIndex + 1 >= quizQuestions.length) {
      showResults();
      return;
    }

    questionStage.classList.add("is-transitioning");
    setTimeout(() => {
      currentIndex += 1;
      renderQuestion();
      questionStage.classList.remove("is-transitioning");
    }, 180);
  }

  function getPerformanceMessage(percentage) {
    if (percentage >= 90) return "Outstanding! You mastered this quiz.";
    if (percentage >= 70) return "Great job! You have a solid grasp of the topics.";
    if (percentage >= 50) return "Good effort! A little more practice and you'll ace it.";
    return "Keep learning! Try again to beat your score.";
  }

  function showResults() {
    const total = quizQuestions.length;
    const percentage = total > 0 ? Math.round((score / total) * 100) : 0;

    finalScoreEl.textContent = String(score);
    totalQuestionsEl.textContent = String(total);
    finalPercentageEl.textContent = `${percentage}%`;
    performanceMessageEl.textContent = getPerformanceMessage(percentage);

    const previousHigh = getStoredHighScore();
    if (score > previousHigh) {
      saveHighScore(score);
      newHighScoreBadge.hidden = false;
    } else {
      newHighScoreBadge.hidden = true;
    }

    updateStartHighScore();
    showScreen(resultsScreen);
    retryBtn.focus();
  }

  function startQuiz() {
    timerEnabled = timerCheckbox.checked;
    quizQuestions = prepareShuffledQuestions();
    currentIndex = 0;
    score = 0;
    showScreen(quizScreen);
    renderQuestion();
  }

  // Event listeners
  startBtn.addEventListener("click", startQuiz);
  nextBtn.addEventListener("click", advanceToNext);
  retryBtn.addEventListener("click", startQuiz);

  // Initialize start screen
  updateStartHighScore();
})();

const $ = (id) => document.getElementById(id);

const startScreen = $('start-screen');
const gameScreen = $('game-screen');
const finishScreen = $('finish-screen');
const startForm = $('start-form');
const playerNameInput = $('player-name');
const playerDisplay = $('player-display');
const correctCountEl = $('correct-count');
const wrongCountEl = $('wrong-count');
const questionProgress = $('question-progress');
const progressBar = $('progress-bar');
const messageEl = $('message');
const questionImage = $('question-image');
const questionPrompt = $('question-prompt');
const hintBtn = $('hint-btn');
const hintText = $('hint-text');
const answerSlots = $('answer-slots');
const letterBank = $('letter-bank');
const clearBtn = $('clear-btn');
const checkBtn = $('check-btn');
const skipBtn = $('skip-btn');
const wrongAudio = $('wrong-audio');
const finishSummary = $('finish-summary');
const playAgainBtn = $('play-again-btn');
const goalOverlay = $('goal-overlay');
const soundToggle = $('sound-toggle');
const shuffleBtn = $('shuffle-btn');
const undoBtn = $('undo-btn');
const streakDisplay = $('streak-display');
const deviceStatus = $('device-status');

const CHECK_TEXT = 'Sút đáp án';
const AUDIO_PREF_KEY = 'fga_sound_enabled';

let sessionId = null;
let playerName = '';
let questions = [];
let currentIndex = 0;
let currentQuestion = null;
let filled = [];
let score = { correct: 0, wrong: 0, skipped: 0 };
let locked = false;
let streak = 0;
let wrongNoticeTimer = null;
let reflowTimer = null;

const audioState = {
  enabled: localStorage.getItem(AUDIO_PREF_KEY) !== '0',
  ctx: null,
  wrongBuffer: null,
  wrongBufferPromise: null,
  unlocked: false
};

const footballPraise = [
  'GOAL! Cú sút quá hiểm, đáp án chính xác rồi! ⚽',
  'Tuyệt phẩm! Bạn vừa ghi bàn cực cháy! 🔥',
  'Chuẩn như đường chuyền của nhạc trưởng tuyến giữa! 🎯',
  'Đỉnh thật! Khán đài đang hô vang tên bạn! 🏟️',
  'Pha xử lý gọn gàng, sang câu tiếp nào! 🏆'
];

bootstrapClientFixes();
updateSoundToggle();
updateStreak();
setDeviceStatus('Sẵn sàng', 'good');

function bootstrapClientFixes() {
  setViewportVars();
  document.body.classList.add('app-ready');
  stabilizeMobileViewport();

  const refreshEvents = ['resize', 'orientationchange', 'pageshow', 'visibilitychange'];
  refreshEvents.forEach((eventName) => {
    window.addEventListener(eventName, () => {
      setViewportVars();
      stabilizeMobileViewport();
    }, { passive: true });
  });

  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', () => {
      setViewportVars();
      stabilizeMobileViewport();
    }, { passive: true });
    window.visualViewport.addEventListener('scroll', setViewportVars, { passive: true });
  }

  ['pointerdown', 'touchstart', 'keydown', 'click'].forEach((eventName) => {
    window.addEventListener(eventName, () => {
      void unlockAudio();
    }, { once: true, passive: true });
  });

  if (questionImage) {
    questionImage.decoding = 'async';
    questionImage.loading = 'eager';
  }
}

function setViewportVars() {
  const height = Math.max(320, Math.round(window.visualViewport?.height || window.innerHeight || 720));
  document.documentElement.style.setProperty('--app-vh', `${height * 0.01}px`);
  document.documentElement.style.setProperty('--app-height', `${height}px`);
}

function stabilizeMobileViewport() {
  clearTimeout(reflowTimer);
  document.body.classList.add('viewport-refresh');
  void document.body.offsetHeight;
  reflowTimer = setTimeout(() => {
    document.body.classList.remove('viewport-refresh');
  }, 120);
}

function showOnly(screen) {
  [startScreen, gameScreen, finishScreen].forEach((item) => item.classList.add('hidden'));
  screen.classList.remove('hidden');
  requestAnimationFrame(() => {
    setViewportVars();
    stabilizeMobileViewport();
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
  });
}

function setMessage(text, type = '') {
  messageEl.textContent = text;
  messageEl.className = `message ${type}`.trim();
}

function setDeviceStatus(text, type = '') {
  if (!deviceStatus) return;
  deviceStatus.textContent = text;
  deviceStatus.className = `device-status ${type}`.trim();
}

function resetWrongNotice() {
  if (wrongNoticeTimer) {
    clearTimeout(wrongNoticeTimer);
    wrongNoticeTimer = null;
  }
  document.body.classList.remove('wrong-flash');
}

async function api(url, options = {}) {
  const response = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    cache: 'no-store',
    ...options
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || 'Có lỗi xảy ra.');
  return data;
}

function shuffle(array) {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function normalizeText(value) {
  return String(value || '').trim().replace(/\s+/g, ' ').toLocaleUpperCase('vi-VN');
}

function updateSoundToggle() {
  if (!soundToggle) return;
  soundToggle.textContent = audioState.enabled ? 'Âm thanh: ON' : 'Âm thanh: OFF';
  soundToggle.setAttribute('aria-pressed', String(audioState.enabled));
  soundToggle.classList.toggle('is-off', !audioState.enabled);
}

async function getAudioContext() {
  if (!audioState.enabled) return null;
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return null;
  if (!audioState.ctx) audioState.ctx = new AudioContextClass();
  if (audioState.ctx.state === 'suspended') await audioState.ctx.resume();
  return audioState.ctx;
}

function loadWrongBuffer() {
  if (!audioState.ctx || audioState.wrongBuffer) return Promise.resolve(audioState.wrongBuffer);
  if (!audioState.wrongBufferPromise) {
    audioState.wrongBufferPromise = fetch('/sounds/wrong.mp3', { cache: 'force-cache' })
      .then((res) => res.arrayBuffer())
      .then((buffer) => audioState.ctx.decodeAudioData(buffer))
      .then((decoded) => {
        audioState.wrongBuffer = decoded;
        return decoded;
      })
      .catch(() => null);
  }
  return audioState.wrongBufferPromise;
}

async function unlockAudio() {
  if (!audioState.enabled) return false;
  try {
    const ctx = await getAudioContext();
    if (!ctx) return false;

    // Chạy 1 buffer siêu ngắn trong đúng gesture đầu tiên để mobile unlock âm thanh.
    if (!audioState.unlocked) {
      const buffer = ctx.createBuffer(1, 1, 22050);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.start(0);
      audioState.unlocked = true;
    }

    if (wrongAudio) {
      wrongAudio.preload = 'auto';
      wrongAudio.load();
    }
    void loadWrongBuffer();
    setDeviceStatus('Audio OK', 'good');
    return true;
  } catch (_error) {
    setDeviceStatus('Chạm màn hình để bật âm', 'warn');
    return false;
  }
}

function playTone(frequency, startAt, duration, type = 'triangle', volume = 0.08) {
  const ctx = audioState.ctx;
  if (!ctx || !audioState.enabled) return;
  const oscillator = ctx.createOscillator();
  const gain = ctx.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, startAt);
  gain.gain.setValueAtTime(0.0001, startAt);
  gain.gain.exponentialRampToValueAtTime(volume, startAt + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
  oscillator.connect(gain).connect(ctx.destination);
  oscillator.start(startAt);
  oscillator.stop(startAt + duration + 0.02);
}

function playCorrectSound() {
  if (!audioState.enabled) return;
  void unlockAudio().then(() => {
    const ctx = audioState.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    playTone(523.25, now, 0.12, 'triangle', 0.075);
    playTone(659.25, now + 0.095, 0.14, 'triangle', 0.08);
    playTone(783.99, now + 0.2, 0.18, 'triangle', 0.085);
  });
}

function playWrongSound() {
  if (!audioState.enabled) return;
  safeVibrate([45, 35, 45]);

  const ctx = audioState.ctx;
  if (ctx && audioState.wrongBuffer) {
    try {
      const source = ctx.createBufferSource();
      const gain = ctx.createGain();
      source.buffer = audioState.wrongBuffer;
      gain.gain.value = 0.92;
      source.connect(gain).connect(ctx.destination);
      source.start(0);
      return;
    } catch (_error) {
      // Nếu WebAudio lỗi, fallback bên dưới.
    }
  }

  if (!wrongAudio) return;
  try {
    const audio = wrongAudio.cloneNode(true);
    audio.currentTime = 0;
    audio.volume = 0.95;
    audio.play().catch(() => {
      wrongAudio.currentTime = 0;
      wrongAudio.play().catch(() => setDeviceStatus('Chạm màn hình để bật âm', 'warn'));
    });
  } catch (_error) {
    setDeviceStatus('Chạm màn hình để bật âm', 'warn');
  }
}

function safeVibrate(pattern) {
  if ('vibrate' in navigator) {
    try { navigator.vibrate(pattern); } catch (_error) { /* ignore */ }
  }
}

function setControlsDisabled(disabled) {
  [checkBtn, clearBtn, skipBtn, undoBtn, shuffleBtn].forEach((btn) => {
    if (btn) btn.disabled = disabled;
  });
}

function updateStreak() {
  if (streakDisplay) streakDisplay.textContent = String(streak);
  document.body.classList.toggle('on-fire', streak >= 2);
}

startForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const name = playerNameInput.value.trim();
  if (name.length < 2) return;

  await unlockAudio();

  const submitBtn = startForm.querySelector('button');
  submitBtn.disabled = true;
  submitBtn.innerHTML = '<span>Đang vào sân...</span> 🏟️';

  try {
    const startData = await api('/api/game/start', {
      method: 'POST',
      body: JSON.stringify({ playerName: name })
    });
    const publicData = await api('/api/questions/public');

    sessionId = startData.sessionId;
    playerName = startData.playerName;
    questions = shuffle(publicData.questions || []);
    currentIndex = 0;
    streak = 0;
    score = { correct: 0, wrong: 0, skipped: 0 };
    playerDisplay.textContent = playerName;
    updateScore();
    updateStreak();
    showOnly(gameScreen);
    renderQuestion();
  } catch (error) {
    alert(error.message);
  } finally {
    submitBtn.disabled = false;
    submitBtn.innerHTML = '<span>Ra sân</span> ⚽';
  }
});

function updateScore() {
  correctCountEl.textContent = score.correct;
  wrongCountEl.textContent = score.wrong;
  const current = questions.length ? Math.min(currentIndex + 1, questions.length) : 0;
  questionProgress.textContent = `${current}/${questions.length}`;
  const percent = questions.length ? Math.round((currentIndex / questions.length) * 100) : 0;
  progressBar.style.width = `${percent}%`;
}

function renderQuestion() {
  if (currentIndex >= questions.length) {
    return finishGame();
  }

  resetWrongNotice();
  locked = false;
  setControlsDisabled(false);
  checkBtn.textContent = CHECK_TEXT;
  currentQuestion = questions[currentIndex];
  currentQuestion.letters = shuffle(currentQuestion.letters || []).map((letter) => ({ ...letter, used: false }));
  filled = currentQuestion.pattern.map((part) => (part.type === 'space' ? ' ' : null));

  questionImage.classList.add('is-loading');
  questionImage.onload = () => {
    questionImage.classList.remove('is-loading');
    stabilizeMobileViewport();
  };
  questionImage.onerror = () => {
    questionImage.classList.remove('is-loading');
    setMessage('Ảnh câu hỏi chưa tải được. Kiểm tra lại file upload trong admin nha.', 'bad');
  };
  questionImage.src = currentQuestion.imageUrl;
  questionImage.alt = currentQuestion.prompt || 'Ảnh câu hỏi bóng đá';

  questionPrompt.textContent = currentQuestion.prompt || 'Đây là gì?';
  hintText.textContent = currentQuestion.hint || 'HLV chưa có gợi ý cho pha bóng này.';
  hintText.classList.add('hidden');
  setMessage('Trận đấu bắt đầu! Bấm chữ cái để ghép đáp án.', '');
  updateScore();
  updateStreak();
  renderSlots();
  renderLetters();
  stabilizeMobileViewport();
}

function renderSlots() {
  answerSlots.innerHTML = '';
  currentQuestion.pattern.forEach((part, index) => {
    if (part.type === 'space') {
      const space = document.createElement('div');
      space.className = 'slot-space';
      answerSlots.appendChild(space);
      return;
    }

    const slot = document.createElement('button');
    slot.type = 'button';
    slot.className = `slot ${filled[index] ? 'filled' : ''}`;
    slot.textContent = filled[index] || '';
    slot.title = filled[index] ? 'Bấm để trả chữ về bảng' : 'Ô trống';
    slot.addEventListener('click', () => removeLetterFromSlot(index));
    answerSlots.appendChild(slot);
  });
}

function renderLetters() {
  letterBank.innerHTML = '';
  currentQuestion.letters.filter((letter) => !letter.used).forEach((letter, index) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `letter-btn ${letter.used ? 'used' : ''}`;
    const charSpan = document.createElement('span');
    charSpan.className = 'letter-char';
    charSpan.textContent = letter.char;

    const miniBall = document.createElement('span');
    miniBall.className = 'mini-ball';
    miniBall.setAttribute('aria-hidden', 'true');
    miniBall.textContent = '⚽';

    btn.appendChild(miniBall);
    btn.appendChild(charSpan);
    btn.dataset.id = letter.id;
    btn.style.animationDelay = `${Math.min(index * 18, 240)}ms`;
    btn.addEventListener('click', () => pickLetter(letter.id));
    letterBank.appendChild(btn);
  });
}

function getFirstEmptyIndex() {
  return filled.findIndex((value, index) => currentQuestion.pattern[index].type !== 'space' && !value);
}

function pickLetter(letterId) {
  if (locked) return;
  void unlockAudio();
  const letter = currentQuestion.letters.find((item) => item.id === letterId);
  if (!letter || letter.used) return;

  const emptyIndex = getFirstEmptyIndex();
  if (emptyIndex === -1) return;

  filled[emptyIndex] = letter.char;
  letter.used = true;
  safeVibrate(12);
  renderSlots();
  renderLetters();

  if (getFirstEmptyIndex() === -1) {
    setMessage('Đủ chữ rồi! Bấm “Sút đáp án” để kiểm tra.', 'warn');
  }
}

function removeLetterFromSlot(slotIndex) {
  if (locked || !filled[slotIndex] || currentQuestion.pattern[slotIndex].type === 'space') return;
  const char = filled[slotIndex];
  const letter = currentQuestion.letters.find((item) => item.used && item.char === char);
  if (letter) letter.used = false;
  filled[slotIndex] = null;
  renderSlots();
  renderLetters();
}

function removeLastLetter() {
  if (locked || !currentQuestion) return;
  for (let i = filled.length - 1; i >= 0; i--) {
    if (filled[i] && currentQuestion.pattern[i].type !== 'space') {
      removeLetterFromSlot(i);
      setMessage('Đã lùi 1 chữ.', '');
      return;
    }
  }
  setMessage('Chưa có chữ nào để lùi.', 'warn');
}

function currentAnswer() {
  return normalizeText(filled.map((value) => value || '').join(''));
}

function showWrongNotice(text) {
  resetWrongNotice();
  locked = true;
  setControlsDisabled(true);
  document.body.classList.add('wrong-flash');
  setMessage(text || 'VAR từ chối! Thử lại pha bóng này nha.', 'bad');

  wrongNoticeTimer = setTimeout(() => {
    document.body.classList.remove('wrong-flash');
    setMessage('Chưa đúng rồi. Chỉnh lại đáp án hoặc bấm “Thu hồi bóng” để thử pha khác nhé.', '');
    locked = false;
    setControlsDisabled(false);
    checkBtn.textContent = CHECK_TEXT;
    wrongNoticeTimer = null;
  }, 1400);
}

clearBtn.addEventListener('click', () => {
  if (locked || !currentQuestion) return;
  filled = currentQuestion.pattern.map((part) => (part.type === 'space' ? ' ' : null));
  currentQuestion.letters = currentQuestion.letters.map((item) => ({ ...item, used: false }));
  setMessage('Đã trả bóng về bảng chữ cái.', '');
  renderSlots();
  renderLetters();
});

checkBtn.addEventListener('click', async () => {
  if (locked || !currentQuestion) return;
  await unlockAudio();
  const answer = currentAnswer();
  if (!answer.replace(/\s/g, '')) {
    setMessage('Bạn chưa điền đáp án nào. Chọn chữ cái trước nha.', 'warn');
    return;
  }

  locked = true;
  setControlsDisabled(true);
  checkBtn.textContent = 'Đang xem VAR...';
  let keepLocked = false;

  try {
    const data = await api('/api/game/answer', {
      method: 'POST',
      body: JSON.stringify({ sessionId, questionId: currentQuestion.id, answer })
    });

    score = data.score;
    updateScore();

    if (data.correct) {
      keepLocked = true;
      streak += 1;
      updateStreak();
      playCorrectSound();
      safeVibrate([28, 35, 28]);
      const msg = data.message || footballPraise[Math.floor(Math.random() * footballPraise.length)];
      setMessage(`${msg}${streak >= 2 ? ` Combo x${streak}!` : ''}`, 'good');
      showGoalEffect();
      launchConfetti(streak >= 3 ? 68 : 44);
      setTimeout(() => {
        currentIndex += 1;
        updateScore();
        renderQuestion();
      }, prefersReducedMotion() ? 450 : 980);
    } else {
      keepLocked = true;
      streak = 0;
      updateStreak();
      playWrongSound();
      showWrongNotice(data.message || 'VAR từ chối! Thử lại pha bóng này nha.');
    }
  } catch (error) {
    setMessage(error.message, 'bad');
    locked = false;
    setControlsDisabled(false);
  } finally {
    checkBtn.textContent = CHECK_TEXT;
    if (!keepLocked) {
      locked = false;
      setControlsDisabled(false);
    }
  }
});

skipBtn.addEventListener('click', async () => {
  if (locked || !currentQuestion) return;
  if (!confirm('Bỏ qua pha bóng này? Đáp án sẽ được lưu là bỏ qua.')) return;
  locked = true;
  setControlsDisabled(true);

  try {
    const data = await api('/api/game/skip', {
      method: 'POST',
      body: JSON.stringify({ sessionId, questionId: currentQuestion.id })
    });
    score.skipped += 1;
    streak = 0;
    updateStreak();
    setMessage(data.message || 'Đã bỏ qua câu này.', 'warn');
    setTimeout(() => {
      currentIndex += 1;
      updateScore();
      renderQuestion();
    }, prefersReducedMotion() ? 250 : 760);
  } catch (error) {
    setMessage(error.message, 'bad');
    locked = false;
    setControlsDisabled(false);
  }
});

hintBtn.addEventListener('click', () => {
  hintText.classList.toggle('hidden');
  stabilizeMobileViewport();
});

if (soundToggle) {
  soundToggle.addEventListener('click', async () => {
    audioState.enabled = !audioState.enabled;
    localStorage.setItem(AUDIO_PREF_KEY, audioState.enabled ? '1' : '0');
    updateSoundToggle();
    if (audioState.enabled) {
      await unlockAudio();
      playCorrectSound();
    } else {
      setDeviceStatus('Đã tắt âm', 'warn');
    }
  });
}

if (shuffleBtn) {
  shuffleBtn.addEventListener('click', () => {
    if (locked || !currentQuestion) return;
    currentQuestion.letters = shuffle(currentQuestion.letters);
    renderLetters();
    setMessage('Đã xáo lại bảng chữ cái.', '');
  });
}

if (undoBtn) {
  undoBtn.addEventListener('click', removeLastLetter);
}

playAgainBtn.addEventListener('click', () => {
  window.location.reload();
});

window.addEventListener('keydown', (event) => {
  if (gameScreen.classList.contains('hidden') || locked || !currentQuestion) return;

  if (event.key === 'Backspace') {
    event.preventDefault();
    removeLastLetter();
    return;
  }

  if (event.key === 'Enter') {
    event.preventDefault();
    checkBtn.click();
    return;
  }

  const key = normalizeText(event.key);
  if (key.length !== 1) return;
  const letter = currentQuestion.letters.find((item) => !item.used && normalizeText(item.char) === key);
  if (letter) pickLetter(letter.id);
});

function showGoalEffect() {
  if (!goalOverlay) return;
  document.body.classList.add('goal-flash');
  goalOverlay.classList.remove('hidden');
  goalOverlay.style.animation = 'none';
  void goalOverlay.offsetWidth;
  goalOverlay.style.animation = '';
  setTimeout(() => {
    goalOverlay.classList.add('hidden');
    document.body.classList.remove('goal-flash');
  }, prefersReducedMotion() ? 450 : 920);
}

function launchConfetti(count = 32) {
  if (prefersReducedMotion()) return;
  const colors = ['#facc15', '#22c55e', '#f8fafc', '#38bdf8', '#fb7185'];
  const fragment = document.createDocumentFragment();
  for (let i = 0; i < count; i++) {
    const piece = document.createElement('span');
    piece.className = 'confetti';
    piece.style.left = `${Math.random() * 100}vw`;
    piece.style.background = colors[Math.floor(Math.random() * colors.length)];
    piece.style.setProperty('--dx', `${Math.random() * 220 - 110}px`);
    piece.style.animationDelay = `${Math.random() * 0.18}s`;
    fragment.appendChild(piece);
    setTimeout(() => piece.remove(), 1700);
  }
  document.body.appendChild(fragment);
}

async function finishGame() {
  try {
    await api('/api/game/finish', {
      method: 'POST',
      body: JSON.stringify({ sessionId })
    });
  } catch (error) {
    console.warn(error.message);
  }

  progressBar.style.width = '100%';
  const total = questions.length;
  const accuracy = total ? Math.round((score.correct / total) * 100) : 0;
  finishSummary.innerHTML = `Cầu thủ <strong>${escapeHtml(playerName)}</strong> ghi được <strong>${score.correct}</strong> bàn, bị VAR bắt <strong>${score.wrong}</strong> lần, bỏ qua <strong>${score.skipped}</strong> pha. Tỉ lệ chính xác: <strong>${accuracy}%</strong>.`;
  showOnly(finishScreen);
  playCorrectSound();
  launchConfetti(64);
}

function prefersReducedMotion() {
  return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

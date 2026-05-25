const express = require('express');
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const app = express();
const PORT = process.env.PORT || 3000;

const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, 'data');
const PUBLIC_DIR = path.join(ROOT, 'public');
const UPLOAD_DIR = path.join(PUBLIC_DIR, 'uploads');
const QUESTIONS_FILE = path.join(DATA_DIR, 'questions.json');
const RESULTS_FILE = path.join(DATA_DIR, 'results.json');

ensureDir(DATA_DIR);
ensureDir(UPLOAD_DIR);
ensureJson(QUESTIONS_FILE, []);
ensureJson(RESULTS_FILE, []);

app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(express.static(PUBLIC_DIR));

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase() || '.png';
    const safeName = `${Date.now()}-${crypto.randomBytes(5).toString('hex')}${ext}`;
    cb(null, safeName);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype || !file.mimetype.startsWith('image/')) {
      return cb(new Error('Chỉ cho phép upload file ảnh.'));
    }
    cb(null, true);
  }
});

const praiseMessages = [
  'GOAL! Cú sút quá hiểm, đáp án chính xác rồi! ⚽',
  'Tuyệt phẩm! Bạn vừa ghi bàn cực cháy! 🔥',
  'Chuẩn như đường chuyền của nhạc trưởng tuyến giữa! 🎯',
  'Khán đài đang hô vang tên bạn! 🏟️',
  'Pha xử lý gọn gàng, sang câu tiếp nào! 🏆'
];

function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function ensureJson(file, fallback) {
  if (!fs.existsSync(file)) writeJson(file, fallback);
}

function readJson(file, fallback = []) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    console.error(`Cannot read ${file}:`, error.message);
    return fallback;
  }
}

function writeJson(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf8');
}

function makeId(prefix = 'id') {
  return `${prefix}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
}

function normalizeAnswer(value) {
  return String(value || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLocaleUpperCase('vi-VN');
}

function stripAccent(value) {
  return normalizeAnswer(value)
    .replace(/Đ/g, 'D')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function compareAnswer(input, answer) {
  const a = normalizeAnswer(input);
  const b = normalizeAnswer(answer);
  return a === b || stripAccent(a) === stripAccent(b);
}

function answerPattern(answer) {
  return Array.from(normalizeAnswer(answer)).map((char) => {
    if (/\s/.test(char)) return { type: 'space', value: ' ' };
    return { type: 'slot' };
  });
}

function shuffle(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function makeLetterBank(answer) {
  const normalized = normalizeAnswer(answer);
  const answerLetters = Array.from(normalized).filter((char) => !/\s/.test(char));
  const vietnameseLetters = Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZÀÁẢÃẠĂẮẰẲẴẶÂẤẦẨẪẬÈÉẺẼẸÊẾỀỂỄỆÌÍỈĨỊÒÓỎÕỌÔỐỒỔỖỘƠỚỜỞỠỢÙÚỦŨỤƯỨỪỬỮỰỲÝỶỸỴĐ0123456789');
  const distractorCount = Math.min(8, Math.max(4, Math.ceil(answerLetters.length * 0.4)));
  const distractors = [];

  while (distractors.length < distractorCount) {
    distractors.push(vietnameseLetters[Math.floor(Math.random() * vietnameseLetters.length)]);
  }

  return shuffle([...answerLetters, ...distractors]).map((char, index) => ({
    id: `${index}_${crypto.randomBytes(2).toString('hex')}`,
    char
  }));
}

function publicQuestion(question) {
  return {
    id: question.id,
    prompt: question.prompt,
    hint: question.hint || '',
    imageUrl: question.imageUrl,
    pattern: answerPattern(question.answer),
    letters: makeLetterBank(question.answer)
  };
}

function getQuestionById(questionId) {
  const questions = readJson(QUESTIONS_FILE, []);
  return questions.find((q) => q.id === questionId);
}

function safeQuestion(question) {
  return {
    ...question,
    answerLength: Array.from(normalizeAnswer(question.answer)).filter((char) => !/\s/.test(char)).length
  };
}

app.get('/', (_req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
});

app.get('/admin', (_req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, 'admin.html'));
});

app.get('/api/questions/public', (_req, res) => {
  const questions = readJson(QUESTIONS_FILE, [])
    .filter((question) => question.isActive !== false)
    .map(publicQuestion);
  res.json({ questions });
});

app.post('/api/game/start', (req, res) => {
  const playerName = String(req.body.playerName || '').trim();
  if (playerName.length < 2) {
    return res.status(400).json({ message: 'Tên người chơi cần ít nhất 2 ký tự.' });
  }

  const questions = readJson(QUESTIONS_FILE, []).filter((q) => q.isActive !== false);
  if (!questions.length) {
    return res.status(400).json({ message: 'Chưa có câu hỏi nào. Hãy vào /admin để thêm câu hỏi trước.' });
  }

  const results = readJson(RESULTS_FILE, []);
  const now = new Date().toISOString();
  const session = {
    id: makeId('session'),
    playerName,
    correct: 0,
    wrong: 0,
    skipped: 0,
    totalQuestions: questions.length,
    startedAt: now,
    lastAt: now,
    finishedAt: null,
    answers: []
  };

  results.unshift(session);
  writeJson(RESULTS_FILE, results);
  res.json({ sessionId: session.id, playerName: session.playerName, totalQuestions: session.totalQuestions });
});

app.post('/api/game/answer', (req, res) => {
  const { sessionId, questionId, answer } = req.body;
  const question = getQuestionById(questionId);
  if (!question) return res.status(404).json({ message: 'Không tìm thấy câu hỏi.' });

  const results = readJson(RESULTS_FILE, []);
  const session = results.find((item) => item.id === sessionId);
  if (!session) return res.status(404).json({ message: 'Không tìm thấy phiên chơi.' });

  const isCorrect = compareAnswer(answer, question.answer);
  const now = new Date().toISOString();
  const alreadyCorrect = session.answers.some((item) => item.questionId === questionId && item.isCorrect);

  if (isCorrect && !alreadyCorrect) session.correct += 1;
  if (!isCorrect) session.wrong += 1;

  session.lastAt = now;
  session.answers.push({
    questionId,
    prompt: question.prompt,
    playerAnswer: normalizeAnswer(answer),
    correctAnswer: isCorrect ? normalizeAnswer(question.answer) : 'Ẩn cho tới khi trả lời đúng',
    isCorrect,
    answeredAt: now
  });

  writeJson(RESULTS_FILE, results);
  res.json({
    correct: isCorrect,
    message: isCorrect ? praiseMessages[Math.floor(Math.random() * praiseMessages.length)] : 'VAR từ chối! Nghe tiếng còi và thử lại pha bóng này nha 😅',
    score: {
      correct: session.correct,
      wrong: session.wrong,
      skipped: session.skipped
    },
    answer: isCorrect ? normalizeAnswer(question.answer) : undefined
  });
});

app.post('/api/game/skip', (req, res) => {
  const { sessionId, questionId } = req.body;
  const question = getQuestionById(questionId);
  if (!question) return res.status(404).json({ message: 'Không tìm thấy câu hỏi.' });

  const results = readJson(RESULTS_FILE, []);
  const session = results.find((item) => item.id === sessionId);
  if (!session) return res.status(404).json({ message: 'Không tìm thấy phiên chơi.' });

  session.skipped += 1;
  session.lastAt = new Date().toISOString();
  session.answers.push({
    questionId,
    prompt: question.prompt,
    playerAnswer: '[BỎ QUA]',
    correctAnswer: normalizeAnswer(question.answer),
    isCorrect: false,
    skipped: true,
    answeredAt: session.lastAt
  });
  writeJson(RESULTS_FILE, results);
  res.json({ message: 'Đã bỏ qua câu này. Chuyển sang pha bóng tiếp theo!' });
});

app.post('/api/game/finish', (req, res) => {
  const { sessionId } = req.body;
  const results = readJson(RESULTS_FILE, []);
  const session = results.find((item) => item.id === sessionId);
  if (!session) return res.status(404).json({ message: 'Không tìm thấy phiên chơi.' });

  session.finishedAt = new Date().toISOString();
  session.lastAt = session.finishedAt;
  writeJson(RESULTS_FILE, results);
  res.json({ message: 'Đã lưu kết quả.', result: session });
});

app.get('/api/admin/questions', (_req, res) => {
  const questions = readJson(QUESTIONS_FILE, []).map(safeQuestion);
  res.json({ questions });
});

app.post('/api/admin/questions', upload.single('image'), (req, res) => {
  const prompt = String(req.body.prompt || '').trim();
  const answer = normalizeAnswer(req.body.answer || '');
  const hint = String(req.body.hint || '').trim();

  if (!prompt || !answer) {
    if (req.file) fs.unlinkSync(req.file.path);
    return res.status(400).json({ message: 'Vui lòng nhập đầy đủ câu hỏi và đáp án.' });
  }

  if (!req.file) {
    return res.status(400).json({ message: 'Vui lòng chọn ảnh cho câu hỏi.' });
  }

  const questions = readJson(QUESTIONS_FILE, []);
  const question = {
    id: makeId('question'),
    prompt,
    hint,
    answer,
    imageUrl: `/uploads/${req.file.filename}`,
    isActive: true,
    createdAt: new Date().toISOString()
  };
  questions.unshift(question);
  writeJson(QUESTIONS_FILE, questions);
  res.status(201).json({ message: 'Đã thêm câu hỏi mới.', question: safeQuestion(question) });
});

app.patch('/api/admin/questions/:id/toggle', (req, res) => {
  const questions = readJson(QUESTIONS_FILE, []);
  const question = questions.find((item) => item.id === req.params.id);
  if (!question) return res.status(404).json({ message: 'Không tìm thấy câu hỏi.' });

  question.isActive = !question.isActive;
  question.updatedAt = new Date().toISOString();
  writeJson(QUESTIONS_FILE, questions);
  res.json({ message: question.isActive ? 'Đã bật câu hỏi.' : 'Đã tắt câu hỏi.', question: safeQuestion(question) });
});

app.delete('/api/admin/questions/:id', (req, res) => {
  const questions = readJson(QUESTIONS_FILE, []);
  const index = questions.findIndex((item) => item.id === req.params.id);
  if (index === -1) return res.status(404).json({ message: 'Không tìm thấy câu hỏi.' });

  const [removed] = questions.splice(index, 1);
  if (removed.imageUrl && removed.imageUrl.startsWith('/uploads/')) {
    const filePath = path.join(PUBLIC_DIR, removed.imageUrl);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  }
  writeJson(QUESTIONS_FILE, questions);
  res.json({ message: 'Đã xóa câu hỏi.' });
});

app.get('/api/admin/results', (_req, res) => {
  const results = readJson(RESULTS_FILE, []);
  res.json({ results });
});

app.delete('/api/admin/results', (_req, res) => {
  writeJson(RESULTS_FILE, []);
  res.json({ message: 'Đã xóa toàn bộ kết quả.' });
});

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(400).json({ message: err.message || 'Có lỗi xảy ra.' });
});

app.listen(PORT, () => {
  console.log(`Football Guess Arena is running at http://localhost:${PORT}`);
  console.log(`Admin page: http://localhost:${PORT}/admin`);
});

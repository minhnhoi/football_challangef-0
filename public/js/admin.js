const $ = (id) => document.getElementById(id);

const questionForm = $('question-form');
const formMessage = $('form-message');
const questionsTable = $('questions-table');
const resultsList = $('results-list');
const refreshBtn = $('refresh-btn');
const clearResultsBtn = $('clear-results-btn');
const statQuestions = $('stat-questions');
const statPlayers = $('stat-players');
const statWrong = $('stat-wrong');
const uploadZone = document.querySelector('.upload-zone');
const uploadInput = questionForm.querySelector('input[type="file"]');

async function api(url, options = {}) {
  const response = await fetch(url, options);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || 'Có lỗi xảy ra.');
  return data;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function formatDate(value) {
  if (!value) return 'Chưa kết thúc';
  return new Date(value).toLocaleString('vi-VN');
}

function winRate(result) {
  const total = Number(result.correct || 0) + Number(result.wrong || 0) + Number(result.skipped || 0);
  if (!total) return 0;
  return Math.round((Number(result.correct || 0) / total) * 100);
}

async function loadAll() {
  const [questionData, resultData] = await Promise.all([
    api('/api/admin/questions'),
    api('/api/admin/results')
  ]);
  renderQuestions(questionData.questions || []);
  renderResults(resultData.results || []);
  renderStats(questionData.questions || [], resultData.results || []);
}

function renderStats(questions, results) {
  statQuestions.textContent = questions.length;
  statPlayers.textContent = results.length;
  statWrong.textContent = results.reduce((sum, item) => sum + Number(item.wrong || 0), 0);
}

function renderQuestions(questions) {
  if (!questions.length) {
    questionsTable.innerHTML = `<tr><td colspan="6">Chưa có câu hỏi nào. Hãy thêm một pha bóng mới ở form phía trên.</td></tr>`;
    return;
  }

  questionsTable.innerHTML = questions.map((question) => `
    <tr>
      <td><img class="thumb" src="${escapeHtml(question.imageUrl)}" alt="Ảnh câu hỏi"></td>
      <td>
        <strong>${escapeHtml(question.prompt)}</strong><br>
        <small class="result-meta">Tạo lúc: ${formatDate(question.createdAt)}</small>
      </td>
      <td><strong>${escapeHtml(question.answer)}</strong><br><small class="result-meta">${question.answerLength} ký tự không tính khoảng trắng</small></td>
      <td>${escapeHtml(question.hint || '---')}</td>
      <td><span class="status ${question.isActive === false ? 'off' : 'on'}">${question.isActive === false ? 'Dự bị' : 'Đá chính'}</span></td>
      <td>
        <div class="row-actions">
          <button class="btn secondary" type="button" data-action="toggle" data-id="${question.id}">${question.isActive === false ? 'Cho đá' : 'Cho nghỉ'}</button>
          <button class="btn danger" type="button" data-action="delete" data-id="${question.id}">Xóa</button>
        </div>
      </td>
    </tr>
  `).join('');
}

function renderResults(results) {
  if (!results.length) {
    resultsList.innerHTML = `<div class="result-card">Chưa có lượt chơi nào. Khi người chơi vào sân, bảng kết quả sẽ hiện tại đây.</div>`;
    return;
  }

  resultsList.innerHTML = results.map((result) => {
    const answers = Array.isArray(result.answers) ? result.answers : [];
    const answerHtml = answers.length ? answers.slice(0, 40).map((answer, index) => `
      <div class="answer-line">
        <strong>${index + 1}. ${escapeHtml(answer.prompt)}</strong><br>
        Người chơi nhập: <strong>${escapeHtml(answer.playerAnswer)}</strong> ·
        Trạng thái: <strong>${answer.skipped ? 'Bỏ qua' : (answer.isCorrect ? 'Đúng' : 'Sai')}</strong>
        ${answer.correctAnswer ? `<br>Đáp án: ${escapeHtml(answer.correctAnswer)}` : ''}
      </div>
    `).join('') : '<div class="answer-line">Phiên chơi chưa có câu trả lời.</div>';

    return `
      <article class="result-card">
        <div class="result-head">
          <div>
            <div class="result-name">⚽ ${escapeHtml(result.playerName)}</div>
            <div class="result-meta">Kick-off: ${formatDate(result.startedAt)} · Full-time: ${formatDate(result.finishedAt)} · Chính xác: ${winRate(result)}%</div>
          </div>
          <div class="score-grid">
            <div class="score-card good"><span>${Number(result.correct || 0)}</span><small>Goal</small></div>
            <div class="score-card bad"><span>${Number(result.wrong || 0)}</span><small>VAR</small></div>
            <div class="score-card"><span>${Number(result.skipped || 0)}</span><small>Bỏ qua</small></div>
          </div>
        </div>
        <details>
          <summary>Xem lịch sử trả lời (${answers.length})</summary>
          <div class="answer-log">${answerHtml}</div>
        </details>
      </article>
    `;
  }).join('');
}

if (uploadInput && uploadZone) {
  uploadInput.addEventListener('change', () => {
    const file = uploadInput.files?.[0];
    const label = uploadZone.querySelector('span');
    const small = uploadZone.querySelector('small');
    if (!file) return;
    label.textContent = `✅ Đã chọn: ${file.name}`;
    small.textContent = `${Math.round(file.size / 1024)} KB`;
  });
}

questionForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const submitBtn = questionForm.querySelector('button[type="submit"]');
  const formData = new FormData(questionForm);

  submitBtn.disabled = true;
  submitBtn.textContent = 'Đang đưa vào sân...';
  formMessage.textContent = '';

  try {
    const data = await api('/api/admin/questions', {
      method: 'POST',
      body: formData
    });
    formMessage.textContent = data.message;
    questionForm.reset();
    if (uploadZone) {
      uploadZone.querySelector('span').textContent = '📸 Chọn ảnh từ máy';
      uploadZone.querySelector('small').textContent = 'PNG, JPG, SVG, WEBP tối đa 5MB';
    }
    await loadAll();
  } catch (error) {
    formMessage.textContent = error.message;
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = 'Thêm vào trận đấu';
  }
});

questionsTable.addEventListener('click', async (event) => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;

  const { action, id } = button.dataset;
  try {
    if (action === 'toggle') {
      await api(`/api/admin/questions/${id}/toggle`, { method: 'PATCH' });
    }

    if (action === 'delete') {
      if (!confirm('Bạn chắc muốn xóa câu hỏi này?')) return;
      await api(`/api/admin/questions/${id}`, { method: 'DELETE' });
    }

    await loadAll();
  } catch (error) {
    alert(error.message);
  }
});

refreshBtn.addEventListener('click', async () => {
  refreshBtn.disabled = true;
  refreshBtn.textContent = 'Đang làm mới...';
  try {
    await loadAll();
  } catch (error) {
    alert(error.message);
  } finally {
    refreshBtn.disabled = false;
    refreshBtn.textContent = 'Làm mới dữ liệu';
  }
});

clearResultsBtn.addEventListener('click', async () => {
  if (!confirm('Xóa toàn bộ kết quả người chơi?')) return;
  try {
    await api('/api/admin/results', { method: 'DELETE' });
    await loadAll();
  } catch (error) {
    alert(error.message);
  }
});

loadAll().catch((error) => {
  resultsList.innerHTML = `<div class="result-card">${escapeHtml(error.message)}</div>`;
});

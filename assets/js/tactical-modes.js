/**
 * Tactical Modes & Briefing Enhancements
 * - Flashcard Spaced Repetition (SRS)
 * - Emergency Speed Drill (Reflex Timer)
 * - Squadron Readiness Analytics & Weak-Spot Radar
 * - Command Palette (Ctrl+K)
 * - Pilot Profile, Settings, Backup & Printable Certificate
 */
const TacticalModes = (() => {
  let allQuestionsCache = null;

  // Flashcard SRS state
  let fcState = {
    aircraft: 'ALL',
    filter: 'due', // 'due' | 'all' | 'weak'
    deck: [],
    index: 0,
    flipped: false,
    reviewedThisSession: 0
  };

  // Emergency Speed Drill state
  let drillState = {
    active: false,
    aircraft: 'ALL',
    secondsPerQ: 12,
    count: 10,
    questions: [],
    index: 0,
    timeLeft: 12,
    timerId: null,
    correct: 0,
    wrong: 0,
    timeout: 0,
    streak: 0,
    bestStreak: 0,
    results: []
  };

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  async function ensureAllQuestions() {
    if (allQuestionsCache) return allQuestionsCache;
    const catalog = await QuestionLoader.loadCatalog();
    const loaded = await Promise.all(catalog.map(c => QuestionLoader.loadAircraftData(c.aircraft)));
    allQuestionsCache = loaded.flatMap(d => (d.questions || []).map(q => ({
      ...q,
      aircraft: q.aircraft || d.aircraft,
      sourceDocument: q.sourceDocument || d.sourceDocument
    })));
    return allQuestionsCache;
  }

  function formatOfficialAnswer(q) {
    if (q.subQuestions && Array.isArray(q.subQuestions) && q.subQuestions.length > 0) {
      return q.subQuestions.map((s, idx) => {
        const lbl = s.label || String.fromCharCode(97 + idx) + '.';
        return `<div class="fc-sub-line"><span class="fc-sub-lbl">${esc(lbl)}</span><strong>${esc(s.answer)}${s.unit ? ' ' + esc(s.unit) : ''}</strong></div>`;
      }).join('');
    }
    return `<div class="fc-main-ans">${esc(q.answer)}${q.unit ? ` <span class="fc-unit-pill">${esc(q.unit)}</span>` : ''}</div>`;
  }

  // =========================================================
  // 1. FLASHCARD SPACED REPETITION (SRS)
  // =========================================================
  async function loadFlashcards(aircraft = null, filter = null) {
    if (aircraft !== null) fcState.aircraft = aircraft;
    if (filter !== null) fcState.filter = filter;

    const all = await ensureAllQuestions();
    const srs = Storage.getSRS();
    const now = Date.now();

    let pool = fcState.aircraft === 'ALL' ? all : all.filter(q => q.aircraft === fcState.aircraft);
    if (fcState.filter === 'weak') {
      pool = pool.filter(q => {
        const entry = srs[q.id];
        return entry && (entry.wrong > 0 || entry.box === 0);
      });
    } else if (fcState.filter === 'due') {
      pool = pool.filter(q => {
        const entry = srs[q.id];
        return !entry || entry.box === 0 || (entry.nextReview || 0) <= now;
      });
    }

    // Prioritize previously wrong items first, then unseen
    pool.sort((a, b) => {
      const sa = srs[a.id];
      const sb = srs[b.id];
      const wa = sa ? sa.wrong : 0;
      const wb = sb ? sb.wrong : 0;
      if (wb !== wa) return wb - wa;
      const ba = sa ? sa.box : 0.5;
      const bb = sb ? sb.box : 0.5;
      return ba - bb;
    });

    fcState.deck = pool;
    fcState.index = 0;
    fcState.flipped = false;

    const airSel = document.getElementById('fc-aircraft-select');
    if (airSel) airSel.value = fcState.aircraft;
    const filtSel = document.getElementById('fc-filter-select');
    if (filtSel) filtSel.value = fcState.filter;

    renderFlashcardUI();
  }

  function renderFlashcardUI() {
    const stage = document.getElementById('fc-stage');
    const progressEl = document.getElementById('fc-progress-pill');
    const statsEl = document.getElementById('fc-session-stats');
    if (!stage) return;

    const total = fcState.deck.length;
    if (progressEl) progressEl.textContent = total ? `KARTU ${fcState.index + 1} / ${total}` : '0 KARTU';
    if (statsEl) statsEl.textContent = `Sesi ini: ${fcState.reviewedThisSession} direview`;

    if (total === 0) {
      stage.innerHTML = `
        <div class="tactical-empty-card">
          <h3>Tidak ada kartu jatuh tempo</h3>
          <p>Semua kartu pada filter ini sudah terlatih atau belum ada titik lemah. Ubah filter ke "Semua Kartu" untuk latihan bebas.</p>
          <button class="btn btn-primary" onclick="TacticalModes.loadFlashcards(null, 'all')">Tampilkan Semua Kartu</button>
        </div>
      `;
      return;
    }

    const q = fcState.deck[fcState.index];
    const srs = Storage.getSRS()[q.id];
    const box = srs ? srs.box : 0;
    const cleanQ = (q.question || '').replace(/^\d+[\.\)]\s*/, '');

    stage.innerHTML = `
      <div class="fc-card-shell ${fcState.flipped ? 'is-flipped' : ''}" onclick="TacticalModes.flipCard()" role="button" tabindex="0" aria-label="Balik kartu flashcard">
        <div class="fc-card-face fc-front">
          <div class="fc-meta-row">
            <span class="badge badge-accent">${esc(q.aircraft)}</span>
            <span class="badge badge-subtle">${esc(q.section || 'BOLDFACE')}</span>
            <span class="fc-box-badge box-${box}">SRS BOX ${box}/4</span>
          </div>
          <div class="fc-category">${esc(q.category)}</div>
          <div class="fc-question-text">${esc(cleanQ)}</div>
          <div class="fc-hint-footer">Klik kartu atau tekan <kbd class="kb-key">Space</kbd> untuk membuka kunci jawaban</div>
        </div>
        <div class="fc-card-face fc-back">
          <div class="fc-meta-row">
            <span class="badge badge-accent">KUNCI RESMI</span>
            <span class="badge badge-subtle">${esc(q.sourceDocument || 'AFM')}</span>
          </div>
          <div class="fc-answer-body">${formatOfficialAnswer(q)}</div>
          <div class="fc-hint-footer">Nilai tingkat hafalan Anda di bawah (<kbd class="kb-key">1</kbd>–<kbd class="kb-key">4</kbd>)</div>
        </div>
      </div>

      <div class="fc-rating-bar ${fcState.flipped ? '' : 'is-dimmed'}">
        <button class="btn fc-rate-btn rate-again" onclick="TacticalModes.rateCard(0)"><span class="rate-key">1</span> Ulangi <small>Box 0</small></button>
        <button class="btn fc-rate-btn rate-hard" onclick="TacticalModes.rateCard(1)"><span class="rate-key">2</span> Sulit <small>+1 hari</small></button>
        <button class="btn fc-rate-btn rate-good" onclick="TacticalModes.rateCard(2)"><span class="rate-key">3</span> Lancar <small>+3 hari</small></button>
        <button class="btn fc-rate-btn rate-easy" onclick="TacticalModes.rateCard(3)"><span class="rate-key">4</span> Hafal <small>+7/14 hari</small></button>
      </div>
    `;
  }

  function flipCard() {
    if (!fcState.deck.length) return;
    fcState.flipped = !fcState.flipped;
    if (typeof TacticalAudio !== 'undefined') TacticalAudio.playFlip();
    renderFlashcardUI();
  }

  function rateCard(quality) {
    if (!fcState.deck.length) return;
    const q = fcState.deck[fcState.index];
    Storage.recordSRS(q, quality);
    fcState.reviewedThisSession++;
    if (typeof TacticalAudio !== 'undefined') {
      if (quality === 0) TacticalAudio.playWrong();
      else TacticalAudio.playCorrect();
    }
    if (quality === 0) {
      // Re-insert near end of session for immediate reinforcement
      fcState.deck.push(q);
    }
    fcState.index = (fcState.index + 1) % fcState.deck.length;
    fcState.flipped = false;
    renderFlashcardUI();
  }

  // =========================================================
  // 2. EMERGENCY SPEED DRILL (REFLEX TIMER)
  // =========================================================
  function stopDrillTimer() {
    if (drillState.timerId) {
      clearInterval(drillState.timerId);
      drillState.timerId = null;
    }
  }

  async function initDrillView(preselectAircraft = null) {
    stopDrillTimer();
    drillState.active = false;
    const settings = Storage.getSettings();
    const airSel = document.getElementById('drill-aircraft-select');
    const secSel = document.getElementById('drill-seconds-select');
    if (airSel && preselectAircraft) airSel.value = preselectAircraft;
    if (secSel) secSel.value = String(settings.drillSeconds || 12);

    const setupBox = document.getElementById('drill-setup-panel');
    const arenaBox = document.getElementById('drill-arena-panel');
    const summaryBox = document.getElementById('drill-summary-panel');
    if (setupBox) setupBox.hidden = false;
    if (arenaBox) arenaBox.hidden = true;
    if (summaryBox) summaryBox.hidden = true;
  }

  async function startDrill() {
    stopDrillTimer();
    const aircraft = document.getElementById('drill-aircraft-select')?.value || 'ALL';
    const secondsPerQ = parseInt(document.getElementById('drill-seconds-select')?.value || '12', 10);
    const count = parseInt(document.getElementById('drill-count-select')?.value || '10', 10);
    const focusOnly = document.getElementById('drill-emergency-only')?.checked;

    const all = await ensureAllQuestions();
    // Speed drill works best with single-answer items (not multi-table subQuestions)
    let pool = all.filter(q => (!q.subQuestions || q.subQuestions.length === 0));
    if (aircraft !== 'ALL') pool = pool.filter(q => q.aircraft === aircraft);
    if (focusOnly) {
      const emer = pool.filter(q => /emerg|bold|fire|fail|loss|stall|abort|ditch|rotor/i.test(`${q.section} ${q.category}`));
      if (emer.length >= 3) pool = emer;
    }

    if (pool.length === 0) {
      if (window.App && window.App.showToast) window.App.showToast('Tidak ada soal single-item untuk filter drill ini.', 'warning');
      return;
    }

    const picked = QuestionLoader.shuffle(pool).slice(0, Math.min(count, pool.length));
    drillState = {
      active: true,
      aircraft,
      secondsPerQ,
      count: picked.length,
      questions: picked,
      index: 0,
      timeLeft: secondsPerQ,
      timerId: null,
      correct: 0,
      wrong: 0,
      timeout: 0,
      streak: 0,
      bestStreak: 0,
      results: []
    };

    document.getElementById('drill-setup-panel').hidden = true;
    document.getElementById('drill-summary-panel').hidden = true;
    document.getElementById('drill-arena-panel').hidden = false;

    renderDrillQuestion();
  }

  function renderDrillQuestion() {
    stopDrillTimer();
    if (drillState.index >= drillState.questions.length) {
      finishDrill();
      return;
    }

    const q = drillState.questions[drillState.index];
    drillState.timeLeft = drillState.secondsPerQ;

    document.getElementById('drill-counter').textContent = `DRILL ${drillState.index + 1} / ${drillState.questions.length}`;
    document.getElementById('drill-streak').textContent = `STREAK: ${drillState.streak}`;
    document.getElementById('drill-aircraft-tag').textContent = q.aircraft;
    document.getElementById('drill-category-tag').textContent = `${q.section || 'BOLDFACE'} · ${q.category}`;
    document.getElementById('drill-question-text').textContent = (q.question || '').replace(/^\d+[\.\)]\s*/, '');
    const unitEl = document.getElementById('drill-unit-hint');
    if (unitEl) unitEl.textContent = q.unit ? `Satuan: ${q.unit}` : '';

    const input = document.getElementById('drill-answer-input');
    if (input) {
      input.value = '';
      input.disabled = false;
      input.focus();
    }
    const fb = document.getElementById('drill-feedback');
    if (fb) {
      fb.textContent = '';
      fb.className = 'drill-feedback';
    }

    updateDrillBar();
    drillState.timerId = setInterval(() => {
      drillState.timeLeft = Math.max(0, +(drillState.timeLeft - 0.1).toFixed(1));
      updateDrillBar();
      if (drillState.timeLeft <= 0) {
        stopDrillTimer();
        handleDrillEvaluation('', true);
      }
    }, 100);
  }

  function updateDrillBar() {
    const bar = document.getElementById('drill-timer-fill');
    const txt = document.getElementById('drill-timer-text');
    const pct = Math.max(0, Math.min(100, (drillState.timeLeft / drillState.secondsPerQ) * 100));
    if (bar) {
      bar.style.width = `${pct}%`;
      bar.classList.toggle('is-danger', pct <= 30);
    }
    if (txt) txt.textContent = `${drillState.timeLeft.toFixed(1)}s`;
  }

  function submitDrillAnswer() {
    if (!drillState.active) return;
    stopDrillTimer();
    const input = document.getElementById('drill-answer-input');
    const val = input ? input.value : '';
    handleDrillEvaluation(val, false);
  }

  function handleDrillEvaluation(userVal, isTimeout) {
    const q = drillState.questions[drillState.index];
    const input = document.getElementById('drill-answer-input');
    if (input) input.disabled = true;

    const evalRes = isTimeout
      ? { isCorrect: false, status: 'timeout', feedback: 'Waktu habis!' }
      : Grading.evaluateAnswer(userVal, q.answer, q.acceptedAnswers, q.unit, null);

    const fb = document.getElementById('drill-feedback');
    if (evalRes.isCorrect) {
      drillState.correct++;
      drillState.streak++;
      if (drillState.streak > drillState.bestStreak) drillState.bestStreak = drillState.streak;
      Storage.recordSRS(q, 2);
      if (typeof TacticalAudio !== 'undefined') TacticalAudio.playCorrect();
      if (fb) {
        fb.className = 'drill-feedback is-ok';
        fb.textContent = `TEPAT — ${q.answer}`;
      }
    } else {
      if (isTimeout) drillState.timeout++;
      else drillState.wrong++;
      drillState.streak = 0;
      Storage.recordSRS(q, 0);
      if (typeof TacticalAudio !== 'undefined') TacticalAudio.playWrong();
      if (fb) {
        fb.className = 'drill-feedback is-fail';
        fb.textContent = `${isTimeout ? 'WAKTU HABIS' : 'BELUM TEPAT'} — Kunci: ${q.answer}`;
      }
    }

    drillState.results.push({
      question: q,
      userAnswer: userVal,
      isCorrect: evalRes.isCorrect,
      isTimeout
    });

    setTimeout(() => {
      if (!drillState.active) return;
      drillState.index++;
      renderDrillQuestion();
    }, evalRes.isCorrect ? 750 : 1450);
  }

  function finishDrill() {
    stopDrillTimer();
    drillState.active = false;
    document.getElementById('drill-arena-panel').hidden = true;
    const summaryBox = document.getElementById('drill-summary-panel');
    summaryBox.hidden = false;

    const total = drillState.questions.length;
    const pct = total ? Math.round((drillState.correct / total) * 100) : 0;
    const passing = Storage.getSettings().passingScore || 75;
    if (pct >= passing && typeof TacticalAudio !== 'undefined') TacticalAudio.playPass();

    summaryBox.innerHTML = `
      <div class="drill-summary-header">
        <span class="badge badge-accent">EMERGENCY SPEED DRILL SELESAI</span>
        <div class="drill-final-score ${pct >= passing ? 'pass' : 'fail'}">${pct}%</div>
        <div class="drill-summary-metrics">
          <div><strong>${drillState.correct}</strong><span>Tepat</span></div>
          <div><strong>${drillState.wrong}</strong><span>Salah</span></div>
          <div><strong>${drillState.timeout}</strong><span>Timeout</span></div>
          <div><strong>${drillState.bestStreak}</strong><span>Best Streak</span></div>
        </div>
        <div class="drill-summary-actions">
          <button class="btn btn-primary" onclick="TacticalModes.startDrill()">Ulangi Speed Drill</button>
          <button class="btn btn-secondary" onclick="TacticalModes.initDrillView()">Ubah Pengaturan</button>
          <button class="btn btn-secondary" onclick="Navigation.navigateTo('analytics')">Lihat Readiness Analytics</button>
        </div>
      </div>
      <div class="drill-review-list">
        ${drillState.results.map((r, i) => `
          <div class="drill-review-row ${r.isCorrect ? 'ok' : 'fail'}">
            <div class="drill-rev-q"><strong>${i + 1}. [${esc(r.question.aircraft)}]</strong> ${esc((r.question.question || '').replace(/^\d+[\.\)]\s*/, ''))}</div>
            <div class="drill-rev-ans">
              <span>Jawaban Anda: <strong>${esc(r.isTimeout ? '(Timeout)' : (r.userAnswer || '(Kosong)'))}</strong></span>
              <span>Kunci Resmi: <strong class="ans-key">${esc(r.question.answer)}</strong></span>
            </div>
          </div>
        `).join('')}
      </div>
    `;
  }

  // =========================================================
  // 3. SQUADRON READINESS ANALYTICS & WEAK-SPOT RADAR
  // =========================================================
  async function renderAnalytics() {
    const container = document.getElementById('analytics-dashboard');
    if (!container) return;

    const catalog = await QuestionLoader.loadCatalog();
    const history = Storage.getHistory();
    const srs = Storage.getSRS();
    const weakSpots = Storage.getWeakSpots('ALL');
    const allQ = await ensureAllQuestions();
    const qMap = new Map(allQ.map(q => [q.id, q]));

    const fleetBars = catalog.map(c => {
      const readiness = Storage.getAircraftReadiness(c.aircraft, c.totalQuestions);
      const statusCls = readiness >= 80 ? 'ready' : readiness >= 50 ? 'caution' : 'low';
      return `
        <div class="readiness-row">
          <div class="readiness-label">
            <strong>${esc(c.aircraft)}</strong>
            <small>${c.totalQuestions} soal</small>
          </div>
          <div class="readiness-bar-track">
            <div class="readiness-bar-fill ${statusCls}" style="width: ${readiness}%"></div>
          </div>
          <div class="readiness-pct">${readiness}%</div>
          <button class="btn btn-secondary btn-sm" onclick="Navigation.navigateTo('flashcard', { aircraft: '${esc(c.aircraft)}' })">Latih</button>
        </div>
      `;
    }).join('');

    const trendBars = history.slice(0, 10).reverse().map(h => {
      const score = h.finalScore || 0;
      const cls = h.isPassed ? 'ready' : 'low';
      return `
        <div class="trend-col" title="${esc(h.aircraft)} — ${score}%">
          <div class="trend-val">${score}%</div>
          <div class="trend-bar-wrap">
            <div class="trend-bar ${cls}" style="height: ${Math.max(8, score)}%"></div>
          </div>
          <div class="trend-lbl">${esc((h.aircraft || '').split(' ')[0])}</div>
        </div>
      `;
    }).join('');

    const weakHtml = weakSpots.slice(0, 12).map(w => {
      const q = qMap.get(w.id);
      if (!q) return '';
      return `
        <div class="weak-spot-item">
          <div>
            <div class="weak-meta">
              <span class="badge badge-accent">${esc(q.aircraft)}</span>
              <span class="badge badge-subtle">${esc(q.category)}</span>
              <span class="weak-count-tag">${w.wrong}x salah · Box ${w.box}</span>
            </div>
            <div class="weak-q">${esc((q.question || '').replace(/^\d+[\.\)]\s*/, ''))}</div>
            <div class="weak-a">Kunci: <strong>${esc(q.answer)}</strong></div>
          </div>
        </div>
      `;
    }).join('');

    const totalTracked = Object.keys(srs).length;
    const masteredCount = Object.values(srs).filter(x => x.box >= 3).length;

    container.innerHTML = `
      <div class="analytics-kpi-grid">
        <div class="analytics-kpi">
          <span class="kpi-label">SOAL TERPANTAU SRS</span>
          <strong class="kpi-val">${totalTracked} / ${allQ.length}</strong>
        </div>
        <div class="analytics-kpi">
          <span class="kpi-label">STATUS HAFAL (BOX 3-4)</span>
          <strong class="kpi-val text-ok">${masteredCount}</strong>
        </div>
        <div class="analytics-kpi">
          <span class="kpi-label">TITIK LEMAH AKTIF</span>
          <strong class="kpi-val text-danger">${weakSpots.length}</strong>
        </div>
        <div class="analytics-kpi">
          <span class="kpi-label">TOTAL SESI UJIAN</span>
          <strong class="kpi-val">${history.length}</strong>
        </div>
      </div>

      <div class="analytics-two-col">
        <div class="briefing-panel">
          <div class="panel-header-row">
            <h3>Kesiapan Operasional Per Armada</h3>
            <span class="badge badge-subtle">Readiness Index</span>
          </div>
          <div class="readiness-list">${fleetBars}</div>
        </div>

        <div class="briefing-panel">
          <div class="panel-header-row">
            <h3>Tren Nilai 10 Sesi Terakhir</h3>
            <span class="badge badge-subtle">Standar ${Storage.getSettings().passingScore}%</span>
          </div>
          ${history.length > 0
            ? `<div class="trend-chart">${trendBars}</div>`
            : `<p class="text-secondary">Belum ada riwayat ujian. Selesaikan minimal 1 sesi ujian untuk melihat tren nilai.</p>`}
        </div>
      </div>

      <div class="briefing-panel" style="margin-top: 24px;">
        <div class="panel-header-row">
          <div>
            <h3>Radar Titik Lemah (Weak-Spot Queue)</h3>
            <p class="text-secondary" style="font-size: 0.88rem;">Soal yang paling sering salah saat ujian, Speed Drill, atau Flashcard SRS.</p>
          </div>
          ${weakSpots.length > 0 ? `<button class="btn btn-warning btn-sm" onclick="Navigation.navigateTo('flashcard', { filter: 'weak' })">Latih Semua Titik Lemah</button>` : ''}
        </div>
        ${weakSpots.length > 0
          ? `<div class="weak-spot-list">${weakHtml}</div>`
          : `<p class="text-secondary">Belum ada titik lemah tercatat. Mulai Flashcard SRS, Speed Drill, atau Ujian untuk memetakan titik lemah Anda.</p>`}
      </div>
    `;
  }

  // =========================================================
  // 4. COMMAND PALETTE (Ctrl+K)
  // =========================================================
  async function openPalette() {
    const modal = document.getElementById('cmd-palette-modal');
    if (!modal) return;
    modal.hidden = false;
    const input = document.getElementById('cmd-palette-input');
    if (input) {
      input.value = '';
      input.focus();
    }
    await renderPaletteResults('');
  }

  function closePalette() {
    const modal = document.getElementById('cmd-palette-modal');
    if (modal) modal.hidden = true;
  }

  async function renderPaletteResults(query) {
    const list = document.getElementById('cmd-palette-results');
    if (!list) return;
    const q = (query || '').trim().toLowerCase();

    const quickActions = [
      { type: 'AKSI', title: 'Flashcard & Spaced Repetition (SRS)', sub: 'Latih hafalan Bold Face harian', action: "TacticalModes.closePalette(); Navigation.navigateTo('flashcard')" },
      { type: 'AKSI', title: 'Emergency Speed Drill (Reflex Timer)', sub: 'Uji kecepatan refleks prosedur darurat', action: "TacticalModes.closePalette(); Navigation.navigateTo('drill')" },
      { type: 'AKSI', title: 'Squadron Readiness Analytics', sub: 'Lihat kesiapan armada & titik lemah', action: "TacticalModes.closePalette(); Navigation.navigateTo('analytics')" },
      { type: 'AKSI', title: 'Profil Penerbang, Pengaturan & Backup', sub: 'Atur Nama/NRP, passing score, audio & ekspor backup', action: "TacticalModes.closePalette(); TacticalModes.openSettingsModal()" },
      { type: 'AKSI', title: 'Katalog Bank Soal (479 Soal)', sub: 'Telusuri seluruh data teknis AFM', action: "TacticalModes.closePalette(); Navigation.navigateTo('bank')" }
    ];

    const catalog = await QuestionLoader.loadCatalog();
    const fleetActions = catalog.map(c => ({
      type: 'ARMADA',
      title: `${c.aircraft} — ${c.title}`,
      sub: `${c.totalQuestions} soal · ${c.sourceDocument}`,
      action: `TacticalModes.closePalette(); App.openSetup('${esc(c.aircraft)}')`
    }));

    let matches = [...quickActions, ...fleetActions].filter(item =>
      !q || item.title.toLowerCase().includes(q) || item.sub.toLowerCase().includes(q)
    );

    if (q.length >= 2) {
      const allQ = await ensureAllQuestions();
      const qMatches = allQ.filter(item =>
        (item.question || '').toLowerCase().includes(q) ||
        (item.answer || '').toLowerCase().includes(q) ||
        (item.category || '').toLowerCase().includes(q)
      ).slice(0, 10).map(item => ({
        type: item.aircraft,
        title: (item.question || '').replace(/^\d+[\.\)]\s*/, ''),
        sub: `Kunci: ${item.answer} (${item.category})`,
        action: `TacticalModes.closePalette(); Navigation.navigateTo('bank'); setTimeout(()=>{ const el=document.getElementById('bank-search-input'); if(el){ el.value='${esc(q)}'; App.renderBankFiltered(); } }, 250);`
      }));
      matches = [...matches.slice(0, 6), ...qMatches];
    }

    if (matches.length === 0) {
      list.innerHTML = `<div class="palette-empty">Tidak ditemukan hasil untuk "${esc(query)}".</div>`;
      return;
    }

    list.innerHTML = matches.slice(0, 14).map(m => `
      <button type="button" class="palette-item" onclick="${m.action}">
        <span class="palette-tag">${esc(m.type)}</span>
        <span class="palette-text">
          <strong>${esc(m.title)}</strong>
          <small>${esc(m.sub)}</small>
        </span>
      </button>
    `).join('');
  }

  // =========================================================
  // 5. PILOT PROFILE, SETTINGS & BACKUP MODAL
  // =========================================================
  function openSettingsModal() {
    const modal = document.getElementById('settings-modal');
    if (!modal) return;
    const p = Storage.getProfile();
    const s = Storage.getSettings();

    document.getElementById('prof-name').value = p.name || '';
    document.getElementById('prof-nrp').value = p.rankNrp || '';
    document.getElementById('prof-jabatan').value = p.position || '';
    document.getElementById('prof-kualifikasi').value = p.qualification || '';
    document.getElementById('prof-squadron').value = p.squadron || '';

    document.getElementById('set-passing-score').value = String(s.passingScore || 75);
    document.getElementById('set-drill-seconds').value = String(s.drillSeconds || 12);
    document.getElementById('set-sound-effects').checked = s.soundEffects !== false;

    modal.hidden = false;
  }

  function closeSettingsModal() {
    const modal = document.getElementById('settings-modal');
    if (modal) modal.hidden = true;
  }

  function saveSettingsModal() {
    const profile = Storage.saveProfile({
      name: document.getElementById('prof-name')?.value.trim() || '',
      rankNrp: document.getElementById('prof-nrp')?.value.trim() || '',
      position: document.getElementById('prof-jabatan')?.value.trim() || '',
      qualification: document.getElementById('prof-kualifikasi')?.value.trim() || '',
      squadron: document.getElementById('prof-squadron')?.value.trim() || ''
    });

    Storage.updateSettings({
      passingScore: parseInt(document.getElementById('set-passing-score')?.value || '75', 10),
      drillSeconds: parseInt(document.getElementById('set-drill-seconds')?.value || '12', 10),
      soundEffects: Boolean(document.getElementById('set-sound-effects')?.checked)
    });

    applyProfileToPaperSheet(profile);
    closeSettingsModal();
    if (window.App && window.App.showToast) {
      window.App.showToast('Profil penerbang & pengaturan tersimpan.', 'success');
    }
    if (typeof TacticalAudio !== 'undefined') TacticalAudio.playCorrect();
  }

  function applyProfileToPaperSheet(profile = null) {
    const p = profile || Storage.getProfile();
    const map = {
      'paper-cand-name': p.name,
      'paper-cand-nrp': p.rankNrp,
      'paper-cand-jabatan': p.position,
      'paper-cand-kualifikasi': p.qualification
    };
    Object.entries(map).forEach(([id, val]) => {
      const el = document.getElementById(id);
      if (el && val && !el.value) el.value = val;
    });
    const dateEl = document.getElementById('paper-cand-date');
    if (dateEl && !dateEl.value) {
      const now = new Date();
      dateEl.value = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;
    }
  }

  function exportBackup() {
    const data = Storage.exportAllData();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `squadron-boldface-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    if (window.App && window.App.showToast) window.App.showToast('Backup JSON berhasil diunduh.', 'success');
  }

  function triggerImportBackup() {
    const inp = document.getElementById('backup-file-input');
    if (inp) inp.click();
  }

  function onImportBackupFile(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        const res = Storage.importAllData(parsed);
        if (res.ok) {
          if (window.App && window.App.showToast) window.App.showToast('Data backup berhasil dipulihkan! Memuat ulang tampilan...', 'success');
          closeSettingsModal();
          Navigation.navigateTo('home');
        } else {
          if (window.App && window.App.showToast) window.App.showToast(res.error, 'error');
        }
      } catch (e) {
        if (window.App && window.App.showToast) window.App.showToast('File backup rusak atau bukan JSON valid.', 'error');
      }
    };
    reader.readAsText(file);
    event.target.value = '';
  }

  // =========================================================
  // 6. PRINTABLE SQUADRON EVALUATION CERTIFICATE
  // =========================================================
  function printCertificate(resultPayload) {
    const p = Storage.getProfile();
    const certBox = document.getElementById('printable-certificate');
    if (!certBox || !resultPayload) return;

    const today = new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' });
    certBox.innerHTML = `
      <div class="cert-frame">
        <div class="cert-top-bar">SQUADRON FLIGHT CREW STANDARDIZATION &amp; EVALUATION</div>
        <h1 class="cert-title">SURAT KETERANGAN HASIL EVALUASI BOLD FACE</h1>
        <p class="cert-sub">Dokumen Evaluasi Resmi Berbasis Aircraft Flight Manual (AFM)</p>
        <table class="cert-table">
          <tr><td>NAMA PENERBANG</td><td>:</td><td><strong>${esc(p.name || '..................................................')}</strong></td></tr>
          <tr><td>PANGKAT / NRP</td><td>:</td><td>${esc(p.rankNrp || '..................................................')}</td></tr>
          <tr><td>JABATAN / SKUADRON</td><td>:</td><td>${esc([p.position, p.squadron].filter(Boolean).join(' / ') || '..................................................')}</td></tr>
          <tr><td>KUALIFIKASI</td><td>:</td><td>${esc(p.qualification || '..................................................')}</td></tr>
          <tr><td>ARMADA PESAWAT</td><td>:</td><td><strong>${esc(resultPayload.submissionRecord?.aircraft || '')}</strong></td></tr>
          <tr><td>TANGGAL EVALUASI</td><td>:</td><td>${esc(today)}</td></tr>
        </table>
        <div class="cert-score-box">
          <div><span>NILAI AKHIR</span><strong>${resultPayload.finalScore}%</strong></div>
          <div><span>STATUS</span><strong>${resultPayload.isPassed ? 'LULUS / QUALIFIED' : 'TIDAK LULUS / RE-EVALUATION'}</strong></div>
          <div><span>AKURASI</span><strong>${resultPayload.correctCount} / ${resultPayload.totalQuestions} Soal</strong></div>
          <div><span>DURASI</span><strong>${esc(resultPayload.elapsedFormatted || '00:00')}</strong></div>
        </div>
        <div class="cert-sign-row">
          <div><p>Peserta Evaluasi,</p><div class="sign-line"></div><small>${esc(p.name || '( ............................ )')}</small></div>
          <div><p>Instruktur / Penguji,</p><div class="sign-line"></div><small>( ............................ )</small></div>
        </div>
      </div>
    `;

    document.body.classList.add('printing-certificate');
    window.print();
    setTimeout(() => document.body.classList.remove('printing-certificate'), 500);
  }

  // Global keyboard shortcuts for Ctrl+K and Flashcard / Drill
  function bindGlobalShortcuts() {
    if (typeof document === 'undefined') return;
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        openPalette();
        return;
      }
      if (e.key === 'Escape') {
        closePalette();
        closeSettingsModal();
        return;
      }

      const activeView = document.body.dataset.activeView;
      if (activeView === 'flashcard' && !e.target.matches('input,textarea,select')) {
        if (e.code === 'Space') {
          e.preventDefault();
          flipCard();
        } else if (fcState.flipped && ['1', '2', '3', '4'].includes(e.key)) {
          e.preventDefault();
          rateCard(parseInt(e.key, 10) - 1);
        }
      }
    });
  }

  return {
    loadFlashcards,
    flipCard,
    rateCard,
    initDrillView,
    startDrill,
    submitDrillAnswer,
    stopDrillTimer,
    renderAnalytics,
    openPalette,
    closePalette,
    renderPaletteResults,
    openSettingsModal,
    closeSettingsModal,
    saveSettingsModal,
    applyProfileToPaperSheet,
    exportBackup,
    triggerImportBackup,
    onImportBackupFile,
    printCertificate,
    bindGlobalShortcuts
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = TacticalModes;
}
if (typeof globalThis !== 'undefined') {
  globalThis.TacticalModes = TacticalModes;
}

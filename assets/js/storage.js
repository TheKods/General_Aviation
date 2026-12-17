/**
 * Storage Manager for Squadron Boldface Evaluation Suite
 * Handles LocalStorage persistence for drafts, history, pilot profile, SRS mastery, settings & backups.
 */
const Storage = (() => {
  const PREFIX = 'aetp_v1_';

  const isAvailable = () => {
    try {
      const test = '__storage_test__';
      localStorage.setItem(test, test);
      localStorage.removeItem(test);
      return true;
    } catch (e) {
      return false;
    }
  };

  const get = (key, defaultValue = null) => {
    if (!isAvailable()) return defaultValue;
    try {
      const val = localStorage.getItem(PREFIX + key);
      return val ? JSON.parse(val) : defaultValue;
    } catch (e) {
      console.error(`Error reading key ${key} from storage:`, e);
      return defaultValue;
    }
  };

  const set = (key, value) => {
    if (!isAvailable()) return false;
    try {
      localStorage.setItem(PREFIX + key, JSON.stringify(value));
      return true;
    } catch (e) {
      console.error(`Error saving key ${key} to storage:`, e);
      return false;
    }
  };

  const remove = (key) => {
    if (!isAvailable()) return;
    try {
      localStorage.removeItem(PREFIX + key);
    } catch (e) {
      console.error(`Error removing key ${key} from storage:`, e);
    }
  };

  // Aircraft-specific draft answers & flags
  const getDraftAnswers = (aircraft) => get(`answers_${aircraft}`, {});
  const saveDraftAnswers = (aircraft, answers) => set(`answers_${aircraft}`, answers);
  const clearDraftAnswers = (aircraft) => remove(`answers_${aircraft}`);

  const getDraftFlags = (aircraft) => get(`flags_${aircraft}`, []);
  const saveDraftFlags = (aircraft, flags) => set(`flags_${aircraft}`, flags);

  // Exam History
  const getHistory = () => get('history', []);

  const saveExamResult = (record) => {
    const list = getHistory();
    list.unshift({
      id: 'EXAM-' + Date.now(),
      timestamp: new Date().toISOString(),
      ...record
    });
    return set('history', list.slice(0, 80));
  };

  const clearHistory = () => remove('history');

  // Settings
  const getSettings = () => {
    const defaults = {
      theme: 'dark',
      passingScore: 75,
      soundEffects: true,
      drillSeconds: 12
    };
    const stored = get('settings', null);
    return stored ? { ...defaults, ...stored } : defaults;
  };

  const updateSettings = (updates) => {
    const updated = { ...getSettings(), ...updates };
    set('settings', updated);
    return updated;
  };

  // Pilot Profile (auto-fills Paper Sheet & Evaluation Certificate)
  const getProfile = () => {
    const defaults = {
      name: '',
      rankNrp: '',
      position: '',
      qualification: '',
      squadron: ''
    };
    const stored = get('profile', null);
    return stored ? { ...defaults, ...stored } : defaults;
  };

  const saveProfile = (updates) => {
    const updated = { ...getProfile(), ...updates };
    set('profile', updated);
    return updated;
  };

  // Spaced Repetition (SRS) & Weak-Spot Mastery Store
  // Keyed by question.id -> { aircraft, category, box (0..4), nextReview (ms), streak, correct, wrong, lastSeen }
  const BOX_INTERVALS_DAYS = [0, 1, 3, 7, 14];

  const getSRS = () => get('srs', {});

  /**
   * quality: 0 (Again/Wrong), 1 (Hard), 2 (Good), 3 (Easy/Mastered)
   */
  const recordSRS = (question, quality) => {
    if (!question || !question.id) return null;
    const store = getSRS();
    const prev = store[question.id] || {
      id: question.id,
      aircraft: question.aircraft || '',
      category: question.category || 'General',
      box: 0,
      streak: 0,
      correct: 0,
      wrong: 0,
      nextReview: 0,
      lastSeen: 0
    };

    const now = Date.now();
    let nextBox = prev.box;
    let streak = prev.streak;
    let correct = prev.correct;
    let wrong = prev.wrong;

    if (quality <= 0) {
      nextBox = 0;
      streak = 0;
      wrong += 1;
    } else if (quality === 1) {
      nextBox = Math.max(1, prev.box);
      streak += 1;
      correct += 1;
    } else if (quality === 2) {
      nextBox = Math.min(4, prev.box + 1);
      streak += 1;
      correct += 1;
    } else {
      nextBox = Math.min(4, prev.box + 2);
      streak += 1;
      correct += 1;
    }

    const days = BOX_INTERVALS_DAYS[nextBox] || 0;
    const entry = {
      ...prev,
      aircraft: question.aircraft || prev.aircraft,
      category: question.category || prev.category,
      box: nextBox,
      streak,
      correct,
      wrong,
      lastSeen: now,
      nextReview: now + days * 24 * 60 * 60 * 1000
    };

    store[question.id] = entry;
    set('srs', store);
    return entry;
  };

  const getAircraftReadiness = (aircraft, totalQuestions) => {
    const store = getSRS();
    const history = getHistory().filter(h => h.aircraft === aircraft);
    const items = Object.values(store).filter(i => i.aircraft === aircraft);

    let srsPct = 0;
    if (totalQuestions > 0 && items.length > 0) {
      const masteredWeight = items.reduce((acc, it) => acc + Math.min(4, it.box || 0) / 4, 0);
      srsPct = Math.round((masteredWeight / totalQuestions) * 100);
    }

    let histPct = 0;
    if (history.length > 0) {
      const recent = history.slice(0, 5);
      histPct = Math.round(recent.reduce((a, b) => a + (b.finalScore || 0), 0) / recent.length);
    }

    if (history.length > 0 && items.length > 0) {
      return Math.round(histPct * 0.65 + srsPct * 0.35);
    }
    return Math.max(histPct, srsPct);
  };

  const getWeakSpots = (aircraftFilter = 'ALL') => {
    const store = getSRS();
    return Object.values(store)
      .filter(it => (aircraftFilter === 'ALL' || it.aircraft === aircraftFilter) && (it.wrong > 0 || it.box === 0))
      .sort((a, b) => (b.wrong - a.wrong) || (a.box - b.box));
  };

  // Full Backup Export / Import
  const exportAllData = () => ({
    schema: 'squadron-boldface-backup-v1',
    exportedAt: new Date().toISOString(),
    settings: getSettings(),
    profile: getProfile(),
    history: getHistory(),
    srs: getSRS()
  });

  const importAllData = (payload) => {
    if (!payload || typeof payload !== 'object' || payload.schema !== 'squadron-boldface-backup-v1') {
      return { ok: false, error: 'Format file backup tidak valid.' };
    }
    if (payload.settings && typeof payload.settings === 'object') set('settings', payload.settings);
    if (payload.profile && typeof payload.profile === 'object') set('profile', payload.profile);
    if (Array.isArray(payload.history)) set('history', payload.history.slice(0, 80));
    if (payload.srs && typeof payload.srs === 'object') set('srs', payload.srs);
    return { ok: true };
  };

  return {
    isAvailable,
    get,
    set,
    remove,
    getDraftAnswers,
    saveDraftAnswers,
    clearDraftAnswers,
    getDraftFlags,
    saveDraftFlags,
    getHistory,
    saveExamResult,
    clearHistory,
    getSettings,
    updateSettings,
    getProfile,
    saveProfile,
    getSRS,
    recordSRS,
    getAircraftReadiness,
    getWeakSpots,
    exportAllData,
    importAllData
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = Storage;
}
if (typeof globalThis !== 'undefined') {
  globalThis.Storage = Storage;
}

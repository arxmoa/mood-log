(() => {
  'use strict';

  const APP_CONFIG = {
    appId: 'mood-log',
    appName: 'Mood Log',
    storageKey: 'pidas_micro_mood-log_v1',
    schemaVersion: 1,
    defaultMoods: ['고요', '무거움', '복잡함', '따뜻함', '홀가분'],
    projectLink: '',
    expiresAt: null,
  };

  const STRUCTURED_MODES = {
    self_audit: {
      heading: '[자기평가 보정]',
      f1Label: '사실 (일어난 일)',
      f1Placeholder: '예: 목표 2개 중 1개 못 끝냄',
      f1Prefix: '- 사실(일어난 일): ',
      f2Label: '내 해석 (감정·평가)',
      f2Placeholder: '예: 또 계획만 세우고 못 지키는 듯',
      f2Prefix: '- 내 해석(감정·평가): ',
      f3Label: '다음 대응 1줄',
      f3Placeholder: '예: 내일은 목표 1개만, 폰은 거실에',
      f3Prefix: '- 다음 대응 1줄: ',
    },
    decision: {
      heading: '[의사결정 로그]',
      f1Label: '선택 (A 대신 B)',
      f1Placeholder: '예: 3끼 대신 저녁 1일 1식 (28일)',
      f1Prefix: '- 선택(A 대신 B): ',
      f2Label: '핵심 가정·기대 결과',
      f2Placeholder: '예: 식곤증 줄어 산출 상승. 3일 멍하면 중단',
      f2Prefix: '- 핵심 가정·기대 결과: ',
      f3Prefix: '- 검증 예정일: ',
    },
  };

  function createEmptyDraft() {
    return {
      mode: 'free',
      text: '',
      mood: '',
      self_audit: { f1: '', f2: '', f3: '' },
      decision: { f1: '', f2: '', date: '' },
    };
  }

  function createDefaultState() {
    return {
      version: APP_CONFIG.schemaVersion,
      entries: [],
      draft: createEmptyDraft(),
      theme: 'auto',
      settings: {
        projectLink: APP_CONFIG.projectLink,
        moods: [...APP_CONFIG.defaultMoods],
      },
    };
  }

  let state = loadState();
  let filterMood = '';
  let searchQuery = '';
  let exportScope = 'unsynced'; // 'unsynced' | 'all'
  let editingId = null;
  let clearArmed = false;
  let clearArmTimer = null;
  let resetArmed = false;
  let resetArmTimer = null;
  let toastTimer = null;
  let lastDeleted = null;

  // PWA Install & Update State
  const isHttpOrigin = /^https?:$/.test(window.location.protocol);
  let deferredInstallPrompt = null;
  let waitingWorker = null;
  let updateNotified = false;

  const els = {
    entryCount: document.getElementById('entry-count'),
    expiryBanner: document.getElementById('expiry-banner'),
    pwaBtn: document.getElementById('pwa-btn'),
    toggleSearchBtn: document.getElementById('toggle-search-btn'),
    toggleSettingsBtn: document.getElementById('toggle-settings-btn'),
    themeBtn: document.getElementById('theme-btn'),
    settingsPanel: document.getElementById('settings-panel'),
    settingProjectLink: document.getElementById('setting-project-link'),
    settingMoods: document.getElementById('setting-moods'),
    saveSettingsBtn: document.getElementById('save-settings-btn'),
    resetMoodsBtn: document.getElementById('reset-moods-btn'),
    backupJsonBtn: document.getElementById('backup-json-btn'),
    restoreJsonBtn: document.getElementById('restore-json-btn'),
    restoreFileInput: document.getElementById('restore-file-input'),
    factoryResetBtn: document.getElementById('factory-reset-btn'),
    modeBtns: Array.from(document.querySelectorAll('[data-mode]')),
    noteInput: document.getElementById('note-input'),
    structuredForm: document.getElementById('structured-form'),
    sfLabel1: document.getElementById('sf-label-1'),
    sfLabel2: document.getElementById('sf-label-2'),
    sfLabel3: document.getElementById('sf-label-3'),
    sfInput1: document.getElementById('sf-input-1'),
    sfInput2: document.getElementById('sf-input-2'),
    sfInput3: document.getElementById('sf-input-3'),
    sfInputDate: document.getElementById('sf-input-date'),
    sfField3Text: document.getElementById('sf-field-3-text'),
    sfField3Date: document.getElementById('sf-field-3-date'),
    moodChips: document.getElementById('mood-chips'),
    draftStatus: document.getElementById('draft-status'),
    saveBtn: document.getElementById('save-btn'),
    filterBar: document.getElementById('filter-bar'),
    searchInput: document.getElementById('search-input'),
    filterChips: document.getElementById('filter-chips'),
    scopeTabs: Array.from(document.querySelectorAll('[data-export-scope]')),
    unsyncedCount: document.getElementById('unsynced-count'),
    shareBtn: document.getElementById('share-btn'),
    downloadBtn: document.getElementById('download-btn'),
    copyBtn: document.getElementById('copy-btn'),
    markSyncedBtn: document.getElementById('mark-synced-btn'),
    clearBtn: document.getElementById('clear-btn'),
    feed: document.getElementById('feed'),
    toast: document.getElementById('toast'),
    toastMessage: document.getElementById('toast-message'),
    toastAction: document.getElementById('toast-action'),
  };

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function formatLocalDate(date) {
    return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
  }

  function formatLocalTime(date) {
    return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
  }

  function getDefaultReviewDate() {
    return formatLocalDate(new Date(Date.now() + 28 * 24 * 60 * 60 * 1000));
  }

  function normalizeMoods(rawList) {
    if (!Array.isArray(rawList)) return [...APP_CONFIG.defaultMoods];
    const seen = new Set();
    const cleaned = [];
    for (const item of rawList) {
      const label = String(item || '').trim().slice(0, 16);
      if (label && !seen.has(label)) {
        seen.add(label);
        cleaned.push(label);
      }
    }
    return cleaned.length > 0 ? cleaned.slice(0, 12) : [...APP_CONFIG.defaultMoods];
  }

  function normalizeDraft(raw) {
    const base = createEmptyDraft();
    if (!raw || typeof raw !== 'object') return base;
    const mode = ['free', 'self_audit', 'decision'].includes(raw.mode) ? raw.mode : 'free';
    const sa = raw.self_audit && typeof raw.self_audit === 'object' ? raw.self_audit : {};
    const dc = raw.decision && typeof raw.decision === 'object' ? raw.decision : {};
    return {
      mode,
      text: String(raw.text || ''),
      mood: String(raw.mood || ''),
      self_audit: {
        f1: String(sa.f1 || ''),
        f2: String(sa.f2 || ''),
        f3: String(sa.f3 || ''),
      },
      decision: {
        f1: String(dc.f1 || ''),
        f2: String(dc.f2 || ''),
        date: typeof dc.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dc.date) ? dc.date : '',
      },
    };
  }

  function normalizeEntry(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const text = String(raw.text || '').trim();
    if (!text) return null;
    const parsedDate = raw.createdAt ? new Date(raw.createdAt) : new Date();
    const validDate = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
    return {
      id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : generateId(),
      createdAt: validDate.toISOString(),
      localDate: typeof raw.localDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.localDate)
        ? raw.localDate
        : formatLocalDate(validDate),
      localTime: typeof raw.localTime === 'string' && /^\d{2}:\d{2}$/.test(raw.localTime)
        ? raw.localTime
        : formatLocalTime(validDate),
      mood: typeof raw.mood === 'string' ? raw.mood.trim().slice(0, 16) : '',
      text,
      syncedAt: typeof raw.syncedAt === 'string' && raw.syncedAt.trim() ? raw.syncedAt.trim() : null,
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(APP_CONFIG.storageKey);
      if (!raw) return createDefaultState();
      const parsed = JSON.parse(raw);
      const entries = Array.isArray(parsed.entries)
        ? parsed.entries.map(normalizeEntry).filter(Boolean)
        : [];
      const settingsObj = parsed.settings && typeof parsed.settings === 'object' ? parsed.settings : {};
      return {
        version: APP_CONFIG.schemaVersion,
        entries,
        draft: normalizeDraft(parsed.draft),
        theme: ['auto', 'light', 'dark'].includes(parsed.theme) ? parsed.theme : 'auto',
        settings: {
          projectLink: typeof settingsObj.projectLink === 'string' ? settingsObj.projectLink.trim() : APP_CONFIG.projectLink,
          moods: normalizeMoods(settingsObj.moods),
        },
      };
    } catch {
      return createDefaultState();
    }
  }

  function isDefaultSettings(settings) {
    if (settings.projectLink !== APP_CONFIG.projectLink) return false;
    if (settings.moods.length !== APP_CONFIG.defaultMoods.length) return false;
    return settings.moods.every((m, i) => m === APP_CONFIG.defaultMoods[i]);
  }

  function persistState() {
    try {
      localStorage.setItem(APP_CONFIG.storageKey, JSON.stringify(state));
    } catch {
      showToast('브라우저 저장 공간이 부족합니다.');
    }
  }

  function generateId() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    return `ml_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function isStandaloneMode() {
    if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) {
      return true;
    }
    return Boolean(window.navigator && window.navigator.standalone);
  }

  function isIosSafari() {
    if (typeof navigator === 'undefined') return false;
    const ua = navigator.userAgent || '';
    const isIos = /iPad|iPhone|iPod/.test(ua) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const isWebkit = /WebKit/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
    return isIos && isWebkit;
  }

  function syncPwaButton() {
    if (!els.pwaBtn) return;
    if (waitingWorker) {
      els.pwaBtn.hidden = false;
      els.pwaBtn.textContent = '업데이트';
      els.pwaBtn.classList.remove('is-install');
      els.pwaBtn.classList.add('is-update');
      return;
    }
    if (!isHttpOrigin || isStandaloneMode()) {
      els.pwaBtn.hidden = true;
      return;
    }
    els.pwaBtn.hidden = false;
    els.pwaBtn.textContent = '설치';
    els.pwaBtn.classList.remove('is-update');
    els.pwaBtn.classList.add('is-install');
  }

  async function handlePwaButtonClick() {
    if (waitingWorker) {
      try {
        waitingWorker.postMessage({ type: 'SKIP_WAITING' });
      } catch {
        window.location.reload();
      }
      return;
    }
    if (isStandaloneMode()) {
      showToast('이미 홈 화면 앱으로 실행 중입니다.');
      return;
    }
    if (deferredInstallPrompt) {
      const promptEvent = deferredInstallPrompt;
      deferredInstallPrompt = null;
      syncPwaButton();
      try {
        promptEvent.prompt();
        const choice = await promptEvent.userChoice;
        if (choice && choice.outcome === 'accepted') {
          showToast('홈 화면에 Mood Log를 추가했어요.');
        }
      } catch {
        // ignore prompt errors
      }
      return;
    }
    if (isIosSafari()) {
      showToast('Safari 공유 버튼(□↑) → "홈 화면에 추가"로 설치하세요.');
      return;
    }
    showToast('브라우저 메뉴에서 "홈 화면에 추가" 또는 "앱 설치"를 선택하세요.');
  }

  function bindPwaLifecycle() {
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      syncPwaButton();
    });

    window.addEventListener('appinstalled', () => {
      deferredInstallPrompt = null;
      syncPwaButton();
      showToast('Mood Log 설치가 완료됐어요.');
    });

    window.addEventListener('offline', () => {
      showToast('오프라인 상태에서도 로컬 기록과 환류 준비가 계속 동작합니다.');
    });

    if (isHttpOrigin && 'serviceWorker' in navigator) {
      let reloaded = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (reloaded) return;
        reloaded = true;
        window.location.reload();
      });

      window.addEventListener('load', () => {
        navigator.serviceWorker
          .register('./sw.js', { scope: './' })
          .then((reg) => {
            if (reg.waiting) {
              waitingWorker = reg.waiting;
              syncPwaButton();
              if (!updateNotified) {
                updateNotified = true;
                showToast('새 버전이 준비됐어요! 상단 [업데이트]를 눌러 적용하세요.');
              }
            }
            reg.addEventListener('updatefound', () => {
              const installing = reg.installing;
              if (!installing) return;
              installing.addEventListener('statechange', () => {
                if (installing.state === 'installed' && navigator.serviceWorker.controller) {
                  waitingWorker = reg.waiting || installing;
                  syncPwaButton();
                  if (!updateNotified) {
                    updateNotified = true;
                    showToast('새 버전이 다운로드됐어요! 상단 [업데이트]를 눌러 적용하세요.');
                  }
                }
              });
            });
          })
          .catch(() => {});
      });
    }

    syncPwaButton();
  }

  function applyTheme() {
    const root = document.documentElement;
    if (state.theme === 'auto') {
      root.removeAttribute('data-theme');
      els.themeBtn.textContent = '자동';
    } else if (state.theme === 'dark') {
      root.setAttribute('data-theme', 'dark');
      els.themeBtn.textContent = '다크';
    } else {
      root.setAttribute('data-theme', 'light');
      els.themeBtn.textContent = '라이트';
    }
  }

  function cycleTheme() {
    const order = ['auto', 'dark', 'light'];
    const idx = order.indexOf(state.theme);
    state.theme = order[(idx + 1) % order.length];
    persistState();
    applyTheme();
  }

  function renderExpiryBanner() {
    if (!APP_CONFIG.expiresAt) {
      els.expiryBanner.hidden = true;
      return;
    }
    const today = formatLocalDate(new Date());
    if (today >= APP_CONFIG.expiresAt) {
      els.expiryBanner.textContent = `만료 예정일(${APP_CONFIG.expiresAt})이 지났습니다. 기록을 P-IDAS Inbox로 환류한 뒤 정리해 주세요.`;
      els.expiryBanner.hidden = false;
    } else {
      els.expiryBanner.textContent = `종료 예정일: ${APP_CONFIG.expiresAt} · 끝나면 순수 마크다운으로 Inbox에 환류할 수 있습니다.`;
      els.expiryBanner.hidden = false;
    }
  }

  function renderMoodChips() {
    const moods = state.settings.moods;
    els.moodChips.innerHTML = moods
      .map((mood) => {
        const active = state.draft.mood === mood ? ' is-active' : '';
        return `<button type="button" class="chip${active}" data-mood="${escapeHtml(mood)}">${escapeHtml(mood)}</button>`;
      })
      .join('');
  }

  function renderFilterChips() {
    const moodSet = new Set(state.settings.moods);
    for (const entry of state.entries) {
      if (entry.mood) moodSet.add(entry.mood);
    }
    const moods = Array.from(moodSet);
    if (filterMood && !moodSet.has(filterMood)) {
      filterMood = '';
    }

    const parts = [
      `<button type="button" class="filter-chip${filterMood === '' ? ' is-active' : ''}" data-filter="">전체</button>`,
    ];
    for (const mood of moods) {
      const active = filterMood === mood ? ' is-active' : '';
      parts.push(`<button type="button" class="filter-chip${active}" data-filter="${escapeHtml(mood)}">${escapeHtml(mood)}</button>`);
    }
    els.filterChips.innerHTML = parts.join('');
  }

  function syncSettingsInputs() {
    els.settingProjectLink.value = state.settings.projectLink;
    els.settingMoods.value = state.settings.moods.join(', ');
  }

  function saveSettings() {
    const nextLink = els.settingProjectLink.value.trim();
    const rawMoods = els.settingMoods.value.split(',');
    const nextMoods = normalizeMoods(rawMoods);

    state.settings.projectLink = nextLink;
    state.settings.moods = nextMoods;
    if (state.draft.mood && !nextMoods.includes(state.draft.mood)) {
      state.draft.mood = '';
    }
    persistState();

    syncSettingsInputs();
    renderMoodChips();
    renderFilterChips();
    showToast('설정을 이 기기에 저장했어요.');
  }

  function resetDefaultMoods() {
    els.settingMoods.value = APP_CONFIG.defaultMoods.join(', ');
    saveSettings();
  }

  function resizeTextarea(textarea) {
    textarea.style.height = 'auto';
    textarea.style.height = `${Math.max(104, textarea.scrollHeight)}px`;
  }

  function hasActiveDraftContent() {
    const mode = state.draft.mode;
    if (mode === 'self_audit') {
      const sa = state.draft.self_audit;
      return Boolean(sa.f1.trim() || sa.f2.trim() || sa.f3.trim());
    }
    if (mode === 'decision') {
      const dc = state.draft.decision;
      return Boolean(dc.f1.trim() || dc.f2.trim());
    }
    return state.draft.text.trim().length > 0;
  }

  function hasAnyDraftContent() {
    const sa = state.draft.self_audit;
    const dc = state.draft.decision;
    return Boolean(
      state.draft.text.trim() ||
      sa.f1.trim() || sa.f2.trim() || sa.f3.trim() ||
      dc.f1.trim() || dc.f2.trim()
    );
  }

  function updateSaveButton() {
    els.saveBtn.disabled = !hasActiveDraftContent();
  }

  function syncComposerFromDraft() {
    const mode = state.draft.mode || 'free';

    els.modeBtns.forEach((btn) => {
      const active = btn.dataset.mode === mode;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    if (mode === 'free') {
      els.noteInput.hidden = false;
      els.structuredForm.hidden = true;
      els.noteInput.value = state.draft.text;
      resizeTextarea(els.noteInput);
    } else {
      const meta = STRUCTURED_MODES[mode];
      els.noteInput.hidden = true;
      els.structuredForm.hidden = false;
      els.sfLabel1.textContent = meta.f1Label;
      els.sfInput1.placeholder = meta.f1Placeholder;
      els.sfLabel2.textContent = meta.f2Label;
      els.sfInput2.placeholder = meta.f2Placeholder;

      if (mode === 'self_audit') {
        els.sfField3Text.hidden = false;
        els.sfField3Date.hidden = true;
        els.sfLabel3.textContent = meta.f3Label;
        els.sfInput3.placeholder = meta.f3Placeholder;
        els.sfInput2.setAttribute('enterkeyhint', 'next');
        els.sfInput1.value = state.draft.self_audit.f1;
        els.sfInput2.value = state.draft.self_audit.f2;
        els.sfInput3.value = state.draft.self_audit.f3;
      } else {
        els.sfField3Text.hidden = true;
        els.sfField3Date.hidden = false;
        els.sfInput2.setAttribute('enterkeyhint', 'done');
        els.sfInput1.value = state.draft.decision.f1;
        els.sfInput2.value = state.draft.decision.f2;
        els.sfInputDate.value = state.draft.decision.date || getDefaultReviewDate();
      }
    }

    renderMoodChips();
    updateSaveButton();
    els.draftStatus.textContent = hasActiveDraftContent() ? '임시 저장됨' : '';
  }

  function setComposerMode(nextMode, options = {}) {
    if (!['free', 'self_audit', 'decision'].includes(nextMode)) return;
    state.draft.mode = nextMode;
    persistState();
    syncComposerFromDraft();

    if (options.focus) {
      requestAnimationFrame(() => {
        if (nextMode === 'free') {
          els.noteInput.focus();
          const len = els.noteInput.value.length;
          els.noteInput.setSelectionRange(len, len);
        } else {
          els.sfInput1.focus();
          const len = els.sfInput1.value.length;
          els.sfInput1.setSelectionRange(len, len);
        }
      });
    }
  }

  function handleDraftChange() {
    state.draft.text = els.noteInput.value;
    persistState();
    resizeTextarea(els.noteInput);
    updateSaveButton();
    els.draftStatus.textContent = hasActiveDraftContent() ? '임시 저장됨' : '';
  }

  function handleStructuredInput() {
    const mode = state.draft.mode;
    if (mode === 'self_audit') {
      state.draft.self_audit.f1 = els.sfInput1.value;
      state.draft.self_audit.f2 = els.sfInput2.value;
      state.draft.self_audit.f3 = els.sfInput3.value;
    } else if (mode === 'decision') {
      state.draft.decision.f1 = els.sfInput1.value;
      state.draft.decision.f2 = els.sfInput2.value;
      state.draft.decision.date = els.sfInputDate.value;
    }
    persistState();
    updateSaveButton();
    els.draftStatus.textContent = hasActiveDraftContent() ? '임시 저장됨' : '';
  }

  function buildEntryTextFromDraft() {
    const mode = state.draft.mode;
    if (mode === 'self_audit') {
      const meta = STRUCTURED_MODES.self_audit;
      const f1 = state.draft.self_audit.f1.trim();
      const f2 = state.draft.self_audit.f2.trim();
      const f3 = state.draft.self_audit.f3.trim();
      if (!f1 && !f2 && !f3) return '';
      return [
        meta.heading,
        `${meta.f1Prefix}${f1 || '-'}`,
        `${meta.f2Prefix}${f2 || '-'}`,
        `${meta.f3Prefix}${f3 || '-'}`,
      ].join('\n');
    }

    if (mode === 'decision') {
      const meta = STRUCTURED_MODES.decision;
      const f1 = state.draft.decision.f1.trim();
      const f2 = state.draft.decision.f2.trim();
      const dateVal = (state.draft.decision.date || els.sfInputDate.value || getDefaultReviewDate()).trim();
      if (!f1 && !f2) return '';
      return [
        meta.heading,
        `${meta.f1Prefix}${f1 || '-'}`,
        `${meta.f2Prefix}${f2 || '-'}`,
        `${meta.f3Prefix}${dateVal}`,
      ].join('\n');
    }

    return els.noteInput.value.trim();
  }

  function applyUrlShortcutParams() {
    try {
      const params = new URLSearchParams(window.location.search);
      const templateParam = params.get('template');
      const focusParam = params.get('focus');
      let handled = false;

      if (templateParam === 'self_audit' || templateParam === 'decision') {
        handled = true;
        setComposerMode(templateParam, { focus: true });
      } else if (focusParam === '1') {
        handled = true;
        setComposerMode(state.draft.mode || 'free', { focus: true });
      }

      if (handled && window.history && typeof window.history.replaceState === 'function') {
        window.history.replaceState({}, '', window.location.pathname);
      }
      return handled;
    } catch {
      return false;
    }
  }

  function saveEntry() {
    const text = buildEntryTextFromDraft();
    if (!text) return;

    const now = new Date();
    const entry = {
      id: generateId(),
      createdAt: now.toISOString(),
      localDate: formatLocalDate(now),
      localTime: formatLocalTime(now),
      mood: state.draft.mood || '',
      text,
      syncedAt: null,
    };

    const prevMode = state.draft.mode;
    state.entries.unshift(entry);
    if (prevMode === 'self_audit') {
      state.draft.self_audit = { f1: '', f2: '', f3: '' };
    } else if (prevMode === 'decision') {
      state.draft.decision = { f1: '', f2: '', date: '' };
    } else {
      state.draft.text = '';
    }
    state.draft.mood = '';
    state.draft.mode = 'free';
    persistState();

    syncComposerFromDraft();
    renderFilterChips();
    els.draftStatus.textContent = '남겼어요';
    setTimeout(() => {
      if (!hasActiveDraftContent()) els.draftStatus.textContent = '';
    }, 1400);

    renderFeed();
  }

  function getVisibleEntries() {
    const q = searchQuery.trim().toLowerCase();
    return state.entries.filter((entry) => {
      if (filterMood && entry.mood !== filterMood) return false;
      if (q && !entry.text.toLowerCase().includes(q) && !entry.mood.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }

  function updateSyncBadges() {
    const unsynced = state.entries.filter((e) => !e.syncedAt).length;
    if (els.unsyncedCount) {
      els.unsyncedCount.textContent = String(unsynced);
      els.unsyncedCount.classList.toggle('is-zero', unsynced === 0);
    }
    els.scopeTabs.forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.exportScope === exportScope);
    });
  }

  function renderFeed() {
    els.entryCount.textContent = String(state.entries.length);
    updateSyncBadges();
    const items = getVisibleEntries();

    if (items.length === 0) {
      const msg = state.entries.length === 0
        ? '아직 남겨둔 글이 없어요. 편하게 한 줄부터 적어보세요.'
        : '조건에 맞는 기록이 없어요.';
      els.feed.innerHTML = `<div class="empty-state">${escapeHtml(msg)}</div>`;
      return;
    }

    const groups = new Map();
    for (const item of items) {
      const dateKey = item.localDate || formatLocalDate(new Date(item.createdAt));
      if (!groups.has(dateKey)) groups.set(dateKey, []);
      groups.get(dateKey).push(item);
    }

    const html = [];
    for (const [dateKey, entries] of groups.entries()) {
      html.push(`<div class="date-group">`);
      html.push(`<h2 class="date-heading">${escapeHtml(dateKey)}</h2>`);

      for (const entry of entries) {
        const isEditing = editingId === entry.id;
        const timeStr = entry.localTime || formatLocalTime(new Date(entry.createdAt));
        const moodHtml = entry.mood
          ? `<span class="entry-mood">${escapeHtml(entry.mood)}</span>`
          : '';
        const syncHtml = entry.syncedAt
          ? `<span class="entry-sync is-synced">환류됨</span>`
          : `<span class="entry-sync is-pending">미전송</span>`;

        if (isEditing) {
          html.push(`
            <article class="entry" data-id="${escapeHtml(entry.id)}">
              <div class="entry-meta">
                <div class="entry-left">
                  <span class="entry-time">${escapeHtml(timeStr)}</span>
                  ${moodHtml}
                  ${syncHtml}
                </div>
              </div>
              <textarea class="edit-area" data-edit-input="${escapeHtml(entry.id)}">${escapeHtml(entry.text)}</textarea>
              <div class="edit-controls">
                <button type="button" class="subtle-btn" data-action="cancel-edit">취소</button>
                <button type="button" class="primary-btn" data-action="commit-edit" data-id="${escapeHtml(entry.id)}">저장</button>
              </div>
            </article>
          `);
        } else {
          html.push(`
            <article class="entry" data-id="${escapeHtml(entry.id)}">
              <div class="entry-meta">
                <div class="entry-left">
                  <span class="entry-time">${escapeHtml(timeStr)}</span>
                  ${moodHtml}
                  ${syncHtml}
                </div>
                <div class="entry-actions">
                  <button type="button" class="entry-btn" data-action="edit" data-id="${escapeHtml(entry.id)}">수정</button>
                  <button type="button" class="entry-btn is-delete" data-action="delete" data-id="${escapeHtml(entry.id)}">삭제</button>
                </div>
              </div>
              <p class="entry-body">${escapeHtml(entry.text)}</p>
            </article>
          `);
        }
      }
      html.push(`</div>`);
    }

    els.feed.innerHTML = html.join('');

    if (editingId) {
      const editInput = els.feed.querySelector(`[data-edit-input="${CSS.escape(editingId)}"]`);
      if (editInput) {
        editInput.focus();
        editInput.setSelectionRange(editInput.value.length, editInput.value.length);
      }
    }
  }

  function deleteEntry(id) {
    const idx = state.entries.findIndex((e) => e.id === id);
    if (idx === -1) return;
    const [removed] = state.entries.splice(idx, 1);
    lastDeleted = { entry: removed, index: idx };
    persistState();
    renderFilterChips();
    renderFeed();
    showToast('기록을 지웠어요.', '되돌리기', () => {
      if (!lastDeleted) return;
      state.entries.splice(lastDeleted.index, 0, lastDeleted.entry);
      lastDeleted = null;
      persistState();
      renderFilterChips();
      renderFeed();
    });
  }

  function commitEdit(id) {
    const editInput = els.feed.querySelector(`[data-edit-input="${CSS.escape(id)}"]`);
    if (!editInput) return;
    const nextText = editInput.value.trim();
    if (!nextText) {
      showToast('내용이 비어 있어 저장하지 않았습니다.');
      return;
    }
    const target = state.entries.find((e) => e.id === id);
    if (target && target.text !== nextText) {
      target.text = nextText;
      target.syncedAt = null;
      persistState();
    }
    editingId = null;
    renderFeed();
  }

  // Pure Markdown export (no YAML frontmatter) for P-IDAS <DataRoot>/Inbox/
  function buildMarkdown(entries) {
    const today = formatLocalDate(new Date());
    const lines = [];
    const link = (state.settings.projectLink || '').trim();

    if (link) {
      lines.push(link);
      lines.push('');
    }

    lines.push(`# ${APP_CONFIG.appName} (${today})`);
    lines.push('');

    const chronological = [...entries].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    const groups = new Map();
    for (const item of chronological) {
      const dateKey = item.localDate || formatLocalDate(new Date(item.createdAt));
      if (!groups.has(dateKey)) groups.set(dateKey, []);
      groups.get(dateKey).push(item);
    }

    for (const [dateKey, list] of groups.entries()) {
      lines.push(`## ${dateKey}`);
      lines.push('');
      for (const item of list) {
        const timeStr = item.localTime || formatLocalTime(new Date(item.createdAt));
        const moodSuffix = item.mood ? ` · ${item.mood}` : '';
        lines.push(`### ${timeStr}${moodSuffix}`);
        lines.push('');
        lines.push(item.text);
        lines.push('');
      }
    }

    return `${lines.join('\n').trim()}\n`;
  }

  function getExportFilename() {
    return `${formatLocalDate(new Date())}_${APP_CONFIG.appId}.md`;
  }

  function getExportEntries() {
    const isFiltering = Boolean(filterMood || searchQuery.trim());
    const base = isFiltering ? getVisibleEntries() : state.entries;
    if (exportScope === 'unsynced') {
      return base.filter((e) => !e.syncedAt);
    }
    return base;
  }

  function getEmptyExportMessage() {
    if (state.entries.length === 0) return '내보낼 기록이 없어요.';
    if (exportScope === 'unsynced') {
      return '미전송 기록이 없어요. 전체를 내보내려면 [전체]를 선택하세요.';
    }
    return '조건에 맞는 기록이 없어요.';
  }

  function triggerBlobDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function downloadMarkdown() {
    const entries = getExportEntries();
    if (entries.length === 0) {
      showToast(getEmptyExportMessage());
      return;
    }
    const md = buildMarkdown(entries);
    const filename = getExportFilename();
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    triggerBlobDownload(blob, filename);
    showToast(`${filename} 저장됨 (${entries.length}건)`);
  }

  async function shareMarkdown() {
    const entries = getExportEntries();
    if (entries.length === 0) {
      showToast(getEmptyExportMessage());
      return;
    }
    const md = buildMarkdown(entries);
    const filename = getExportFilename();

    if (typeof navigator.share === 'function') {
      try {
        const file = new File([md], filename, { type: 'text/markdown' });
        if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: filename });
          showToast(`공유를 완료했어요 (${entries.length}건).`);
          return;
        }
        await navigator.share({ title: filename, text: md });
        showToast(`공유를 완료했어요 (${entries.length}건).`);
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }

    downloadMarkdown();
  }

  async function copyMarkdown() {
    const entries = getExportEntries();
    if (entries.length === 0) {
      showToast(getEmptyExportMessage());
      return;
    }
    const md = buildMarkdown(entries);
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(md);
      } else {
        const temp = document.createElement('textarea');
        temp.value = md;
        temp.style.position = 'fixed';
        temp.style.opacity = '0';
        document.body.appendChild(temp);
        temp.select();
        document.execCommand('copy');
        temp.remove();
      }
      showToast(`순수 마크다운을 복사했어요 (${entries.length}건).`);
    } catch {
      showToast('복사에 실패했어요. .md 저장을 이용해 주세요.');
    }
  }

  function markSynced() {
    const isFiltering = Boolean(filterMood || searchQuery.trim());
    const targets = isFiltering ? getVisibleEntries() : state.entries;
    const nowIso = new Date().toISOString();
    let marked = 0;

    for (const entry of targets) {
      if (!entry.syncedAt) {
        entry.syncedAt = nowIso;
        marked += 1;
      }
    }

    if (marked === 0) {
      showToast('이미 모든 기록이 전송 완료 상태예요.');
      return;
    }

    persistState();
    renderFeed();
    showToast(`${marked}건의 기록을 전송 완료로 표시했어요.`);
  }

  // Spoke v1 JSON Backup Envelope
  function exportJsonBackup() {
    const payload = {
      source: APP_CONFIG.appId,
      schemaVersion: APP_CONFIG.schemaVersion,
      exportedAt: new Date().toISOString(),
      settings: {
        theme: state.theme,
        projectLink: state.settings.projectLink,
        moods: state.settings.moods,
      },
      records: {
        entries: state.entries,
      },
    };
    const filename = `${formatLocalDate(new Date())}_${APP_CONFIG.appId}_backup.json`;
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
    triggerBlobDownload(blob, filename);
    showToast(`JSON 백업 저장됨 (${state.entries.length}건)`);
  }

  // Supports both Spoke v1 (records.entries) and legacy (entries) backups
  function handleRestoreFile(event) {
    const file = event.target.files && event.target.files[0];
    event.target.value = '';
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || ''));
        const rawEntries = parsed && parsed.records && Array.isArray(parsed.records.entries)
          ? parsed.records.entries
          : (parsed && Array.isArray(parsed.entries) ? parsed.entries : null);

        if (!rawEntries) {
          showToast('올바른 Mood Log 백업 JSON 파일이 아닙니다.');
          return;
        }

        const existingIds = new Set(state.entries.map((e) => e.id));
        let addedCount = 0;

        for (const rawItem of rawEntries) {
          const item = normalizeEntry(rawItem);
          if (!item || existingIds.has(item.id)) continue;
          existingIds.add(item.id);
          state.entries.push(item);
          addedCount += 1;
        }

        state.entries.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

        if (parsed.settings && typeof parsed.settings === 'object') {
          if (typeof parsed.settings.projectLink === 'string' && !state.settings.projectLink) {
            state.settings.projectLink = parsed.settings.projectLink.trim();
          }
          if (Array.isArray(parsed.settings.moods) && parsed.settings.moods.length > 0) {
            state.settings.moods = normalizeMoods(parsed.settings.moods);
          }
          if (['auto', 'light', 'dark'].includes(parsed.settings.theme)) {
            state.theme = parsed.settings.theme;
          }
        } else if (['auto', 'light', 'dark'].includes(parsed.theme)) {
          state.theme = parsed.theme;
        }

        persistState();
        applyTheme();
        syncSettingsInputs();
        renderMoodChips();
        renderFilterChips();
        renderFeed();

        showToast(addedCount > 0 ? `기록 ${addedCount}건을 병합 복원했어요.` : '새로 추가할 기록이 없어 설정만 반영했어요.');
      } catch {
        showToast('JSON 파일을 읽지 못했어요.');
      }
    };
    reader.readAsText(file, 'utf-8');
  }

  function handleClearEntries() {
    if (state.entries.length === 0 && !hasAnyDraftContent()) {
      showToast('비울 기록이 없어요.');
      return;
    }
    if (!clearArmed) {
      clearArmed = true;
      els.clearBtn.classList.add('is-armed');
      els.clearBtn.textContent = '한 번 더 누르면 비움';
      clearTimeout(clearArmTimer);
      clearArmTimer = setTimeout(resetClearArm, 3500);
      return;
    }

    const keptTheme = state.theme;
    const keptSettings = {
      projectLink: state.settings.projectLink,
      moods: [...state.settings.moods],
    };

    localStorage.removeItem(APP_CONFIG.storageKey);
    state = createDefaultState();
    state.theme = keptTheme;
    state.settings = keptSettings;

    if (keptTheme !== 'auto' || !isDefaultSettings(keptSettings)) {
      persistState();
    }

    resetClearArm();
    editingId = null;
    syncComposerFromDraft();
    renderFilterChips();
    renderFeed();
    showToast('기록을 비웠어요. (설정은 유지됨)');
  }

  function resetClearArm() {
    clearArmed = false;
    clearTimeout(clearArmTimer);
    els.clearBtn.classList.remove('is-armed');
    els.clearBtn.textContent = '기록 비우기';
  }

  function handleFactoryReset() {
    if (!resetArmed) {
      resetArmed = true;
      els.factoryResetBtn.classList.add('is-armed');
      els.factoryResetBtn.textContent = '한 번 더 누르면 전체 초기화';
      clearTimeout(resetArmTimer);
      resetArmTimer = setTimeout(resetFactoryArm, 3500);
      return;
    }

    localStorage.removeItem(APP_CONFIG.storageKey);
    state = createDefaultState();
    filterMood = '';
    searchQuery = '';
    editingId = null;

    resetFactoryArm();
    applyTheme();
    syncSettingsInputs();
    syncComposerFromDraft();
    renderFilterChips();
    renderFeed();
    showToast('이 앱의 모든 데이터와 설정을 초기화했어요.');
  }

  function resetFactoryArm() {
    resetArmed = false;
    clearTimeout(resetArmTimer);
    els.factoryResetBtn.classList.remove('is-armed');
    els.factoryResetBtn.textContent = '전체 초기화';
  }

  function showToast(message, actionLabel = '', onAction = null) {
    clearTimeout(toastTimer);
    els.toastMessage.textContent = message;
    if (actionLabel && typeof onAction === 'function') {
      els.toastAction.textContent = actionLabel;
      els.toastAction.hidden = false;
      els.toastAction.onclick = () => {
        onAction();
        hideToast();
      };
    } else {
      els.toastAction.hidden = true;
      els.toastAction.onclick = null;
    }
    els.toast.hidden = false;
    toastTimer = setTimeout(hideToast, actionLabel ? 5000 : 2600);
  }

  function hideToast() {
    clearTimeout(toastTimer);
    els.toast.hidden = true;
  }

  // Event wiring
  if (els.pwaBtn) {
    els.pwaBtn.addEventListener('click', handlePwaButtonClick);
  }

  els.modeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      setComposerMode(btn.dataset.mode, { focus: true });
    });
  });

  els.noteInput.addEventListener('input', handleDraftChange);
  els.noteInput.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !e.isComposing) {
      e.preventDefault();
      saveEntry();
    }
  });

  // 3-field structured form input & Enter-to-next / Enter-to-save navigation
  [els.sfInput1, els.sfInput2, els.sfInput3, els.sfInputDate].forEach((input) => {
    input.addEventListener('input', handleStructuredInput);
  });
  els.sfInputDate.addEventListener('change', handleStructuredInput);

  els.sfInput1.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing) return;
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) {
      saveEntry();
    } else {
      els.sfInput2.focus();
    }
  });

  els.sfInput2.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing) return;
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) {
      saveEntry();
    } else if (state.draft.mode === 'self_audit') {
      els.sfInput3.focus();
    } else {
      saveEntry();
    }
  });

  els.sfInput3.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing) return;
    e.preventDefault();
    saveEntry();
  });

  els.sfInputDate.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing) return;
    e.preventDefault();
    saveEntry();
  });

  els.saveBtn.addEventListener('click', saveEntry);

  els.moodChips.addEventListener('click', (e) => {
    const btn = e.target.closest('.chip');
    if (!btn) return;
    const picked = btn.dataset.mood || '';
    state.draft.mood = state.draft.mood === picked ? '' : picked;
    persistState();
    renderMoodChips();
  });

  els.toggleSearchBtn.addEventListener('click', () => {
    const willOpen = els.filterBar.hidden;
    els.filterBar.hidden = !willOpen;
    els.toggleSearchBtn.classList.toggle('is-active', willOpen);
    if (willOpen) {
      els.searchInput.focus();
    } else {
      searchQuery = '';
      filterMood = '';
      els.searchInput.value = '';
      renderFilterChips();
      renderFeed();
    }
  });

  els.toggleSettingsBtn.addEventListener('click', () => {
    const willOpen = els.settingsPanel.hidden;
    els.settingsPanel.hidden = !willOpen;
    els.toggleSettingsBtn.classList.toggle('is-active', willOpen);
    if (willOpen) {
      syncSettingsInputs();
    } else {
      resetFactoryArm();
    }
  });

  els.saveSettingsBtn.addEventListener('click', saveSettings);
  els.resetMoodsBtn.addEventListener('click', resetDefaultMoods);
  els.backupJsonBtn.addEventListener('click', exportJsonBackup);
  els.restoreJsonBtn.addEventListener('click', () => els.restoreFileInput.click());
  els.restoreFileInput.addEventListener('change', handleRestoreFile);
  els.factoryResetBtn.addEventListener('click', handleFactoryReset);

  els.searchInput.addEventListener('input', () => {
    searchQuery = els.searchInput.value;
    renderFeed();
  });

  els.filterChips.addEventListener('click', (e) => {
    const btn = e.target.closest('.filter-chip');
    if (!btn) return;
    filterMood = btn.dataset.filter || '';
    renderFilterChips();
    renderFeed();
  });

  els.scopeTabs.forEach((btn) => {
    btn.addEventListener('click', () => {
      exportScope = btn.dataset.exportScope === 'all' ? 'all' : 'unsynced';
      updateSyncBadges();
    });
  });

  els.feed.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    const id = btn.dataset.id;

    if (action === 'delete' && id) {
      deleteEntry(id);
    } else if (action === 'edit' && id) {
      editingId = id;
      renderFeed();
    } else if (action === 'cancel-edit') {
      editingId = null;
      renderFeed();
    } else if (action === 'commit-edit' && id) {
      commitEdit(id);
    }
  });

  els.themeBtn.addEventListener('click', cycleTheme);
  els.shareBtn.addEventListener('click', shareMarkdown);
  els.downloadBtn.addEventListener('click', downloadMarkdown);
  els.copyBtn.addEventListener('click', copyMarkdown);
  els.markSyncedBtn.addEventListener('click', markSynced);
  els.clearBtn.addEventListener('click', handleClearEntries);

  // Init
  bindPwaLifecycle();
  applyTheme();
  renderExpiryBanner();
  syncSettingsInputs();
  syncComposerFromDraft();
  renderFilterChips();
  renderFeed();

  const handledShortcut = applyUrlShortcutParams();
  if (!handledShortcut && window.matchMedia('(pointer: fine)').matches) {
    if (state.draft.mode === 'free') {
      els.noteInput.focus();
    } else {
      els.sfInput1.focus();
    }
  }
})();

(() => {
  'use strict';

  const SESSION_KEY = 'mafia_online_session_v1';
  const SOUND_PREF_KEY = 'mafia24_sound_enabled_v1';
  const SOUND_VOL_PREF_KEY = 'mafia24_sound_volume_v1';
  const BGM_PREF_KEY = 'mafia24_bgm_enabled_v1';
  const BGM_VOL_PREF_KEY = 'mafia24_bgm_volume_v1';
  const SECRET_CHAT_ROLES = ['mafia', 'doctor', 'police'];
  const MAX_ROLE_COUNTS = { thief: 1, detective: 1, soldier: 1 };
  const FINAL_DEFENSE_MS = 10000;
  const ROLE_REVEAL_MS = 5000;
  const VOTE_RESULT_MS = 10000;
  const DAY_BGM_PHASES = ['LOBBY', 'DAY_DISCUSSION', 'DAY_VOTE', 'FINAL_DEFENSE', 'APPROVAL_VOTE', 'VOTE_RESULT'];
  const ROLE_LABELS = {
    mafia: '마피아',
    thief: '도둑',
    doctor: '의사',
    police: '경찰',
    detective: '탐정',
    soldier: '군인',
    citizen: '시민',
  };
  const ROLE_INFO = [
    { key: 'mafia', label: '마피아' },
    { key: 'thief', label: '도둑' },
    { key: 'doctor', label: '의사' },
    { key: 'police', label: '경찰' },
    { key: 'detective', label: '탐정' },
    { key: 'soldier', label: '군인' },
    { key: 'citizen', label: '시민' },
  ];
  const ROLE_TEAMS = [
    {
      key: 'mafia',
      label: '마피아 팀',
      roles: [
        { key: 'mafia', label: '마피아' },
        { key: 'thief', label: '도둑' },
      ],
    },
    {
      key: 'citizen',
      label: '시민 팀',
      roles: [
        { key: 'doctor', label: '의사' },
        { key: 'police', label: '경찰' },
        { key: 'citizen', label: '시민' },
        { key: 'detective', label: '탐정' },
        { key: 'soldier', label: '군인' },
      ],
    },
  ];

  const ROLE_GUIDE_TEAMS = [
    {
      key: 'mafia',
      label: '마피아 팀',
      roles: [
        {
          key: 'mafia',
          label: '마피아',
          badge: '공격 · 비밀 채팅',
          desc: '밤마다 마피아끼리 비밀 대화를 나누고 제거할 플레이어 1명을 선택합니다. (같은 마피아끼리 서로 확인할 수 있으며, 여러 명이면 선택을 공유합니다)',
        },
        {
          key: 'thief',
          label: '도둑',
          badge: '능력 강탈',
          desc: '낮 동안 다른 플레이어 1명을 몰래 선택해 그날 밤 능력을 훔쳐 대신 사용합니다. (능력 없는 시민·군인을 선택하면 도둑질에 실패합니다. 마피아를 선택하면 직업은 도둑으로 유지된 채 마피아와 같은 팀이 되어 서로를 알게 되며, 이후 능력을 훔칠 수 없는 대신 밤마다 마피아와 함께 비밀 채팅·공격 능력을 사용합니다)',
        },
      ],
    },
    {
      key: 'citizen',
      label: '시민 팀',
      roles: [
        {
          key: 'doctor',
          label: '의사',
          badge: '치료 · 비밀 채팅',
          desc: '밤마다 의사끼리 비밀 대화를 나누고 마피아의 공격으로부터 살릴 플레이어 1명을 선택합니다. 자기 자신도 치료할 수 있으며, 같은 의사끼리 서로 확인할 수 있습니다.',
        },
        {
          key: 'police',
          label: '경찰',
          badge: '조사 · 비밀 채팅',
          desc: '밤마다 경찰끼리 비밀 대화를 나누고 의심되는 플레이어 1명을 선택해 마피아 여부를 확인합니다. (조사 성공/실패 표시, 같은 경찰끼리 서로 확인할 수 있습니다)',
        },
        {
          key: 'detective',
          label: '탐정',
          badge: '행동 추적',
          desc: '밤마다 플레이어 1명을 선택해 그날 밤 누구에게 능력을 사용했는지 조사합니다. 결과는 밤이 끝난 뒤 다음 날 낮에 본인에게만 공개되며, 능력을 쓰지 않았거나 뺏긴 대상은 탐정 본인에게 능력을 쓴 것으로 표시됩니다. (비밀 채팅 및 같은 직업 상호 확인 불가)',
        },
        {
          key: 'soldier',
          label: '군인',
          badge: '1회 방어',
          desc: '밤에는 별도 행동 없이 대기하지만 마피아의 공격을 최대 1회 버텨냅니다. 공격을 막아내면 다음 날 낮 모두에게 생존 사실과 군인 정체가 공개됩니다. (비밀 채팅 및 같은 직업 상호 확인 불가)',
        },
        {
          key: 'citizen',
          label: '시민',
          badge: '추리 · 투표',
          desc: '밤에 사용하는 특수 능력 없이 낮 대화와 투표를 통해 마피아 팀을 찾아내야 합니다. (비밀 채팅 및 같은 시민끼리 서로 확인 불가)',
        },
      ],
    },
  ];

  const PATCH_NOTES = [
    {
      version: 'ver.2.0.0',
      badge: '최신',
      changes: [
        '도둑 추가',
        '메인 BGM 추가',
        'BGM, 효과음 볼륨 조절',
        '사회자 멘트 수정',
        '직업 설명서 추가',
        'UI 개선',
        '편의성 개선',
        '특수 직업 인원수 제한',
        '도둑 리워크',
        '시간대 전환 연출 추가',
        '직업 확인 BGM 추가',
        '투표 결과 자동 스킵',
        '탈락 플레이어 미니게임 추가',
        '추방 기능 추가',
        '음성 채팅 추가',
        '상황별 효과음 추가',
        '의사 BGM 변경',
      ],
    },
    {
      version: 'ver.1.1.4',
      badge: '이전 패치',
      changes: ['마피아/의사/경찰/시민 BGM 추가'],
    },
    {
      version: 'ver.1.1.3',
      badge: '이전 패치',
      changes: ['비밀채팅 제한', '최후의 반론/찬반 투표 추가', '마피아/ 시민 팀 구분'],
    },
    {
      version: 'ver.1.1.2',
      badge: '이전 패치',
      changes: ['군인 추가', '탐정 추가'],
    },
    {
      version: 'ver.1.0.2',
      badge: '이전 패치',
      changes: ['메모장 추가', '투표 스킵 추가', '낮/밤 테마 구분'],
    },
    {
      version: 'ver. 1.0.1',
      badge: '이전 패치',
      changes: ['게임 이름 변경', '효과음 추가'],
    },
    {
      version: 'ver. 1.0.0',
      badge: '이전 패치',
      changes: [],
    },
  ];

  const SOUND_FILES = {
    defeat: '/static/sounds/defeat.mp3',
    victory: '/static/sounds/victory.mp3',
    mafia_ready: '/static/sounds/mafia_ready.mp3',
    click: '/static/sounds/click.mp3',
  };
  const BGM_FILES = {
    lobby_day: '/static/sounds/lobby_day_bgm.mp3',
    role_reveal: '/static/sounds/role_reveal_bgm.mp3',
    mafia: '/static/sounds/mafia_bgm.mp3',
    thief: '/static/sounds/thief_bgm.mp3',
    police: '/static/sounds/police_bgm.mp3',
    doctor: '/static/sounds/doctor_bgm.mp3?v=2',
    citizen: '/static/sounds/citizen_bgm.mp3',
    detective: '/static/sounds/detective_bgm.mp3',
    soldier: '/static/sounds/soldier_bgm.mp3',
  };
  const TARGET_ACTIVE_RMS = 0.16;

  let session = loadSession();
  let state = null;
  let ws = null;
  let reconnectTimer = null;
  let roleHidden = false;
  let selectedVoteTargetId = null;
  let noteSaveTimer = null;
  let renderedChatSignature = '';
  let localDefenseDeadline = 0;
  let defenseTimerInterval = null;
  let lastDefenseTickSec = null;
  let localRoleRevealDeadline = 0;
  let roleRevealTimerInterval = null;
  let roleRevealFlippedForGame = false;
  let localVoteResultDeadline = 0;
  let voteResultTimerInterval = null;
  let phaseTransitionTimer = null;
  let soundEnabled = loadBoolPref(SOUND_PREF_KEY, true);
  let soundVolume = loadVolumePref(SOUND_VOL_PREF_KEY, 0.8);
  let bgmEnabled = loadBoolPref(BGM_PREF_KEY, true);
  let bgmVolume = loadVolumePref(BGM_VOL_PREF_KEY, 0.28);
  let audioCtx = null;
  let bgmAudio = null;
  let activeBgmKey = null;
  const soundBuffers = {};
  const soundGains = {};
  const soundLoadPromises = {};

  function loadBoolPref(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw === null ? fallback : raw === 'true';
    } catch {
      return fallback;
    }
  }

  function loadVolumePref(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (raw === null) return fallback;
      const num = Number(raw);
      if (!Number.isFinite(num)) return fallback;
      return Math.min(1, Math.max(0, num));
    } catch {
      return fallback;
    }
  }

  function saveSoundPref(enabled) {
    soundEnabled = enabled;
    try {
      localStorage.setItem(SOUND_PREF_KEY, String(enabled));
    } catch {
      // Ignore storage errors
    }
    updateSoundButton();
  }

  function saveSoundVolume(vol) {
    soundVolume = Math.min(1, Math.max(0, vol));
    try {
      localStorage.setItem(SOUND_VOL_PREF_KEY, String(soundVolume));
    } catch {
      // Ignore storage errors
    }
    updateSoundButton();
  }

  function saveBgmPref(enabled) {
    bgmEnabled = enabled;
    try {
      localStorage.setItem(BGM_PREF_KEY, String(enabled));
    } catch {
      // Ignore storage errors
    }
    updateBgmButton();
    syncBgm();
  }

  function saveBgmVolume(vol) {
    bgmVolume = Math.min(1, Math.max(0, vol));
    try {
      localStorage.setItem(BGM_VOL_PREF_KEY, String(bgmVolume));
    } catch {
      // Ignore storage errors
    }
    if (bgmAudio) {
      bgmAudio.volume = bgmVolume;
    }
    updateBgmButton();
  }

  function updateSoundButton() {
    const btn = $('toggle-sound-btn');
    if (btn) {
      btn.textContent = soundEnabled ? '효과음 ON' : '효과음 OFF';
    }
    const slider = $('sound-volume-slider');
    if (slider) {
      slider.value = String(Math.round(soundVolume * 100));
    }
  }

  function updateBgmButton() {
    const btn = $('toggle-bgm-btn');
    if (btn) {
      btn.textContent = bgmEnabled ? 'BGM ON' : 'BGM OFF';
    }
    const slider = $('bgm-volume-slider');
    if (slider) {
      slider.value = String(Math.round(bgmVolume * 100));
    }
  }

  function stopBgm() {
    if (bgmAudio) {
      try {
        bgmAudio.pause();
        bgmAudio.currentTime = 0;
      } catch {
        // Ignore
      }
    }
    activeBgmKey = null;
  }

  function syncBgm() {
    let desiredKey = null;
    if (bgmEnabled && session && state) {
      if (DAY_BGM_PHASES.includes(state.phase)) {
        desiredKey = 'lobby_day';
      } else if (state.phase === 'ROLE_REVEAL') {
        desiredKey = 'role_reveal';
      } else if (
        state.phase === 'NIGHT' &&
        state.me &&
        BGM_FILES[state.me.role]
      ) {
        desiredKey = state.me.role;
      }
    }

    if (!desiredKey) {
      stopBgm();
      return;
    }

    const url = BGM_FILES[desiredKey];
    if (!url) {
      stopBgm();
      return;
    }

    if (!bgmAudio) {
      bgmAudio = new Audio();
      bgmAudio.loop = true;
    }

    if (activeBgmKey !== desiredKey) {
      activeBgmKey = desiredKey;
      bgmAudio.src = url;
      bgmAudio.loop = true;
      bgmAudio.volume = bgmVolume;
      bgmAudio.currentTime = 0;
      bgmAudio.play().catch(() => {});
    } else if (bgmAudio.paused) {
      bgmAudio.volume = bgmVolume;
      bgmAudio.play().catch(() => {});
    } else {
      bgmAudio.volume = bgmVolume;
    }
  }

  function ensureAudioContext() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (!audioCtx) {
      audioCtx = new Ctx();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function analyzeAudioBuffer(buffer) {
    let sumSqActive = 0;
    let activeCount = 0;
    let peak = 0;
    for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < data.length; i++) {
        const abs = Math.abs(data[i]);
        if (abs > peak) peak = abs;
        if (abs > 0.015) {
          sumSqActive += data[i] * data[i];
          activeCount++;
        }
      }
    }
    const activeRms = activeCount > 0 ? Math.sqrt(sumSqActive / activeCount) : 0.1;
    const rawGain = TARGET_ACTIVE_RMS / Math.max(activeRms, 0.01);
    const maxSafeGain = peak > 0 ? 0.94 / peak : 1.0;
    const gain = Math.min(2.8, Math.max(0.15, rawGain), maxSafeGain);
    return {
      duration: Number(buffer.duration.toFixed(3)),
      peak: Number(peak.toFixed(4)),
      activeRms: Number(activeRms.toFixed(4)),
      gain: Number(gain.toFixed(4)),
      effectiveRms: Number((activeRms * gain).toFixed(4)),
    };
  }

  async function loadSound(key) {
    if (soundBuffers[key]) return soundBuffers[key];
    if (soundLoadPromises[key]) return soundLoadPromises[key];

    const url = SOUND_FILES[key];
    if (!url) return null;

    soundLoadPromises[key] = (async () => {
      try {
        const ctx = ensureAudioContext();
        if (!ctx) return null;
        const res = await fetch(url);
        if (!res.ok) return null;
        const arr = await res.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arr);
        const stats = analyzeAudioBuffer(decoded);
        soundBuffers[key] = decoded;
        soundGains[key] = stats.gain;
        window.__mafiaAudioStats = window.__mafiaAudioStats || {};
        window.__mafiaAudioStats[key] = stats;
        return decoded;
      } catch {
        return null;
      }
    })();

    return soundLoadPromises[key];
  }

  function preloadAllSounds() {
    Object.keys(SOUND_FILES).forEach((key) => {
      loadSound(key);
    });
  }

  async function playSound(key) {
    if (!soundEnabled || soundVolume <= 0) return;
    const ctx = ensureAudioContext();
    if (ctx) {
      try {
        if (ctx.state === 'suspended') {
          await ctx.resume();
        }
        const buffer = await loadSound(key);
        if (buffer) {
          const source = ctx.createBufferSource();
          source.buffer = buffer;
          const gainNode = ctx.createGain();
          gainNode.gain.value = (soundGains[key] ?? 0.8) * soundVolume;
          source.connect(gainNode);
          gainNode.connect(ctx.destination);
          source.start(0);
          return;
        }
      } catch {
        // Fallback to HTMLAudioElement below
      }
    }

    const url = SOUND_FILES[key];
    if (url) {
      try {
        const audio = new Audio(url);
        audio.volume = Math.min(1, (soundGains[key] ?? 0.7) * soundVolume);
        audio.play().catch(() => {});
      } catch {
        // Ignore playback errors
      }
    }
  }

  // DOM helpers
  const $ = (id) => document.getElementById(id);

  function hidePhaseTransition() {
    if (phaseTransitionTimer) {
      clearTimeout(phaseTransitionTimer);
      phaseTransitionTimer = null;
    }
    const overlay = $('phase-transition-overlay');
    if (overlay) {
      overlay.classList.add('hidden');
      overlay.classList.remove('is-day', 'is-night');
    }
  }

  function showPhaseTransition(label, kind) {
    if (state && state.me && !state.me.alive) {
      hidePhaseTransition();
      return;
    }
    const overlay = $('phase-transition-overlay');
    const textEl = $('phase-transition-text');
    if (!overlay || !textEl) return;

    hidePhaseTransition();
    textEl.textContent = label;
    overlay.classList.remove('hidden');
    void overlay.offsetWidth;
    overlay.classList.add(kind === 'day' ? 'is-day' : 'is-night');

    phaseTransitionTimer = setTimeout(() => {
      hidePhaseTransition();
    }, 2150);
  }

  function scheduleEventTone({ freq, endFreq = null, dur = 0.14, delay = 0, type = 'triangle', vol = 0.1 }) {
    if (!soundEnabled || soundVolume <= 0) return;
    try {
      const ctx = ensureAudioContext();
      if (!ctx) return;
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      const startAt = ctx.currentTime + Math.max(0, delay);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const scaledVol = Math.max(0.002, Math.min(0.45, vol * soundVolume));
      osc.type = type;
      osc.frequency.setValueAtTime(freq, startAt);
      if (endFreq && endFreq > 0) {
        osc.frequency.exponentialRampToValueAtTime(endFreq, startAt + dur);
      }
      gain.gain.setValueAtTime(scaledVol, startAt);
      gain.gain.exponentialRampToValueAtTime(0.0008, startAt + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(startAt);
      osc.stop(startAt + dur + 0.01);
    } catch {
      // Ignore Web Audio errors
    }
  }

  function playEventSfx(eventType, arg = null) {
    if (!soundEnabled || soundVolume <= 0) return;
    if (eventType === 'defense_tick') {
      const sec = Number(arg) || 3;
      const baseFreq = sec === 1 ? 1040 : sec === 2 ? 900 : 780;
      scheduleEventTone({ freq: baseFreq, dur: 0.055, type: 'square', vol: 0.075 });
      scheduleEventTone({ freq: baseFreq * 1.5, dur: 0.035, type: 'triangle', vol: 0.04 });
      return;
    }
    if (eventType === 'vote_eliminated') {
      scheduleEventTone({ freq: 260, endFreq: 110, dur: 0.22, type: 'triangle', vol: 0.14 });
      scheduleEventTone({ freq: 145, endFreq: 62, dur: 0.26, delay: 0.1, type: 'sine', vol: 0.16 });
      return;
    }
    if (eventType === 'doctor_save') {
      scheduleEventTone({ freq: 523.25, dur: 0.14, delay: 0, type: 'triangle', vol: 0.11 });
      scheduleEventTone({ freq: 659.25, dur: 0.14, delay: 0.085, type: 'triangle', vol: 0.11 });
      scheduleEventTone({ freq: 783.99, dur: 0.24, delay: 0.17, type: 'sine', vol: 0.12 });
      return;
    }
    if (eventType === 'soldier_shield') {
      scheduleEventTone({ freq: 392.0, dur: 0.12, delay: 0, type: 'sawtooth', vol: 0.075 });
      scheduleEventTone({ freq: 587.33, dur: 0.14, delay: 0.07, type: 'triangle', vol: 0.11 });
      scheduleEventTone({ freq: 783.99, dur: 0.22, delay: 0.14, type: 'triangle', vol: 0.12 });
    }
  }

  function showToast(text, kind = 'info') {
    const container = $('toast-container');
    const el = document.createElement('div');
    el.className = `toast ${kind}`;
    el.textContent = text;
    container.appendChild(el);
    setTimeout(() => {
      el.remove();
    }, 3200);
  }

  function loadSession() {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function saveSession(nextSession) {
    session = nextSession;
    try {
      if (nextSession) {
        sessionStorage.setItem(SESSION_KEY, JSON.stringify(nextSession));
      } else {
        sessionStorage.removeItem(SESSION_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  }

  function setHomeError(msg) {
    const el = $('home-error');
    if (!msg) {
      el.textContent = '';
      el.classList.add('hidden');
    } else {
      el.textContent = msg;
      el.classList.remove('hidden');
    }
  }

  function sendWs(payload) {
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      showToast('서버와 연결 중입니다. 잠시 후 다시 시도해 주세요.', 'error');
      return false;
    }
    ws.send(JSON.stringify(payload));
    return true;
  }

  function connectWebSocket() {
    if (!session || !session.code || !session.token) return;
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (ws) {
      try {
        ws.onclose = null;
        ws.close();
      } catch {
        // Ignore
      }
    }

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws?code=${encodeURIComponent(session.code)}&token=${encodeURIComponent(session.token)}`;
    ws = new WebSocket(url);

    ws.onmessage = (event) => {
      let data;
      try {
        data = JSON.parse(event.data);
      } catch {
        return;
      }

      if (data.type === 'state') {
        const prevPhase = state ? state.phase : null;
        const prevDay = state ? state.day : null;
        state = data.state;
        if (state.phase !== prevPhase && state.phase === 'DAY_VOTE') {
          selectedVoteTargetId = state.me.myVote || null;
        }
        if (state.phase === 'ROLE_REVEAL' && prevPhase !== 'ROLE_REVEAL') {
          localRoleRevealDeadline = Date.now() + (state.roleRevealRemainingMs || 0);
        }
        if (state.phase === 'FINAL_DEFENSE') {
          if (prevPhase !== 'FINAL_DEFENSE') {
            lastDefenseTickSec = null;
          }
          localDefenseDeadline = Date.now() + (state.defenseRemainingMs || 0);
        }
        if (state.phase === 'VOTE_RESULT' && prevPhase !== 'VOTE_RESULT') {
          localVoteResultDeadline = Date.now() + (state.voteResultRemainingMs || 0);
        }

        let firedEventSfx = false;
        if (
          prevPhase &&
          prevPhase !== state.phase &&
          (state.phase === 'VOTE_RESULT' || state.phase === 'GAME_OVER') &&
          state.lastVoteSummary &&
          state.lastVoteSummary.eliminatedId
        ) {
          playEventSfx('vote_eliminated');
          firedEventSfx = true;
        }
        if (
          prevPhase === 'NIGHT' &&
          (state.phase === 'DAY_DISCUSSION' || state.phase === 'GAME_OVER') &&
          state.lastNightSummary
        ) {
          const lns = state.lastNightSummary;
          if (lns.eventType === 'doctor_save' || (lns.message && lns.message.includes('의사가 살려냈습니다'))) {
            playEventSfx('doctor_save');
            firedEventSfx = true;
          } else if (lns.eventType === 'soldier_shield' || (lns.message && lns.message.includes('군인이 버텨냈습니다'))) {
            playEventSfx('soldier_shield');
            firedEventSfx = true;
          }
        }

        if (prevPhase && prevPhase !== 'GAME_OVER' && state.phase === 'GAME_OVER') {
          const myTeam = ['mafia', 'thief'].includes(state.me.role) ? 'mafia' : 'citizen';
          const outcomeKey = state.winner === myTeam ? 'victory' : (state.winner ? 'defeat' : null);
          if (outcomeKey) {
            if (firedEventSfx) {
              setTimeout(() => playSound(outcomeKey), 340);
            } else {
              playSound(outcomeKey);
            }
          }
        }
        if (prevPhase && (state.phase !== prevPhase || state.day !== prevDay)) {
          if (state.me && !state.me.alive) {
            hidePhaseTransition();
          } else if (state.phase === 'DAY_DISCUSSION') {
            showPhaseTransition(`${state.day}일차 낮`, 'day');
          } else if (state.phase === 'NIGHT') {
            showPhaseTransition(`${state.day}일차 밤`, 'night');
          } else {
            hidePhaseTransition();
          }
        }
        render();
      } else if (data.type === 'chat' && data.message) {
        appendLiveChatMessage(data.message);
      } else if (data.type === 'voice_signal' && data.fromId && data.signal) {
        handleVoiceSignal(data.fromId, data.signal);
      } else if (data.type === 'error') {
        showToast(data.error || '오류가 발생했습니다.', 'error');
        if (data.fatal) {
          saveSession(null);
          state = null;
          renderedChatSignature = '';
          cleanupAllVoice(true);
          if (ws) {
            try {
              ws.onclose = null;
              ws.close();
            } catch {
              // Ignore
            }
            ws = null;
          }
          render();
        }
      }
    };

    ws.onopen = () => {
      if (VOICE.micWanted) {
        sendWs({ action: 'update_voice_status', micOn: true });
      }
    };

    ws.onclose = () => {
      if (session) {
        reconnectTimer = setTimeout(connectWebSocket, 1500);
      }
    };
  }

  async function postJson(url, body) {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || '요청 처리에 실패했습니다.');
    }
    return data;
  }

  async function handleCreateRoom() {
    setHomeError('');
    const nickname = $('nickname-input').value.trim();
    if (!nickname) {
      setHomeError('닉네임을 입력해 주세요.');
      $('nickname-input').focus();
      return;
    }
    try {
      const data = await postJson('/api/rooms', { nickname });
      saveSession({ code: data.code, playerId: data.playerId, token: data.token });
      state = data.state;
      connectWebSocket();
      render();
    } catch (err) {
      setHomeError(err.message);
    }
  }

  async function handleJoinRoom() {
    setHomeError('');
    const nickname = $('nickname-input').value.trim();
    const code = $('code-input').value.trim();
    if (!nickname) {
      setHomeError('닉네임을 입력해 주세요.');
      $('nickname-input').focus();
      return;
    }
    if (!/^\d{4}$/.test(code)) {
      setHomeError('초대 코드는 숫자 4자리로 입력해 주세요.');
      $('code-input').focus();
      return;
    }
    try {
      const data = await postJson('/api/rooms/join', { code, nickname });
      saveSession({ code: data.code, playerId: data.playerId, token: data.token });
      state = data.state;
      connectWebSocket();
      render();
    } catch (err) {
      setHomeError(err.message);
    }
  }

  async function handleLeaveRoom() {
    const current = session;
    saveSession(null);
    state = null;
    renderedChatSignature = '';
    cleanupAllVoice(true);
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (ws) {
      try {
        ws.onclose = null;
        ws.close();
      } catch {
        // Ignore
      }
      ws = null;
    }
    if (current) {
      try {
        await postJson('/api/rooms/leave', { code: current.code, token: current.token });
      } catch {
        // Ignore
      }
    }
    render();
  }

  function updateTheme() {
    document.body.classList.remove('theme-lobby', 'theme-day', 'theme-night');
    if (!state || state.phase === 'LOBBY' || state.phase === 'ROLE_REVEAL' || state.phase === 'GAME_OVER') {
      document.body.classList.add('theme-lobby');
    } else if (state.phase === 'NIGHT') {
      document.body.classList.add('theme-night');
    } else {
      document.body.classList.add('theme-day');
    }
  }

  function phaseTitleText() {
    if (!state) return '';
    switch (state.phase) {
      case 'LOBBY':
        return '대기실';
      case 'ROLE_REVEAL':
        return '직업 확인';
      case 'DAY_DISCUSSION':
        return `${state.day}일차 낮`;
      case 'DAY_VOTE':
        return `${state.day}일차 낮 투표`;
      case 'FINAL_DEFENSE':
        return `${state.day}일차 최후의 반론`;
      case 'APPROVAL_VOTE':
        return `${state.day}일차 찬반 투표`;
      case 'VOTE_RESULT':
        return `${state.day}일차 투표 결과`;
      case 'NIGHT':
        return `${state.day}일차 밤`;
      case 'GAME_OVER':
        return '게임 종료';
      default:
        return state.phase;
    }
  }

  function createPlayerNoteEl(note) {
    if (!note) return null;
    const span = document.createElement('span');
    span.className = 'player-note-sub';
    span.textContent = note;
    return span;
  }

  const ROLE_SVG_PATHS = {
    mafia:
      '<circle cx="12" cy="12" r="7" /><circle cx="12" cy="12" r="2.3" /><path d="M12 2v4M12 18v4M2 12h4M18 12h4" />',
    thief:
      '<path d="M3 10c2.5-2.5 5.5-2.5 9 0 3.5-2.5 6.5-2.5 9 0v3.5c0 2.5-2.5 4.5-5.5 4.5-1.7 0-3-.8-3.5-1.8-.5 1-1.8 1.8-3.5 1.8C5.5 18 3 16 3 13.5V10z" /><circle cx="8" cy="13" r="1.4" fill="currentColor" stroke="none" /><circle cx="16" cy="13" r="1.4" fill="currentColor" stroke="none" />',
    doctor:
      '<rect x="4" y="4" width="16" height="16" rx="4" /><path d="M12 8v8M8 12h8" />',
    police:
      '<path d="M12 3l7 3v5.5c0 4.6-3 8.1-7 9.5-4-1.4-7-4.9-7-9.5V6l7-3z" /><path d="M12 8.2l1.1 2.2 2.4.3-1.7 1.7.4 2.4-2.2-1.1-2.2 1.1.4-2.4-1.7-1.7 2.4-.3z" />',
    detective:
      '<circle cx="10.5" cy="10.5" r="5.5" /><path d="M15 15l5 5" />',
    soldier:
      '<path d="M12 3l7 3v5.5c0 4.6-3 8.1-7 9.5-4-1.4-7-4.9-7-9.5V6l7-3z" /><path d="M8.5 12.5l3.5-3 3.5 3M8.5 16l3.5-3 3.5 3" />',
    citizen:
      '<circle cx="12" cy="8" r="3.5" /><path d="M5 19.5c.8-3.5 3.6-5.5 7-5.5s6.2 2 7 5.5" />',
  };

  function createRoleIconSvg(role, extraClass = 'role-icon-svg') {
    const inner = ROLE_SVG_PATHS[role];
    if (!inner) return null;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    svg.classList.add(...extraClass.split(' ').filter(Boolean));
    svg.innerHTML = inner;
    return svg;
  }

  function appendEliminatedStamp(card) {
    const stamp = document.createElement('span');
    stamp.className = 'eliminated-stamp';
    stamp.textContent = 'ELIMINATED';
    stamp.setAttribute('aria-hidden', 'true');
    card.appendChild(stamp);
  }

  function createCardTitleGroup(p, { useMeSuffix = true, showRoleBadge = false } = {}) {
    const group = document.createElement('div');
    group.className = 'card-title-group';
    const nick = document.createElement('span');
    nick.className = 'card-nick';
    nick.textContent = useMeSuffix && p.isMe ? `${p.nickname} (나)` : p.nickname;
    group.appendChild(nick);

    const shouldShowRole = p.roleLabel && (showRoleBadge || p.soldierRevealed);
    if (shouldShowRole) {
      const badge = document.createElement('span');
      badge.className = `mini-badge role-${p.role}`;
      const icon = createRoleIconSvg(p.role);
      if (icon) badge.appendChild(icon);
      badge.appendChild(document.createTextNode(p.roleLabel));
      group.appendChild(badge);
    }
    return group;
  }

  function render() {
    updateTheme();
    syncBgm();
    if (!session || !state) {
      hidePhaseTransition();
      cleanupAllVoice(true);
      $('home-screen').classList.remove('hidden');
      $('room-screen').classList.add('hidden');
      return;
    }

    $('home-screen').classList.add('hidden');
    $('room-screen').classList.remove('hidden');

    renderHeader();
    renderPanels();
    renderSpectatorMinigame();
    renderRoster();
    renderNotepad();
    renderChatArea();
    syncVoiceState();
  }

  function renderHeader() {
    $('header-room-code').textContent = state.code;
    $('header-phase-badge').textContent = phaseTitleText();

    const rolePill = $('my-role-pill');
    const rolePillIcon = $('my-role-pill-icon');
    if (state.phase === 'LOBBY' || !state.me.roleLabel) {
      rolePill.classList.add('hidden');
      if (rolePillIcon) rolePillIcon.innerHTML = '';
    } else {
      rolePill.classList.remove('hidden');
      if (rolePillIcon) {
        rolePillIcon.innerHTML = '';
        if (!roleHidden) {
          const icon = createRoleIconSvg(state.me.role);
          if (icon) rolePillIcon.appendChild(icon);
        }
      }
      $('my-role-pill-text').textContent = roleHidden ? '••••' : state.me.roleLabel;
      $('toggle-role-privacy-btn').textContent = roleHidden ? '보기' : '가리기';
    }
    updateVoiceControlsUI();
  }

  function renderPanels() {
    const panels = [
      'panel-lobby',
      'panel-role-reveal',
      'panel-day-discussion',
      'panel-day-vote',
      'panel-final-defense',
      'panel-approval-vote',
      'panel-vote-result',
      'panel-night',
      'panel-game-over',
    ];
    panels.forEach((id) => $(id).classList.add('hidden'));

    if (state.phase !== 'ROLE_REVEAL') {
      roleRevealFlippedForGame = false;
      const flipper = $('reveal-card-flipper');
      if (flipper) flipper.classList.remove('is-flipping');
      if (roleRevealTimerInterval) {
        clearInterval(roleRevealTimerInterval);
        roleRevealTimerInterval = null;
      }
    }
    if (state.phase !== 'FINAL_DEFENSE') {
      lastDefenseTickSec = null;
      const defensePill = $('defense-timer-pill');
      if (defensePill) defensePill.classList.remove('urgent');
      if (defenseTimerInterval) {
        clearInterval(defenseTimerInterval);
        defenseTimerInterval = null;
      }
    }
    if (state.phase !== 'VOTE_RESULT' && voteResultTimerInterval) {
      clearInterval(voteResultTimerInterval);
      voteResultTimerInterval = null;
    }

    switch (state.phase) {
      case 'LOBBY':
        $('panel-lobby').classList.remove('hidden');
        renderLobby();
        break;
      case 'ROLE_REVEAL':
        $('panel-role-reveal').classList.remove('hidden');
        renderRoleReveal();
        break;
      case 'DAY_DISCUSSION':
        $('panel-day-discussion').classList.remove('hidden');
        renderDayDiscussion();
        break;
      case 'DAY_VOTE':
        $('panel-day-vote').classList.remove('hidden');
        renderDayVote();
        break;
      case 'FINAL_DEFENSE':
        $('panel-final-defense').classList.remove('hidden');
        renderFinalDefense();
        break;
      case 'APPROVAL_VOTE':
        $('panel-approval-vote').classList.remove('hidden');
        renderApprovalVote();
        break;
      case 'VOTE_RESULT':
        $('panel-vote-result').classList.remove('hidden');
        renderVoteResult();
        break;
      case 'NIGHT':
        $('panel-night').classList.remove('hidden');
        renderNight();
        break;
      case 'GAME_OVER':
        $('panel-game-over').classList.remove('hidden');
        renderGameOver();
        break;
    }
  }

  function renderLobby() {
    const isHost = state.me.isHost;
    $('recommend-roles-btn').classList.toggle('hidden', !isHost);
    $('start-game-btn').classList.toggle('hidden', !isHost);
    $('waiting-host-msg').classList.toggle('hidden', isHost);

    const roleSum = ROLE_INFO.reduce((acc, r) => acc + (state.roleConfig[r.key] || 0), 0);
    $('role-sum-badge').textContent = `${roleSum} / ${state.players.length}명`;

    const listEl = $('role-config-list');
    listEl.innerHTML = '';

    ROLE_TEAMS.forEach((team) => {
      const group = document.createElement('div');
      group.className = 'role-team-group';

      const teamSum = team.roles.reduce((acc, r) => acc + (state.roleConfig[r.key] || 0), 0);
      const header = document.createElement('div');
      header.className = 'role-team-header';

      const title = document.createElement('span');
      title.className = `role-team-title ${team.key}`;
      title.textContent = team.label;

      const sumBadge = document.createElement('span');
      sumBadge.className = 'count-pill';
      sumBadge.textContent = `${teamSum}명`;

      header.append(title, sumBadge);
      group.appendChild(header);

      team.roles.forEach(({ key, label }) => {
        const row = document.createElement('div');
        row.className = 'role-config-row';

        const nameWrap = document.createElement('div');
        nameWrap.className = 'role-config-name';
        const iconWrap = document.createElement('span');
        iconWrap.className = `role-config-icon role-${key}`;
        const svgIcon = createRoleIconSvg(key);
        if (svgIcon) iconWrap.appendChild(svgIcon);
        const txt = document.createElement('span');
        txt.textContent = label;
        nameWrap.append(iconWrap, txt);

        const stepper = document.createElement('div');
        stepper.className = 'stepper';

        const minusBtn = document.createElement('button');
        minusBtn.type = 'button';
        minusBtn.className = 'stepper-btn';
        minusBtn.textContent = '−';
        minusBtn.disabled = !isHost || (state.roleConfig[key] || 0) <= 0;
        minusBtn.onclick = () => changeRoleCount(key, -1);

        const valSpan = document.createElement('span');
        valSpan.className = 'stepper-value';
        valSpan.textContent = `${state.roleConfig[key] || 0}`;

        const plusBtn = document.createElement('button');
        plusBtn.type = 'button';
        plusBtn.className = 'stepper-btn';
        plusBtn.textContent = '+';
        const maxCount = MAX_ROLE_COUNTS[key];
        plusBtn.disabled = !isHost || (maxCount !== undefined && (state.roleConfig[key] || 0) >= maxCount);
        plusBtn.onclick = () => changeRoleCount(key, 1);

        stepper.append(minusBtn, valSpan, plusBtn);
        row.append(nameWrap, stepper);
        group.appendChild(row);
      });

      listEl.appendChild(group);
    });

    const valMsg = $('role-validation-msg');
    if (state.roleValidation.valid) {
      valMsg.textContent = '게임을 시작할 수 있습니다.';
      valMsg.className = 'validation-msg ok';
      $('start-game-btn').disabled = false;
    } else {
      valMsg.textContent = state.roleValidation.error || '직업 인원수를 확인해 주세요.';
      valMsg.className = 'validation-msg err';
      $('start-game-btn').disabled = true;
    }

    const noteInput = $('lobby-note-input');
    if (document.activeElement !== noteInput) {
      noteInput.value = state.me.note || '';
    }
    $('note-preview-nick').textContent = state.me.nickname;
    const previewNote = $('note-preview-text');
    previewNote.textContent = noteInput.value.trim() ? noteInput.value.trim() : '(작성된 특이 사항 없음)';
    renderMinigameChampionsCard($('lobby-minigame-champions'), '지난 판 미니게임 1위');
  }

  function changeRoleCount(roleKey, delta) {
    const nextConfig = { ...state.roleConfig };
    const nextVal = Math.max(0, (nextConfig[roleKey] || 0) + delta);
    const maxCount = MAX_ROLE_COUNTS[roleKey];
    nextConfig[roleKey] = maxCount !== undefined ? Math.min(maxCount, nextVal) : nextVal;
    sendWs({ action: 'update_role_config', roleConfig: nextConfig });
  }

  function renderRoleReveal() {
    const roleCard = $('reveal-role-badge');
    roleCard.className = `reveal-role-card reveal-card-front role-${state.me.role}`;
    const roleIconEl = $('reveal-role-icon');
    if (roleIconEl) {
      roleIconEl.innerHTML = '';
      const icon = createRoleIconSvg(state.me.role);
      if (icon) roleIconEl.appendChild(icon);
    }
    $('reveal-role-name').textContent = state.me.roleLabel || '';
    $('reveal-role-desc').textContent = state.me.roleDescription || '';

    const flipper = $('reveal-card-flipper');
    if (flipper && !roleRevealFlippedForGame) {
      roleRevealFlippedForGame = true;
      flipper.classList.remove('is-flipping');
      void flipper.offsetWidth;
      flipper.classList.add('is-flipping');
    }

    const teamList = $('reveal-teammates-list');
    teamList.innerHTML = '';
    const teammates = state.sameRoleTeammates || [];
    if (!SECRET_CHAT_ROLES.includes(state.me.role)) {
      const info = document.createElement('span');
      info.className = 'muted small-text';
      info.textContent = `${state.me.roleLabel || '이 직업'}은 서로 같은 직업인지 알 수 없습니다.`;
      teamList.appendChild(info);
    } else if (teammates.length <= 1) {
      const empty = document.createElement('span');
      empty.className = 'muted small-text';
      empty.textContent = '같은 직업을 가진 다른 플레이어가 없습니다.';
      teamList.appendChild(empty);
    } else {
      teammates.forEach((tm) => {
        const chip = document.createElement('span');
        chip.className = 'teammate-chip';
        chip.textContent = tm.isMe ? `${tm.nickname} (나)` : tm.nickname;
        teamList.appendChild(chip);
      });
    }

    updateRoleRevealCountdown();
    if (!roleRevealTimerInterval) {
      roleRevealTimerInterval = setInterval(updateRoleRevealCountdown, 150);
    }
  }

  function updateRoleRevealCountdown() {
    const remainingMs = Math.max(0, localRoleRevealDeadline - Date.now());
    const remainingSec = Math.ceil(remainingMs / 1000);
    const pct = Math.max(0, Math.min(100, (remainingMs / ROLE_REVEAL_MS) * 100));
    $('reveal-ready-progress').textContent = `${remainingSec}초 후 1일차 낮이 시작됩니다.`;
    const fill = $('role-reveal-progress-fill');
    if (fill) {
      fill.style.width = `${pct}%`;
    }
  }

  function renderPrivateMorningNotice(el, notice) {
    if (!notice) {
      el.className = 'summary-banner hidden';
      el.innerHTML = '';
      return;
    }
    el.className = 'summary-banner has-private-badge';
    if (notice.type === 'soldier_survived') {
      el.classList.add('soldier');
    } else if (notice.type === 'detective_result') {
      el.classList.add('detective');
    } else {
      el.classList.add('info');
    }
    el.innerHTML = '';
    const tag = document.createElement('span');
    tag.className = 'private-notice-badge';
    tag.textContent = '🔒 나만 보임';
    const text = document.createElement('span');
    text.textContent = notice.message;
    el.append(tag, text);
  }

  function renderDayDiscussion() {
    $('day-title').textContent = `${state.day}일차 낮`;
    $('day-subtitle').textContent =
      state.day === 1
        ? '1일차에는 투표를 진행하지 않습니다. 대화를 나눈 뒤 모두가 준비 완료를 누르면 밤이 됩니다.'
        : '밤사이 일어난 결과를 확인하고 대화를 나눈 뒤, 모두가 투표 시작을 누르면 투표를 진행합니다.';

    const banner = $('morning-summary-banner');
    if (state.day > 1 && state.lastNightSummary) {
      banner.classList.remove('hidden', 'danger', 'safe');
      banner.classList.add(state.lastNightSummary.saved ? 'safe' : 'danger');
      banner.textContent = state.lastNightSummary.message;
    } else {
      banner.classList.add('hidden');
    }

    const privBanner = $('private-morning-banner');
    renderPrivateMorningNotice(
      privBanner,
      state.day > 1 ? state.privateMorningNotice : null
    );

    const alivePlayers = state.players.filter((p) => p.alive);
    const thiefCard = $('day-thief-card');
    if (state.me.alive && state.me.role === 'thief') {
      thiefCard.classList.remove('hidden');
      const thiefGrid = $('day-thief-targets-grid');
      thiefGrid.innerHTML = '';
      if (state.me.thiefJoinedMafia) {
        $('day-thief-status').textContent = '마피아 팀 합류';
        const info = document.createElement('p');
        info.className = 'muted small-text';
        info.textContent = '마피아와 같은 팀이 되어 더 이상 다른 플레이어의 능력을 훔칠 수 없습니다.';
        thiefGrid.appendChild(info);
      } else {
        const stealTarget = alivePlayers.find((p) => p.id === state.me.dayThiefTargetId);
        $('day-thief-status').textContent = stealTarget
          ? `${stealTarget.nickname}님 선택됨`
          : '선택 대기';
        alivePlayers
          .filter((p) => !p.isMe)
          .forEach((p) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'select-card';
            if (state.me.dayThiefTargetId === p.id) {
              btn.classList.add('selected');
            }
            btn.onclick = () => sendWs({ action: 'select_thief_target', targetId: p.id });

            const top = document.createElement('div');
            top.className = 'card-top-row';
            top.appendChild(createCardTitleGroup(p, { useMeSuffix: false }));
            btn.appendChild(top);

            const noteEl = createPlayerNoteEl(p.note);
            if (noteEl) btn.appendChild(noteEl);
            thiefGrid.appendChild(btn);
          });
      }
    } else {
      thiefCard.classList.add('hidden');
    }

    const readyCount = alivePlayers.filter((p) => p.ready).length;
    const actionName = state.day === 1 ? '준비 완료' : '투표 시작';
    $('day-ready-count').textContent = `${actionName} ${readyCount} / ${alivePlayers.length}명`;

    const grid = $('day-players-grid');
    grid.innerHTML = '';
    state.players.forEach((p) => {
      const card = document.createElement('div');
      card.className = `stage-player-card ${p.alive ? '' : 'dead'}`;

      const top = document.createElement('div');
      top.className = 'card-top-row';
      top.appendChild(createCardTitleGroup(p));

      const badge = document.createElement('span');
      if (!p.alive) {
        badge.className = 'mini-badge dead stamped';
        badge.textContent = '탈락';
      } else if (p.ready) {
        badge.className = 'mini-badge ready';
        badge.textContent = state.day === 1 ? '준비' : '투표 대기';
      } else {
        badge.className = 'mini-badge';
        badge.textContent = '생존';
      }
      top.appendChild(badge);
      card.appendChild(top);

      const noteEl = createPlayerNoteEl(p.note);
      if (noteEl) card.appendChild(noteEl);
      if (!p.alive) appendEliminatedStamp(card);
      grid.appendChild(card);
    });

    const btn = $('day-action-btn');
    const deadNotice = $('day-dead-notice');
    if (!state.me.alive) {
      btn.classList.add('hidden');
      deadNotice.classList.remove('hidden');
    } else {
      btn.classList.remove('hidden');
      deadNotice.classList.add('hidden');
      if (state.me.ready) {
        btn.disabled = true;
        btn.textContent = state.day === 1 ? '준비 완료됨' : '투표 시작됨';
        btn.classList.add('active-toggle');
      } else {
        btn.disabled = false;
        btn.textContent = state.day === 1 ? '준비 완료' : '투표 시작';
        btn.classList.remove('active-toggle');
      }
    }
  }

  function renderDayVote() {
    $('vote-title').textContent = `${state.day}일차 낮 투표`;
    const alivePlayers = state.players.filter((p) => p.alive);
    const votedCount = alivePlayers.filter((p) => p.ready).length;
    $('vote-progress-pill').textContent = `투표 완료 ${votedCount} / ${alivePlayers.length}명`;

    const grid = $('vote-candidates-grid');
    grid.innerHTML = '';

    const canVote = state.me.alive && !state.me.ready;
    if (state.me.myVote && state.me.myVote !== '__SKIP__') {
      selectedVoteTargetId = state.me.myVote;
    } else if (state.me.myVote === '__SKIP__') {
      selectedVoteTargetId = null;
    }

    alivePlayers.forEach((p) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'select-card';
      if (selectedVoteTargetId === p.id) {
        btn.classList.add('selected');
      }
      btn.disabled = !canVote;
      btn.onclick = () => {
        selectedVoteTargetId = p.id;
        renderDayVote();
      };

      const top = document.createElement('div');
      top.className = 'card-top-row';
      top.appendChild(createCardTitleGroup(p));

      if (p.ready) {
        const b = document.createElement('span');
        b.className = 'mini-badge ready';
        b.textContent = '투표함';
        top.appendChild(b);
      }
      btn.appendChild(top);

      const noteEl = createPlayerNoteEl(p.note);
      if (noteEl) btn.appendChild(noteEl);
      grid.appendChild(btn);
    });

    const submitBtn = $('submit-vote-btn');
    const skipBtn = $('skip-vote-btn');
    const statusMsg = $('vote-status-msg');
    if (!state.me.alive) {
      submitBtn.classList.add('hidden');
      skipBtn.classList.add('hidden');
      statusMsg.textContent = '탈락한 플레이어는 투표에 참여하지 않습니다.';
    } else {
      submitBtn.classList.remove('hidden');
      skipBtn.classList.remove('hidden');
      if (state.me.ready) {
        submitBtn.disabled = true;
        skipBtn.disabled = true;
        const skipped = state.me.myVote === '__SKIP__';
        submitBtn.textContent = skipped ? '투표 완료' : '투표 완료됨';
        skipBtn.textContent = skipped ? '스킵 완료됨' : '스킵';
        statusMsg.textContent = skipped
          ? '투표를 스킵했습니다. 다른 생존자들이 투표를 마칠 때까지 기다리는 중입니다.'
          : '다른 생존자들이 투표를 마칠 때까지 기다리는 중입니다.';
      } else {
        submitBtn.disabled = !selectedVoteTargetId;
        skipBtn.disabled = false;
        submitBtn.textContent = '투표 완료';
        skipBtn.textContent = '스킵';
        statusMsg.textContent = selectedVoteTargetId
          ? '선택한 플레이어에게 투표하거나 스킵을 누르세요.'
          : '플레이어 1명을 선택하거나 스킵 버튼을 누르세요.';
      }
    }
  }

  function updateDefenseCountdown() {
    const remainingMs = Math.max(0, localDefenseDeadline - Date.now());
    const remainingSec = Math.ceil(remainingMs / 1000);
    const pct = Math.max(0, Math.min(100, (remainingMs / FINAL_DEFENSE_MS) * 100));
    const pill = $('defense-timer-pill');
    pill.textContent = `${remainingSec}초`;
    pill.classList.toggle('urgent', remainingSec <= 3 && remainingSec >= 1);
    if (
      state &&
      state.phase === 'FINAL_DEFENSE' &&
      remainingSec <= 3 &&
      remainingSec >= 1 &&
      remainingSec !== lastDefenseTickSec
    ) {
      lastDefenseTickSec = remainingSec;
      playEventSfx('defense_tick', remainingSec);
    }
    $('defense-progress-fill').style.width = `${pct}%`;
  }

  function renderFinalDefense() {
    $('defense-title').textContent = `${state.day}일차 최후의 반론`;
    const summary = state.lastVoteSummary;
    const accused = state.accusedPlayer;
    if (summary) {
      $('defense-summary-banner').textContent = summary.message;
      renderTallyRows($('defense-tally-list'), summary.tallies, null, summary.skipCount);
    }

    if (accused) {
      $('defense-accused-name').textContent =
        accused.id === state.me.id ? `${accused.nickname} (나)` : accused.nickname;
      $('defense-accused-note').textContent = accused.note || '';
      $('defense-instruction').textContent =
        accused.id === state.me.id
          ? '당신의 최후의 반론 시간입니다! 오른쪽 채팅으로 자신을 변호하세요.'
          : `${accused.nickname}님이 최후의 반론을 진행 중입니다. 반론을 듣고 찬반 투표에 대비하세요.`;
    }

    updateDefenseCountdown();
    if (!defenseTimerInterval) {
      defenseTimerInterval = setInterval(updateDefenseCountdown, 200);
    }
  }

  function renderApprovalVote() {
    $('approval-title').textContent = `${state.day}일차 찬반 투표`;
    const accused = state.accusedPlayer;
    const accusedId = accused ? accused.id : null;
    if (accused) {
      $('approval-accused-name').textContent =
        accused.id === state.me.id ? `${accused.nickname} (나)` : accused.nickname;
      $('approval-accused-note').textContent = accused.note || '';
    }

    const eligible = state.players.filter((p) => p.alive && p.id !== accusedId);
    const votedCount = eligible.filter((p) => p.ready).length;
    $('approval-progress-pill').textContent = `투표 완료 ${votedCount} / ${eligible.length}명`;

    const btnRow = $('approval-btn-row');
    const approveBtn = $('approve-vote-btn');
    const opposeBtn = $('oppose-vote-btn');
    const statusMsg = $('approval-status-msg');

    if (!state.me.alive) {
      btnRow.classList.add('hidden');
      statusMsg.textContent = '탈락한 플레이어는 찬반 투표에 참여하지 않습니다.';
      return;
    }

    if (state.me.id === accusedId) {
      btnRow.classList.add('hidden');
      statusMsg.textContent = '나머지 플레이어들이 당신의 탈락 여부에 대해 찬반 투표를 진행 중입니다.';
      return;
    }

    btnRow.classList.remove('hidden');
    approveBtn.classList.toggle('selected-choice', state.me.myApprovalVote === 'approve');
    opposeBtn.classList.toggle('selected-choice', state.me.myApprovalVote === 'oppose');

    if (state.me.ready) {
      approveBtn.disabled = true;
      opposeBtn.disabled = true;
      const choiceText = state.me.myApprovalVote === 'approve' ? '찬성 (탈락)' : '반대 (생존)';
      statusMsg.textContent = `'${choiceText}' 투표를 완료했습니다. 다른 플레이어들을 기다리는 중입니다.`;
    } else {
      approveBtn.disabled = false;
      opposeBtn.disabled = false;
      statusMsg.textContent = '찬성 또는 반대를 선택해 주세요. (찬성이 반대보다 많으면 탈락합니다.)';
    }
  }

  function updateVoteResultCountdown() {
    const remainingMs = Math.max(0, localVoteResultDeadline - Date.now());
    const remainingSec = Math.ceil(remainingMs / 1000);
    const pct = Math.max(0, Math.min(100, (remainingMs / VOTE_RESULT_MS) * 100));
    $('vote-result-ready-progress').textContent = `${remainingSec}초 후 ${state.day}일차 밤이 시작됩니다.`;
    const fill = $('vote-result-progress-fill');
    if (fill) {
      fill.style.width = `${pct}%`;
    }
  }

  function renderVoteResult() {
    $('vote-result-title').textContent = `${state.day}일차 낮 투표 결과`;
    const summary = state.lastVoteSummary;
    const banner = $('vote-result-banner');
    banner.className = 'summary-banner';
    if (summary) {
      banner.classList.add(summary.isTie ? 'info' : 'danger');
      banner.textContent = summary.message;
      renderTallyRows($('vote-tally-list'), summary.tallies, summary.eliminatedId, summary.skipCount);
    }

    updateVoteResultCountdown();
    if (!voteResultTimerInterval) {
      voteResultTimerInterval = setInterval(updateVoteResultCountdown, 150);
    }
  }

  function buildTallyRowElement({ label, note = '', votes = 0, totalVotes = 1, isEliminated = false, isSkip = false }) {
    const pct = totalVotes > 0 ? Math.round((votes / totalVotes) * 100) : 0;
    const row = document.createElement('div');
    row.className = `tally-row${isEliminated ? ' eliminated' : ''}${isSkip ? ' skip-row' : ''}`;

    const bar = document.createElement('div');
    bar.className = 'tally-bar-fill';
    bar.style.width = `${pct}%`;

    const inner = document.createElement('div');
    inner.className = 'tally-row-inner';

    const left = document.createElement('div');
    left.className = 'tally-player';
    const strong = document.createElement('strong');
    strong.textContent = label;
    left.appendChild(strong);
    const noteEl = createPlayerNoteEl(note);
    if (noteEl) left.appendChild(noteEl);

    const rightMeta = document.createElement('div');
    rightMeta.className = 'tally-votes-meta';
    const votesSpan = document.createElement('span');
    votesSpan.className = 'tally-votes';
    votesSpan.textContent = `${votes}표`;
    const pctSpan = document.createElement('span');
    pctSpan.className = 'tally-pct';
    pctSpan.textContent = `(${pct}%)`;
    rightMeta.append(votesSpan, pctSpan);

    inner.append(left, rightMeta);
    row.append(bar, inner);
    return row;
  }

  function renderTallyRows(container, tallies, eliminatedId, skipCount = 0) {
    container.innerHTML = '';
    const tallySum = (tallies || []).reduce((acc, item) => acc + (Number(item.votes) || 0), 0);
    const totalVotes = tallySum + (typeof skipCount === 'number' && skipCount > 0 ? skipCount : 0);

    (tallies || []).forEach((item) => {
      container.appendChild(
        buildTallyRowElement({
          label: item.nickname,
          note: item.note,
          votes: Number(item.votes) || 0,
          totalVotes,
          isEliminated: item.playerId === eliminatedId,
        })
      );
    });

    if (typeof skipCount === 'number' && skipCount > 0) {
      container.appendChild(
        buildTallyRowElement({
          label: '스킵 (투표 안 함)',
          votes: skipCount,
          totalVotes,
          isSkip: true,
        })
      );
    }
  }

  function renderNight() {
    $('night-title').textContent = `${state.day}일차 밤`;
    const nightPill = $('night-role-pill');
    nightPill.innerHTML = '';
    if (state.me.role) {
      const nIcon = createRoleIconSvg(state.me.role);
      if (nIcon) nightPill.appendChild(nIcon);
    }
    nightPill.appendChild(document.createTextNode(state.me.roleLabel || ''));

    const actionArea = $('night-action-area');
    const citizenArea = $('night-citizen-area');
    const deadArea = $('night-dead-area');
    const noticeBanner = $('night-notice-banner');
    const thiefTeamBanner = $('night-thief-team-banner');
    const stolenCard = $('night-stolen-card');
    const detectiveWaitCard = $('detective-waiting-card');

    actionArea.classList.add('hidden');
    citizenArea.classList.add('hidden');
    deadArea.classList.add('hidden');
    noticeBanner.classList.add('hidden');
    thiefTeamBanner.className = 'summary-banner hidden';
    stolenCard.classList.add('hidden');
    detectiveWaitCard.classList.add('hidden');

    if (!state.me.alive) {
      $('night-subtitle').textContent = '밤이 진행 중입니다.';
      deadArea.classList.remove('hidden');
      return;
    }

    const ns = state.nightState || {};
    if (ns.teamBanner) {
      thiefTeamBanner.textContent = ns.teamBanner;
      thiefTeamBanner.className = 'summary-banner danger';
    } else if (ns.isThiefAction && ns.stolenFromRole) {
      const stolenLabel = ROLE_LABELS[ns.stolenFromRole] || ns.stolenFromRole;
      thiefTeamBanner.textContent = `도둑 능력 발동 · 오늘 밤에는 훔친 '${stolenLabel}' 능력을 사용합니다.`;
      thiefTeamBanner.className = 'summary-banner info';
    }

    if (ns.stolen) {
      $('night-subtitle').textContent = '오늘 밤에는 능력을 사용할 수 없습니다.';
      $('night-stolen-headline').textContent = ns.stolenMessage || '도둑이 당신의 능력을 훔쳐갔습니다ㅋ';
      $('night-stolen-desc').textContent = '다른 플레이어들이 밤 행동을 마칠 때까지 기다려 주세요. 다음 날 다시 원래대로 돌아옵니다.';
      stolenCard.classList.remove('hidden');
      return;
    }

    if (ns.stealFailed) {
      $('night-subtitle').textContent = '오늘 밤에는 아무 능력도 사용할 수 없습니다.';
      $('night-stolen-headline').textContent = ns.stealFailedMessage || '도둑질 실패';
      $('night-stolen-desc').textContent = '능력이 없는 직업을 선택해 오늘 밤에는 행동할 수 없습니다.';
      stolenCard.classList.remove('hidden');
      return;
    }

    if (ns.noStealTarget) {
      $('night-subtitle').textContent = '밤이 끝날 때까지 대기해 주세요.';
      $('night-stolen-headline').textContent = '도둑 · 밤 대기 중';
      $('night-stolen-desc').textContent = '낮에 능력을 훔친 플레이어가 없어 오늘 밤에는 대기합니다.';
      stolenCard.classList.remove('hidden');
      return;
    }

    if (state.me.role === 'citizen' || state.me.role === 'soldier') {
      $('night-subtitle').textContent =
        state.me.role === 'soldier'
          ? '밤에 마피아의 공격을 최대 1회 버틸 수 있습니다.'
          : '밤이 끝날 때까지 대기해 주세요.';
      if (state.me.role === 'soldier') {
        $('night-passive-title').textContent = '군인 · 밤 대기 중';
        const shieldStatus = state.me.soldierShieldUsed
          ? '방어 능력(최대 1회)을 이미 사용했습니다.'
          : '마피아의 공격을 최대 1회 버텨낼 수 있습니다.';
        $('night-passive-desc').innerHTML =
          `군인은 밤에 별도 행동 없이 대기합니다. (${shieldStatus})<br />마피아·경찰·의사가 밤 행동을 마치면 다음 날 아침이 밝습니다.`;
      } else {
        $('night-passive-title').textContent = '깊은 밤이 찾아왔습니다';
        $('night-passive-desc').innerHTML =
          '마피아·의사·경찰·탐정이 밤 행동을 마치고 준비 완료를 누르면 다음 날 아침이 밝습니다.';
      }
      citizenArea.classList.remove('hidden');
      return;
    }

    const activeRole = ns.role || state.me.role;
    actionArea.classList.remove('hidden');
    const roleSubtitles = {
      mafia: '죽일 플레이어 1명을 선택하고 준비 완료 버튼을 누르세요. (마피아가 여러 명이면 선택을 공유합니다)',
      doctor: '살릴 플레이어 1명을 선택하고 준비 완료 버튼을 누르세요. (의사가 여러 명이면 선택을 공유합니다)',
      police: '조사할 플레이어 1명을 선택하고 조사 버튼을 누르세요. (경찰이 여러 명이면 선택을 공유합니다)',
      detective: '그날 밤 누구에게 능력을 사용했는지 조사할 플레이어 1명을 선택하고 준비 완료를 누르세요.',
    };
    $('night-subtitle').textContent = roleSubtitles[activeRole] || '';

    if (ns.notice) {
      noticeBanner.textContent = ns.notice;
      noticeBanner.classList.remove('hidden');
    }

    const alivePlayers = state.players.filter((p) => p.alive);
    const sharedBar = $('night-shared-selection-info');
    const targetsGrid = $('night-targets-grid');
    const policeCard = $('police-result-card');
    const historyBox = $('police-history-box');
    const investBtn = $('police-investigate-btn');
    const readyBtn = $('night-ready-btn');

    policeCard.classList.add('hidden');
    historyBox.classList.add('hidden');
    investBtn.classList.add('hidden');
    readyBtn.classList.remove('hidden');

    const isPoliceInvestigated = activeRole === 'police' && ns.investigated;
    const isDetectiveWaiting = activeRole === 'detective' && ns.inProgress;
    if (isPoliceInvestigated && ns.result) {
      targetsGrid.classList.add('hidden');
      sharedBar.classList.add('hidden');
      policeCard.classList.remove('hidden', 'success', 'fail');
      policeCard.classList.add(ns.result.status === 'success' ? 'success' : 'fail');
      $('police-result-badge').textContent = ns.result.headline;
      $('police-result-headline').textContent = ns.result.headline;
      $('police-result-message').textContent = ns.result.message;
    } else if (isDetectiveWaiting) {
      targetsGrid.classList.add('hidden');
      sharedBar.classList.add('hidden');
      detectiveWaitCard.classList.remove('hidden');
      const targetPlayer = alivePlayers.find((p) => p.id === ns.targetId);
      $('detective-waiting-message').textContent = targetPlayer
        ? `${targetPlayer.nickname}님 조사 대기 중 · 모든 플레이어가 준비 완료를 누르면 다음 날 낮에 결과가 표시됩니다.`
        : '모든 플레이어가 준비 완료를 누르면 다음 날 낮에 결과가 표시됩니다.';
    } else {
      targetsGrid.classList.remove('hidden');
      targetsGrid.innerHTML = '';

      const selectedPlayer = alivePlayers.find((p) => p.id === ns.targetId);
      if (selectedPlayer) {
        sharedBar.classList.remove('hidden');
        sharedBar.textContent = `현재 공유 선택: ${selectedPlayer.nickname}${ns.selectorName ? ` (선택: ${ns.selectorName})` : ''}`;
      } else {
        sharedBar.classList.remove('hidden');
        sharedBar.textContent = '아직 대상을 선택하지 않았습니다. 아래에서 1명을 선택하세요.';
      }

      alivePlayers.forEach((p) => {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'select-card';
        if (ns.targetId === p.id) {
          card.classList.add('selected');
        }
        card.onclick = () => sendWs({ action: 'select_night_target', targetId: p.id });

        const top = document.createElement('div');
        top.className = 'card-top-row';
        const isVisibleTeammate = p.role && (p.role === activeRole || (ns.teamBanner && ['mafia', 'thief'].includes(p.role)));
        top.appendChild(createCardTitleGroup(p, { showRoleBadge: Boolean(isVisibleTeammate) }));
        card.appendChild(top);

        const noteEl = createPlayerNoteEl(p.note);
        if (noteEl) card.appendChild(noteEl);
        targetsGrid.appendChild(card);
      });
    }

    if (activeRole === 'police') {
      if (!ns.investigated) {
        investBtn.classList.remove('hidden');
        investBtn.disabled = !ns.targetId;
        readyBtn.classList.add('hidden');
      } else {
        investBtn.classList.add('hidden');
        readyBtn.classList.remove('hidden');
        readyBtn.disabled = false;
      }

      if (ns.history && ns.history.length > 0) {
        historyBox.classList.remove('hidden');
        const hList = $('police-history-list');
        hList.innerHTML = '';
        ns.history.forEach((h) => {
          const li = document.createElement('li');
          li.textContent = `${h.day}일차 밤 · ${h.headline}: ${h.message}`;
          hList.appendChild(li);
        });
      }
    } else {
      readyBtn.disabled = !ns.targetId && !state.me.ready;
    }

    if (ns.isThiefAction && activeRole !== 'mafia') {
      $('night-teammates-ready-msg').textContent = state.me.ready
        ? '준비 완료됨 · 다른 플레이어를 기다리는 중입니다.'
        : '훔친 능력의 대상을 선택한 뒤 준비 완료를 누르세요.';
    } else if (!SECRET_CHAT_ROLES.includes(activeRole)) {
      $('night-teammates-ready-msg').textContent = state.me.ready
        ? '준비 완료됨 · 다른 플레이어를 기다리는 중입니다.'
        : '대상을 선택한 뒤 준비 완료를 누르세요.';
    } else {
      const aliveTeammates = (state.sameRoleTeammates || []).filter((t) => t.alive);
      const teammateIds = new Set(aliveTeammates.map((t) => t.id));
      const readyTeammates = state.players.filter(
        (p) => p.alive && (teammateIds.has(p.id) || p.role === activeRole) && p.ready
      ).length;
      const teamName = ns.teamBanner ? '마피아 팀(도둑 합류)' : (state.me.roleLabel || '');
      $('night-teammates-ready-msg').textContent =
        `${teamName} 준비 완료: ${readyTeammates} / ${aliveTeammates.length}명`;
    }

    readyBtn.textContent = state.me.ready ? '준비 완료 취소' : '준비 완료';
    readyBtn.classList.toggle('active-toggle', state.me.ready);
  }

  function renderGameOver() {
    const winTitle = $('gameover-win-title');
    winTitle.textContent = state.winMessage || '게임 종료';
    winTitle.className = `gameover-title ${state.winner || ''}`;

    let eventText = '';
    if (state.lastVoteSummary) {
      eventText = state.lastVoteSummary.message;
      $('gameover-last-tallies').classList.remove('hidden');
      renderTallyRows(
        $('gameover-last-tallies'),
        state.lastVoteSummary.tallies,
        state.lastVoteSummary.eliminatedId,
        state.lastVoteSummary.skipCount
      );
    } else {
      $('gameover-last-tallies').classList.add('hidden');
      if (state.lastNightSummary) {
        eventText = state.lastNightSummary.message;
      }
    }
    $('gameover-final-event').textContent = eventText;

    const goPriv = $('gameover-private-notice');
    renderPrivateMorningNotice(goPriv, state.privateMorningNotice);

    const rolesGrid = $('gameover-roles-grid');
    rolesGrid.innerHTML = '';
    state.players.forEach((p) => {
      const card = document.createElement('div');
      card.className = `stage-player-card ${p.alive ? '' : 'dead'}`;

      const top = document.createElement('div');
      top.className = 'card-top-row';
      top.appendChild(createCardTitleGroup(p));

      const badge = document.createElement('span');
      badge.className = `mini-badge role-${p.role}`;
      const rIcon = createRoleIconSvg(p.role);
      if (rIcon) badge.appendChild(rIcon);
      badge.appendChild(document.createTextNode(`${p.roleLabel || ''} · ${p.alive ? '생존' : '탈락'}`));
      top.appendChild(badge);
      card.appendChild(top);

      const noteEl = createPlayerNoteEl(p.note);
      if (noteEl) card.appendChild(noteEl);
      if (!p.alive) appendEliminatedStamp(card);
      rolesGrid.appendChild(card);
    });

    renderMinigameChampionsCard($('gameover-minigame-champions'), '미니게임 1위');

    $('return-lobby-btn').classList.toggle('hidden', !state.me.isHost);
    $('gameover-wait-host').classList.toggle('hidden', state.me.isHost);
  }

  function renderNotepad() {
    const card = $('notepad-card');
    const body = $('notepad-body');
    const badge = $('notepad-role-badge');
    const canHaveNotepad =
      state &&
      state.phase !== 'LOBBY' &&
      ['mafia', 'thief', 'doctor', 'police', 'detective'].includes(state.me.role);

    if (!canHaveNotepad) {
      card.classList.add('hidden');
      return;
    }

    card.classList.remove('hidden');
    badge.textContent = `${state.me.roleLabel} 기록`;
    body.innerHTML = '';

    if (roleHidden) {
      const masked = document.createElement('p');
      masked.className = 'muted small-text';
      masked.textContent = "직업 가리기 상태입니다. 상단 '보기'를 누르면 기록이 표시됩니다.";
      body.appendChild(masked);
      return;
    }

    const logs = state.abilityLogs || [];
    if (logs.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'muted small-text';
      empty.textContent = '아직 능력을 사용한 플레이어 기록이 없습니다.';
      body.appendChild(empty);
      return;
    }

    const ul = document.createElement('ul');
    ul.className = 'notepad-list';
    logs.forEach((item) => {
      const li = document.createElement('li');
      li.className = 'notepad-item';
      const daySpan = document.createElement('span');
      daySpan.className = 'notepad-day';
      daySpan.textContent = `${item.day}일차 밤`;
      const textSpan = document.createElement('span');
      textSpan.className = `notepad-text ${item.status === 'success' ? 'success' : ''}`;
      textSpan.textContent = item.summary || item.targetNickname;
      li.append(daySpan, textSpan);
      ul.appendChild(li);
    });
    body.appendChild(ul);
  }

  function renderRoster() {
    $('roster-count').textContent = `${state.players.length}명`;
    const list = $('roster-list');
    list.innerHTML = '';
    const showChampions = state.phase === 'LOBBY' || state.phase === 'GAME_OVER';
    const { topJump, topRt } = showChampions ? getMinigameChampions() : { topJump: null, topRt: null };

    state.players.forEach((p) => {
      const peer = VOICE.peers.get(p.id);
      const isSpeakingNow = Boolean(peer && peer.remoteSpeaking);
      const li = document.createElement('li');
      li.className = `roster-item ${!p.alive && state.phase !== 'LOBBY' ? 'dead' : ''} ${isSpeakingNow ? 'is-speaking' : ''}`;
      li.dataset.playerId = p.id;

      const mainRow = document.createElement('div');
      mainRow.className = 'roster-main-row';

      const info = document.createElement('div');
      info.className = 'roster-info';

      const nameLine = document.createElement('div');
      nameLine.className = 'roster-name-line';

      const nick = document.createElement('strong');
      nick.textContent = p.isMe ? `${p.nickname} (나)` : p.nickname;
      nameLine.appendChild(nick);

      if (p.isHost) {
        const hostBadge = document.createElement('span');
        hostBadge.className = 'mini-badge';
        hostBadge.textContent = '방장';
        nameLine.appendChild(hostBadge);
      }

      if (p.roleLabel) {
        const rBadge = document.createElement('span');
        rBadge.className = `mini-badge role-${p.role}`;
        const rIcon = createRoleIconSvg(p.role);
        if (rIcon) rBadge.appendChild(rIcon);
        rBadge.appendChild(document.createTextNode(p.roleLabel));
        nameLine.appendChild(rBadge);
      }

      if (showChampions && topJump && topJump.id === p.id) {
        const jBadge = document.createElement('span');
        jBadge.className = 'mini-badge champion-badge';
        jBadge.textContent = '점프 1위';
        nameLine.appendChild(jBadge);
      }
      if (showChampions && topRt && topRt.id === p.id) {
        const rtBadge = document.createElement('span');
        rtBadge.className = 'mini-badge champion-badge';
        rtBadge.textContent = '반응 1위';
        nameLine.appendChild(rtBadge);
      }

      if (p.micOn) {
        const micBadge = document.createElement('span');
        micBadge.className = 'mini-badge mic-on';
        micBadge.textContent = '마이크';
        nameLine.appendChild(micBadge);
      }

      const speakBadge = document.createElement('span');
      speakBadge.className = `mini-badge speaking-now ${isSpeakingNow ? '' : 'hidden'}`;
      speakBadge.textContent = '말하는 중';
      nameLine.appendChild(speakBadge);

      info.appendChild(nameLine);

      if (p.note) {
        const noteEl = createPlayerNoteEl(p.note);
        if (noteEl) info.appendChild(noteEl);
      }

      const badges = document.createElement('div');
      badges.className = 'roster-badges';

      if (!p.connected) {
        const dcBadge = document.createElement('span');
        dcBadge.className = 'mini-badge dead';
        dcBadge.textContent = '접속 끊김';
        badges.appendChild(dcBadge);

        if (state.me.isHost && !p.isMe && state.phase !== 'LOBBY' && state.phase !== 'GAME_OVER') {
          const elimBtn = document.createElement('button');
          elimBtn.type = 'button';
          elimBtn.className = 'btn-danger-outline';
          elimBtn.textContent = '탈락 처리';
          elimBtn.onclick = () => sendWs({ action: 'eliminate_disconnected', targetId: p.id });
          badges.appendChild(elimBtn);
        }
      } else if (state.phase !== 'LOBBY' && state.phase !== 'GAME_OVER') {
        const lifeBadge = document.createElement('span');
        lifeBadge.className = `mini-badge ${p.alive ? '' : 'dead stamped'}`;
        lifeBadge.textContent = p.alive ? '생존' : '탈락';
        badges.appendChild(lifeBadge);
      }

      if (state.me.isHost && !p.isMe) {
        const kickBtn = document.createElement('button');
        kickBtn.type = 'button';
        kickBtn.className = 'btn-danger-outline';
        kickBtn.textContent = '추방';
        kickBtn.onclick = () => {
          if (sendWs({ action: 'kick_player', targetId: p.id })) {
            showToast(`${p.nickname}님을 추방했습니다.`, 'info');
          }
        };
        badges.appendChild(kickBtn);
      }

      mainRow.append(info, badges);
      li.appendChild(mainRow);

      if (!p.isMe) {
        const voiceRow = document.createElement('div');
        voiceRow.className = 'roster-voice-row';

        const savedVol = getPeerVolume(p.id);
        const isMuted = isPeerMuted(p.id);

        const muteBtn = document.createElement('button');
        muteBtn.type = 'button';
        muteBtn.className = `peer-mute-btn ${isMuted || savedVol === 0 ? 'is-muted' : ''}`;
        muteBtn.textContent = isMuted || savedVol === 0 ? '음소거됨' : '음성';

        const slider = document.createElement('input');
        slider.type = 'range';
        slider.className = 'peer-volume-slider';
        slider.min = '0';
        slider.max = '100';
        slider.step = '1';
        slider.value = String(savedVol);
        slider.setAttribute('aria-label', `${p.nickname} 음성 볼륨`);
        slider.title = `${p.nickname} 음성 볼륨`;

        const volLbl = document.createElement('span');
        volLbl.className = 'peer-volume-label';
        volLbl.textContent = `${isMuted ? 0 : savedVol}%`;

        muteBtn.onclick = () => {
          const nextMuted = !isPeerMuted(p.id);
          VOICE.peerMuted[p.id] = nextMuted;
          const v = getPeerVolume(p.id);
          muteBtn.classList.toggle('is-muted', nextMuted || v === 0);
          muteBtn.textContent = nextMuted || v === 0 ? '음소거됨' : '음성';
          volLbl.textContent = `${nextMuted ? 0 : v}%`;
          applyPeerAudioOutput(p.id);
        };

        slider.oninput = (e) => {
          const nextVol = Math.max(0, Math.min(100, Number(e.target.value) || 0));
          VOICE.peerVolumes[p.id] = nextVol;
          if (nextVol > 0) {
            VOICE.peerMuted[p.id] = false;
          }
          const mutedNow = isPeerMuted(p.id);
          muteBtn.classList.toggle('is-muted', mutedNow || nextVol === 0);
          muteBtn.textContent = mutedNow || nextVol === 0 ? '음소거됨' : '음성';
          volLbl.textContent = `${nextVol}%`;
          applyPeerAudioOutput(p.id);
        };

        voiceRow.append(muteBtn, slider, volLbl);
        li.appendChild(voiceRow);
      }

      list.appendChild(li);
    });
  }

  function currentChatContext() {
    if (!state) return { channel: 'day', list: [], title: '전체 채팅', badge: '공개', badgeClass: '', canSend: false, placeholder: '' };
    if (state.phase === 'LOBBY' || state.phase === 'GAME_OVER') {
      return {
        channel: 'day',
        list: state.chats.day || [],
        title: '전체 채팅',
        badge: '공개',
        badgeClass: '',
        canSend: true,
        placeholder: '모든 플레이어에게 메시지 보내기...',
      };
    }

    if (!state.me.alive) {
      return {
        channel: 'dead',
        list: state.chats.dead || [],
        title: '사망자 채팅',
        badge: '탈락자 전용',
        badgeClass: 'dead',
        canSend: true,
        placeholder: '탈락한 플레이어끼리 대화할 수 있습니다...',
      };
    }

    if (state.phase === 'NIGHT') {
      const isJoinedThiefNight =
        state.me.role === 'thief' &&
        (state.me.thiefJoinedMafia || (state.nightState && Boolean(state.nightState.teamBanner)));
      if (SECRET_CHAT_ROLES.includes(state.me.role) || isJoinedThiefNight) {
        const chatRoleLabel = isJoinedThiefNight ? '마피아' : (state.me.roleLabel || '직업');
        return {
          channel: 'night',
          list: state.chats.night || [],
          title: `${chatRoleLabel} 비밀 채팅`,
          badge: isJoinedThiefNight ? '마피아 팀 전용' : '같은 직업 전용',
          badgeClass: 'secret',
          canSend: true,
          placeholder: `${chatRoleLabel}끼리만 보이는 비밀 채팅...`,
          emptyText: '아직 대화 내용이 없습니다.',
        };
      }
      return {
        channel: 'night_disabled',
        list: [],
        title: '밤 채팅 제한',
        badge: '사용 불가',
        badgeClass: 'dead',
        canSend: false,
        placeholder: '마피아·경찰·의사만 밤 비밀 채팅을 사용할 수 있습니다.',
        emptyText: '이 직업은 밤에 비밀 채팅을 사용할 수 없습니다.',
      };
    }

    if (state.phase === 'FINAL_DEFENSE') {
      const accused = state.accusedPlayer;
      const isAccused = accused && accused.id === state.me.id;
      return {
        channel: 'day',
        list: state.chats.day || [],
        title: '최후의 반론 채팅',
        badge: isAccused ? '발언 가능' : '청취 중',
        badgeClass: isAccused ? '' : 'dead',
        canSend: Boolean(isAccused),
        placeholder: isAccused
          ? '10초 동안 자신을 변호하세요...'
          : `${accused ? accused.nickname : '지목된 플레이어'}님의 최후의 반론 시간입니다...`,
        emptyText: '아직 대화 내용이 없습니다.',
      };
    }

    return {
      channel: 'day',
      list: state.chats.day || [],
      title: '전체 채팅',
      badge: '공개',
      badgeClass: '',
      canSend: true,
      placeholder: '생존자 전체 채팅 입력...',
      emptyText: '아직 대화 내용이 없습니다.',
    };
  }

  function renderChatArea() {
    const ctx = currentChatContext();
    $('chat-panel-title').textContent = ctx.title;
    const badge = $('chat-scope-badge');
    badge.textContent = ctx.badge;
    badge.className = `chat-scope-badge ${ctx.badgeClass}`;

    $('chat-input').disabled = !ctx.canSend;
    $('chat-send-btn').disabled = !ctx.canSend;
    $('chat-input').placeholder = ctx.placeholder;

    const sig = `${ctx.channel}:${ctx.canSend}:${ctx.list.length}:${ctx.list.length ? ctx.list[ctx.list.length - 1].id : ''}`;
    if (sig === renderedChatSignature) return;
    renderedChatSignature = sig;

    const box = $('chat-messages');
    box.innerHTML = '';
    if (!ctx.list.length) {
      const empty = document.createElement('div');
      empty.className = 'chat-empty';
      empty.textContent = ctx.emptyText || '아직 대화 내용이 없습니다.';
      box.appendChild(empty);
      return;
    }

    ctx.list.forEach((msg) => box.appendChild(buildChatMsgElement(msg)));
    box.scrollTop = box.scrollHeight;
  }

  function appendLiveChatMessage(msg) {
    if (!state) return;
    const targetList =
      msg.channel === 'night'
        ? (state.chats.night = state.chats.night || [])
        : msg.channel === 'dead'
        ? (state.chats.dead = state.chats.dead || [])
        : (state.chats.day = state.chats.day || []);

    if (targetList.some((m) => m.id === msg.id)) return;
    targetList.push(msg);

    const ctx = currentChatContext();
    if (ctx.channel !== msg.channel) return;

    const box = $('chat-messages');
    const empty = box.querySelector('.chat-empty');
    if (empty) empty.remove();
    box.appendChild(buildChatMsgElement(msg, { isNew: true }));
    box.scrollTop = box.scrollHeight;
    renderedChatSignature = `${ctx.channel}:${ctx.list.length}:${msg.id}`;
  }

  function buildChatMsgElement(msg, { isNew = false } = {}) {
    const wrap = document.createElement('div');
    wrap.className = isNew ? 'chat-msg is-new-msg' : 'chat-msg';

    const meta = document.createElement('div');
    meta.className = 'chat-meta';
    const sender = document.createElement('span');
    sender.className = `chat-sender ${state && msg.senderId === state.me.id ? 'me' : ''}`;
    sender.textContent = msg.senderNickname;
    const time = document.createElement('span');
    time.className = 'chat-time';
    time.textContent = msg.timestamp || '';
    meta.append(sender, time);

    const body = document.createElement('div');
    body.className = 'chat-body';
    body.textContent = msg.text;

    wrap.append(meta, body);
    return wrap;
  }

  function bindEvents() {
    $('create-room-btn').onclick = handleCreateRoom;
    $('join-room-btn').onclick = handleJoinRoom;
    $('code-input').addEventListener('input', (e) => {
      e.target.value = e.target.value.replace(/\D/g, '').slice(0, 4);
    });
    $('code-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') handleJoinRoom();
    });
    $('nickname-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        if ($('code-input').value.trim().length === 4) {
          handleJoinRoom();
        } else {
          handleCreateRoom();
        }
      }
    });

    $('copy-code-btn').onclick = async () => {
      if (!state) return;
      try {
        await navigator.clipboard.writeText(state.code);
        showToast(`초대 코드(${state.code})가 복사되었습니다.`, 'success');
      } catch {
        showToast(`초대 코드: ${state.code}`, 'info');
      }
    };

    $('copy-link-btn').onclick = async () => {
      if (!state) return;
      const inviteUrl = `${window.location.origin}/?code=${state.code}`;
      try {
        await navigator.clipboard.writeText(inviteUrl);
        showToast('초대 링크가 복사되었습니다.', 'success');
      } catch {
        showToast(inviteUrl, 'info');
      }
    };

    $('toggle-role-privacy-btn').onclick = () => {
      roleHidden = !roleHidden;
      renderHeader();
      renderNotepad();
    };

    $('leave-room-btn').onclick = handleLeaveRoom;

    $('recommend-roles-btn').onclick = () => sendWs({ action: 'apply_recommended_roles' });
    $('start-game-btn').onclick = () => sendWs({ action: 'start_game' });

    const saveNote = () => {
      sendWs({ action: 'update_note', note: $('lobby-note-input').value });
    };
    $('save-note-btn').onclick = () => {
      saveNote();
      showToast('특이 사항이 저장되었습니다.', 'success');
    };
    $('lobby-note-input').addEventListener('input', () => {
      $('note-preview-text').textContent = $('lobby-note-input').value.trim() || '(작성된 특이 사항 없음)';
      clearTimeout(noteSaveTimer);
      noteSaveTimer = setTimeout(saveNote, 250);
    });
    $('lobby-note-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        clearTimeout(noteSaveTimer);
        saveNote();
        showToast('특이 사항이 저장되었습니다.', 'success');
      }
    });

    $('day-action-btn').onclick = () => sendWs({ action: 'toggle_day_ready' });
    $('submit-vote-btn').onclick = () => {
      if (selectedVoteTargetId) {
        sendWs({ action: 'submit_vote', targetId: selectedVoteTargetId });
      }
    };
    $('skip-vote-btn').onclick = () => {
      sendWs({ action: 'submit_vote', skip: true });
    };
    $('approve-vote-btn').onclick = () => {
      sendWs({ action: 'submit_approval_vote', choice: 'approve' });
    };
    $('oppose-vote-btn').onclick = () => {
      sendWs({ action: 'submit_approval_vote', choice: 'oppose' });
    };
    $('police-investigate-btn').onclick = () => sendWs({ action: 'investigate_police' });
    $('night-ready-btn').onclick = () => {
      const activeNightRole = state && state.nightState ? state.nightState.role : (state && state.me ? state.me.role : null);
      if (
        state &&
        state.phase === 'NIGHT' &&
        activeNightRole === 'mafia' &&
        !state.me.ready &&
        state.nightState &&
        state.nightState.targetId
      ) {
        playSound('mafia_ready');
      }
      sendWs({ action: 'toggle_night_ready' });
    };
    $('return-lobby-btn').onclick = () => sendWs({ action: 'return_to_lobby' });

    $('toggle-sound-btn').onclick = () => {
      saveSoundPref(!soundEnabled);
    };
    $('sound-volume-slider').oninput = (e) => {
      const pct = Number(e.target.value);
      saveSoundVolume(pct / 100);
    };
    $('toggle-bgm-btn').onclick = () => {
      saveBgmPref(!bgmEnabled);
    };
    $('bgm-volume-slider').oninput = (e) => {
      const pct = Number(e.target.value);
      saveBgmVolume(pct / 100);
    };
    const micBtn = $('toggle-mic-btn');
    if (micBtn) {
      micBtn.onclick = () => {
        toggleMicrophone();
      };
    }

    $('role-guide-btn').onclick = openRoleGuideModal;
    $('close-role-guide-btn').onclick = closeRoleGuideModal;
    $('role-guide-modal').onclick = (e) => {
      if (e.target === $('role-guide-modal')) {
        closeRoleGuideModal();
      }
    };

    $('patch-notes-btn').onclick = openPatchNotesModal;
    $('room-patch-notes-btn').onclick = openPatchNotesModal;
    $('close-patch-notes-btn').onclick = closePatchNotesModal;
    $('patch-notes-modal').onclick = (e) => {
      if (e.target === $('patch-notes-modal')) {
        closePatchNotesModal();
      }
    };
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (!$('role-guide-modal').classList.contains('hidden')) {
          closeRoleGuideModal();
        }
        if (!$('patch-notes-modal').classList.contains('hidden')) {
          closePatchNotesModal();
        }
        if (isJumpModalOpen()) {
          closeJumpMinigameModal();
        }
        if (isReactionModalOpen()) {
          closeReactionMinigameModal();
        }
      }
    });

    const unlockAudio = () => {
      ensureAudioContext();
      preloadAllSounds();
      syncBgm();
    };
    document.addEventListener('pointerdown', unlockAudio, { once: true });
    document.addEventListener('keydown', unlockAudio, { once: true });

    document.addEventListener(
      'click',
      (e) => {
        const btn = e.target.closest('button');
        if (!btn || btn.disabled) return;
        if (btn.classList.contains('mg-touch-btn') || btn.id === 'rt-stage') {
          return;
        }
        if (btn.id === 'toggle-sound-btn') {
          if (!soundEnabled) {
            setTimeout(() => playSound('click'), 0);
          }
          return;
        }
        const activeNightRole = state && state.nightState ? state.nightState.role : (state && state.me ? state.me.role : null);
        if (
          btn.id === 'night-ready-btn' &&
          state &&
          state.phase === 'NIGHT' &&
          activeNightRole === 'mafia' &&
          !state.me.ready &&
          state.nightState &&
          state.nightState.targetId
        ) {
          return;
        }
        playSound('click');
      },
      true
    );

    $('chat-form').onsubmit = (e) => {
      e.preventDefault();
      const input = $('chat-input');
      const text = input.value.trim();
      if (!text) return;
      const ctx = currentChatContext();
      if (sendWs({ action: 'send_chat', channel: ctx.channel, text })) {
        input.value = '';
      }
    };
  }

  function renderPatchNotes() {
    const list = $('patch-notes-list');
    list.innerHTML = '';
    PATCH_NOTES.forEach((entry) => {
      const box = document.createElement('div');
      box.className = 'patch-entry';

      const head = document.createElement('div');
      head.className = 'patch-entry-head';
      const ver = document.createElement('span');
      ver.className = 'patch-version';
      ver.textContent = entry.version;
      head.appendChild(ver);

      if (entry.badge) {
        const badge = document.createElement('span');
        badge.className = 'mini-badge ready';
        badge.textContent = entry.badge;
        head.appendChild(badge);
      }

      box.appendChild(head);
      if (entry.changes && entry.changes.length > 0) {
        const ul = document.createElement('ul');
        ul.className = 'patch-items';
        entry.changes.forEach((text) => {
          const li = document.createElement('li');
          li.textContent = text;
          ul.appendChild(li);
        });
        box.appendChild(ul);
      } else {
        head.classList.add('no-items');
      }

      list.appendChild(box);
    });
  }

  function renderRoleGuide() {
    const list = $('role-guide-list');
    list.innerHTML = '';
    ROLE_GUIDE_TEAMS.forEach((team) => {
      const section = document.createElement('div');
      section.className = 'role-guide-section';

      const title = document.createElement('div');
      title.className = `role-team-title ${team.key}`;
      title.textContent = team.label;
      section.appendChild(title);

      team.roles.forEach((role) => {
        const card = document.createElement('div');
        card.className = 'role-guide-item';

        const head = document.createElement('div');
        head.className = 'role-guide-head';

        const iconWrap = document.createElement('span');
        iconWrap.className = `role-config-icon role-${role.key}`;
        const svgIcon = createRoleIconSvg(role.key);
        if (svgIcon) iconWrap.appendChild(svgIcon);

        const name = document.createElement('span');
        name.className = 'role-guide-name';
        name.textContent = role.label;

        const badge = document.createElement('span');
        badge.className = `mini-badge role-${role.key}`;
        badge.textContent = role.badge;

        head.append(iconWrap, name, badge);

        const desc = document.createElement('p');
        desc.className = 'role-guide-desc';
        desc.textContent = role.desc;

        card.append(head, desc);
        section.appendChild(card);
      });

      list.appendChild(section);
    });
  }

  function openRoleGuideModal() {
    renderRoleGuide();
    $('role-guide-modal').classList.remove('hidden');
  }

  function closeRoleGuideModal() {
    $('role-guide-modal').classList.add('hidden');
  }

  function openPatchNotesModal() {
    renderPatchNotes();
    $('patch-notes-modal').classList.remove('hidden');
  }

  function closePatchNotesModal() {
    $('patch-notes-modal').classList.add('hidden');
  }

  // =========================================================================
  // Spectator Minigames: Mafia Jump & Reaction Speed Test (eliminated only)
  // =========================================================================
  const MG = {
    W: 760,
    H: 250,
    GROUND_Y: 208,
    GRAVITY: 2350,
    JUMP_VEL: -755,
    BASE_SPEED: 355,
    MAX_SPEED: 980,
    SPEED_ACCEL: 22,
    status: 'IDLE', // IDLE | PLAYING | GAMEOVER
    score: 0,
    localBest: 0,
    lastSubmittedBest: 0,
    lastLiveSyncAt: 0,
    lastMilestone: 0,
    speed: 355,
    spawnTimer: 0.72,
    animClock: 0,
    rafId: null,
    prevTs: 0,
    syncedRoomCode: null,
    dino: {
      x: 68,
      y: 208,
      vy: 0,
      w: 32,
      h: 42,
      duckH: 24,
      duckW: 44,
      onGround: true,
      ducking: false,
    },
    obstacles: [],
    clouds: [
      { x: 180, y: 52, w: 46, speed: 28 },
      { x: 460, y: 36, w: 60, speed: 22 },
      { x: 660, y: 68, w: 40, speed: 34 },
    ],
    bumps: Array.from({ length: 18 }, (_, i) => ({
      x: i * 48 + Math.random() * 20,
      w: 4 + Math.floor(Math.random() * 10),
      yOff: 4 + Math.floor(Math.random() * 11),
    })),
  };

  const RT = {
    state: 'IDLE', // IDLE | WAITING | GO | TOO_SOON | RESULT
    timerId: null,
    startTs: 0,
    lastMs: null,
    attempts: [],
    localBestMs: null,
    lastSubmittedBestMs: null,
    suppressClick: false,
  };

  function isMinigameAvailable() {
    return Boolean(
      session &&
        state &&
        state.me &&
        !state.me.alive &&
        !['LOBBY', 'GAME_OVER'].includes(state.phase)
    );
  }

  function isJumpModalOpen() {
    const el = $('jump-minigame-modal');
    return Boolean(el && !el.classList.contains('hidden'));
  }

  function isReactionModalOpen() {
    const el = $('reaction-minigame-modal');
    return Boolean(el && !el.classList.contains('hidden'));
  }

  function formatMinigameScore(n) {
    return String(Math.min(99999, Math.max(0, Math.floor(n)))).padStart(5, '0');
  }

  function formatReactionMs(ms) {
    return `${Math.max(1, Math.round(ms))} ms`;
  }

  function playMinigameBeep(freq, dur, type = 'square', vol = 0.055, slideTo = null) {
    if (!soundEnabled || soundVolume <= 0) return;
    try {
      const ctx = ensureAudioContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const scaledVol = Math.max(0.002, vol * Math.max(0.15, soundVolume));
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + dur);
      gain.gain.setValueAtTime(scaledVol, now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + dur);
    } catch {
      // Ignore Web Audio errors
    }
  }

  function submitMinigameScore(scoreInt) {
    const cleanScore = Math.min(99999, Math.max(0, Math.floor(scoreInt)));
    if (!isMinigameAvailable() || cleanScore <= MG.lastSubmittedBest) return;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    MG.lastSubmittedBest = cleanScore;
    MG.lastLiveSyncAt = Date.now();
    try {
      ws.send(JSON.stringify({ action: 'submit_minigame_score', score: cleanScore }));
    } catch {
      // Ignore transient socket error
    }
  }

  function submitReactionScore(msInt) {
    const cleanMs = Math.min(60000, Math.max(1, Math.round(msInt)));
    if (!isMinigameAvailable()) return;
    if (RT.lastSubmittedBestMs !== null && cleanMs >= RT.lastSubmittedBestMs) return;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    RT.lastSubmittedBestMs = cleanMs;
    try {
      ws.send(JSON.stringify({ action: 'submit_reaction_score', ms: cleanMs }));
    } catch {
      // Ignore transient socket error
    }
  }

  function updateMinigameHud() {
    const curEl = $('mg-cur-score');
    const bestEl = $('mg-my-best');
    const speedEl = $('mg-speed-badge');
    if (curEl) curEl.textContent = formatMinigameScore(MG.score);
    if (bestEl) bestEl.textContent = formatMinigameScore(MG.localBest);
    if (speedEl) speedEl.textContent = `${(MG.speed / MG.BASE_SPEED).toFixed(1)}x`;
  }

  function renderBestRecordLeaderboard({
    listEl,
    topPillEl,
    entries,
    lowerIsBetter,
    formatValue,
    emptyAllText,
    emptyOtherText,
  }) {
    if (!listEl || !topPillEl) return;

    const ranked = entries
      .filter((e) => Number.isFinite(e.value) && e.value > 0)
      .sort((a, b) => {
        const diff = lowerIsBetter ? a.value - b.value : b.value - a.value;
        if (diff !== 0) return diff;
        return a.isMe === b.isMe ? 0 : a.isMe ? -1 : 1;
      });

    const otherRanked = ranked.filter((e) => !e.isMe);
    if (ranked.length > 0) {
      const top = ranked[0];
      topPillEl.textContent = `1위 ${top.nickname}${top.isMe ? ' (나)' : ''} · ${formatValue(top.value)}`;
    } else {
      topPillEl.textContent = '기록 대기 중';
    }

    listEl.innerHTML = '';
    if (ranked.length === 0) {
      const empty = document.createElement('li');
      empty.className = 'mg-leaderboard-empty';
      empty.textContent = emptyAllText;
      listEl.appendChild(empty);
      return;
    }

    ranked.forEach((entry, idx) => {
      const row = document.createElement('li');
      row.className = `mg-leaderboard-row ${idx === 0 ? 'is-top' : ''} ${entry.isMe ? 'is-me' : ''}`;

      const left = document.createElement('div');
      left.className = 'mg-lb-left';

      const rankSpan = document.createElement('span');
      rankSpan.className = 'mg-lb-rank';
      rankSpan.textContent = `${idx + 1}위`;

      const nameStrong = document.createElement('strong');
      nameStrong.textContent = entry.isMe ? `${entry.nickname} (나)` : entry.nickname;

      left.append(rankSpan, nameStrong);
      if (idx === 0) {
        const crown = document.createElement('span');
        crown.className = 'mini-badge';
        crown.textContent = '최고 기록';
        left.appendChild(crown);
      }

      const right = document.createElement('span');
      right.className = 'mg-lb-score';
      right.textContent = formatValue(entry.value);

      row.append(left, right);
      listEl.appendChild(row);
    });

    if (otherRanked.length === 0) {
      const note = document.createElement('li');
      note.className = 'mg-leaderboard-empty';
      note.textContent = emptyOtherText;
      listEl.appendChild(note);
    }
  }

  function renderMinigameLeaderboard() {
    if (!state || !Array.isArray(state.players)) return;
    const entries = state.players.map((p) => {
      const serverBest = Number(p.minigameBestScore) || 0;
      const value = p.isMe ? Math.max(serverBest, MG.localBest) : serverBest;
      return { id: p.id, nickname: p.nickname, isMe: Boolean(p.isMe), value };
    });
    renderBestRecordLeaderboard({
      listEl: $('mg-leaderboard-list'),
      topPillEl: $('mg-top-record-pill'),
      entries,
      lowerIsBetter: false,
      formatValue: (v) => `${formatMinigameScore(v)}점`,
      emptyAllText: '아직 최고 기록이 없습니다. 첫 점프를 시작해 기록을 남겨보세요!',
      emptyOtherText: '아직 다른 플레이어의 최고 기록이 없습니다.',
    });
  }

  function renderReactionLeaderboard() {
    if (!state || !Array.isArray(state.players)) return;
    const entries = state.players.map((p) => {
      const serverMs = typeof p.reactionBestMs === 'number' && p.reactionBestMs > 0 ? p.reactionBestMs : null;
      let value = serverMs;
      if (p.isMe && RT.localBestMs !== null) {
        value = serverMs !== null ? Math.min(serverMs, RT.localBestMs) : RT.localBestMs;
      }
      return { id: p.id, nickname: p.nickname, isMe: Boolean(p.isMe), value };
    });
    renderBestRecordLeaderboard({
      listEl: $('rt-leaderboard-list'),
      topPillEl: $('rt-top-record-pill'),
      entries,
      lowerIsBetter: true,
      formatValue: formatReactionMs,
      emptyAllText: '아직 반응속도 기록이 없습니다. 첫 테스트를 시작해 보세요!',
      emptyOtherText: '아직 다른 플레이어의 반응속도 기록이 없습니다.',
    });
  }

  function renderReactionHud() {
    const bestEl = $('rt-my-best');
    const avgEl = $('rt-avg-ms');
    const chipsEl = $('rt-history-chips');

    if (bestEl) {
      bestEl.textContent = RT.localBestMs !== null ? formatReactionMs(RT.localBestMs) : '-';
    }
    if (avgEl) {
      if (RT.attempts.length > 0) {
        const sum = RT.attempts.reduce((a, b) => a + b, 0);
        avgEl.textContent = formatReactionMs(sum / RT.attempts.length);
      } else {
        avgEl.textContent = '-';
      }
    }
    if (chipsEl) {
      chipsEl.innerHTML = '';
      if (RT.attempts.length > 0) {
        const label = document.createElement('span');
        label.className = 'muted small-text';
        label.textContent = '최근 기록:';
        chipsEl.appendChild(label);
        const minAttempt = Math.min(...RT.attempts);
        RT.attempts.forEach((ms) => {
          const chip = document.createElement('span');
          chip.className = `rt-history-chip ${ms === minAttempt ? 'best' : ''}`;
          chip.textContent = formatReactionMs(ms);
          chipsEl.appendChild(chip);
        });
      }
    }
  }

  function renderReactionStage() {
    const stage = $('rt-stage');
    const kicker = $('rt-kicker');
    const headline = $('rt-headline');
    const subtext = $('rt-subtext');
    if (!stage || !kicker || !headline || !subtext) return;

    stage.className = 'rt-stage';
    switch (RT.state) {
      case 'WAITING':
        stage.classList.add('rt-waiting');
        kicker.textContent = 'WAIT FOR GREEN';
        headline.textContent = '초록색이 될 때까지 기다리세요...';
        subtext.textContent = '초록색으로 바뀌기 전에 누르면 실패 처리됩니다.';
        break;
      case 'GO':
        stage.classList.add('rt-go');
        kicker.textContent = 'CLICK NOW!';
        headline.textContent = '지금 클릭! (Space)';
        subtext.textContent = '최대한 빠르게 화면을 클릭하거나 Space를 누르세요!';
        break;
      case 'TOO_SOON':
        stage.classList.add('rt-too-soon');
        kicker.textContent = 'TOO SOON';
        headline.textContent = '너무 빨랐습니다!';
        subtext.textContent = '클릭하거나 Space를 눌러 다시 도전하세요.';
        break;
      case 'RESULT':
        stage.classList.add('rt-result');
        kicker.textContent =
          RT.lastMs !== null && RT.lastMs === RT.localBestMs ? 'NEW PERSONAL BEST!' : 'REACTION TIME';
        headline.textContent = RT.lastMs !== null ? formatReactionMs(RT.lastMs) : '-';
        subtext.textContent = '클릭하거나 Space를 눌러 한 번 더 측정하세요.';
        break;
      default:
        stage.classList.add('rt-idle');
        kicker.textContent = 'READY';
        headline.textContent = '클릭 또는 Space로 시작';
        subtext.textContent = '화면이 초록색으로 변하면 즉시 클릭하거나 Space를 누르세요.';
        break;
    }
    renderReactionHud();
  }

  function clearReactionTimer() {
    if (RT.timerId !== null) {
      clearTimeout(RT.timerId);
      RT.timerId = null;
    }
  }

  function startReactionRound() {
    clearReactionTimer();
    RT.state = 'WAITING';
    renderReactionStage();
    const delayMs = 1500 + Math.floor(Math.random() * 2800);
    RT.timerId = setTimeout(() => {
      RT.timerId = null;
      if (!isMinigameAvailable() || !isReactionModalOpen() || RT.state !== 'WAITING') return;
      RT.startTs = performance.now();
      RT.state = 'GO';
      renderReactionStage();
    }, delayMs);
  }

  function handleReactionStageTrigger() {
    if (!isMinigameAvailable() || !isReactionModalOpen()) return;
    if (RT.state === 'IDLE' || RT.state === 'TOO_SOON' || RT.state === 'RESULT') {
      startReactionRound();
      return;
    }
    if (RT.state === 'WAITING') {
      clearReactionTimer();
      RT.state = 'TOO_SOON';
      playMinigameBeep(190, 0.14, 'sawtooth', 0.05, 110);
      renderReactionStage();
      return;
    }
    if (RT.state === 'GO') {
      const elapsed = Math.max(1, Math.round(performance.now() - RT.startTs));
      RT.lastMs = elapsed;
      RT.attempts.unshift(elapsed);
      if (RT.attempts.length > 5) RT.attempts.length = 5;
      if (RT.localBestMs === null || elapsed < RT.localBestMs) {
        RT.localBestMs = elapsed;
      }
      RT.state = 'RESULT';
      playMinigameBeep(660, 0.07, 'square', 0.045, 920);
      submitReactionScore(elapsed);
      renderReactionStage();
      renderReactionLeaderboard();
    }
  }

  function resizeMinigameCanvas() {
    const canvas = $('mg-canvas');
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(320, Math.round(rect.width * dpr));
    canvas.height = Math.max(160, Math.round(rect.height * dpr));
  }

  function resetMinigame(startImmediately = false) {
    if (Math.floor(MG.score) > MG.lastSubmittedBest) {
      submitMinigameScore(Math.floor(MG.score));
    }
    MG.score = 0;
    MG.lastMilestone = 0;
    MG.speed = MG.BASE_SPEED;
    MG.spawnTimer = 0.65;
    MG.obstacles = [];
    MG.dino.y = MG.GROUND_Y;
    MG.dino.vy = 0;
    MG.dino.onGround = true;
    MG.dino.ducking = false;
    MG.status = startImmediately ? 'PLAYING' : 'IDLE';
    updateMinigameHud();
    drawMinigame();
  }

  function triggerMinigameJump() {
    if (!isMinigameAvailable() || !isJumpModalOpen()) return;
    if (MG.status === 'IDLE' || MG.status === 'GAMEOVER') {
      resetMinigame(true);
      MG.dino.vy = MG.JUMP_VEL;
      MG.dino.onGround = false;
      playMinigameBeep(520, 0.09, 'square', 0.055, 760);
      return;
    }
    if (MG.status === 'PLAYING' && MG.dino.onGround) {
      MG.dino.vy = MG.JUMP_VEL;
      MG.dino.onGround = false;
      MG.dino.ducking = false;
      playMinigameBeep(520, 0.09, 'square', 0.055, 760);
    }
  }

  function setMinigameDuck(active) {
    if (!isMinigameAvailable() || !isJumpModalOpen() || MG.status !== 'PLAYING') {
      MG.dino.ducking = false;
      return;
    }
    MG.dino.ducking = active;
    if (active && !MG.dino.onGround && MG.dino.vy < 520) {
      MG.dino.vy = 520;
    }
  }

  function spawnMinigameObstacle() {
    const allowBird = MG.score >= 140 && Math.random() < 0.28;
    if (allowBird) {
      const heights = [MG.GROUND_Y - 30, MG.GROUND_Y - 52, MG.GROUND_Y - 82];
      const bottomY = heights[Math.floor(Math.random() * heights.length)];
      MG.obstacles.push({
        kind: 'bird',
        x: MG.W + 30,
        y: bottomY,
        w: 38,
        h: 24,
        wingPhase: 0,
      });
    } else {
      const variants = [
        { w: 20, h: 36, count: 1 },
        { w: 24, h: 48, count: 1 },
        { w: 38, h: 38, count: 2 },
        { w: 50, h: 44, count: 3 },
      ];
      const pick = variants[Math.floor(Math.random() * variants.length)];
      MG.obstacles.push({
        kind: 'cactus',
        x: MG.W + 30,
        y: MG.GROUND_Y,
        w: pick.w,
        h: pick.h,
        count: pick.count,
      });
    }
  }

  function updateMinigame(dt) {
    const speedFactor = MG.status === 'PLAYING' ? 0.85 + MG.speed / 520 : 1;
    MG.animClock += dt * speedFactor;

    MG.clouds.forEach((c) => {
      c.x -= c.speed * dt * (MG.status === 'PLAYING' ? (MG.speed / MG.BASE_SPEED) * 1.15 : 0.5);
      if (c.x + c.w < -20) c.x = MG.W + 20;
    });

    if (MG.status !== 'PLAYING') return;

    MG.speed = Math.min(MG.MAX_SPEED, MG.speed + dt * MG.SPEED_ACCEL);
    MG.score += dt * 22 * (MG.speed / MG.BASE_SPEED);

    const milestone = Math.floor(MG.score / 100);
    if (milestone > MG.lastMilestone && milestone > 0) {
      MG.lastMilestone = milestone;
      playMinigameBeep(880, 0.08, 'square', 0.05);
      setTimeout(() => playMinigameBeep(1174, 0.12, 'square', 0.05), 85);
    }

    const intScore = Math.floor(MG.score);
    if (intScore > MG.localBest) {
      MG.localBest = intScore;
      if (intScore >= MG.lastSubmittedBest + 35 && Date.now() - MG.lastLiveSyncAt >= 1500) {
        submitMinigameScore(intScore);
        renderMinigameLeaderboard();
      }
    }
    updateMinigameHud();

    if (!MG.dino.onGround) {
      const g = MG.dino.ducking ? MG.GRAVITY * 1.9 : MG.GRAVITY;
      MG.dino.vy += g * dt;
      MG.dino.y += MG.dino.vy * dt;
      if (MG.dino.y >= MG.GROUND_Y) {
        MG.dino.y = MG.GROUND_Y;
        MG.dino.vy = 0;
        MG.dino.onGround = true;
      }
    }

    MG.bumps.forEach((b) => {
      b.x -= MG.speed * dt;
      if (b.x + b.w < 0) b.x = MG.W + Math.random() * 40;
    });

    MG.spawnTimer -= dt;
    if (MG.spawnTimer <= 0) {
      spawnMinigameObstacle();
      const minGap = Math.max(0.5, 1.04 - (MG.speed - MG.BASE_SPEED) / 1100);
      const jitter = Math.max(0.36, 0.64 - (MG.speed - MG.BASE_SPEED) / 2000);
      MG.spawnTimer = minGap + Math.random() * jitter;
    }

    for (let i = MG.obstacles.length - 1; i >= 0; i--) {
      const ob = MG.obstacles[i];
      ob.x -= MG.speed * dt * (ob.kind === 'bird' ? 1.08 : 1);
      if (ob.kind === 'bird') ob.wingPhase += dt * 7;
      if (ob.x + ob.w < -40) MG.obstacles.splice(i, 1);
    }

    const ducking = MG.dino.ducking && MG.dino.onGround;
    const dBox = {
      x: MG.dino.x + 6,
      y: (ducking ? MG.dino.y - MG.dino.duckH : MG.dino.y - MG.dino.h) + 5,
      w: (ducking ? MG.dino.duckW : MG.dino.w) - 12,
      h: (ducking ? MG.dino.duckH : MG.dino.h) - 9,
    };

    for (const ob of MG.obstacles) {
      const oBox = {
        x: ob.x + 4,
        y: ob.y - ob.h + 4,
        w: ob.w - 8,
        h: ob.h - 6,
      };
      const hit =
        dBox.x < oBox.x + oBox.w &&
        dBox.x + dBox.w > oBox.x &&
        dBox.y < oBox.y + oBox.h &&
        dBox.y + dBox.h > oBox.y;
      if (hit) {
        MG.status = 'GAMEOVER';
        MG.dino.ducking = false;
        playMinigameBeep(210, 0.18, 'sawtooth', 0.06, 95);
        submitMinigameScore(Math.floor(MG.score));
        updateMinigameHud();
        renderMinigameLeaderboard();
        break;
      }
    }
  }

  function getMinigameColors() {
    const isDay = document.body.classList.contains('theme-day');
    const cs = getComputedStyle(document.body);
    return {
      bg: isDay ? '#ffffff' : cs.getPropertyValue('--bg-main').trim() || '#080a10',
      fg: cs.getPropertyValue('--text-main').trim() || (isDay ? '#0f172a' : '#f3f5fa'),
      muted: cs.getPropertyValue('--text-muted').trim() || (isDay ? '#475569' : '#9aa5be'),
      border: cs.getPropertyValue('--border-strong').trim() || (isDay ? 'rgba(15,23,42,0.22)' : 'rgba(255,255,255,0.2)'),
      accent: cs.getPropertyValue('--accent').trim() || '#e05a47',
      mafiaRed: '#ef4444',
    };
  }

  function drawMinigameRunner(ctx, colors) {
    const d = MG.dino;
    const ducking = d.ducking && d.onGround;
    const step = Math.floor(MG.animClock * 12) % 2;
    const crashed = MG.status === 'GAMEOVER';

    if (ducking) {
      const topY = d.y - d.duckH;
      ctx.fillStyle = colors.fg;
      ctx.fillRect(d.x + 25, topY, 14, 5);
      ctx.fillStyle = colors.mafiaRed;
      ctx.fillRect(d.x + 25, topY + 3, 14, 2);
      ctx.fillStyle = colors.fg;
      ctx.fillRect(d.x + 22, topY + 5, 21, 3);

      ctx.fillRect(d.x + 26, topY + 8, 13, 9);
      ctx.fillRect(d.x + 2, topY + 8, 26, 10);
      ctx.fillStyle = crashed ? colors.mafiaRed : colors.bg;
      ctx.fillRect(d.x + 33, topY + 10, crashed ? 4 : 6, crashed ? 4 : 3);

      ctx.fillStyle = colors.fg;
      if (step === 0) {
        ctx.fillRect(d.x + 8, d.y - 6, 4, 6);
        ctx.fillRect(d.x + 19, d.y - 4, 4, 4);
      } else {
        ctx.fillRect(d.x + 8, d.y - 4, 4, 4);
        ctx.fillRect(d.x + 19, d.y - 6, 4, 6);
      }
      return;
    }

    const topY = d.y - d.h;
    ctx.fillStyle = colors.fg;
    ctx.fillRect(d.x + 8, topY, 16, 6);
    ctx.fillStyle = colors.mafiaRed;
    ctx.fillRect(d.x + 8, topY + 4, 16, 2);
    ctx.fillStyle = colors.fg;
    ctx.fillRect(d.x + 4, topY + 6, 24, 3);

    ctx.fillRect(d.x + 9, topY + 9, 14, 9);
    ctx.fillStyle = crashed ? colors.mafiaRed : colors.bg;
    ctx.fillRect(d.x + 16, topY + 11, crashed ? 4 : 7, crashed ? 4 : 3);

    ctx.fillStyle = colors.fg;
    ctx.fillRect(d.x + 6, topY + 18, 20, 15);
    ctx.fillStyle = colors.mafiaRed;
    ctx.fillRect(d.x + 18, topY + 18, 3, 9);

    ctx.fillStyle = colors.fg;
    if (!d.onGround || MG.status !== 'PLAYING') {
      ctx.fillRect(d.x + 9, d.y - 9, 4, 9);
      ctx.fillRect(d.x + 19, d.y - 9, 4, 9);
    } else if (step === 0) {
      ctx.fillRect(d.x + 9, d.y - 9, 4, 9);
      ctx.fillRect(d.x + 19, d.y - 5, 4, 5);
    } else {
      ctx.fillRect(d.x + 9, d.y - 5, 4, 5);
      ctx.fillRect(d.x + 19, d.y - 9, 4, 9);
    }
  }

  function drawMinigameObstacle(ctx, ob, colors) {
    if (ob.kind === 'bird') {
      const topY = ob.y - ob.h;
      const flapUp = Math.floor(ob.wingPhase) % 2 === 0;
      ctx.fillStyle = colors.accent;
      ctx.fillRect(ob.x + 8, topY + 9, 22, 9);
      ctx.fillRect(ob.x, topY + 7, 10, 7);
      if (flapUp) {
        ctx.fillRect(ob.x + 14, topY, 10, 10);
      } else {
        ctx.fillRect(ob.x + 14, topY + 15, 10, 9);
      }
      ctx.fillStyle = colors.bg;
      ctx.fillRect(ob.x + 3, topY + 9, 2, 2);
      return;
    }

    ctx.fillStyle = colors.fg;
    const unitW = Math.floor(ob.w / ob.count);
    for (let i = 0; i < ob.count; i++) {
      const cx = ob.x + i * unitW + 2;
      const ch = i === 1 && ob.count === 3 ? ob.h - 8 : ob.h;
      const topY = ob.y - ch;
      const stemW = Math.max(6, unitW - 10);
      const stemX = cx + Math.floor((unitW - 4 - stemW) / 2);
      ctx.fillRect(stemX, topY, stemW, ch);
      ctx.fillRect(stemX - 4, topY + 8, 4, Math.max(8, Math.floor(ch * 0.35)));
      ctx.fillRect(stemX + stemW, topY + 12, 4, Math.max(8, Math.floor(ch * 0.32)));
    }
  }

  function drawMinigame() {
    const canvas = $('mg-canvas');
    if (!canvas || !canvas.width || !canvas.height) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const colors = getMinigameColors();
    const scaleX = canvas.width / MG.W;
    const scaleY = canvas.height / MG.H;

    ctx.save();
    ctx.scale(scaleX, scaleY);

    ctx.fillStyle = colors.bg;
    ctx.fillRect(0, 0, MG.W, MG.H);

    ctx.fillStyle = colors.border;
    MG.clouds.forEach((c) => {
      ctx.fillRect(c.x, c.y, c.w, 7);
      ctx.fillRect(c.x + 8, c.y - 5, c.w - 16, 5);
    });

    ctx.fillStyle = colors.muted;
    ctx.fillRect(0, MG.GROUND_Y, MG.W, 2);
    MG.bumps.forEach((b) => {
      ctx.fillRect(b.x, MG.GROUND_Y + b.yOff, b.w, 2);
    });

    MG.obstacles.forEach((ob) => drawMinigameObstacle(ctx, ob, colors));
    drawMinigameRunner(ctx, colors);

    if (MG.status === 'IDLE') {
      ctx.fillStyle = colors.muted;
      ctx.font = '600 15px "Noto Sans KR", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Space · ↑ · 화면 클릭으로 점프 시작! (↓ 숙이기)', MG.W / 2, 84);
    } else if (MG.status === 'GAMEOVER') {
      ctx.fillStyle = colors.fg;
      ctx.font = '800 21px "Noto Sans KR", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('GAME OVER', MG.W / 2, 78);
      ctx.fillStyle = colors.muted;
      ctx.font = '600 13.5px "Noto Sans KR", sans-serif';
      ctx.fillText('Space 또는 화면을 눌러 다시 도전하세요', MG.W / 2, 104);
    }

    ctx.restore();
  }

  function startMinigameLoop() {
    if (MG.rafId !== null) return;
    MG.prevTs = performance.now();
    const tick = (ts) => {
      if (!isMinigameAvailable() || !isJumpModalOpen()) {
        MG.rafId = null;
        return;
      }
      const dt = Math.min(0.05, Math.max(0, (ts - MG.prevTs) / 1000));
      MG.prevTs = ts;
      updateMinigame(dt);
      drawMinigame();
      MG.rafId = requestAnimationFrame(tick);
    };
    MG.rafId = requestAnimationFrame(tick);
  }

  function stopMinigameLoop() {
    if (MG.rafId !== null) {
      cancelAnimationFrame(MG.rafId);
      MG.rafId = null;
    }
  }

  function openJumpMinigameModal() {
    if (!isMinigameAvailable()) return;
    closeReactionMinigameModal();
    const modal = $('jump-minigame-modal');
    if (!modal) return;
    modal.classList.remove('hidden');
    resetMinigame(false);
    resizeMinigameCanvas();
    updateMinigameHud();
    renderMinigameLeaderboard();
    drawMinigame();
    startMinigameLoop();
    const canvas = $('mg-canvas');
    if (canvas) canvas.focus({ preventScroll: true });
  }

  function closeJumpMinigameModal() {
    const modal = $('jump-minigame-modal');
    if (!modal || modal.classList.contains('hidden')) return;
    if (Math.floor(MG.score) > MG.lastSubmittedBest) {
      submitMinigameScore(Math.floor(MG.score));
    }
    stopMinigameLoop();
    MG.dino.ducking = false;
    MG.status = 'IDLE';
    MG.obstacles = [];
    MG.score = 0;
    MG.speed = MG.BASE_SPEED;
    modal.classList.add('hidden');
    updateMinigameLauncherPills();
  }

  function openReactionMinigameModal() {
    if (!isMinigameAvailable()) return;
    closeJumpMinigameModal();
    const modal = $('reaction-minigame-modal');
    if (!modal) return;
    clearReactionTimer();
    RT.state = 'IDLE';
    modal.classList.remove('hidden');
    renderReactionStage();
    renderReactionLeaderboard();
    const stage = $('rt-stage');
    if (stage) stage.focus({ preventScroll: true });
  }

  function closeReactionMinigameModal() {
    clearReactionTimer();
    RT.state = 'IDLE';
    const modal = $('reaction-minigame-modal');
    if (modal) modal.classList.add('hidden');
    updateMinigameLauncherPills();
  }

  function closeAllMinigameModals() {
    closeJumpMinigameModal();
    closeReactionMinigameModal();
  }

  function getMinigameChampions() {
    if (!state || !Array.isArray(state.players)) {
      return { topJump: null, topRt: null };
    }
    let topJump = null;
    let topRt = null;

    state.players.forEach((p) => {
      const jumpVal = p.isMe
        ? Math.max(Number(p.minigameBestScore) || 0, MG.localBest)
        : (Number(p.minigameBestScore) || 0);
      if (jumpVal > 0 && (!topJump || jumpVal > topJump.val)) {
        topJump = { id: p.id, nickname: p.nickname, isMe: Boolean(p.isMe), val: jumpVal };
      }

      const serverMs = typeof p.reactionBestMs === 'number' && p.reactionBestMs > 0 ? p.reactionBestMs : null;
      let rtVal = serverMs;
      if (p.isMe && RT.localBestMs !== null) {
        rtVal = serverMs !== null ? Math.min(serverMs, RT.localBestMs) : RT.localBestMs;
      }
      if (rtVal !== null && rtVal > 0 && (!topRt || rtVal < topRt.val)) {
        topRt = { id: p.id, nickname: p.nickname, isMe: Boolean(p.isMe), val: rtVal };
      }
    });

    return { topJump, topRt };
  }

  function renderMinigameChampionsCard(containerEl, headingText) {
    if (!containerEl) return;
    const { topJump, topRt } = getMinigameChampions();
    if (!topJump && !topRt) {
      containerEl.classList.add('hidden');
      containerEl.innerHTML = '';
      return;
    }

    containerEl.classList.remove('hidden');
    containerEl.innerHTML = '';

    const head = document.createElement('div');
    head.className = 'champions-head';
    const title = document.createElement('h4');
    title.textContent = headingText;
    const pill = document.createElement('span');
    pill.className = 'mini-badge champion-badge';
    pill.textContent = '1위 기록';
    head.append(title, pill);

    const grid = document.createElement('div');
    grid.className = 'champions-grid';

    const buildCard = (label, champion, formattedScore) => {
      const item = document.createElement('div');
      item.className = 'champion-item';
      const meta = document.createElement('div');
      meta.className = 'champion-game-meta';
      const gameLbl = document.createElement('span');
      gameLbl.className = 'champion-game-label';
      gameLbl.textContent = label;
      const winnerName = document.createElement('span');
      winnerName.className = 'champion-winner-name';
      winnerName.textContent = champion
        ? (champion.isMe ? `${champion.nickname} (나)` : champion.nickname)
        : '기록 없음';
      meta.append(gameLbl, winnerName);

      const scorePill = document.createElement('span');
      scorePill.className = 'champion-score-pill';
      scorePill.textContent = champion ? formattedScore : '-';

      item.append(meta, scorePill);
      return item;
    };

    grid.append(
      buildCard('마피아 점프 1위', topJump, topJump ? `${formatMinigameScore(topJump.val)}점` : '-'),
      buildCard('반응속도 테스트 1위', topRt, topRt ? formatReactionMs(topRt.val) : '-')
    );

    containerEl.append(head, grid);
  }

  function updateMinigameLauncherPills() {
    const jumpPill = $('mg-launcher-jump-top');
    const rtPill = $('mg-launcher-rt-top');
    const { topJump, topRt } = getMinigameChampions();

    if (jumpPill) {
      jumpPill.textContent = topJump
        ? `1위 ${topJump.nickname}${topJump.isMe ? '(나)' : ''} ${formatMinigameScore(topJump.val)}점`
        : '기록 도전';
    }

    if (rtPill) {
      rtPill.textContent = topRt
        ? `1위 ${topRt.nickname}${topRt.isMe ? '(나)' : ''} ${formatReactionMs(topRt.val)}`
        : '기록 도전';
    }
  }

  function renderSpectatorMinigame() {
    const bar = $('spectator-minigame-bar');

    if (!session || !state || state.code !== MG.syncedRoomCode) {
      MG.syncedRoomCode = state ? state.code : null;
      MG.localBest = state && state.me ? (Number(state.me.minigameBestScore) || 0) : 0;
      MG.lastSubmittedBest = MG.localBest;
      MG.score = 0;
      MG.speed = MG.BASE_SPEED;
      MG.status = 'IDLE';
      MG.obstacles = [];

      clearReactionTimer();
      RT.state = 'IDLE';
      RT.lastMs = null;
      RT.attempts = [];
      RT.localBestMs = state && state.me && typeof state.me.reactionBestMs === 'number'
        ? state.me.reactionBestMs
        : null;
      RT.lastSubmittedBestMs = RT.localBestMs;
    } else if (state.me) {
      const serverBest = Number(state.me.minigameBestScore) || 0;
      if (serverBest > MG.localBest) MG.localBest = serverBest;
      if (serverBest > MG.lastSubmittedBest) MG.lastSubmittedBest = serverBest;

      const serverReaction = typeof state.me.reactionBestMs === 'number' && state.me.reactionBestMs > 0
        ? state.me.reactionBestMs
        : null;
      if (serverReaction !== null && (RT.localBestMs === null || serverReaction < RT.localBestMs)) {
        RT.localBestMs = serverReaction;
      }
      if (serverReaction !== null && (RT.lastSubmittedBestMs === null || serverReaction < RT.lastSubmittedBestMs)) {
        RT.lastSubmittedBestMs = serverReaction;
      }
    }

    if (!isMinigameAvailable()) {
      if (bar) bar.classList.add('hidden');
      closeAllMinigameModals();
      return;
    }

    if (bar) bar.classList.remove('hidden');
    updateMinigameLauncherPills();
    if (isJumpModalOpen()) {
      resizeMinigameCanvas();
      updateMinigameHud();
      renderMinigameLeaderboard();
      drawMinigame();
      startMinigameLoop();
    }
    if (isReactionModalOpen()) {
      renderReactionHud();
      renderReactionLeaderboard();
    }
  }

  function bindMinigameEvents() {
    const openJumpBtn = $('open-jump-minigame-btn');
    const closeJumpBtn = $('close-jump-minigame-btn');
    const jumpModal = $('jump-minigame-modal');
    const openReactionBtn = $('open-reaction-minigame-btn');
    const closeReactionBtn = $('close-reaction-minigame-btn');
    const reactionModal = $('reaction-minigame-modal');

    const canvas = $('mg-canvas');
    const jumpBtn = $('mg-jump-btn');
    const duckBtn = $('mg-duck-btn');
    const restartBtn = $('mg-restart-btn');
    const rtStage = $('rt-stage');
    const rtResetBtn = $('rt-reset-btn');

    if (openJumpBtn) openJumpBtn.onclick = openJumpMinigameModal;
    if (closeJumpBtn) closeJumpBtn.onclick = closeJumpMinigameModal;
    if (jumpModal) {
      jumpModal.onclick = (e) => {
        if (e.target === jumpModal) closeJumpMinigameModal();
      };
    }

    if (openReactionBtn) openReactionBtn.onclick = openReactionMinigameModal;
    if (closeReactionBtn) closeReactionBtn.onclick = closeReactionMinigameModal;
    if (reactionModal) {
      reactionModal.onclick = (e) => {
        if (e.target === reactionModal) closeReactionMinigameModal();
      };
    }

    window.addEventListener('resize', () => {
      if (isMinigameAvailable() && isJumpModalOpen()) {
        resizeMinigameCanvas();
        drawMinigame();
      }
    });

    const isEditableFocused = (target) => {
      const el = document.activeElement || target;
      if (!el) return false;
      if (el.isContentEditable) return true;
      return ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName);
    };

    window.addEventListener('keydown', (e) => {
      if (!isMinigameAvailable() || isEditableFocused(e.target)) return;

      if (isJumpModalOpen()) {
        if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
          e.preventDefault();
          triggerMinigameJump();
        } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
          e.preventDefault();
          setMinigameDuck(true);
        }
        return;
      }

      if (isReactionModalOpen() && e.code === 'Space') {
        e.preventDefault();
        handleReactionStageTrigger();
      }
    });

    window.addEventListener('keyup', (e) => {
      if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        setMinigameDuck(false);
      }
    });

    if (canvas) {
      canvas.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        canvas.focus({ preventScroll: true });
        triggerMinigameJump();
      });
    }

    if (jumpBtn) {
      jumpBtn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        triggerMinigameJump();
      });
    }

    if (duckBtn) {
      duckBtn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        setMinigameDuck(true);
      });
      const releaseDuck = () => setMinigameDuck(false);
      duckBtn.addEventListener('pointerup', releaseDuck);
      duckBtn.addEventListener('pointerleave', releaseDuck);
      duckBtn.addEventListener('pointercancel', releaseDuck);
    }

    if (restartBtn) {
      restartBtn.addEventListener('click', () => {
        resetMinigame(true);
        if (canvas) canvas.focus({ preventScroll: true });
      });
    }

    if (rtStage) {
      rtStage.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        RT.suppressClick = true;
        setTimeout(() => {
          RT.suppressClick = false;
        }, 450);
        rtStage.focus({ preventScroll: true });
        handleReactionStageTrigger();
      });
      rtStage.addEventListener('click', () => {
        if (RT.suppressClick) {
          RT.suppressClick = false;
          return;
        }
        handleReactionStageTrigger();
      });
    }

    if (rtResetBtn) {
      rtResetBtn.addEventListener('click', () => {
        clearReactionTimer();
        RT.state = 'IDLE';
        RT.lastMs = null;
        RT.attempts = [];
        renderReactionStage();
        if (rtStage) rtStage.focus({ preventScroll: true });
      });
    }
  }

  // =========================================================================
  // WebRTC Voice Chat + Server-Authorized Phase Routing + Per-Peer Volume
  // =========================================================================
  const VOICE = {
    micWanted: false,
    localStream: null,
    localTrack: null,
    peers: new Map(),
    peerVolumes: {},
    peerMuted: {},
    monitorTimer: null,
  };

  function getPeerVolume(peerId) {
    const v = VOICE.peerVolumes[peerId];
    return typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(100, v)) : 100;
  }

  function isPeerMuted(peerId) {
    return Boolean(VOICE.peerMuted[peerId]);
  }

  function sendVoiceSignal(targetId, signal) {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    try {
      ws.send(JSON.stringify({ action: 'voice_signal', targetId, signal }));
    } catch {
      // Ignore transient socket error
    }
  }

  function updateVoiceControlsUI() {
    const micBtn = $('toggle-mic-btn');
    const pill = $('voice-status-pill');
    const canSpeak = Boolean(state && state.voice && state.voice.canSpeak);
    const statusText = (state && state.voice && state.voice.statusText) || '전체 음성 대화';

    if (micBtn) {
      micBtn.classList.remove('is-on', 'is-auto-muted');
      if (!VOICE.micWanted) {
        micBtn.textContent = '마이크 OFF';
      } else if (!canSpeak) {
        micBtn.textContent = '자동 음소거';
        micBtn.classList.add('is-auto-muted');
      } else {
        micBtn.textContent = '마이크 ON';
        micBtn.classList.add('is-on');
      }
    }

    if (pill) {
      pill.textContent = statusText;
      pill.classList.toggle('is-muted', Boolean(state && state.voice && !state.voice.canSpeak));
    }
  }

  function applyPeerAudioOutput(peerId) {
    const peer = VOICE.peers.get(peerId);
    if (!peer || !peer.audioEl) return;
    const audibleIds = (state && state.voice && state.voice.audibleFromIds) || [];
    const canHear = audibleIds.includes(peerId);
    const vol = getPeerVolume(peerId) / 100;
    const muted = isPeerMuted(peerId);
    peer.audioEl.volume = Math.max(0, Math.min(1, vol));
    peer.audioEl.muted = !canHear || muted || vol <= 0;
    if (!canHear) {
      peer.remoteSpeaking = false;
    }
  }

  function attachPeerStreamAnalyser(peer, stream) {
    try {
      const ctx = ensureAudioContext();
      if (!ctx) return;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      peer.analyser = analyser;
      peer.analyserBuf = new Uint8Array(analyser.fftSize);
    } catch {
      // Ignore analyser setup failures
    }
  }

  function ensureVoicePeer(peerId) {
    if (VOICE.peers.has(peerId)) return VOICE.peers.get(peerId);
    if (typeof RTCPeerConnection !== 'function' || !state || !state.me) return null;

    const pc = new RTCPeerConnection({
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
      ],
    });

    const audioEl = document.createElement('audio');
    audioEl.autoplay = true;
    audioEl.playsInline = true;
    audioEl.style.display = 'none';
    document.body.appendChild(audioEl);

    const peer = {
      id: peerId,
      pc,
      audioEl,
      audioSender: null,
      lastSentTrack: undefined,
      makingOffer: false,
      ignoreOffer: false,
      remoteSpeaking: false,
      analyser: null,
      analyserBuf: null,
      pendingIce: [],
    };
    VOICE.peers.set(peerId, peer);

    const isOfferer = state.me.id < peerId;
    if (isOfferer) {
      const transceiver = pc.addTransceiver('audio', { direction: 'sendrecv' });
      peer.audioSender = transceiver.sender;
    }

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        sendVoiceSignal(peerId, { candidate: event.candidate });
      }
    };

    pc.ontrack = (event) => {
      const stream = event.streams && event.streams[0]
        ? event.streams[0]
        : new MediaStream([event.track]);
      if (peer.audioEl.srcObject !== stream) {
        peer.audioEl.srcObject = stream;
        peer.audioEl.play().catch(() => {});
        attachPeerStreamAnalyser(peer, stream);
      }
      applyPeerAudioOutput(peerId);
    };

    pc.onnegotiationneeded = async () => {
      if (!isOfferer) return;
      try {
        peer.makingOffer = true;
        await pc.setLocalDescription();
        if (pc.localDescription) {
          sendVoiceSignal(peerId, { description: pc.localDescription });
        }
      } catch {
        // Ignore transient negotiation errors
      } finally {
        peer.makingOffer = false;
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' && typeof pc.restartIce === 'function') {
        try {
          pc.restartIce();
        } catch {
          // Ignore
        }
      }
    };

    return peer;
  }

  async function handleVoiceSignal(fromId, signal) {
    if (!session || !state || !state.me || fromId === state.me.id) return;
    const peer = ensureVoicePeer(fromId);
    if (!peer) return;
    const pc = peer.pc;
    const polite = state.me.id >= fromId;

    try {
      if (signal.description) {
        const desc = signal.description;
        const offerCollision =
          desc.type === 'offer' && (peer.makingOffer || pc.signalingState !== 'stable');
        peer.ignoreOffer = !polite && offerCollision;
        if (peer.ignoreOffer) return;

        await pc.setRemoteDescription(desc);
        for (const t of pc.getTransceivers()) {
          if (t.receiver && t.receiver.track && t.receiver.track.kind === 'audio') {
            try {
              t.direction = 'sendrecv';
            } catch {
              // Ignore
            }
            peer.audioSender = t.sender;
          }
        }
        if (desc.type === 'offer') {
          await pc.setLocalDescription();
          if (pc.localDescription) {
            sendVoiceSignal(fromId, { description: pc.localDescription });
          }
        }
        while (peer.pendingIce.length > 0) {
          const cand = peer.pendingIce.shift();
          await pc.addIceCandidate(cand).catch(() => {});
        }
        syncPeerSenderTrack(peer);
      } else if (signal.candidate) {
        if (!pc.remoteDescription) {
          peer.pendingIce.push(signal.candidate);
          return;
        }
        try {
          await pc.addIceCandidate(signal.candidate);
        } catch {
          if (!peer.ignoreOffer) {
            // Ignore stale candidate error
          }
        }
      }
    } catch {
      // Ignore signaling race errors cleanly
    }
  }

  function closeVoicePeer(peerId) {
    const peer = VOICE.peers.get(peerId);
    if (!peer) return;
    VOICE.peers.delete(peerId);
    try {
      peer.pc.onicecandidate = null;
      peer.pc.ontrack = null;
      peer.pc.onnegotiationneeded = null;
      peer.pc.close();
    } catch {
      // Ignore
    }
    if (peer.audioEl) {
      try {
        peer.audioEl.srcObject = null;
        peer.audioEl.remove();
      } catch {
        // Ignore
      }
    }
  }

  function cleanupAllVoice(stopMic = false) {
    for (const peerId of Array.from(VOICE.peers.keys())) {
      closeVoicePeer(peerId);
    }
    if (VOICE.monitorTimer) {
      clearInterval(VOICE.monitorTimer);
      VOICE.monitorTimer = null;
    }
    if (stopMic) {
      VOICE.micWanted = false;
      if (VOICE.localStream) {
        VOICE.localStream.getTracks().forEach((t) => {
          try {
            t.stop();
          } catch {
            // Ignore
          }
        });
      }
      VOICE.localStream = null;
      VOICE.localTrack = null;
      VOICE.peerVolumes = {};
      VOICE.peerMuted = {};
      updateVoiceControlsUI();
    }
  }

  function syncPeerSenderTrack(peer) {
    if (!peer || !peer.audioSender) return;
    const canSpeak = Boolean(VOICE.micWanted && state && state.voice && state.voice.canSpeak);
    const deliverIds = (state && state.voice && state.voice.deliverToIds) || [];
    const shouldDeliver = canSpeak && Boolean(VOICE.localTrack) && deliverIds.includes(peer.id);
    const desiredTrack = shouldDeliver ? VOICE.localTrack : null;
    if (peer.lastSentTrack !== desiredTrack) {
      peer.lastSentTrack = desiredTrack;
      peer.audioSender.replaceTrack(desiredTrack).catch(() => {});
    }
  }

  function syncAllPeerVoiceRouting() {
    const canSpeak = Boolean(VOICE.micWanted && state && state.voice && state.voice.canSpeak);
    if (VOICE.localTrack) {
      VOICE.localTrack.enabled = canSpeak;
    }
    for (const [peerId, peer] of VOICE.peers.entries()) {
      syncPeerSenderTrack(peer);
      applyPeerAudioOutput(peerId);
    }
    updateVoiceControlsUI();
  }

  function startVoiceSpeakingMonitor() {
    if (VOICE.monitorTimer) return;
    VOICE.monitorTimer = setInterval(() => {
      if (!session || !state) return;
      const audibleIds = new Set((state.voice && state.voice.audibleFromIds) || []);
      for (const [peerId, peer] of VOICE.peers.entries()) {
        const playerObj = state.players ? state.players.find((pl) => pl.id === peerId) : null;
        const canBeHeard =
          Boolean(playerObj && playerObj.connected && playerObj.micOn) &&
          audibleIds.has(peerId) &&
          !isPeerMuted(peerId) &&
          getPeerVolume(peerId) > 0;

        let speaking = false;
        if (canBeHeard && peer.analyser && peer.analyserBuf) {
          peer.analyser.getByteTimeDomainData(peer.analyserBuf);
          let sumSq = 0;
          for (let i = 0; i < peer.analyserBuf.length; i++) {
            const norm = (peer.analyserBuf[i] - 128) / 128;
            sumSq += norm * norm;
          }
          const rms = Math.sqrt(sumSq / peer.analyserBuf.length);
          speaking = rms > 0.025;
        }
        if (peer.remoteSpeaking !== speaking) {
          peer.remoteSpeaking = speaking;
          const li = document.querySelector(`.roster-item[data-player-id="${peerId}"]`);
          if (li) {
            li.classList.toggle('is-speaking', speaking);
            const sb = li.querySelector('.speaking-now');
            if (sb) sb.classList.toggle('hidden', !speaking);
          }
        }
      }
    }, 180);
  }

  function syncVoiceState() {
    if (!session || !state || !Array.isArray(state.players)) {
      cleanupAllVoice(true);
      return;
    }

    const activePeerIds = new Set(
      state.players.filter((p) => !p.isMe && p.connected).map((p) => p.id)
    );
    for (const existingId of Array.from(VOICE.peers.keys())) {
      if (!activePeerIds.has(existingId)) {
        closeVoicePeer(existingId);
      }
    }
    activePeerIds.forEach((pid) => ensureVoicePeer(pid));

    syncAllPeerVoiceRouting();
    startVoiceSpeakingMonitor();
  }

  async function toggleMicrophone() {
    if (!session || !state) return;

    if (VOICE.micWanted) {
      VOICE.micWanted = false;
      if (VOICE.localTrack) VOICE.localTrack.enabled = false;
      sendWs({ action: 'update_voice_status', micOn: false });
      syncAllPeerVoiceRouting();
      showToast('마이크를 껐습니다.', 'info');
      return;
    }

    const isSecureHost =
      window.isSecureContext || ['localhost', '127.0.0.1'].includes(window.location.hostname);
    if (!isSecureHost || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showToast('HTTPS 환경 또는 로컬 접속에서만 마이크를 켤 수 있습니다.', 'error');
      return;
    }

    if (!VOICE.localStream || !VOICE.localTrack || VOICE.localTrack.readyState === 'ended') {
      try {
        VOICE.localStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        VOICE.localTrack = VOICE.localStream.getAudioTracks()[0] || null;
        if (!VOICE.localTrack) {
          throw new Error('NO_AUDIO_TRACK');
        }
        VOICE.localTrack.onended = () => {
          VOICE.micWanted = false;
          VOICE.localTrack = null;
          if (session && ws && ws.readyState === WebSocket.OPEN) {
            sendWs({ action: 'update_voice_status', micOn: false });
          }
          syncAllPeerVoiceRouting();
        };
      } catch {
        VOICE.micWanted = false;
        showToast('마이크 권한이 거부되었거나 연결된 마이크가 없습니다.', 'error');
        updateVoiceControlsUI();
        return;
      }
    }

    VOICE.micWanted = true;
    sendWs({ action: 'update_voice_status', micOn: true });
    syncVoiceState();
    const canSpeakNow = Boolean(state.voice && state.voice.canSpeak);
    showToast(
      canSpeakNow
        ? '마이크가 켜졌습니다.'
        : '마이크가 켜졌습니다. 현재 단계에서는 규칙에 따라 자동 음소거됩니다.',
      'success'
    );
  }

  function init() {
    bindEvents();
    bindMinigameEvents();
    updateSoundButton();
    updateBgmButton();
    preloadAllSounds();
    const params = new URLSearchParams(window.location.search);
    const codeParam = params.get('code');
    if (codeParam && /^\d{4}$/.test(codeParam)) {
      $('code-input').value = codeParam;
    }

    if (session && session.code && session.token) {
      connectWebSocket();
    } else {
      render();
    }
  }

  init();
})();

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
    mafia: '/static/sounds/mafia_bgm.mp3',
    thief: '/static/sounds/thief_bgm.mp3',
    police: '/static/sounds/police_bgm.mp3',
    doctor: '/static/sounds/doctor_bgm.mp3',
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
  let localRoleRevealDeadline = 0;
  let roleRevealTimerInterval = null;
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
      } else if (
        (state.phase === 'ROLE_REVEAL' || (state.phase === 'NIGHT' && state.me.alive)) &&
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
          localDefenseDeadline = Date.now() + (state.defenseRemainingMs || 0);
        }
        if (prevPhase && prevPhase !== 'GAME_OVER' && state.phase === 'GAME_OVER') {
          const myTeam = ['mafia', 'thief'].includes(state.me.role) ? 'mafia' : 'citizen';
          if (state.winner === myTeam) {
            playSound('victory');
          } else if (state.winner) {
            playSound('defeat');
          }
        }
        if (prevPhase && (state.phase !== prevPhase || state.day !== prevDay)) {
          if (state.phase === 'DAY_DISCUSSION') {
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
      } else if (data.type === 'error') {
        showToast(data.error || '오류가 발생했습니다.', 'error');
        if (data.fatal) {
          saveSession(null);
          state = null;
          render();
        }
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
      badge.textContent = p.roleLabel;
      group.appendChild(badge);
    }
    return group;
  }

  function render() {
    updateTheme();
    syncBgm();
    if (!session || !state) {
      hidePhaseTransition();
      $('home-screen').classList.remove('hidden');
      $('room-screen').classList.add('hidden');
      return;
    }

    $('home-screen').classList.add('hidden');
    $('room-screen').classList.remove('hidden');

    renderHeader();
    renderPanels();
    renderRoster();
    renderNotepad();
    renderChatArea();
  }

  function renderHeader() {
    $('header-room-code').textContent = state.code;
    $('header-phase-badge').textContent = phaseTitleText();

    const rolePill = $('my-role-pill');
    if (state.phase === 'LOBBY' || !state.me.roleLabel) {
      rolePill.classList.add('hidden');
    } else {
      rolePill.classList.remove('hidden');
      $('my-role-pill-text').textContent = roleHidden ? '••••' : state.me.roleLabel;
      $('toggle-role-privacy-btn').textContent = roleHidden ? '보기' : '가리기';
    }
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

    if (state.phase !== 'ROLE_REVEAL' && roleRevealTimerInterval) {
      clearInterval(roleRevealTimerInterval);
      roleRevealTimerInterval = null;
    }
    if (state.phase !== 'FINAL_DEFENSE' && defenseTimerInterval) {
      clearInterval(defenseTimerInterval);
      defenseTimerInterval = null;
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
        const dot = document.createElement('span');
        dot.className = `role-dot ${key}`;
        const txt = document.createElement('span');
        txt.textContent = label;
        nameWrap.append(dot, txt);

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
    roleCard.className = `reveal-role-card role-${state.me.role}`;
    $('reveal-role-name').textContent = state.me.roleLabel || '';
    $('reveal-role-desc').textContent = state.me.roleDescription || '';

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
    if (state.day > 1 && state.privateMorningNotice) {
      privBanner.className = 'summary-banner';
      if (state.privateMorningNotice.type === 'soldier_survived') {
        privBanner.classList.add('soldier');
      } else if (state.privateMorningNotice.type === 'detective_result') {
        privBanner.classList.add('detective');
      } else {
        privBanner.classList.add('info');
      }
      privBanner.textContent = state.privateMorningNotice.message;
    } else {
      privBanner.className = 'summary-banner hidden';
    }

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
        badge.className = 'mini-badge dead';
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
        btn.textContent = state.day === 1 ? '준비 완료 취소' : '투표 시작 취소';
        btn.classList.add('active-toggle');
      } else {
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
    $('defense-timer-pill').textContent = `${remainingSec}초`;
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
    $('vote-result-ready-progress').textContent = `확인 완료: ${readyCount} / ${alivePlayers.length}명`;

    const btn = $('confirm-vote-result-btn');
    const deadNotice = $('vote-result-dead-notice');
    if (!state.me.alive) {
      btn.classList.add('hidden');
      deadNotice.classList.remove('hidden');
    } else {
      btn.classList.remove('hidden');
      deadNotice.classList.add('hidden');
      btn.textContent = state.me.ready ? '확인 완료됨 (대기 중...)' : `확인 완료 (${state.day}일차 밤 시작)`;
      btn.classList.toggle('active-toggle', state.me.ready);
    }
  }

  function renderTallyRows(container, tallies, eliminatedId, skipCount = 0) {
    container.innerHTML = '';
    (tallies || []).forEach((item) => {
      const row = document.createElement('div');
      row.className = `tally-row ${item.playerId === eliminatedId ? 'eliminated' : ''}`;

      const left = document.createElement('div');
      left.className = 'tally-player';
      const nick = document.createElement('strong');
      nick.textContent = item.nickname;
      left.appendChild(nick);
      const noteEl = createPlayerNoteEl(item.note);
      if (noteEl) left.appendChild(noteEl);

      const right = document.createElement('span');
      right.className = 'tally-votes';
      right.textContent = `${item.votes}표`;

      row.append(left, right);
      container.appendChild(row);
    });

    if (typeof skipCount === 'number' && skipCount > 0) {
      const skipRow = document.createElement('div');
      skipRow.className = 'tally-row skip-row';
      const left = document.createElement('div');
      left.className = 'tally-player';
      const label = document.createElement('strong');
      label.textContent = '스킵 (투표 안 함)';
      left.appendChild(label);
      const right = document.createElement('span');
      right.className = 'tally-votes';
      right.textContent = `${skipCount}표`;
      skipRow.append(left, right);
      container.appendChild(skipRow);
    }
  }

  function renderNight() {
    $('night-title').textContent = `${state.day}일차 밤`;
    $('night-role-pill').textContent = state.me.roleLabel || '';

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
    if (state.privateMorningNotice) {
      goPriv.className = 'summary-banner';
      if (state.privateMorningNotice.type === 'soldier_survived') {
        goPriv.classList.add('soldier');
      } else if (state.privateMorningNotice.type === 'detective_result') {
        goPriv.classList.add('detective');
      } else {
        goPriv.classList.add('info');
      }
      goPriv.textContent = state.privateMorningNotice.message;
    } else {
      goPriv.className = 'summary-banner hidden';
    }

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
      badge.textContent = `${p.roleLabel || ''} · ${p.alive ? '생존' : '탈락'}`;
      top.appendChild(badge);
      card.appendChild(top);

      const noteEl = createPlayerNoteEl(p.note);
      if (noteEl) card.appendChild(noteEl);
      rolesGrid.appendChild(card);
    });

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
      masked.textContent = "직업 가리기 상태입니다. 상단 '보기'를 누르면 메모장이 표시됩니다.";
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

    state.players.forEach((p) => {
      const li = document.createElement('li');
      li.className = `roster-item ${!p.alive && state.phase !== 'LOBBY' ? 'dead' : ''}`;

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
        rBadge.textContent = p.roleLabel;
        nameLine.appendChild(rBadge);
      }

      info.appendChild(nameLine);

      if (p.note) {
        const noteEl = createPlayerNoteEl(
          state.phase === 'LOBBY' && p.isMe ? `${p.note} (나만 보임)` : p.note
        );
        if (noteEl) info.appendChild(noteEl);
      }

      const badges = document.createElement('div');
      badges.className = 'roster-badges';

      if (!p.connected) {
        const dcBadge = document.createElement('span');
        dcBadge.className = 'mini-badge dead';
        dcBadge.textContent = '접속 끊김';
        badges.appendChild(dcBadge);

        if (state.me.isHost && !p.isMe) {
          const kickBtn = document.createElement('button');
          kickBtn.type = 'button';
          kickBtn.className = 'btn-danger-outline';
          kickBtn.textContent = state.phase === 'LOBBY' || state.phase === 'GAME_OVER' ? '내보내기' : '탈락 처리';
          kickBtn.onclick = () => sendWs({ action: 'eliminate_disconnected', targetId: p.id });
          badges.appendChild(kickBtn);
        }
      } else if (state.phase !== 'LOBBY' && state.phase !== 'GAME_OVER') {
        const lifeBadge = document.createElement('span');
        lifeBadge.className = `mini-badge ${p.alive ? '' : 'dead'}`;
        lifeBadge.textContent = p.alive ? '생존' : '탈락';
        badges.appendChild(lifeBadge);
      }

      li.append(info, badges);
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
    box.appendChild(buildChatMsgElement(msg));
    box.scrollTop = box.scrollHeight;
    renderedChatSignature = `${ctx.channel}:${ctx.list.length}:${msg.id}`;
  }

  function buildChatMsgElement(msg) {
    const wrap = document.createElement('div');
    wrap.className = 'chat-msg';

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
    $('confirm-vote-result-btn').onclick = () => sendWs({ action: 'confirm_vote_result' });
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

        const dot = document.createElement('span');
        dot.className = `role-dot ${role.key}`;

        const name = document.createElement('span');
        name.className = 'role-guide-name';
        name.textContent = role.label;

        const badge = document.createElement('span');
        badge.className = `mini-badge role-${role.key}`;
        badge.textContent = role.badge;

        head.append(dot, name, badge);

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

  function init() {
    bindEvents();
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

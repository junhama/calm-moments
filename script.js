/**
 * Calm Moments - マインドフルネスタイマー
 * 商用レベル PWA タイマー
 */

(function () {
  'use strict';

  // --- State ---
  const FREE_DURATIONS = [3, 5];
  const state = {
    duration: 3,
    remaining: 3 * 60,
    running: false,
    intervalId: null,
    sound: 'silence',
    audioCtx: null,
  };

  // --- DOM ---
  const $ = (sel) => document.querySelector(sel);
  const timerDisplay = $('#timerDisplay');
  const timerLabel = $('#timerLabel');
  const timerProgress = $('#timerProgress');
  const startBtn = $('#startBtn');
  const resetBtn = $('#resetBtn');
  const durationBtns = document.querySelectorAll('.duration-btn');
  const soundBtns = document.querySelectorAll('.sound-btn');
  const upsellCard = $('#upsellCard');

  // --- Helpers ---
  const CIRCUMFERENCE = 2 * Math.PI * 90; // r=90

  function formatTime(sec) {
    const m = Math.floor(sec / 60).toString().padStart(2, '0');
    const s = (sec % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  }

  function updateProgress() {
    const fraction = state.remaining / (state.duration * 60);
    const offset = CIRCUMFERENCE * (1 - fraction);
    timerProgress.style.strokeDashoffset = offset;
  }

  function setTimerDisplay() {
    timerDisplay.textContent = formatTime(state.remaining);
    updateProgress();
  }

  function isLocked(duration) {
    return !FREE_DURATIONS.includes(duration);
  }

  // --- Sound Engine ---
  function initAudio() {
    if (!state.audioCtx) {
      state.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
  }

  function playAmbient(type) {
    stopAmbient();
    if (type === 'silence') return;

    initAudio();
    const ctx = state.audioCtx;

    // White noise base
    const bufferSize = 2 * ctx.sampleRate;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    switch (type) {
      case 'rain':
        filter.type = 'lowpass';
        filter.frequency.value = 800;
        gain.gain.value = 0.15;
        break;
      case 'forest':
        filter.type = 'bandpass';
        filter.frequency.value = 2000;
        filter.Q.value = 0.5;
        gain.gain.value = 0.08;
        break;
      case 'waves':
        filter.type = 'lowpass';
        filter.frequency.value = 400;
        gain.gain.value = 0.2;
        // LFO for wave effect
        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        lfo.frequency.value = 0.15;
        lfoGain.gain.value = 200;
        lfo.connect(lfoGain);
        lfoGain.connect(filter.frequency);
        lfo.start();
        state._lfo = lfo;
        state._lfoGain = lfoGain;
        break;
    }

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start();

    state._ambientSource = source;
    state._ambientFilter = filter;
    state._ambientGain = gain;
  }

  function stopAmbient() {
    try { state._ambientSource && state._ambientSource.stop(); } catch (e) {}
    try { state._lfo && state._lfo.stop(); } catch (e) {}
    state._ambientSource = null;
    state._lfo = null;
  }

  function playEndChime() {
    initAudio();
    const ctx = state.audioCtx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(523.25, ctx.currentTime);
    osc.frequency.setValueAtTime(659.25, ctx.currentTime + 0.2);
    osc.frequency.setValueAtTime(783.99, ctx.currentTime + 0.4);
    gain.gain.setValueAtTime(0.3, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.8);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.8);
  }

  // --- Timer Logic ---
  function startTimer() {
    if (state.running) return;

    if (isLocked(state.duration)) {
      upsellCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
      upsellCard.style.animation = 'none';
      upsellCard.offsetHeight; // reflow
      upsellCard.style.animation = 'pulse 0.6s ease-in-out 3';
      return;
    }

    state.running = true;
    state.remaining = state.duration * 60;
    timerLabel.textContent = '集中中...';
    startBtn.innerHTML = '<span class="btn-icon">⏸</span> 一時停止';
    resetBtn.style.display = 'inline-flex';
    playAmbient(state.sound);

    state.intervalId = setInterval(() => {
      state.remaining--;
      setTimerDisplay();

      if (state.remaining <= 0) {
        clearInterval(state.intervalId);
        state.running = false;
        timerLabel.textContent = '完了';
        startBtn.innerHTML = '<span class="btn-icon">▶</span> 開始';
        stopAmbient();
        playEndChime();
        if (Notification && Notification.permission === 'granted') {
          new Notification('🧘 Calm Moments', { body: 'セッションが完了しました。お疲れ様でした！' });
        } else {
          alert('セッションが完了しました。お疲れ様でした！');
        }
      }
    }, 1000);
  }

  function resetTimer() {
    clearInterval(state.intervalId);
    state.running = false;
    state.remaining = state.duration * 60;
    setTimerDisplay();
    timerLabel.textContent = '準備中';
    startBtn.innerHTML = '<span class="btn-icon">▶</span> 開始';
    resetBtn.style.display = 'none';
    stopAmbient();
  }

  // --- Event Handlers ---
  startBtn.addEventListener('click', startTimer);
  resetBtn.addEventListener('click', resetTimer);

  durationBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (state.running) return;
      const dur = parseInt(btn.dataset.duration, 10);
      state.duration = dur;
      state.remaining = dur * 60;
      setTimerDisplay();

      durationBtns.forEach((b) => {
        b.classList.remove('active');
        b.setAttribute('aria-checked', 'false');
        if (isLocked(parseInt(b.dataset.duration, 10))) {
          b.classList.add('locked');
        }
      });
      btn.classList.add('active');
      btn.setAttribute('aria-checked', 'true');
    });
  });

  soundBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.sound = btn.dataset.sound;
      soundBtns.forEach((b) => {
        b.classList.remove('active');
        b.setAttribute('aria-checked', 'false');
      });
      btn.classList.add('active');
      btn.setAttribute('aria-checked', 'true');
      if (state.running) playAmbient(state.sound);
    });
  });

  // --- Init ---
  durationBtns.forEach((btn) => {
    if (isLocked(parseInt(btn.dataset.duration, 10))) {
      btn.classList.add('locked');
    }
  });

  setTimerDisplay();

  // Register Service Worker
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('service-worker.js').catch(() => {});
  }

  // Request Notification Permission
  if ('Notification' in window && Notification.permission === 'default') {
    // Will request on first session start
  }

  // Pulse animation for upsell
  const style = document.createElement('style');
  style.textContent = '@keyframes pulse { 0%,100%{box-shadow:0 0 0 0 var(--color-pro-glow)} 50%{box-shadow:0 0 20px 10px var(--color-pro-glow)} }';
  document.head.appendChild(style);
})();

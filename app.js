/* ==========================================================================
   EVANGELION MILITARY CLOCK — PIXEL-LOCKED ENGINE
   Exact coordinates measured directly from rectified flat-ref.png (1600x830)
   and projected via exact closed-form homography matrix3d().
   ========================================================================== */

(() => {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const STORAGE_KEY = 'eva-military-clock-prefs-v3';

  // Segment bitmask order: [a, b, c, d, e, f, g]
  const DIGIT_MAP = {
    '0': [1, 1, 1, 1, 1, 1, 0],
    '1': [0, 1, 1, 0, 0, 0, 0],
    '2': [1, 1, 0, 1, 1, 0, 1],
    '3': [1, 1, 1, 1, 0, 0, 1],
    '4': [0, 1, 1, 0, 0, 1, 1],
    '5': [1, 0, 1, 1, 0, 1, 1],
    '6': [1, 0, 1, 1, 1, 1, 1],
    '7': [1, 1, 1, 0, 0, 0, 0],
    '8': [1, 1, 1, 1, 1, 1, 1],
    '9': [1, 1, 1, 1, 0, 1, 1],
  };

  // EXACT measured Evangelion digit bounds from flat-ref.png (1600x830):
  //   HH:MM: y=327..556 (h=229), w=128..129, tv=30, th=33.5
  //   :SS:   y=425..555 (h=130), w=89,       tv=20.5, th=19
  const DIGIT_SLOTS = [
    { id: 'h1', x: 582,  y: 327, w: 128, h: 229, tv: 30, th: 33.5, g: 9.0, topInset: 11.5, outerY: 4.5, midInset: 16.5, tipDy: 8.5 },
    { id: 'h2', x: 747,  y: 327, w: 128, h: 229, tv: 30, th: 33.5, g: 9.0, topInset: 11.5, outerY: 4.5, midInset: 16.5, tipDy: 8.5 },
    { id: 'm1', x: 984,  y: 327, w: 129, h: 229, tv: 30, th: 33.5, g: 9.0, topInset: 11.5, outerY: 4.5, midInset: 16.5, tipDy: 8.5 },
    { id: 'm2', x: 1149, y: 327, w: 129, h: 229, tv: 30, th: 33.5, g: 9.0, topInset: 11.5, outerY: 4.5, midInset: 16.5, tipDy: 8.5 },
    { id: 's1', x: 1354, y: 425, w: 89,  h: 130, tv: 20.5, th: 19, g: 6.2, topInset: 7.5,  outerY: 2.8, midInset: 11.0, tipDy: 4.8 },
    { id: 's2', x: 1469, y: 425, w: 89,  h: 130, tv: 20.5, th: 19, g: 6.2, topInset: 7.5,  outerY: 2.8, midInset: 11.0, tipDy: 4.8 },
  ];

  // EXACT measured solid colon rectangles (bottom squares sit FLUSH with digit baseline!)
  const COLONS = [
    { x: 915,  w: 30, topY: 365, topH: 32, botY: 523, botH: 33 },
    { x: 1306, w: 20, topY: 447, topH: 18, botY: 536, botH: 19 },
  ];

  const defaultPrefs = {
    theme: 'amber',
    view: '3d',
    label: 'eva',
    blink: false,
  };

  const htmlEl = document.documentElement;
  const virtualFrame = document.getElementById('virtualFrame');
  const topRivetsLayer = document.getElementById('topRivetsLayer');
  const innerDetailsLayer = document.getElementById('innerDetailsLayer');
  const bottomRivetsLayer = document.getElementById('bottomRivetsLayer');
  const activeDigitsLayer = document.getElementById('activeDigitsLayer');
  const headerJpText = document.getElementById('headerJpText');
  const headerEnText = document.getElementById('headerEnText');
  const dateBadgeGroup = document.getElementById('dateBadgeGroup');
  const dateBadge = document.getElementById('dateBadge');
  const emergencyBadgeGroup = document.getElementById('emergencyBadgeGroup');
  const timerStatusGroup = document.getElementById('timerStatusGroup');
  const timerStatusText = document.getElementById('timerStatusText');
  const pausedBadge = document.getElementById('pausedBadge');
  const hudDock = document.getElementById('hudDock');
  const hudHint = document.getElementById('hudHint');

  const internalBox = document.getElementById('internalBox');
  const internalJpText = document.getElementById('internalJpText');
  const internalEnText = document.getElementById('internalEnText');
  const btnViewToggle = document.getElementById('btnViewToggle');
  const btnIphoneMode = document.getElementById('btnIphoneMode');
  const btnIphoneVMode = document.getElementById('btnIphoneVMode');
  const btnBlinkToggle = document.getElementById('btnBlinkToggle');
  const btnTimerMode = document.getElementById('btnTimerMode');
  const timerCustomInput = document.getElementById('timerCustomInput');
  const btnTimerSet = document.getElementById('btnTimerSet');
  const btnTimerStart = document.getElementById('btnTimerStart');
  const btnTimerReset = document.getElementById('btnTimerReset');
  const btnTimerSfx = document.getElementById('btnTimerSfx');
  const btnFullscreen = document.getElementById('btnFullscreen');

  let prefs = loadPrefs();
  let mode = 'normal';          // 'normal' | 'slow' | 'racing' | 'stop'
  let appMode = 'clock';        // 'clock' | 'timer'
  let frozenTime = null;
  let hudFadeTimer = null;
  let secondTimer = null;
  let colonTimer = null;
  let timerRaf = null;
  let lastRenderedSecond = -1;

  // Countdown Timer State (Appliya Evangelion Vol.2 Clock style)
  let timerDurationMs = 5 * 60 * 1000;   // Default: classic 05:00 EVA internal battery
  let timerRemainingMs = timerDurationMs;
  let timerRunning = false;
  let timerExpired = false;
  let timerLastFrame = 0;
  let timerLastBeepSec = -1;
  let timerSfxEnabled = true;
  let audioCtx = null;

  const digitEls = [];

  const panelPlane = document.getElementById('panelPlane');

  // ==========================================================================
  // VIEWPORT SCALING (exact 16:9 homography in 3D/2D; full-bleed edge-to-edge
  // steep wide-angle portrait fit in vertical iPhone mode)
  // ==========================================================================
  function fitVirtualFrame() {
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    if (prefs.view === 'iphone-v') {
      virtualFrame.style.transform = '';
      const cw = document.documentElement.clientWidth || vw;
      const ch = document.documentElement.clientHeight || vh;
      const isPortrait = ch >= cw;
      const persp = Math.round(Math.max(cw, ch) * 1.18);
      virtualFrame.style.perspective = `${persp}px`;

      const rot = 'rotate(-90deg) rotateY(-25deg) rotateX(1.2deg)';
      const baseSx = 0.5;
      const baseSy = 0.5;
      panelPlane.style.transform = `translate(-50%, -50%) ${rot} scale(${baseSx}, ${baseSy})`;
      const r = panelPlane.getBoundingClientRect();

      // Leave zero wasted vertical margin; keep slight 2% horizontal breathing room
      // so all 4 STOP/SLOW/NORMAL/RACING buttons stay completely visible on real iPhones.
      const targetH = ch * 0.99;
      const targetW = isPortrait ? cw * 0.97 : Math.min(cw, ch * 0.54);
      const sx = baseSx * (targetH / Math.max(1, r.height));
      const sy = baseSy * (targetW / Math.max(1, r.width));

      // Two-pass centering to compensate for perspective foreshortening
      let dx = 0;
      let dy = 0;
      for (let i = 0; i < 2; i++) {
        panelPlane.style.transform =
          `translate(calc(-50% + ${dx.toFixed(1)}px), calc(-50% + ${dy.toFixed(1)}px)) ${rot} scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
        const ri = panelPlane.getBoundingClientRect();
        dx += (cw / 2) - (ri.left + ri.width / 2);
        dy += (ch / 2) - (ri.top + ri.height / 2);
      }
      panelPlane.style.transform =
        `translate(calc(-50% + ${dx.toFixed(1)}px), calc(-50% + ${dy.toFixed(1)}px)) ${rot} scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
      return;
    }

    virtualFrame.style.perspective = '';
    panelPlane.style.transform = '';
    const scale = Math.min(vw / 1600, vh / 900);
    virtualFrame.style.transform = `scale(${scale.toFixed(6)})`;
  }

  // ==========================================================================
  // SVG HELPERS
  // ==========================================================================
  function svgEl(tag, attrs = {}) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      el.setAttribute(k, v);
    }
    return el;
  }

  function pts(arr) {
    return arr.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  }

  /**
   * Computes pixel-exact Evangelion 7-segment polygons (A–G) traced directly
   * from the rectified reference digit '8' (x=1149..1278, y=327..556).
   * Features chunky horizontal/vertical bars, deep 45° diagonal miters,
   * pointed vertical inner tips at the mid-joint, and a bold hexagonal G bar.
   */
  function buildSegmentPolygons({ x, y, w, h, tv, th, g, topInset, outerY, midInset, tipDy }) {
    const mid = y + h / 2;
    const hth = th / 2;

    // A: top horizontal wide trapezoid (matches reference y=327..360)
    const a = [
      [x + topInset, y],
      [x + w - topInset, y],
      [x + w - tv - g * 0.55, y + th],
      [x + tv + g * 0.55, y + th],
    ];

    // D: bottom horizontal wide trapezoid (vertical mirror of A)
    const d = [
      [x + tv + g * 0.55, y + h - th],
      [x + w - tv - g * 0.55, y + h - th],
      [x + w - topInset, y + h],
      [x + topInset, y + h],
    ];

    // G: middle horizontal chunky hexagon (inset cleanly from outer left/right edges)
    const gSeg = [
      [x + midInset, mid],
      [x + tv + g * 0.35, mid - hth],
      [x + w - tv - g * 0.35, mid - hth],
      [x + w - midInset, mid],
      [x + w - tv - g * 0.35, mid + hth],
      [x + tv + g * 0.35, mid + hth],
    ];

    // F: upper-left vertical bar with pointed bottom tip matching parallel seam to G
    const tipX = tv * 0.45;
    const f = [
      [x, y + outerY],
      [x + tv, y + th + g * 0.3],
      [x + tv, mid - hth - g * 0.72],
      [x + tipX, mid - tipDy],
      [x, mid - tipDy - tv * 0.56],
    ];

    // E: lower-left vertical bar (exact vertical mirror of F)
    const e = [
      [x, mid + tipDy + tv * 0.56],
      [x + tipX, mid + tipDy],
      [x + tv, mid + hth + g * 0.72],
      [x + tv, y + h - th - g * 0.3],
      [x, y + h - outerY],
    ];

    // B: upper-right vertical bar (exact horizontal mirror of F)
    const bSeg = [
      [x + w, y + outerY],
      [x + w, mid - tipDy - tv * 0.56],
      [x + w - tipX, mid - tipDy],
      [x + w - tv, mid - hth - g * 0.72],
      [x + w - tv, y + th + g * 0.3],
    ];

    // C: lower-right vertical bar (exact mirror of F)
    const c = [
      [x + w, mid + tipDy + tv * 0.56],
      [x + w, y + h - outerY],
      [x + w - tv, y + h - th - g * 0.3],
      [x + w - tv, mid + hth + g * 0.72],
      [x + w - tipX, mid + tipDy],
    ];

    return [a, bSeg, c, d, e, f, gSeg];
  }

  // ==========================================================================
  // EXACT MEASURED RIVETS, TICKS & BOLTS (from flat-ref.png)
  // ==========================================================================
  function renderHardwareDetails() {
    // 1. Exact 14 top-edge ticks + double outer cyan/red rivets above y=0
    const topX = [20, 140, 260, 380, 500, 620, 738, 858, 978, 1098, 1217, 1336, 1456, 1576];
    for (const x of topX) {
      topRivetsLayer.appendChild(svgEl('rect', {
        class: 'rivet-outer',
        x: x - 6.2,
        y: -21,
        width: 5,
        height: 12,
        rx: 2.3,
      }));
      topRivetsLayer.appendChild(svgEl('rect', {
        class: 'rivet-outer',
        x: x + 1.8,
        y: -21,
        width: 5,
        height: 12,
        rx: 2.3,
      }));
      innerDetailsLayer.appendChild(svgEl('rect', {
        class: 'rivet-inner',
        x: x - 1.5,
        y: 9,
        width: 3.4,
        height: 13,
        rx: 1.5,
      }));
    }

    // 2. Twin vertical dark notches measured directly on flat-ref.png
    const twinPairs = [
      // Left of black vertical cutout beside 活動限界まで
      { x: 424, y: 124, w: 3.0, h: 10, gap: 6 },
      { x: 424, y: 186, w: 3.0, h: 10, gap: 6 },
      // Bottom-left corner just below header step
      { x: 454, y: 274, w: 3.0, h: 10, gap: 6 },
      // Right edge of rounded green button tray (after RACING)
      { x: 1441, y: 610, w: 3.6, h: 12, gap: 7, cls: 'rivet-inner' },
      { x: 1441, y: 676, w: 3.6, h: 12, gap: 7, cls: 'rivet-inner' },
      // Floating twin ticks to right of rounded tray in black recess (yellow/red accent matching reference)
      { x: 1560, y: 610, w: 3.6, h: 12, gap: 7, cls: 'accent-stroke-fill' },
    ];
    for (const p of twinPairs) {
      innerDetailsLayer.appendChild(svgEl('rect', {
        class: p.cls || 'rivet-inner',
        x: p.x,
        y: p.y,
        width: p.w,
        height: p.h,
        rx: 1.3,
      }));
      innerDetailsLayer.appendChild(svgEl('rect', {
        class: p.cls || 'rivet-inner',
        x: p.x + p.gap,
        y: p.y,
        width: p.w,
        height: p.h,
        rx: 1.3,
      }));
    }

    // 3. Exact single bolts measured directly on flat-ref.png
    const singleBolts = [
      { x: 447,  y: 106, cls: 'rivet-inner', w: 5.0, h: 11.5 },
      { x: 479,  y: 106, cls: 'rivet-inner', w: 5.0, h: 11.5 },
      { x: 726,  y: 102, cls: 'rivet-inner', w: 5.0, h: 11.5 },
      { x: 842,  y: 162, cls: 'rivet-inner', w: 5.0, h: 11.5 },
      { x: 1049, y: 162, cls: 'rivet-inner', w: 5.0, h: 11.5 },
      { x: 1314, y: 158, cls: 'rivet-inner', w: 5.0, h: 11.5 },
      // Upper-left & lower-left cyan rivets INSIDE the black vertical pillar left of 23:48:23
      { x: 478,  y: 314, cls: 'rivet-outer', w: 6.2, h: 12.5 },
      { x: 525,  y: 314, cls: 'rivet-outer', w: 6.2, h: 12.5 },
      { x: 478,  y: 564, cls: 'rivet-outer', w: 6.2, h: 12.5 },
      { x: 525,  y: 564, cls: 'rivet-outer', w: 6.2, h: 12.5 },
      // Single dark bolt left of STOP button box
      { x: 544,  y: 616, cls: 'rivet-inner', w: 4.4, h: 11 },
    ];
    for (const b of singleBolts) {
      innerDetailsLayer.appendChild(svgEl('rect', {
        class: b.cls,
        x: b.x,
        y: b.y,
        width: b.w,
        height: b.h,
        rx: 2.1,
      }));
    }

    // 4. Tiny dark vertical ticks right under left/right edges of each button box
    const bottomTicksX = [585, 722, 805, 941, 1025, 1161, 1245, 1381];
    for (const bx of bottomTicksX) {
      bottomRivetsLayer.appendChild(svgEl('rect', {
        class: 'rivet-inner',
        x: bx,
        y: 691,
        width: 3.2,
        height: 11,
        rx: 1.4,
      }));
    }

    // 5. EXACT 8 cyan/dark rivets floating in the black channel (y=711..734)
    const railRivetsX = [582, 725, 802, 944, 1022, 1164, 1241, 1383];
    for (const rx of railRivetsX) {
      bottomRivetsLayer.appendChild(svgEl('rect', {
        class: 'rivet-tray',
        x: rx - 3,
        y: 716,
        width: 6,
        height: 13.5,
        rx: 2.8,
      }));
    }
  }

  // ==========================================================================
  // 7-SEGMENT DISPLAY SETUP & RENDER
  // ==========================================================================
  function initDigits() {
    for (const slot of DIGIT_SLOTS) {
      const segPolys = buildSegmentPolygons(slot);
      const activeGroup = svgEl('g', { 'data-digit': slot.id });
      const refs = [];

      for (let i = 0; i < 7; i++) {
        const seg = svgEl('polygon', { class: 'seg', points: pts(segPolys[i]) });
        activeGroup.appendChild(seg);
        refs.push(seg);
      }

      activeDigitsLayer.appendChild(activeGroup);
      digitEls.push(refs);
    }

    for (const c of COLONS) {
      activeDigitsLayer.appendChild(svgEl('rect', {
        class: 'colon-dot',
        x: c.x,
        y: c.topY,
        width: c.w,
        height: c.topH,
      }));
      activeDigitsLayer.appendChild(svgEl('rect', {
        class: 'colon-dot',
        x: c.x,
        y: c.botY,
        width: c.w,
        height: c.botH,
      }));
    }
  }

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function renderTime(dateObj) {
    const hh = pad2(dateObj.getHours());
    const mm = pad2(dateObj.getMinutes());
    const ss = pad2(dateObj.getSeconds());
    const chars = hh + mm + ss;

    for (let i = 0; i < 6; i++) {
      const mask = DIGIT_MAP[chars[i]];
      const refs = digitEls[i];
      for (let s = 0; s < 7; s++) {
        refs[s].style.opacity = mask[s] ? '1' : '0';
      }
    }

    const yyyy = dateObj.getFullYear();
    const mon = pad2(dateObj.getMonth() + 1);
    const day = pad2(dateObj.getDate());
    const weekday = dateObj.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase();
    dateBadge.textContent = `${yyyy}-${mon}-${day}  ·  ${weekday}  ·  24H`;
  }

  // ==========================================================================
  // WEB AUDIO API — NERV TACTICAL COUNTDOWN BEEPS (no external files)
  // ==========================================================================
  function ensureAudio() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
  }

  function playBeep(freq, durationMs, gainPeak = 0.08, type = 'square') {
    if (!timerSfxEnabled) return;
    ensureAudio();
    if (!audioCtx) return;

    try {
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + durationMs / 1000);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + durationMs / 1000 + 0.02);
    } catch {
      // Ignore audio errors if blocked before user gesture
    }
  }

  function playCriticalAlarm() {
    if (!timerSfxEnabled) return;
    playBeep(880, 260, 0.09, 'sawtooth');
    setTimeout(() => playBeep(660, 340, 0.09, 'sawtooth'), 220);
    setTimeout(() => playBeep(440, 520, 0.10, 'sawtooth'), 500);
  }

  // ==========================================================================
  // COUNTDOWN TIMER RENDERING & CONTROL
  // ==========================================================================
  function getTimerSpeed() {
    if (mode === 'slow') return 0.5;
    if (mode === 'racing') return 5;
    return 1;
  }

  function isEmergencyActive() {
    return appMode === 'timer' && (timerExpired || (timerRemainingMs > 0 && timerRemainingMs <= 10000));
  }

  function formatDurationLabel(ms) {
    const totalSec = Math.ceil(ms / 1000);
    const h = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    return h > 0 ? `${pad2(h)}:${pad2(m)}:${pad2(s)}` : `${pad2(m)}:${pad2(s)}`;
  }

  function parseCustomDuration(str) {
    const clean = (str || '').trim();
    if (!clean) return null;
    if (/^\d+$/.test(clean)) {
      const sec = parseInt(clean, 10);
      return sec > 0 ? sec * 1000 : null;
    }
    const parts = clean.split(':').map((p) => parseInt(p, 10));
    if (parts.some((n) => Number.isNaN(n) || n < 0)) return null;
    let totalSec = 0;
    if (parts.length === 2) {
      totalSec = parts[0] * 60 + parts[1];
    } else if (parts.length === 3) {
      totalSec = parts[0] * 3600 + parts[1] * 60 + parts[2];
    } else {
      return null;
    }
    return totalSec > 0 ? Math.min(totalSec, 99 * 3600 + 59 * 60 + 59) * 1000 : null;
  }

  function renderTimerDigits(ms) {
    const clamped = Math.max(0, ms);
    const totalSec = Math.floor(clamped / 1000);
    let chars;

    if (totalSec >= 3600) {
      // >= 1 hour: display HH:MM:SS
      const h = Math.min(99, Math.floor(totalSec / 3600));
      const m = Math.floor((totalSec % 3600) / 60);
      const s = totalSec % 60;
      chars = pad2(h) + pad2(m) + pad2(s);
    } else {
      // < 1 hour: iconic Evangelion MM:SS:CC (centiseconds!)
      const m = Math.floor(totalSec / 60);
      const s = totalSec % 60;
      const cs = Math.floor((clamped % 1000) / 10);
      chars = pad2(m) + pad2(s) + pad2(cs);
    }

    for (let i = 0; i < 6; i++) {
      const mask = DIGIT_MAP[chars[i]];
      const refs = digitEls[i];
      for (let s = 0; s < 7; s++) {
        refs[s].style.opacity = mask[s] ? '1' : '0';
      }
    }
  }

  function syncTimerUi() {
    const inTimer = appMode === 'timer';
    const emergency = isEmergencyActive();

    htmlEl.setAttribute('data-app-mode', appMode);
    htmlEl.setAttribute('data-emergency', emergency ? 'true' : 'false');
    htmlEl.setAttribute('data-expired', inTimer && timerExpired ? 'true' : 'false');

    btnTimerMode.classList.toggle('is-active', inTimer);
    btnTimerMode.textContent = inTimer ? 'CLOCK' : 'TIMER';
    btnTimerStart.textContent = timerRunning ? 'PAUSE' : (timerExpired ? 'RESTART' : 'START');
    btnTimerStart.classList.toggle('is-active', timerRunning);
    btnTimerSfx.classList.toggle('is-active', timerSfxEnabled);
    btnTimerSfx.textContent = timerSfxEnabled ? 'SFX' : 'MUTE';

    emergencyBadgeGroup.setAttribute('visibility', emergency ? 'visible' : 'hidden');
    timerStatusGroup.setAttribute('visibility', inTimer ? 'visible' : 'hidden');
    pausedBadge.setAttribute('visibility', !inTimer && mode === 'stop' ? 'visible' : 'hidden');

    if (inTimer) {
      dateBadgeGroup.setAttribute('visibility', 'hidden');
      if (timerExpired) {
        timerStatusText.textContent = 'LIMIT REACHED // 活動限界';
      } else if (!timerRunning) {
        timerStatusText.textContent = `STANDBY // ${formatDurationLabel(timerRemainingMs)}`;
      } else if (mode === 'racing') {
        timerStatusText.textContent = 'RACING // 5X DRAIN';
      } else if (mode === 'slow') {
        timerStatusText.textContent = 'SLOW // 0.5X DRAIN';
      } else {
        timerStatusText.textContent = emergency ? 'ALERT // FINAL 10S' : 'ACTIVE // 1X INTERNAL';
      }
    }

    // Highlight active preset button
    document.querySelectorAll('[data-timer-preset]').forEach((btn) => {
      const sec = parseInt(btn.dataset.timerPreset, 10);
      btn.classList.toggle('is-active', sec * 1000 === timerDurationMs);
    });

    applyResolvedTheme();
  }

  function timerLoop(now) {
    if (appMode !== 'timer' || !timerRunning) return;

    const dt = Math.min(250, Math.max(0, now - timerLastFrame));
    timerLastFrame = now;
    timerRemainingMs = Math.max(0, timerRemainingMs - dt * getTimerSpeed());

    renderTimerDigits(timerRemainingMs);

    // Trigger authentic Appliya 10-second EMERGENCY alert beeps
    const wholeSec = Math.ceil(timerRemainingMs / 1000);
    if (timerRemainingMs > 0 && wholeSec <= 10 && wholeSec !== timerLastBeepSec) {
      timerLastBeepSec = wholeSec;
      const pitch = wholeSec <= 3 ? 1175 : 932;
      playBeep(pitch, wholeSec <= 3 ? 140 : 90, 0.085, 'square');
    }

    if (timerRemainingMs <= 0) {
      timerRemainingMs = 0;
      timerRunning = false;
      timerExpired = true;
      renderTimerDigits(0);
      syncTimerUi();
      playCriticalAlarm();
      return;
    }

    syncTimerUi();
    timerRaf = requestAnimationFrame(timerLoop);
  }

  function setTimerDuration(ms, autoStart = false) {
    cancelAnimationFrame(timerRaf);
    timerDurationMs = ms;
    timerRemainingMs = ms;
    timerExpired = false;
    timerRunning = false;
    timerLastBeepSec = -1;
    timerCustomInput.value = formatDurationLabel(ms);

    if (appMode !== 'timer') {
      appMode = 'timer';
      clearTimeout(secondTimer);
      applyLabel();
    }

    renderTimerDigits(timerRemainingMs);
    syncTimerUi();

    if (autoStart) startTimer();
  }

  function startTimer() {
    if (appMode !== 'timer') return;
    ensureAudio();

    if (timerExpired || timerRemainingMs <= 0) {
      timerRemainingMs = timerDurationMs;
      timerExpired = false;
      timerLastBeepSec = -1;
    }

    if (mode === 'stop') {
      mode = 'normal';
      htmlEl.setAttribute('data-mode', mode);
    }

    timerRunning = true;
    timerLastFrame = performance.now();
    playBeep(660, 75, 0.06, 'square');
    syncTimerUi();
    cancelAnimationFrame(timerRaf);
    timerRaf = requestAnimationFrame(timerLoop);
  }

  function pauseTimer() {
    timerRunning = false;
    cancelAnimationFrame(timerRaf);
    syncTimerUi();
  }

  function toggleTimerRun() {
    if (timerRunning) pauseTimer();
    else startTimer();
  }

  function resetTimer() {
    cancelAnimationFrame(timerRaf);
    timerRunning = false;
    timerExpired = false;
    timerRemainingMs = timerDurationMs;
    timerLastBeepSec = -1;
    if (mode === 'stop') {
      mode = 'normal';
      htmlEl.setAttribute('data-mode', mode);
    }
    renderTimerDigits(timerRemainingMs);
    syncTimerUi();
  }

  function toggleAppMode() {
    if (appMode === 'clock') {
      appMode = 'timer';
      clearTimeout(secondTimer);
      clearInterval(colonTimer);
      activeDigitsLayer.classList.remove('colon-pulse-off');
      if (mode === 'stop') {
        mode = 'normal';
        frozenTime = null;
        htmlEl.setAttribute('data-mode', mode);
      }
      timerCustomInput.value = formatDurationLabel(timerDurationMs);
      applyLabel();
      renderTimerDigits(timerRemainingMs);
      syncTimerUi();
    } else {
      cancelAnimationFrame(timerRaf);
      timerRunning = false;
      appMode = 'clock';
      applyLabel();
      syncTimerUi();
      lastRenderedSecond = -1;
      tick();
      updateColonBlink();
    }
  }

  function tick() {
    clearTimeout(secondTimer);
    if (appMode === 'timer') return;

    if (prefs._sample) {
      const [sh, sm, ss] = prefs._sample.split(':').map(Number);
      const sampleDate = new Date();
      sampleDate.setHours(sh, sm, ss, 0);
      renderTime(sampleDate);
      return;
    }

    const now = mode === 'stop' && frozenTime ? frozenTime : new Date();
    const sec = now.getSeconds();

    if (sec !== lastRenderedSecond || mode === 'stop') {
      lastRenderedSecond = sec;
      renderTime(now);
      if (prefs.theme === 'auto') applyResolvedTheme();
    }

    const msToNext = 1000 - (Date.now() % 1000) + 8;
    secondTimer = setTimeout(tick, msToNext);
  }

  function updateColonBlink() {
    clearInterval(colonTimer);
    activeDigitsLayer.classList.remove('colon-pulse-off');

    if (appMode === 'timer' || !prefs.blink || mode === 'stop') return;

    const syncPulse = () => {
      const ms = Date.now() % 1000;
      activeDigitsLayer.classList.toggle('colon-pulse-off', ms >= 520);
    };
    syncPulse();
    colonTimer = setInterval(syncPulse, 80);
  }

  // ==========================================================================
  // PREFERENCES, THEME, VIEW & MODE
  // ==========================================================================
  function loadPrefs() {
    let stored = {};
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        for (const [k, val] of Object.entries(parsed)) {
          if (!k.startsWith('_')) stored[k] = val;
        }
      }
    } catch {
      stored = {};
    }

    const params = new URLSearchParams(window.location.search);
    const merged = { ...defaultPrefs, ...stored };

    const t = params.get('theme');
    if (t === 'amber' || t === 'red' || t === 'auto') merged.theme = t;

    const v = params.get('view');
    if (v === '3d') merged.view = '3d';
    if (v === '2d' || v === 'flat') merged.view = '2d';
    if (v === 'iphone') merged.view = 'iphone';
    if (v === 'iphone-v' || v === 'vertical') merged.view = 'iphone-v';

    const l = params.get('label');
    if (l === 'eva' || l === 'military') merged.label = l;

    const b = params.get('blink');
    if (b === '1' || b === 'true') merged.blink = true;
    if (b === '0' || b === 'false') merged.blink = false;

    if (params.get('hud') === '0') {
      htmlEl.classList.add('hud-hidden');
    }

    // Optional fixed sample time (?sample=23:48:23) for exact visual verification
    const sample = params.get('sample');
    if (sample && /^\d{2}:\d{2}:\d{2}$/.test(sample)) {
      merged._sample = sample;
    }

    // Optional emergency timer URL flags (?mode=timer&duration=15&autostart=1)
    if (params.get('mode') === 'timer') {
      merged._startInTimer = true;
    }
    const dur = parseInt(params.get('duration'), 10);
    if (!Number.isNaN(dur) && dur > 0) {
      merged._startDurationSec = Math.min(dur, 99 * 3600);
    }
    if (params.get('autostart') === '1' || params.get('autostart') === 'true') {
      merged._autoStartTimer = true;
    }

    return merged;
  }

  function savePrefs() {
    try {
      const clean = {};
      for (const [k, val] of Object.entries(prefs)) {
        if (!k.startsWith('_')) clean[k] = val;
      }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
    } catch {
      // ignore
    }
  }

  function resolveEffectiveTheme() {
    if (mode === 'racing' || isEmergencyActive()) return 'red';
    if (prefs.theme === 'auto') {
      const h = new Date().getHours();
      return h >= 20 || h < 7 ? 'red' : 'amber';
    }
    return prefs.theme;
  }

  function applyResolvedTheme() {
    const resolved = resolveEffectiveTheme();
    htmlEl.setAttribute('data-theme', resolved);
    document.querySelectorAll('[data-theme-set]').forEach((btn) => {
      const activeKey = (mode === 'racing' || isEmergencyActive()) ? 'red' : prefs.theme;
      btn.classList.toggle('is-active', btn.dataset.themeSet === activeKey);
    });
  }

  function applyView() {
    if (prefs.view === 'flat') prefs.view = '2d';
    if (prefs.view !== '3d' && prefs.view !== '2d' && prefs.view !== 'iphone' && prefs.view !== 'iphone-v') {
      prefs.view = '3d';
    }
    const is2d = prefs.view === '2d';
    const isIphone = prefs.view === 'iphone';
    const isIphoneV = prefs.view === 'iphone-v';
    const isAnyIphone = isIphone || isIphoneV;
    htmlEl.setAttribute('data-view', prefs.view);

    btnViewToggle.textContent = is2d ? '2D VIEW' : '3D VIEW';
    btnViewToggle.classList.toggle('is-active', is2d);
    btnIphoneMode.classList.toggle('is-active', isIphone);
    btnIphoneVMode.classList.toggle('is-active', isIphoneV);

    if (isAnyIphone) {
      internalJpText.textContent = '解除';
      internalJpText.setAttribute('textLength', '172');
      internalEnText.textContent = 'DEACTIVATE';
      internalEnText.setAttribute('textLength', '176');
    } else {
      internalJpText.textContent = '内部';
      internalJpText.setAttribute('textLength', '172');
      internalEnText.textContent = 'INTERNAL';
      internalEnText.setAttribute('textLength', '176');
    }

    fitVirtualFrame();
  }

  function applyLabel() {
    htmlEl.setAttribute('data-label', prefs.label);
    if (appMode === 'timer') {
      // Authentic EVA timer label in Countdown mode
      headerJpText.textContent = '活動限界まで';
      headerJpText.setAttribute('textLength', '294');
      headerEnText.textContent = 'ACTIVE TIME REMAINING:';
      headerEnText.setAttribute('textLength', '792');
      dateBadgeGroup.setAttribute('visibility', 'hidden');
      return;
    }

    if (prefs.label === 'military') {
      headerJpText.textContent = '現在時刻';
      headerJpText.setAttribute('textLength', '210');
      headerEnText.textContent = 'CURRENT MILITARY TIME:';
      headerEnText.setAttribute('textLength', '792');
      dateBadgeGroup.setAttribute('visibility', 'visible');
    } else {
      headerJpText.textContent = '活動限界まで';
      headerJpText.setAttribute('textLength', '294');
      headerEnText.textContent = 'ACTIVE TIME REMAINING:';
      headerEnText.setAttribute('textLength', '792');
      dateBadgeGroup.setAttribute('visibility', 'hidden');
    }
  }

  function applyBlink() {
    btnBlinkToggle.textContent = prefs.blink ? 'BLINK :' : 'SOLID :';
    btnBlinkToggle.classList.toggle('is-active', prefs.blink);
    updateColonBlink();
  }

  function setMode(nextMode) {
    if (appMode === 'timer') {
      if (nextMode === 'stop') {
        if (timerRunning) {
          pauseTimer();
          mode = 'stop';
        } else {
          resetTimer();
          mode = 'stop';
        }
        htmlEl.setAttribute('data-mode', mode);
        syncTimerUi();
        return;
      }

      if (nextMode === 'racing') {
        mode = mode === 'racing' ? 'normal' : 'racing';
      } else {
        mode = nextMode;
      }
      htmlEl.setAttribute('data-mode', mode);
      if (!timerRunning && !timerExpired) startTimer();
      else syncTimerUi();
      return;
    }

    if (nextMode === 'stop') {
      if (mode === 'stop') {
        mode = 'normal';
        frozenTime = null;
      } else {
        mode = 'stop';
        frozenTime = new Date();
      }
    } else if (nextMode === 'racing') {
      // Clicking RACING toggles alert red mode on/off (restores prior theme on off)
      mode = mode === 'racing' ? 'normal' : 'racing';
      frozenTime = null;
    } else {
      mode = nextMode;
      frozenTime = null;
    }

    htmlEl.setAttribute('data-mode', mode);
    pausedBadge.setAttribute('visibility', mode === 'stop' ? 'visible' : 'hidden');
    applyResolvedTheme();

    lastRenderedSecond = -1;
    tick();
    updateColonBlink();
  }

  function cycleTheme() {
    if (mode === 'racing') {
      mode = 'normal';
      htmlEl.setAttribute('data-mode', mode);
    }
    const order = ['amber', 'red', 'auto'];
    prefs.theme = order[(order.indexOf(prefs.theme) + 1) % order.length];
    savePrefs();
    applyResolvedTheme();
  }

  function toggleView() {
    prefs.view = prefs.view === '3d' ? '2d' : '3d';
    savePrefs();
    applyView();
  }

  function toggleIphoneMode() {
    prefs.view = prefs.view === 'iphone' ? '3d' : 'iphone';
    savePrefs();
    applyView();
  }

  function toggleIphoneVMode() {
    prefs.view = prefs.view === 'iphone-v' ? '3d' : 'iphone-v';
    savePrefs();
    applyView();
  }

  function toggleLabel() {
    prefs.label = prefs.label === 'eva' ? 'military' : 'eva';
    savePrefs();
    applyLabel();
  }

  function toggleBlink() {
    prefs.blink = !prefs.blink;
    savePrefs();
    applyBlink();
  }

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }

  function showHud() {
    if (htmlEl.classList.contains('hud-hidden')) return;
    clearTimeout(hudFadeTimer);
    hudDock.classList.add('is-visible');
    hudHint.classList.add('is-visible');
  }

  function hideHud() {
    clearTimeout(hudFadeTimer);
    if (hudDock.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') {
      return;
    }
    hudDock.classList.remove('is-visible');
    hudHint.classList.remove('is-visible');
  }

  function showHudBriefly(duration = 2500) {
    if (htmlEl.classList.contains('hud-hidden')) return;
    hudDock.classList.add('is-visible');
    hudHint.classList.add('is-visible');
    clearTimeout(hudFadeTimer);
    hudFadeTimer = setTimeout(() => {
      if (!hudDock.matches(':hover')) {
        hideHud();
      }
    }, duration);
  }

  function isPointerNearMenu(e) {
    if (hudDock.contains(e.target)) return true;
    const rect = hudDock.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      return (
        e.clientY >= rect.top - 32 &&
        e.clientX >= rect.left - 36 &&
        e.clientX <= rect.right + 36
      );
    }
    return window.innerHeight - e.clientY <= 110;
  }

  function bindEvents() {
    window.addEventListener('resize', fitVirtualFrame);

    document.querySelectorAll('[data-theme-set]').forEach((btn) => {
      btn.addEventListener('click', () => {
        prefs.theme = btn.dataset.themeSet;
        if (mode === 'racing' && prefs.theme !== 'red') {
          mode = 'normal';
          htmlEl.setAttribute('data-mode', mode);
        }
        savePrefs();
        applyResolvedTheme();
        showHudBriefly();
      });
    });

    btnViewToggle.addEventListener('click', () => {
      toggleView();
      showHudBriefly();
    });

    btnIphoneMode.addEventListener('click', () => {
      toggleIphoneMode();
      showHudBriefly();
    });

    btnIphoneVMode.addEventListener('click', () => {
      toggleIphoneVMode();
      showHudBriefly();
    });

    // Clicking DEACTIVATE / 解除 in either iPhone mode disarms active RACING/EMERGENCY alert
    internalBox.addEventListener('click', () => {
      if (prefs.view !== 'iphone' && prefs.view !== 'iphone-v') return;
      if (appMode === 'timer') {
        resetTimer();
        if (mode === 'racing') mode = 'normal';
        htmlEl.setAttribute('data-mode', mode);
        syncTimerUi();
      } else if (mode === 'racing') {
        setMode('normal');
      }
    });

    btnBlinkToggle.addEventListener('click', () => {
      toggleBlink();
      showHudBriefly();
    });

    btnTimerMode.addEventListener('click', () => {
      toggleAppMode();
      showHudBriefly(4000);
    });

    document.querySelectorAll('[data-timer-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sec = parseInt(btn.dataset.timerPreset, 10);
        setTimerDuration(sec * 1000, false);
        showHudBriefly(4000);
      });
    });

    const applyCustomDuration = () => {
      const parsed = parseCustomDuration(timerCustomInput.value);
      if (parsed) {
        setTimerDuration(parsed, false);
      } else {
        timerCustomInput.value = formatDurationLabel(timerDurationMs);
      }
      timerCustomInput.blur();
      showHudBriefly(4000);
    };

    btnTimerSet.addEventListener('click', applyCustomDuration);
    timerCustomInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        applyCustomDuration();
      }
    });

    btnTimerStart.addEventListener('click', () => {
      toggleTimerRun();
      showHudBriefly(3000);
    });

    btnTimerReset.addEventListener('click', () => {
      resetTimer();
      showHudBriefly(3500);
    });

    btnTimerSfx.addEventListener('click', () => {
      timerSfxEnabled = !timerSfxEnabled;
      syncTimerUi();
      showHudBriefly(3000);
    });

    btnFullscreen.addEventListener('click', () => {
      toggleFullscreen();
      showHudBriefly();
    });

    document.addEventListener('fullscreenchange', () => {
      btnFullscreen.classList.toggle('is-active', Boolean(document.fullscreenElement));
      btnFullscreen.textContent = document.fullscreenElement ? 'EXIT' : 'FULL';
    });

    document.querySelectorAll('.eva-btn').forEach((btn) => {
      const action = btn.dataset.action;
      btn.addEventListener('click', () => setMode(action));
      btn.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          setMode(action);
        }
      });
    });

    window.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      const key = e.key.toLowerCase();

      if (key === 't') {
        cycleTheme();
        showHudBriefly();
      } else if (key === 'p') {
        toggleView();
        showHudBriefly();
      } else if (key === 'i') {
        toggleIphoneMode();
        showHudBriefly();
      } else if (key === 'v') {
        toggleIphoneVMode();
        showHudBriefly();
      } else if (key === 'l') {
        toggleLabel();
        showHudBriefly();
      } else if (key === 'c') {
        toggleBlink();
        showHudBriefly();
      } else if (key === 'e') {
        toggleAppMode();
        showHudBriefly(4000);
      } else if (key === 'r' && appMode === 'timer') {
        resetTimer();
        showHudBriefly(3500);
      } else if (key === 'm') {
        timerSfxEnabled = !timerSfxEnabled;
        syncTimerUi();
        showHudBriefly(3000);
      } else if (key === 'f') {
        toggleFullscreen();
      } else if (key === 'h') {
        htmlEl.classList.toggle('hud-hidden');
        if (!htmlEl.classList.contains('hud-hidden')) showHudBriefly();
      } else if (e.code === 'Space') {
        e.preventDefault();
        if (appMode === 'timer') toggleTimerRun();
        else setMode('stop');
      } else if (key === '1') {
        setMode('stop');
      } else if (key === '2') {
        setMode('slow');
      } else if (key === '3') {
        setMode('normal');
      } else if (key === '4') {
        setMode('racing');
      }
    });

    window.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      if (isPointerNearMenu(e)) {
        showHud();
      } else {
        hideHud();
      }
    });

    document.addEventListener('pointerleave', hideHud);
    hudDock.addEventListener('pointerleave', (e) => {
      if (!isPointerNearMenu(e)) hideHud();
    });
    timerCustomInput.addEventListener('blur', () => {
      if (!hudDock.matches(':hover')) hideHud();
    });

    window.addEventListener('touchstart', (e) => {
      if (isPointerNearMenu(e.touches ? e.touches[0] : e)) {
        showHudBriefly(3600);
      } else {
        hideHud();
      }
    }, { passive: true });
  }

  // BOOT
  fitVirtualFrame();
  renderHardwareDetails();
  initDigits();
  applyResolvedTheme();
  applyView();
  applyLabel();
  applyBlink();
  bindEvents();

  if (prefs._startDurationSec) {
    timerDurationMs = prefs._startDurationSec * 1000;
    timerRemainingMs = timerDurationMs;
  }

  if (prefs._startInTimer) {
    appMode = 'timer';
    timerCustomInput.value = formatDurationLabel(timerDurationMs);
    applyLabel();
    renderTimerDigits(timerRemainingMs);
    syncTimerUi();
    if (prefs._autoStartTimer) startTimer();
  } else {
    syncTimerUi();
    tick();
  }
})();

// ==UserScript==
// @name         ZeroButtons: YouTube Fullscreen Gestures v4.0
// @namespace    Violentmonkey Scripts
// @version      4.0
// @description  Gesture-based zoomed to fill, brightness, and volume controls for fullscreen YouTube with zero on-screen buttons
// @match        https://m.youtube.com/*
// @match        https://www.youtube.com/*
// @grant        none
// @run-at       document-idle
// ==/UserScript==

(() => {
  'use strict';

  // Inject custom CSS once for video zoom transitions, HUD badge, and screen dimmer overlay
  function injectStyles() {
    if (document.getElementById('yt-mobile-pinch-css')) return;
    const style = document.createElement('style');
    style.id = 'yt-mobile-pinch-css';
    style.textContent = `
      /* Clip zoomed video overflow inside player containers */
      .html5-video-player, #player-container-id, #player, ytm-player, .player-container {
        overflow: hidden !important;
      }
      /* Disable browser/YouTube vertical pan gestures in fullscreen to prevent "More videos" drawer clashes */
      :fullscreen ytm-watch, :fullscreen .html5-video-player, :fullscreen #player-container-id, :fullscreen #player, :fullscreen ytm-player, :fullscreen .player-container,
      :-webkit-full-screen ytm-watch, :-webkit-full-screen .html5-video-player, :-webkit-full-screen #player-container-id, :-webkit-full-screen #player, :-webkit-full-screen ytm-player, :-webkit-full-screen .player-container {
        touch-action: none !important;
        overscroll-behavior: none !important;
        transform: none !important;
        top: 0px !important;
        left: 0px !important;
      }
      /* Lock underlying SPA page containers in fullscreen so portrait vertical swipes never drag video downward */
      html.yt-fs-scroll-lock, body.yt-fs-scroll-lock, html.yt-fs-scroll-lock ytm-app, html.yt-fs-scroll-lock #page-manager {
        overflow: hidden !important;
        overscroll-behavior: none !important;
      }
      /* Smooth cubic-bezier scale transition when toggling Zoomed to fill */
      .html5-video-container {
        transition: transform 0.22s cubic-bezier(0.2, 0.9, 0.3, 1) !important;
        transform-origin: center center !important;
        width: 100% !important;
        height: 100% !important;
      }
      /* Pin unzoomed inner video container in fullscreen so portrait pinch-drag scripts cannot shrink or translate it */
      :fullscreen .html5-video-container:not(.yt-pinch-filled), :-webkit-full-screen .html5-video-container:not(.yt-pinch-filled) {
        transform: translate(0px, 0px) scale(1) !important;
      }
      /* Apply dynamically calculated aspect-ratio fill multiplier */
      .html5-video-container.yt-pinch-filled {
        transform: scale(var(--yt-fill-scale, 1)) !important;
      }
      /* Centered translucent HUD pill used for mode changes and brightness/volume steps */
      #yt-mobile-zoom-pill {
        position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%);
        background: rgba(15, 15, 15, 0.55); color: #fff;
        font: 500 14px Roboto, Arial, sans-serif; padding: 7px 16px;
        border-radius: 20px; transition: opacity 0.18s ease, border-radius 0.22s ease, transform 0.12s cubic-bezier(0.2, 0.9, 0.3, 1);
        pointer-events: none; z-index: 2147483647;
        opacity: 0; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.4);
      }
      #yt-mobile-zoom-pill.visible { opacity: 1; }
      /* Fullscreen black overlay used to simulate dimming without altering hardware backlight */
      #yt-mobile-dimmer {
        position: fixed; inset: 0; background: #000; opacity: 0;
        pointer-events: none; z-index: 2147483645; transition: opacity 0.16s cubic-bezier(0.22, 1, 0.36, 1);
      }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  // Two-finger pinch zoom state and threshold (in CSS pixels)
  let isZoomedToFill = false, initialPinchDistance = 0, gestureTriggered = false, suppressPinchExitUntil = 0, pillTimeout = null;
  const PINCH_THRESHOLD = 20;

  // Block YouTube's JS pinch-to-exit-fullscreen calls in both page world and Firefox extension Xray sandbox
  ['exitFullscreen', 'webkitExitFullscreen'].forEach((method) => {
    const pageWin = typeof window.wrappedJSObject !== 'undefined' ? window.wrappedJSObject : window;
    const pageDocProto = pageWin.Document && pageWin.Document.prototype;
    const orig = pageDocProto && pageDocProto[method];
    if (typeof orig !== 'function') return;
    try {
      const guard = function (...args) {
        if (initialPinchDistance > 0 || Date.now() < suppressPinchExitUntil) return pageWin.Promise.resolve();
        return orig.apply(this, args);
      };
      const exported = typeof exportFunction === 'function' ? exportFunction(guard, pageWin) : guard;
      pageWin.Object.defineProperty(pageDocProto, method, {
        configurable: true,
        writable: true,
        value: exported
      });
    } catch (_) {}
  });

  // Single-finger swipe state for fullscreen player brightness and volume
  let brightness = 1.0, playerVol = 1.0, swipeMode = null, swipeStartX = 0, swipeStartY = 0, swipeStartVal = 0, lastStepVal = -1;

  // Per-video Web Audio graph cache (prevents duplicate createMediaElementSource errors)
  const audioNodes = new WeakMap();

  // Swipe deadzone (CSS px) and 15-step discrete grid matching Android's media volume notches
  const SWIPE_DEADZONE = 10, TOTAL_STEPS = 15, STEP_SIZE = 1 / TOTAL_STEPS;

  // Snap raw swipe progress to 15 discrete steps with 65% Schmitt-trigger hysteresis to eliminate boundary jitter
  function snapStep(rawVal, currentVal, min, max) {
    const clamped = Math.min(max, Math.max(min, rawVal));
    if (currentVal < 0) return Math.round(clamped * TOTAL_STEPS) / TOTAL_STEPS;
    if (Math.abs(clamped - currentVal) < STEP_SIZE * 0.65) return currentVal;
    return Math.min(max, Math.max(min, Math.round(clamped * TOTAL_STEPS) / TOTAL_STEPS));
  }

  // Locate the currently active, visible HTML5 <video> element on the page
  const getActiveVideo = () => Array.from(document.querySelectorAll('video')).find((v) => v.readyState > 0 && v.offsetWidth > 0) || document.querySelector('video');

  // Locate the inner container element that receives CSS scale() transforms
  const getZoomTarget = (video) => video?.closest('.html5-video-container') || video?.parentElement || null;

  // Check whether the document is currently in native or WebKit fullscreen mode
  const isFullscreen = () => Boolean(document.fullscreenElement || document.webkitFullscreenElement);

  // Measure settled viewport dimensions (prefers visualViewport for bar-collapse accuracy)
  const getViewportWidth = () => Math.round(window.visualViewport?.width || window.innerWidth || document.documentElement.clientWidth || screen.width);
  const getViewportHeight = () => Math.round(window.visualViewport?.height || window.innerHeight || document.documentElement.clientHeight || screen.height);

  // Render centered mode badge and animated 4-corner brackets in fullscreen
  function showFeedback(label, isExpanding, video) {
    injectStyles();
    // Attach overlays inside the active fullscreen element so they remain visible above the video
    const host = document.fullscreenElement || document.webkitFullscreenElement || document.body;

    // Create or reuse the centered HUD pill
    let pill = document.getElementById('yt-mobile-zoom-pill');
    if (!pill) {
      pill = document.createElement('div');
      pill.id = 'yt-mobile-zoom-pill';
    }
    if (pill.parentElement !== host) host.appendChild(pill);

    // Position pill at the exact center of the fullscreen viewport
    pill.textContent = label;
    pill.style.top = '50%';
    pill.style.left = '50%';
    // Morph pill corner radius to match rounded (Zoomed to fill) or sharp (Original) brackets
    pill.style.borderRadius = isExpanding ? '20px' : '5px';
    pill.classList.add('visible');

    // Remove any existing corner indicator overlay before creating fresh animated brackets
    let corners = document.getElementById('yt-mobile-zoom-corners');
    if (corners) corners.remove();

    // Create bounding overlay aligned to the fullscreen viewport
    corners = document.createElement('div');
    corners.id = 'yt-mobile-zoom-corners';
    Object.assign(corners.style, {
      position: 'fixed',
      top: '0px',
      left: '0px',
      width: '100%',
      height: '100%',
      pointerEvents: 'none',
      zIndex: '2147483647'
    });

    // Corner positions, rotation angles, and horizontal slide offsets for outward/inward motion
    const defs = [
      { top: '10px', left: '10px', rot: 0, dx: 22, dy: 0 },
      { top: '10px', right: '10px', rot: 90, dx: -22, dy: 0 },
      { bottom: '10px', right: '10px', rot: 180, dx: -22, dy: 0 },
      { bottom: '10px', left: '10px', rot: 270, dx: 22, dy: 0 }
    ];

    defs.forEach((d) => {
      const size = '28px';
      const wrap = document.createElement('div');
      Object.assign(wrap.style, {
        position: 'absolute', width: size, height: size,
        filter: 'drop-shadow(0 1px 3px rgba(0,0,0,0.65))',
        top: d.top || 'auto', bottom: d.bottom || 'auto', left: d.left || 'auto', right: d.right || 'auto'
      });

      // Draw L-shaped corner stroke with rounded or sharp inner radius
      const arc = document.createElement('div');
      Object.assign(arc.style, {
        position: 'absolute', top: '0', left: '0', width: size, height: size,
        boxSizing: 'border-box',
        borderTop: '3.5px solid #ffffff',
        borderLeft: '3.5px solid #ffffff',
        borderTopLeftRadius: isExpanding ? '24px' : '5px'
      });

      // Circular end-caps to smooth the open ends of each corner line
      const capTop = document.createElement('div');
      Object.assign(capTop.style, {
        position: 'absolute', top: '0', right: '-1.5px', width: '3.5px', height: '3.5px',
        borderRadius: '50%', background: '#ffffff'
      });
      const capLeft = document.createElement('div');
      Object.assign(capLeft.style, {
        position: 'absolute', bottom: '-1.5px', left: '0', width: '3.5px', height: '3.5px',
        borderRadius: '50%', background: '#ffffff'
      });

      wrap.append(arc, capTop, capLeft);

      // Animate brackets outward when expanding to Zoomed to fill, or inward when returning to Original
      const fromT = isExpanding ? `translate(${d.dx}px, ${d.dy}px) rotate(${d.rot}deg)` : `translate(0px, 0px) rotate(${d.rot}deg)`;
      const toT = isExpanding ? `translate(0px, 0px) rotate(${d.rot}deg)` : `translate(${d.dx}px, ${d.dy}px) rotate(${d.rot}deg)`;
      wrap.animate([{ transform: fromT }, { transform: toT }], { duration: 260, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)', fill: 'forwards' });
      corners.appendChild(wrap);
    });

    host.appendChild(corners);

    // Auto-hide pill and remove corner brackets after 1.2s
    clearTimeout(pillTimeout);
    pillTimeout = setTimeout(() => {
      pill.classList.remove('visible');
      if (corners) corners.remove();
    }, 1200);
  }

  // Route audio through Web Audio GainNode with a perceptual curve (p = 1.35) so YouTube cannot override volume or lock mute
  function applyPlayerVolume(video, level) {
    if (!video) return;
    playerVol = level;
    // Apply mild power curve so loudness steps sound perceptually uniform even at low system volume
    const perceptualGain = level <= 0 ? 0 : Math.pow(level, 1.35);
    try {
      let node = audioNodes.get(video);
      if (!node) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          const src = ctx.createMediaElementSource(video);
          const gain = ctx.createGain();
          src.connect(gain);
          gain.connect(ctx.destination);
          node = { ctx, gain };
          audioNodes.set(video, node);
        }
      }
      if (node) {
        if (node.ctx.state === 'suspended') node.ctx.resume();
        node.gain.gain.setValueAtTime(perceptualGain, node.ctx.currentTime);
        // Keep underlying <video> volume at 1.0 while GainNode controls output level
        video.volume = 1.0;
        return;
      }
    } catch (_) {}
    // Fallback to standard HTMLMediaElement volume if AudioContext is restricted
    video.volume = perceptualGain;
  }

  // Sync black screen dimmer opacity with current brightness level (active only in fullscreen)
  function updateBrightnessOverlay() {
    const host = document.fullscreenElement || document.webkitFullscreenElement || document.body;
    let dimmer = document.getElementById('yt-mobile-dimmer');
    if (!dimmer) { dimmer = document.createElement('div'); dimmer.id = 'yt-mobile-dimmer'; }
    if (dimmer.parentElement !== host) host.appendChild(dimmer);
    dimmer.style.opacity = isFullscreen() ? (1 - brightness).toFixed(2) : '0';
  }

  // Show centered HUD status pill with a subtle scale pulse on each brightness/volume notch
  function showHudPill(icon, text) {
    injectStyles();
    const host = document.fullscreenElement || document.webkitFullscreenElement || document.body;
    let pill = document.getElementById('yt-mobile-zoom-pill');
    if (!pill) { pill = document.createElement('div'); pill.id = 'yt-mobile-zoom-pill'; }
    if (pill.parentElement !== host) host.appendChild(pill);

    // Clear corner brackets if switching directly from pinch zoom to brightness/volume swipe
    const corners = document.getElementById('yt-mobile-zoom-corners');
    if (corners) corners.remove();

    pill.textContent = `${icon} ${text}`;
    pill.style.top = '50%';
    pill.style.left = '50%';
    pill.style.borderRadius = '20px';
    pill.style.transform = 'translate(-50%, -50%) scale(1.04)';
    pill.classList.add('visible');
    requestAnimationFrame(() => { pill.style.transform = 'translate(-50%, -50%) scale(1)'; });

    clearTimeout(pillTimeout);
    pillTimeout = setTimeout(() => pill.classList.remove('visible'), 950);
  }

  // Compute scale multiplier required to eliminate letterbox/pillarbox bars for the fullscreen viewport & video aspect ratio
  function calculateFillScale(video) {
    if (!video || !video.videoWidth || !video.videoHeight) return 1.33;
    const containerRatio = getViewportWidth() / getViewportHeight();
    const videoRatio = video.videoWidth / video.videoHeight;
    const ratio = containerRatio > videoRatio ? containerRatio / videoRatio : videoRatio / containerRatio;
    return Math.max(ratio, 1.05);
  }

  // Write exact aspect-ratio pixel dimensions onto <video> (avoids 100%/object-fit GeckoView black screens)
  function fitVideoToBox(video, boxW, boxH) {
    if (!video || !video.videoWidth || !video.videoHeight || !boxW || !boxH) return false;
    const videoRatio = video.videoWidth / video.videoHeight;
    const boxRatio = boxW / boxH;
    let targetW, targetH;
    if (videoRatio < boxRatio) {
      targetH = Math.round(boxH);
      targetW = Math.round(boxH * videoRatio);
    } else {
      targetW = Math.round(boxW);
      targetH = Math.round(boxW / videoRatio);
    }
    const targetLeft = Math.round((boxW - targetW) / 2);
    const targetTop = Math.round((boxH - targetH) / 2);

    const curW = parseFloat(video.style.width) || video.offsetWidth;
    const curH = parseFloat(video.style.height) || video.offsetHeight;
    const curLeft = parseFloat(video.style.left) || 0;
    const curTop = parseFloat(video.style.top) || 0;

    if (Math.abs(curW - targetW) > 4 || Math.abs(curH - targetH) > 4 || Math.abs(curLeft - targetLeft) > 4 || Math.abs(curTop - targetTop) > 4) {
      video.style.width = `${targetW}px`;
      video.style.height = `${targetH}px`;
      video.style.left = `${targetLeft}px`;
      video.style.top = `${targetTop}px`;
      return true;
    }
    return false;
  }

  // Correct stale inline pixel dimensions on vertical watch videos during GeckoView's async fullscreen transition
  function syncFullscreenVideoBox() {
    if (!isFullscreen() || location.pathname.startsWith('/shorts/')) return;
    const video = getActiveVideo();
    fitVideoToBox(video, getViewportWidth(), getViewportHeight());
    if (isZoomedToFill && video) {
      const target = getZoomTarget(video);
      if (target) target.style.setProperty('--yt-fill-scale', calculateFillScale(video).toFixed(4));
    }
  }

  // Toggle Zoomed to fill CSS class and trigger visual feedback
  function setZoomState(video, fill) {
    const target = getZoomTarget(video);
    if (!video || !target) return;
    injectStyles();
    isZoomedToFill = fill;
    if (isZoomedToFill) {
      target.style.setProperty('--yt-fill-scale', calculateFillScale(video).toFixed(4));
      target.classList.add('yt-pinch-filled');
      showFeedback('Zoomed', true, video);
    } else {
      target.classList.remove('yt-pinch-filled');
      showFeedback('Original', false, video);
    }
  }

  // Euclidean distance (in CSS px) between two touch points
  const getTouchDistance = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);

  // Check whether touch/pointer started on YouTube's seek bar, sliders, or player buttons so scrubbing & taps pass through
  function isInteractiveControl(target) {
    if (!(target instanceof Element)) return false;
    return Boolean(target.closest(
      'ytm-progress-bar, .ytp-progress-bar, .ytp-scrubber-container, [role="slider"], button, a, input, ' +
      '.ytm-custom-control, .player-controls-bottom, .ytp-chrome-bottom, .ytp-settings-menu, ytm-bottom-sheet-renderer'
    ));
  }

  injectStyles();

  // Initialize 2-finger pinch or 1-finger swipe tracking (active in fullscreen mode only)
  document.addEventListener('touchstart', (e) => {
    if (!isFullscreen()) { swipeMode = 'locked-out'; initialPinchDistance = 0; return; }
    if (e.touches.length === 2) {
      const video = getActiveVideo();
      if (!video) return;
      if (e.cancelable) e.preventDefault();
      e.stopImmediatePropagation();
      suppressPinchExitUntil = Date.now() + 450;
      initialPinchDistance = getTouchDistance(e.touches);
      gestureTriggered = false;
      swipeMode = 'locked-out';
    } else if (e.touches.length === 1) {
      const video = getActiveVideo();
      if (!video || isInteractiveControl(e.target)) { swipeMode = 'locked-out'; return; }
      swipeMode = null;
      lastStepVal = -1;
      swipeStartX = e.touches[0].clientX;
      swipeStartY = e.touches[0].clientY;
    }
  }, { passive: false, capture: true });

  // Intercept pointer move/up only after a vertical brightness/volume swipe locks in (keeps seek bar scrubbing intact)
  ['pointermove', 'pointerup'].forEach((evt) => {
    document.addEventListener(evt, (e) => {
      if (isFullscreen() && (swipeMode === 'brightness' || swipeMode === 'volume')) {
        e.stopImmediatePropagation();
      }
    }, { capture: true });
  });

  // Process ongoing 1-finger vertical swipes (brightness/volume) and 2-finger pinch gestures (zoom)
  document.addEventListener('touchmove', (e) => {
    // Handle single-finger vertical swipe in fullscreen
    if (e.touches.length === 1 && swipeMode !== 'locked-out') {
      const video = getActiveVideo();
      if (!video) return;
      const dx = e.touches[0].clientX - swipeStartX, dy = e.touches[0].clientY - swipeStartY;

      // Lock axis after passing deadzone: vertical triggers brightness/volume, horizontal locks out
      if (!swipeMode) {
        if (Math.hypot(dx, dy) < SWIPE_DEADZONE) return;
        if (Math.abs(dy) > Math.abs(dx)) {
          const isLeftHalf = swipeStartX < getViewportWidth() / 2;
          swipeMode = isLeftHalf ? 'brightness' : 'volume';
          swipeStartY = e.touches[0].clientY;
          swipeStartVal = isLeftHalf ? brightness : playerVol;
          // Cancel YouTube's pending Hold-to-2x-speed timer once a vertical swipe locks in
          if (e.target instanceof Element) {
            try { e.target.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, cancelable: true })); } catch (_) {}
            try { e.target.dispatchEvent(new TouchEvent('touchcancel', { bubbles: true, cancelable: true })); } catch (_) {}
          }
        } else { swipeMode = 'locked-out'; return; }
      }

      if (e.cancelable) e.preventDefault();
      e.stopImmediatePropagation();

      // Full-sweep drag distance: 45% of screen height (165px min on compact phones, 240px max on large tablets)
      const sensitivity = Math.min(240, Math.max(getViewportHeight() * 0.45, 165));
      const rawVal = swipeStartVal + (swipeStartY - e.touches[0].clientY) / sensitivity;

      if (swipeMode === 'brightness') {
        const stepped = snapStep(rawVal, lastStepVal, STEP_SIZE, 1.0);
        if (stepped !== lastStepVal) {
          lastStepVal = stepped;
          brightness = stepped;
          updateBrightnessOverlay();
          showHudPill('☀', `Player Brightness: ${Math.round(brightness * 100)}%`);
        }
      } else if (swipeMode === 'volume') {
        const stepped = snapStep(rawVal, lastStepVal, 0, 1.0);
        if (stepped !== lastStepVal) {
          lastStepVal = stepped;
          applyPlayerVolume(video, stepped);
          const pct = Math.round(stepped * 100);
          showHudPill(pct === 0 ? '🔇' : '🔊', pct === 0 ? 'Player Muted' : `Player Volume: ${pct}%`);
        }
      }
      return;
    }

    // Handle two-finger pinch-out / pinch-in gesture
    if (!isFullscreen() || e.touches.length !== 2 || initialPinchDistance === 0) return;
    const video = getActiveVideo();
    if (!video) return;
    if (e.cancelable) e.preventDefault();
    e.stopImmediatePropagation();
    suppressPinchExitUntil = Date.now() + 450;
    if (gestureTriggered) return;
    const delta = getTouchDistance(e.touches) - initialPinchDistance;
    if (delta > PINCH_THRESHOLD && !isZoomedToFill) { gestureTriggered = true; setZoomState(video, true); }
    else if (delta < -PINCH_THRESHOLD && isZoomedToFill) { gestureTriggered = true; setZoomState(video, false); }
  }, { passive: false, capture: true });

  // Reset active gesture tracking when fingers lift off the screen
  document.addEventListener('touchend', (e) => {
    if (swipeMode === 'brightness' || swipeMode === 'volume') e.stopImmediatePropagation();
    if (e.touches.length === 0) { swipeMode = null; lastStepVal = -1; }
    if (e.touches.length < 2) {
      if (initialPinchDistance > 0) suppressPinchExitUntil = Date.now() + 450;
      initialPinchDistance = 0; gestureTriggered = false;
    }
  }, { passive: true, capture: true });

  // Sync scroll lock, dimmer overlay, and fullscreen video dimensions when entering or exiting fullscreen
  let fsSyncTimers = [];
  function handleFullscreenChange() {
    const isFs = isFullscreen();
    document.documentElement.classList.toggle('yt-fs-scroll-lock', isFs);
    if (document.body) document.body.classList.toggle('yt-fs-scroll-lock', isFs);
    updateBrightnessOverlay();

    fsSyncTimers.forEach((id) => clearTimeout(id));
    fsSyncTimers = [];

    if (isFs) {
      [150, 350, 700].forEach((delay) => {
        fsSyncTimers.push(setTimeout(syncFullscreenVideoBox, delay));
      });
    } else {
      // Reset Zoomed to fill cleanly when exiting fullscreen so portrait playback stays untouched
      isZoomedToFill = false;
      document.querySelectorAll('.yt-pinch-filled').forEach((el) => el.classList.remove('yt-pinch-filled'));
      window.dispatchEvent(new Event('resize'));
    }
  }
  document.addEventListener('fullscreenchange', handleFullscreenChange);
  document.addEventListener('webkitfullscreenchange', handleFullscreenChange);

  // Recalculate Zoomed to fill scale factor when rotating in fullscreen
  window.addEventListener('resize', () => {
    if (isFullscreen()) syncFullscreenVideoBox();
    if (!isZoomedToFill) return;
    const video = getActiveVideo(), target = getZoomTarget(video);
    if (video && target) target.style.setProperty('--yt-fill-scale', calculateFillScale(video).toFixed(4));
  });
  if (window.visualViewport) window.visualViewport.addEventListener('resize', () => { if (isFullscreen()) syncFullscreenVideoBox(); });

  // Extract canonical video ID (ignores URL hashes/params opened by settings menus)
  const getVideoKey = () => {
    const u = new URL(location.href);
    if (u.searchParams.has('v')) return u.searchParams.get('v');
    const m = u.pathname.match(/\/(shorts|live|embed)\/([^/?#]+)/);
    return m ? m[2] : u.pathname;
  };

  // Poll for SPA video navigation and reset Zoomed to fill only when a new video loads
  let lastVideoKey = getVideoKey();
  setInterval(() => {
    const currentKey = getVideoKey();
    if (currentKey !== lastVideoKey) {
      lastVideoKey = currentKey;
      isZoomedToFill = false;
      document.querySelectorAll('.yt-pinch-filled').forEach((el) => el.classList.remove('yt-pinch-filled'));
    }
  }, 600);
})();

// ==UserScript==
// @name         YouTube Mobile Pinch-to-Fill v1.1
// @namespace    Violentmonkey Scripts
// @version      1.1
// @description  Pinch out to Zoomed to Fill, pinch in to Original on mobile YouTube
// @match        https://m.youtube.com/*
// @match        https://www.youtube.com/*
// @grant        none
// @run-at       document-idle
// ==/UserScript==

(() => {
  'use strict';

  function injectStyles() {
    if (document.getElementById('yt-mobile-pinch-css')) return;
    const style = document.createElement('style');
    style.id = 'yt-mobile-pinch-css';
    style.textContent = `
      .html5-video-player,
      #player-container-id,
      #player,
      ytm-player,
      .player-container {
        touch-action: pan-x pan-y !important;
        overflow: hidden !important;
      }

      .html5-video-container {
        transition: transform 0.22s cubic-bezier(0.2, 0.9, 0.3, 1) !important;
        transform-origin: center center !important;
        width: 100% !important;
        height: 100% !important;
      }

      .html5-video-container.yt-pinch-filled {
        transform: scale(var(--yt-fill-scale, 1)) !important;
      }

      #yt-mobile-zoom-pill {
        position: fixed;
        top: 28px;
        left: 50%;
        transform: translateX(-50%);
        background: rgba(15, 15, 15, 0.88);
        color: #ffffff;
        font-family: Roboto, Arial, sans-serif;
        font-size: 14px;
        font-weight: 500;
        padding: 7px 16px;
        border-radius: 20px;
        pointer-events: none;
        z-index: 2147483647;
        opacity: 0;
        transition: opacity 0.18s ease;
        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.4);
      }

      #yt-mobile-zoom-pill.visible {
        opacity: 1;
      }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  let isZoomedToFill = false;
  let initialPinchDistance = 0;
  let gestureTriggered = false;
  let pillTimeout = null;

  const PINCH_THRESHOLD = 20;

  function getActiveVideo() {
    const videos = Array.from(document.querySelectorAll('video'));
    return videos.find((v) => v.readyState > 0 && v.offsetWidth > 0) || videos[0] || null;
  }

  function getZoomTarget(video) {
    return video?.closest('.html5-video-container') || video?.parentElement || null;
  }

  function showPill(label) {
    injectStyles();
    // Attach to the active fullscreen element if in fullscreen, otherwise document.body
    const host = document.fullscreenElement || document.webkitFullscreenElement || document.body;
    let pill = document.getElementById('yt-mobile-zoom-pill');

    if (!pill) {
      pill = document.createElement('div');
      pill.id = 'yt-mobile-zoom-pill';
    }

    if (pill.parentElement !== host) {
      host.appendChild(pill);
    }

    pill.textContent = label;
    pill.classList.add('visible');

    clearTimeout(pillTimeout);
    pillTimeout = setTimeout(() => {
      pill.classList.remove('visible');
    }, 1200);
  }

  function calculateFillScale(video) {
    if (!video || !video.videoWidth || !video.videoHeight) return 1.33;

    const player = video.closest('.html5-video-player') || getZoomTarget(video);
    const box = player ? player.getBoundingClientRect() : video.getBoundingClientRect();
    const containerWidth = box.width || window.innerWidth;
    const containerHeight = box.height || window.innerHeight;

    const containerRatio = containerWidth / containerHeight;
    const videoRatio = video.videoWidth / video.videoHeight;

    const ratio = containerRatio > videoRatio
      ? containerRatio / videoRatio
      : videoRatio / containerRatio;

    return Math.max(ratio, 1.05);
  }

  function setZoomState(video, fill) {
    const target = getZoomTarget(video);
    if (!video || !target) return;

    injectStyles();
    isZoomedToFill = fill;

    if (isZoomedToFill) {
      const fillScale = calculateFillScale(video);
      target.style.setProperty('--yt-fill-scale', fillScale.toFixed(4));
      target.classList.add('yt-pinch-filled');
      showPill('Zoomed to fill');
    } else {
      target.classList.remove('yt-pinch-filled');
      showPill('Original');
    }
  }

  function getTouchDistance(touches) {
    return Math.hypot(
      touches[0].clientX - touches[1].clientX,
      touches[0].clientY - touches[1].clientY
    );
  }

  function isTouchOnVideoArea(touch, video) {
    if (!video) return false;
    const rect = video.getBoundingClientRect();
    return (
      touch.clientX >= rect.left - 30 &&
      touch.clientX <= rect.right + 30 &&
      touch.clientY >= rect.top - 30 &&
      touch.clientY <= rect.bottom + 30
    );
  }

  injectStyles();

  document.addEventListener('touchstart', (e) => {
    if (e.touches.length === 2) {
      const video = getActiveVideo();
      if (!video) return;

      if (!isTouchOnVideoArea(e.touches[0], video) && !isTouchOnVideoArea(e.touches[1], video)) {
        return;
      }

      initialPinchDistance = getTouchDistance(e.touches);
      gestureTriggered = false;
    }
  }, { passive: true, capture: true });

  document.addEventListener('touchmove', (e) => {
    if (e.touches.length !== 2 || initialPinchDistance === 0) return;
    const video = getActiveVideo();
    if (!video) return;

    if (e.cancelable) e.preventDefault();
    if (gestureTriggered) return;

    const delta = getTouchDistance(e.touches) - initialPinchDistance;

    if (delta > PINCH_THRESHOLD && !isZoomedToFill) {
      gestureTriggered = true;
      setZoomState(video, true);
    } else if (delta < -PINCH_THRESHOLD && isZoomedToFill) {
      gestureTriggered = true;
      setZoomState(video, false);
    }
  }, { passive: false, capture: true });

  document.addEventListener('touchend', (e) => {
    if (e.touches.length < 2) {
      initialPinchDistance = 0;
      gestureTriggered = false;
    }
  }, { passive: true, capture: true });

  window.addEventListener('resize', () => {
    if (!isZoomedToFill) return;
    const video = getActiveVideo();
    const target = getZoomTarget(video);
    if (video && target) {
      target.style.setProperty('--yt-fill-scale', calculateFillScale(video).toFixed(4));
    }
  });

  let lastUrl = location.href;
  setInterval(() => {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      isZoomedToFill = false;
      document.querySelectorAll('.yt-pinch-filled').forEach((el) => {
        el.classList.remove('yt-pinch-filled');
      });
    }
  }, 600);
})();

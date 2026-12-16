// ==UserScript==
// @name         YouTube vertical video scaling fix (standalone) v1.1
// @namespace    Violentmonkey Scripts
// @version      1.1
// @description  Fixes vertical watch videos rendering in a small offset box in Firefox for Android without causing GeckoView SurfaceView black screens.
// @match        https://m.youtube.com/*
// @match        https://www.youtube.com/*
// @grant        none
// @run-at       document-idle
// ==/UserScript==

(() => {
  'use strict';

  // Check whether the browser is currently in native or WebKit fullscreen mode
  const isFullscreen = () => Boolean(document.fullscreenElement || document.webkitFullscreenElement);

  // Locate the currently active, visible HTML5 <video> element on the page
  const getActiveVideo = () =>
    Array.from(document.querySelectorAll('video')).find((v) => v.readyState > 0 && v.offsetWidth > 0) ||
    document.querySelector('video');

  // Measure settled fullscreen viewport dimensions (prefers visualViewport for split-screen/bar accuracy)
  function getSettledViewportSize() {
    const vv = window.visualViewport;
    const width = Math.round(vv?.width || window.innerWidth || document.documentElement.clientWidth);
    const height = Math.round(vv?.height || window.innerHeight || document.documentElement.clientHeight);
    return { width, height };
  }

  // Compute exact aspect-ratio pixel box (matching YouTube's native math) when YouTube leaves <video> undersized
  function fixStaleVideoPixelBox(video) {
    if (!isFullscreen() || !video || !video.videoWidth || !video.videoHeight) return;

    const { width: vw, height: vh } = getSettledViewportSize();
    if (!vw || !vh) return;

    const videoRatio = video.videoWidth / video.videoHeight;
    const screenRatio = vw / vh;

    let targetW, targetH;
    if (videoRatio < screenRatio) {
      targetH = vh;
      targetW = Math.round(vh * videoRatio);
    } else {
      targetW = vw;
      targetH = Math.round(vw / videoRatio);
    }

    const targetLeft = Math.round((vw - targetW) / 2);
    const targetTop = Math.round((vh - targetH) / 2);

    const curW = parseFloat(video.style.width) || video.offsetWidth;
    const curH = parseFloat(video.style.height) || video.offsetHeight;
    const curLeft = parseFloat(video.style.left) || 0;
    const curTop = parseFloat(video.style.top) || 0;

    const isStale =
      Math.abs(curW - targetW) > 4 ||
      Math.abs(curH - targetH) > 4 ||
      Math.abs(curLeft - targetLeft) > 4 ||
      Math.abs(curTop - targetTop) > 4;

    if (isStale) {
      // Apply exact pixel coordinates without 100% or object-fit overrides so GeckoView's SurfaceView stays synced
      video.style.width = `${targetW}px`;
      video.style.height = `${targetH}px`;
      video.style.left = `${targetLeft}px`;
      video.style.top = `${targetTop}px`;
    }
  }

  // Trigger YouTube's internal resize handler once GeckoView finishes hiding toolbars/system bars, then verify pixel box
  let resizeTimers = [];
  function scheduleSettledResize() {
    resizeTimers.forEach((id) => clearTimeout(id));
    resizeTimers = [];

    if (!isFullscreen()) return;

    [150, 350, 700].forEach((delay) => {
      const id = setTimeout(() => {
        if (!isFullscreen()) return;
        window.dispatchEvent(new Event('resize'));
        const video = getActiveVideo();
        fixStaleVideoPixelBox(video);
      }, delay);
      resizeTimers.push(id);
    });
  }

  // React immediately when entering or exiting fullscreen
  ['fullscreenchange', 'webkitfullscreenchange'].forEach((evt) => {
    document.addEventListener(evt, scheduleSettledResize);
  });

  // Re-sync when GeckoView's visualViewport finishes resizing (e.g., bar collapse or split-screen change)
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', () => {
      if (isFullscreen()) {
        const video = getActiveVideo();
        fixStaleVideoPixelBox(video);
      }
    });
  }
})();

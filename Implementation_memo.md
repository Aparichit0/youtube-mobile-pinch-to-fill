# ZeroButtons: YouTube Fullscreen Gestures — Engineering Post-Mortem & Specification (v4.0 Release)

## 1. Platform Sandbox & Engine Limitations

### A. Browser Sandbox vs. Android Hardware Controls
* **Limitation:** Userscripts run inside an isolated web sandbox and cannot read or change Android's native `AudioManager` volume or `Settings.System.SCREEN_BRIGHTNESS` backlight.
* **Resolution:** Labeled HUD pills explicitly as `Player Brightness` (`7%`–`100%`) and `Player Volume` (`Player Muted` at `0%` up to `100%`) across 15 discrete steps (`TOTAL_STEPS = 15`), using a fixed black overlay (`#yt-mobile-dimmer`) for dimming and a Web Audio `GainNode` (`Math.pow(level, 1.35)`) for perceptual volume scaling.

### B. Android Split-Screen & GeckoView Fullscreen Window Metrics (`Bug 10` — Deferred / Engine Bug)
* **Limitation:** In Android split-screen mode, Firefox for Android (GeckoView) reports the **full physical display dimensions** (`screen.width` × `screen.height`) across `window.innerWidth`, `window.innerHeight`, `document.documentElement.clientWidth/Height`, and `window.visualViewport` upon entering fullscreen, ignoring Android's split-screen divider.
* **Why Full Split-Screen Containment Is Deferred:** YouTube's native fullscreen UI (`▶` play button, seek bar, captions) positions itself against GeckoView's full-display `:fullscreen` top layer. Mutating inline `width`/`height` on `document.fullscreenElement` or `.html5-video-player` breaks non-fullscreen exit layout (`v3.63`), while off-center `<video>` placement (`top: 0px`) inside square split panes causes `transform-origin: center center` scaling to leave bottom/side black borders.
* **Future Investigation Idea:** Testing a delayed/keyboard-inset-style `visualViewport` recalculation timer in a future branch before deciding whether to permanently document split-screen fullscreen as an upstream GeckoView limitation.

### C. GeckoView Two-Finger Pinch Exit & OS Edge Gestures
* **Limitation:** Android's OS `InputDispatcher` intercepts edge swipes (status bar pull-down, system back gesture) before Firefox sees `touchstart`, and GeckoView's APZ compositor can occasionally trigger native pinch-exit on split-screen vertical videos when two fingers land asynchronously.
* **Resolution:** Isolating two-finger `touchstart` and `touchmove` in `{ passive: false, capture: true }` (`e.preventDefault()` + `e.stopImmediatePropagation()`) suppresses native pinch-exit in normal fullscreen while keeping single-finger `touchstart` passive.

### D. Dual Web Watch Player Architectures (`m.` vs. `www.`)
* **Two Distinct Watch Players (Excluding Shorts `/shorts/`):**
  1. **Mobile Web Player (`m.` subdomain — `ytm-watch` / `ytm-player`):**
     * **Horizontal Fullscreen:** Works completely with `v3.8` (no native pinch-exit exists in horizontal mode; all ZeroButtons gestures and "More videos" drawer blocks work).
     * **Vertical Fullscreen:** Injects an extra portrait-fullscreen layer containing a native **2-finger pinch-in / pinch-out fullscreen exit** handler (**Resolved in `v3.87` / `v3.9` for userscripts and `v4.0` for Firefox WebExtensions via `wrappedJSObject` / `exportFunction` `Document.prototype.exitFullscreen` guard**) and suffers from undersized portrait video framing (**Resolved via `Bug 8` & standalone `youtube-vertical-video-scaling-fix.user.js` v1.1**).
     * **Long-Press:** Supports native **Hold-to-2x-speed** (`> 500ms` stationary press) (**Resolved / Preserved**).
     * **Single-Tap Behavior:** Tapping the video toggles the on-screen player controls overlay rather than playing/pausing directly (**Open — Priority 3**).
     * **Single-Finger Swipe-Down-to-Exit:** Constrained to a harmless micro-bounce via `v3.8` scroll/container lock (**Resolved**).
  2. **Desktop Web Player (`www.` subdomain — `ytd-watch-flexy` / `#movie_player`):**
     * **Sticky Host Behavior:** Enabling Desktop Mode redirects from the `m.` subdomain to the `www.` subdomain, and disabling Desktop Mode leaves the URL and player on `www.` until manually edited.
     * **Vertical Fullscreen Framing:** Does **not** suffer from the undersized vertical video fullscreen scaling bug (verified across multiple trials with all scripts disabled) (**Not Present / Native**).
     * **2-Finger Pinch-to-Exit Fullscreen:** Does **not** trigger fullscreen exit on either horizontal or vertical videos (**Resolved / Not Present**).
     * **Single-Finger Swipe-Down-to-Exit Fullscreen:** Already blocked by ZeroButtons' fullscreen container/scroll lock (**Resolved**).
     * **Single-Tap Play/Pause vs. Slider Release Conflict:** Natively toggles play/pause when tapping the player video area (excluding bottom player controls and letterbox/pillarbox black border areas—even when extended via `Zoomed to fill`—in both fullscreen and non-fullscreen), **but** releasing a vertical brightness/volume drag frequently triggers this play/pause `click` on `www.` (`v3.8` and `v3.87` / `v3.9`) (**Open — Priority 1**).
     * **Long-Press (`contextmenu` Popup vs. Hold-to-2x-Speed):** Lacks native Hold-to-2x-speed; holding down opens YouTube's desktop context popup (`Loop`, `Copy video URL`, `Copy video URL at current time`, `Copy embed code`, `Copy debug info`, `Troubleshoot playback issue`, `Stats for nerds`) (**Open — Priority 2**).

### E. Firefox WebExtension Xray Wrapper Sandbox (`content.js` vs. `@grant none`)
* **Limitation:** Unlike Violentmonkey `@grant none` (which injects directly into the page's main JS world), Firefox WebExtension content scripts execute in an isolated Xray wrapper compartment (`wrappedJSObject`). Overriding `Document.prototype` or `HTMLMediaElement.prototype` directly in the isolated compartment does not intercept calls made by YouTube's page scripts.
* **Resolution (`v4.0+`):**
  1. Bridge main-world prototypes using `const pageWin = typeof window.wrappedJSObject !== 'undefined' ? window.wrappedJSObject : window;` and `exportFunction(fn, pageWin)` when defining prototype guards (`exitFullscreen`, `webkitExitFullscreen`, `play`, `pause`)—requiring **zero extra manifest permissions**.
  2. In `manifest.json` (`manifest_version: 3`), optionally include `"world": "MAIN"` inside `content_scripts` alongside `matches` for both `m.` and `www.` YouTube hosts (`strict_min_version: "142.0"`).

---

## 2. Native YouTube & Firefox Behaviors Overridden vs. Preserved

### Behaviors Explicitly Overridden
1. **YouTube Swipe-Up `"More Videos"` Drawer (`Bug 2`):** Blocked in fullscreen via `touch-action: none !important` on `:fullscreen` player containers and `e.stopImmediatePropagation()` during active vertical `touchmove` / `pointermove` / `pointerup` / `touchend` drags.
2. **YouTube `volumechange` Lock & Mute Desync (`Bug 5`):** Bypassed by routing `<video>` through a cached Web Audio `AudioContext → MediaElementSource → GainNode` graph while leaving `video.volume = 1.0` and never mutating `video.muted`.
3. **YouTube Hold-to-2x-Speed Timer Collision (`v3.72`–`v3.73`):** Preserved on stationary holds (`< 10px`) by keeping single-finger `touchstart` passive (`{ passive: true }`), and cleanly cancelled on vertical swipes (`> 10px`) by dispatching synthetic `PointerEvent('pointercancel')` + `TouchEvent('touchcancel')` when `swipeMode` locks onto `brightness` or `volume`.
4. **YouTube Stale Inline Pixel Box on Vertical Fullscreen (`Bug 8`):** Overridden across GeckoView's async toolbar-collapse window (`150ms`, `350ms`, `700ms` after `fullscreenchange` + `visualViewport` `resize`) by writing exact aspect-ratio pixel dimensions (`fitVideoToBox`) onto `<video class="html5-main-video">` without `100%` or `object-fit: contain` (which desyncs GeckoView's hardware `SurfaceView` and causes black screens).
5. **YouTube Swipe-Down-to-Exit Player Shift (`Bug 7`):** Constrained by locking `transform: none !important; top: 0px !important; left: 0px !important;` on `:fullscreen` outer containers and locking `overflow: hidden !important; overscroll-behavior: none !important;` on `html`, `body`, `ytm-app`, and `#page-manager` via `.yt-fs-scroll-lock`, turning downward drag on vertical videos into a harmless micro-bounce that snaps right back.

### Native Behaviors Explicitly Preserved
* **Non-Fullscreen Portrait Browsing (`v3.69+`):** ZeroButtons runs strictly in fullscreen (`isFullscreen()`), leaving portrait scrolling, portrait playback, and YouTube's swipe-up-to-enter-fullscreen untouched.
* **Seek-Bar Scrubbing & Player Buttons (`Bug 6`):** Excluded via `isInteractiveControl(e.target)` on `touchstart` and scoped `pointermove`/`pointerup` interception.
* **Single-Tap Controls, Double-Tap Seeking (`±10s`), & Hold-to-2x-Speed:** Preserved by never calling `e.preventDefault()` or `e.stopImmediatePropagation()` on single-finger `touchstart`.
* **YouTube Shorts (`/shorts/`):** Excluded from `syncFullscreenVideoBox()` so Shorts keep their native full-bleed player layout.

## 3. Complete Bug Resolution Log (`Bugs 1–13`)

* **Bug 1 — 4-Corner Brackets Invisible or Misaligned *(Resolved)*:**
  * *Cause:* Appending overlays to `document.body` clipped them outside `document.fullscreenElement`'s top layer, while `overflow: hidden` on `.html5-video-player` clipped inner overlays.
  * *Fix:* Dynamically mounted `#yt-mobile-zoom-pill`, `#yt-mobile-zoom-corners`, and `#yt-mobile-dimmer` onto `document.fullscreenElement || document.webkitFullscreenElement || document.body`, rendering 4 rotated L-brackets with morphed radii (`24px` vs `5px`), circular end-caps, and Web Animations API slide transitions.
* **Bug 2 — YouTube Swipe-Up `"More Videos"` Drawer Clash *(Resolved)*:**
  * *Cause:* YouTube's player listeners intercepted upward drags in fullscreen to open the recommendation sheet.
  * *Fix:* Applied `touch-action: none !important` on `:fullscreen` player containers and `e.stopImmediatePropagation()` on active vertical `touchmove` / `touchend` / `pointermove` / `pointerup` events.
* **Bug 3 — Zoom Mode Resetting on Settings Menu Open *(Resolved)*:**
  * *Cause:* Polling `location.href` treated `#bottom-sheet` hash changes from the player gear icon as a new video navigation.
  * *Fix:* Extracted canonical video IDs (`?v=` or `/shorts|live|embed/<id>`) in `getVideoKey()`, ignoring URL hashes.
* **Bug 4 — Step Boundary Jitter & Drag Sensitivity *(Resolved)*:**
  * *Cause:* Pure `Math.round()` flickered near step midpoints, and raw screen height scaling felt inconsistent across devices.
  * *Fix:* Applied 65% Schmitt-trigger hysteresis (`Math.abs(clamped - currentVal) < STEP_SIZE * 0.65`) across 15 steps and clamped full-sweep drag distance to `Math.min(240, Math.max(getViewportHeight() * 0.45, 165))`.
* **Bug 5 — Audio Lockup & Mute Desync *(Resolved)*:**
  * *Cause:* YouTube resets `video.volume = 1.0` on `volumechange` and desynchronizes internal audio routing when `video.muted = true` is toggled.
  * *Fix:* Routed `<video>` through a cached Web Audio `GainNode` (`WeakMap` per video) with a `1.35` perceptual power curve, keeping `video.volume = 1.0` and never setting `video.muted = true`.
* **Bug 6 — Seek Bar & Player Controls Unresponsive *(Resolved in v3.6)*:**
  * *Cause:* Unconditional `pointerdown` capture trapping killed YouTube's Pointer-Event scrubber before horizontal lock-out ran.
  * *Fix:* Removed `pointerdown` interception, added `isInteractiveControl(e.target)` on `touchstart`, and scoped `pointermove` / `pointerup` blocking strictly to active vertical swipes.
* **Bug 7 — Downward Video Shift on Vertical Swipes *(Resolved in v3.72–v3.73)*:**
  * *Cause:* YouTube's portrait fullscreen swipe-down-to-exit handler translated outer player containers downward during the initial 10px deadzone before `touchmove` took over, and holding still triggered `2x` speed during vertical drags.
  * *Fix:* Locked `transform: none !important; top: 0px !important; left: 0px !important;` on `:fullscreen` outer containers, added `.yt-fs-scroll-lock` to `html`, `body`, `ytm-app`, and `#page-manager`, and dispatched `pointercancel` + `touchcancel` on `swipeMode` lock-in so vertical swipes produce at most a harmless micro-bounce without triggering `2x` speed.
* **Bug 8 — Vertical Videos Shrinking in Fullscreen *(Resolved in v3.67–v3.68 & Standalone v1.1)*:**
  * *Cause:* On the `m.` subdomain, GeckoView fires `fullscreenchange` before finishing toolbar collapse on same-orientation vertical videos, causing YouTube to write stale inline pixel boxes onto `<video>`, while `calculateFillScale()` initially read the `0ms` pre-fullscreen box (`~3.15x` over-zoom). (Verified absent on the `www.` subdomain.)
  * *Fix:* Implemented `fitVideoToBox()` + `syncFullscreenVideoBox()` (`150ms`, `350ms`, `700ms` + `visualViewport` `resize`) using exact aspect-ratio pixels and settled `getViewportWidth() / getViewportHeight()` ratios; also published as standalone `youtube-vertical-video-scaling-fix.user.js` (`v1.1`) on GitHub.
* **Bug 9 — Zoom Mode Terminology (`Zoomed to fill` / `Zoomed` Pill) *(Resolved in v3.74)*:**
  * *Fix:* Standardized on **`Zoomed to fill`** for the feature name (`@description`, `README.md`, and code comments) and **`Zoomed`** (`↔ Original`) for the centered HUD pill badge across both horizontal and vertical videos.
* **Bug 10 — Android Split-Screen Fullscreen Overflow *(Deferred / Known GeckoView Limitation)*:**
  * *Cause:* GeckoView reports full physical display dimensions (`screen.width` × `screen.height`) in split-screen fullscreen and positions `<video>` off-center (`top: 0px`), causing spillover behind the adjacent split-screen app.
  * *Status:* Moved to **lowest priority (Priority 5)** since ZeroButtons does not yet claim split-screen compatibility; normal fullscreen and portrait playback are prioritized.
* **Bug 11 — Vertical Fullscreen Pinch-to-Exit on Mobile Web (`m.` subdomain) *(Resolved in v3.87 / v3.9 & Extension v4.0)*:**
  * *Cause:* YouTube's `m.` vertical fullscreen player called `document.exitFullscreen()` directly from JS upon fast 2-finger pinches (`< 500ms`, before Hold-to-2x-speed engaged); in Firefox WebExtensions, Xray isolation initially prevented `Document.prototype` patching from reaching the page context.
  * *Fix:* Wrapped `Document.prototype.exitFullscreen` / `webkitExitFullscreen` via `window.wrappedJSObject` + `exportFunction` (`v4.0`) to ignore calls while `initialPinchDistance > 0` or within `450ms` of a 2-finger pinch (`suppressPinchExitUntil`), preserving 1-finger exit-fullscreen button taps; also pinned `:fullscreen ytm-watch` and `:fullscreen .html5-video-container:not(.yt-pinch-filled)` to `scale(1)`.
* **Bug 12 — Brightness/Volume Slider Release Triggers Play/Pause on Desktop Web (`www.` subdomain) *(Open — Priority 1)*:**
  * *Cause:* On `www.` (`#movie_player`), lifting a finger after a 1-finger vertical brightness/volume swipe dispatches a trailing synthetic `click` event inside `.html5-video-player`, accidentally toggling play/pause almost every other drag in `v3.8` and slightly more frequently in `v3.87` (`v3.9`).
* **Bug 13 — Missing Hold-to-2x-Speed & Long-Press Context Menu Popup on Desktop Web (`www.` subdomain) *(Open — Priority 2)*:**
  * *Status by Site:* **Resolved / Native on `m.` subdomain** (native Hold-to-2x-speed works cleanly in fullscreen); **Open on `www.` subdomain** (long-pressing triggers the desktop player's `contextmenu` popup instead of `2x` playback).

## 4. Failed Attempts & Side Effects Log (`v1.0` – `v4.0`)

1. **CSS `width: 100%; height: 100%; object-fit: contain` on `<video>` (`v1.0`):**
   * *Side Effect:* Caused a black screen with audio only in Firefox for Android because GeckoView's hardware `MediaCodec` (`SurfaceView`) overlay requires explicit aspect-ratio pixel dimensions (`width: Wpx; height: Hpx; left: Xpx; top: Ypx`).
2. **Mutating Inline `width` / `height` on `document.fullscreenElement` & `.html5-video-player` (`v3.63`):**
   * *Side Effect:* Because `.html5-video-player` is shared between fullscreen and normal portrait `watch` mode, inline pixel dimensions persisted after exiting fullscreen and squashed the portrait player box.
3. **Blanking `video.style.width/height/left/top = ''` on Fullscreen Exit (`v3.65`–`v3.66`):**
   * *Side Effect:* Stripped YouTube's own required inline dimensions from `html5-main-video`, leaving `<video>` un-sized when YouTube skipped synthetic `resize` events. Replaced by scoping ZeroButtons strictly to fullscreen (`v3.69+`) and resetting `.yt-pinch-filled` on exit.
4. **`Math.min(...)` Split-Screen Viewport Heuristics (`v3.61`–`v3.66`):**
   * *Side Effect:* In split-screen fullscreen, GeckoView intermittently reports full display width (`900px`) across all four DOM metrics (`fsRect`, `visualViewport`, `clientWidth`, `innerWidth`) simultaneously—and off-center `<video>` placement (`top: 0px`) inside square split panes causes `transform-origin: center center` scaling to create bottom/side black borders.
5. **Pre-Fullscreen `0ms` `calculateFillScale()` Measurement (`v3.67`):**
   * *Side Effect:* Measured the `16:9` portrait container (`1.77` ratio) before GeckoView finished expanding a `9:16` vertical video to fullscreen (`0.46` ratio), causing `~3.15x` over-zoom on fullscreen re-entry. Fixed in `v3.68+` by reading settled `getViewportWidth() / getViewportHeight()` unconditionally in `syncFullscreenVideoBox()`.
6. **Non-Passive `touchstart` + `e.stopImmediatePropagation()` on 1-Finger Touch (`v3.5`–`v3.71`):**
   * *Side Effect:* Blocked YouTube's long-press timer so **Hold-to-2x-speed** never worked in fullscreen. Fixed in `v3.72`–`v3.73` by keeping 1-finger `touchstart` passive and dispatching `pointercancel` + `touchcancel` only when a vertical swipe locks in past `10px`.
7. **`position: fixed; inset: 0;` on `html` & `body` in Fullscreen (`v3.71`):**
   * *Side Effect:* Unpinned GeckoView's `:fullscreen` viewport anchoring and caused downward shift on any touch drag. Reverted in `v3.72`.
8. **Initial `v3.81` Draft Skipped During Incremental Alignment (`v3.81`):**
   * *Note:* `v3.81` was bypassed without deployment in favor of `v3.82` to maintain strictly incremental version numbering across test builds.
9. **Broadened `isFullscreen()` Bounding-Box Heuristic & `document`-Level Multi-Touch Capture (`v3.82`):**
   * *Side Effect:* Added extra pseudo-fullscreen DOM polling (`getBoundingClientRect` inside `setInterval`) and `document`-level `pointerdown`/`pointermove` capture, which produced zero behavioral change over `v3.8` (`m.` vertical videos still exited fullscreen on pinch, while horizontal videos and `www.` already behaved identically in `v3.8`). Confirmed `v3.8` as the clean baseline for `v3.83` (`window`-level capture + full `wasPinching` lifecycle isolation).
10. **Moving Capture Listeners to `window` + `top: 0px / left: 0px` on `.html5-main-video` (`v3.83`):**
    * *Side Effect:* Moving touch/pointer listeners from `document` to `window` broke brightness/volume sliders and horizontal "More videos" blocking, while adding `.html5-main-video` to the `top: 0px !important; left: 0px !important;` rule shifted `www.` vertical videos flush-left in fullscreen. Reverted cleanly back to `v3.8`.
11. **Non-Passive `touchend` + `pointerdown` Capture Isolation (`v3.85`–`v3.86`):**
    * *Side Effect:* Making `touchend` non-passive and intercepting `pointerdown` broke 1-finger vertical sliders on vertical videos in `v3.85`, and `pointermove` isolation alone in `v3.86` still allowed YouTube's JS to call `document.exitFullscreen()`. Replaced in `v3.87` (`v3.9`) by guarding `Document.prototype.exitFullscreen` directly.
12. **Unverified Post-Drag `click` Suppression Draft (`v3.88`):**
    * *Note:* Drafted a `suppressClickUntil` `click` capture guard after `touchend` to prevent accidental play/pause on `www.`, superseded by `v4.01` (`HTMLMediaElement.prototype.play/pause` + `mouseup`/`click` guard).

## 5. Code Architecture & Collaboration Workflow Rules

* **Canonical Naming & File Alignment:** Both the userscript (`@name ZeroButtons: YouTube Fullscreen Gestures`, repo file `zerobuttons-youtube-fullscreen-gestures.user.js`) and the Firefox Add-on (`manifest.json` `"name": "ZeroButtons: YouTube Fullscreen Gestures"`) share unified branding and versioning (`v4.0+`).
* **Zero External Dependencies (`@grant none` & Extension Xray Bridge):** Self-contained DOM + Web Audio + Web Animations API implementation using `window.wrappedJSObject` + `exportFunction` so the exact same code runs identically in Violentmonkey and Manifest V3 Firefox extension content scripts (`content.js`) without extra permissions.
* **Fullscreen-Only Execution (`isFullscreen()`):** Intercepts touches and applies layout overrides strictly in fullscreen so portrait browsing remains 100% untouched.
* **Granular Inline Comments:** Maintain clear comments above every CSS rule, state variable, helper function, and event phase.
* **Sub-Minor Incremental Versioning (`v4.01`, `v4.02`, ... → `v4.1`):** Use sub-minor increments during Violentmonkey / `.xpi` testing before promoting clean minor versions to GitHub.
* **Chunked Copy-Pastable Outputs (No Mobile Truncation):** Divide any long copy-pastable response—including userscripts, large unified git diffs, and multi-section Markdown files—into small continuous parts (~90–100 lines each). Include one trailing blank line at the end of intermediate parts so pasted blocks join cleanly, and omit any trailing blank line at the end of the final part to avoid clutter.
* **Minimal Unified Git Diffs First (`@@ ... @@` Only):** Present concise `@@ ... @@` diffs without `---`/`+++` headers or cosmetic comment churn before full split code parts.
* **GitHub Commit Summaries Under 50 Characters:** Keep commit titles strictly under **50 characters**, omit extended descriptions for simple/self-explanatory commits (include extended descriptions only when multi-part context is needed), and update `README.md` only when user-facing behavior changes.
* **Preserve Exact YouTube Subdomains (`m.` vs. `www.`):** Always double-check generated `README.md`, `implementation_memo.md`, and userscript blocks to ensure `m.` and `www.` host prefixes are preserved accurately, and explicitly remind the user to verify/edit them manually if any host prefix was altered.
* **Post-Generation Diff Verification:** Do not rely on the pre-generation unified git diff alone—re-check every generated code and Markdown block after generation against the intended diff to catch any post-processed edits or flattened subdomains, and warn the user immediately if any discrepancy appears.

## 6. Upcoming Roadmap, Bug Targets & Exploratory Ideas (`v4.01+`)

### Priority 1: Fix Brightness/Volume Slider Release Triggering Play/Pause on Desktop Web (`www.` subdomain) (`Bug 12`)
* **Symptom:** On `www.` (`#movie_player`), lifting a finger after adjusting brightness or volume triggers `#movie_player`'s native single-tap play/pause `click` handler almost every other swipe.
* **Investigation Direction:** Testing `v4.01` (`HTMLMediaElement.prototype.play/pause` + `mouseup`/`click` guard via `wrappedJSObject` / `exportFunction` during and `450ms` after brightness/volume swipes) without affecting genuine stationary single-tap play/pause.

### Priority 2: New Feature — Desktop Web (`www.` subdomain) Long-Press Context Menu Block & Hold-to-2x-Speed (`Bug 13`)
* **Target:** On `www.` fullscreen (`#movie_player`), suppress the desktop `contextmenu` popup (`Loop`, `Copy video URL`, `Stats for nerds`) triggered by touch long-press and implement custom **Hold-to-2x-speed** (`video.playbackRate = 2` while held, restoring prior rate on release with a centered `2x >>` pill) to match the `m.` mobile web player.

### Priority 3: New Feature — Single-Tap to Play/Pause on Mobile Web (`m.` subdomain)
* **Target:** Explore adding single-tap play/pause in `m.` fullscreen (matching `www.`'s native single-tap play/pause across the video area while excluding bottom player controls, double-tap `±10s` seeking, and Hold-to-2x-speed).

### Priority 4: New Feature — Horizontal Swipe-to-Seek
* **Target:** Explore adding horizontal swipe seeking in fullscreen without colliding with vertical brightness/volume swipes, timeline scrubbing, or Hold-to-2x-speed.

### Priority 5: Explore Android Split-Screen Fullscreen Overlap Fix (`Bug 10`) *(Lowest Priority)*
* **Symptom:** In split-screen fullscreen, GeckoView reports full physical display dimensions (`900px`) instead of the split-screen pane until a viewport inset recalculation occurs (similar to opening/closing the keyboard).
* **Note:** Kept at the lowest priority because ZeroButtons does not currently claim split-screen compatibility.

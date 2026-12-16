# ZeroButtons: YouTube Fullscreen Touch Gestures

A button-free Firefox for Android extension and userscript that brings native media player touch controls to fullscreen YouTube across both horizontal and vertical videos.

## Key Capabilities

* **Full Vertical & Horizontal Video Support:** Automatically corrects YouTube's undersized fullscreen framing on portrait watch videos (`9:16`) alongside standard landscape (`16:9`) playback.
* **Fullscreen Zoomed to Fill:** Spread two fingers apart in fullscreen to expand the video to screen edges (`Zoomed`), or pinch inward to restore its default framing (`Original`).
* **Fullscreen Brightness & Volume Swipes:** Drag vertically on the left side of the fullscreen player to dim or brighten the picture (`7%`–`100%`), or on the right side to adjust relative playback volume (`Player Muted`–`100%`).
* **Native Gestures Preserved:** Keeps YouTube's built-in hold-for-2x-speed, single-tap controls, double-tap seeking, and timeline scrubbing working smoothly alongside custom gestures.
* **Clean Visual Indicators:** Shows a centered status pill and animated corner brackets that adapt to the active zoom state without permanent UI clutter.
* **Automatic Cleanup:** Resets zoom back to `Original` whenever you exit fullscreen or load another video.

> **About Relative Player Controls:**
> Mobile browsers cannot directly alter Android's system backlight or hardware media volume. Instead, brightness and volume gestures scale the web player's output relative to your device's current physical settings.

## Setup on Firefox for Android

Choose either the native Firefox Add-on or a userscript manager *(do not run both simultaneously)*:

### Option 1: Firefox Add-on *(Pending Mozilla Review)*
* A dedicated Firefox for Android extension is currently awaiting approval on **Firefox Add-ons (AMO)**. Once approved, it will install directly from Firefox's Add-ons menu without needing a userscript manager.

### Option 2: Userscript (Violentmonkey / Tampermonkey)
1. Install **Violentmonkey** or **Tampermonkey** from Firefox's Add-ons menu.
2. Choose one of the two userscripts in this repository *(do not install both at the same time)*:
   * **Full Gesture Suite (Recommended):** `zerobuttons-youtube-mobile-gestures.user.js` — Includes fullscreen vertical scaling fix, pinch-to-fill, and brightness/volume swipes.
   * **Standalone Vertical Scaling Fix:** `youtube-vertical-video-scaling-fix.user.js` — Lightweight option that only fixes undersized `9:16` vertical watch videos in fullscreen without touch gestures, dimming, or audio routing.
3. Open your chosen `.user.js` file in GitHub and select **Raw**.
4. Confirm installation in your userscript manager.

## Gesture Reference

* **Two-Finger Spread (Fullscreen):** Activates **Zoomed to fill** (`Zoomed` pill).
* **Two-Finger Pinch (Fullscreen):** Restores `Original` aspect ratio.
* **Left-Side Vertical Drag (Fullscreen):** Controls relative player brightness (`7%` to `100%`).
* **Right-Side Vertical Drag (Fullscreen):** Controls relative player volume (`Player Muted` to `100%`).

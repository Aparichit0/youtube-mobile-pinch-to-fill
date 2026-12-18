# ZeroButtons: YouTube Fullscreen Gestures

A Firefox for Android extension and userscript designed to bring fullscreen touch controls to YouTube website without annoying on-screen buttons.

## Key Capabilities

* **Vertical Video Support:** Automatically expands portrait videos (`9:16`) to proper fullscreen dimensions in Firefox for Android.
* **Fullscreen Zoomed to Fill:** Spread two fingers apart in fullscreen to expand the video to screen edges (`Zoomed`), or pinch inward to restore its default framing (`Original`).
* **Fullscreen Brightness & Volume Swipes:** Drag vertically on the left side of the fullscreen player to dim or brighten the picture (`7%`–`100%`), or on the right side to adjust relative playback volume (`Player Muted`–`100%`).
* **Native Gestures Preserved:** Keeps YouTube's built-in hold-for-2x-speed, single-tap controls, double-tap seeking, and timeline scrubbing working smoothly alongside custom gestures.
* **Clean Visual Indicators:** Shows a centered status pill and animated corner brackets that adapt to the active zoom state without permanent UI clutter.
* **Automatic Cleanup:** Resets zoom back to `Original` whenever you exit fullscreen or load another video.

> **About Relative Player Controls:**
> Mobile browsers cannot directly alter Android's system backlight or hardware media volume. Instead, brightness and volume gestures scale the web player's output relative to your device's current physical settings.

> **About Vertical Video Fullscreen Scaling:**
> In Firefox for Android, `m.` subdomain YouTube suffers from a bug where vertical videos fail to rescale in fullscreen and remain boxed inside black bars (this bug is not present on the `www.` subdomain). Both userscripts in this repository fix this automatically.

## Setup on Firefox for Android

Choose either the native Firefox Add-on or a userscript manager *(do not run both simultaneously)*:

### Option 1: Firefox Add-on *(Recommended)*
1. Open the **[ZeroButtons listing on Firefox Add-ons (AMO)](https://addons.mozilla.org/en-US/firefox/addon/zerobuttons-yt-mobile-gestures/)** in Firefox for Android.
2. Tap **Add to Firefox** and confirm installation *(no userscript manager required)*.

### Option 2: Userscript (Violentmonkey / Tampermonkey)
1. Install **Violentmonkey** or **Tampermonkey** from Firefox's Add-ons menu.
2. Choose one of the two userscripts in this repository *(do not install both at the same time)*:
   * **Full Gesture Suite (Recommended):** `zerobuttons-youtube-fullscreen-gestures.user.js` — Includes the vertical scaling fix alongside pinch-to-fill and brightness/volume swipes.
   * **Standalone Vertical Scaling Fix:** `youtube-vertical-video-scaling-fix.user.js` — Lightweight option containing only the vertical fullscreen scaling fix.
3. Open your chosen `.user.js` file in GitHub and select **Raw**.
4. Confirm installation in your userscript manager.

## Gesture Reference

* **Two-Finger Spread:** Activates **Zoomed to fill** (`Zoomed` pill).
* **Two-Finger Pinch:** Restores `Original` aspect ratio.
* **Left-Side Vertical Drag:** Controls relative player brightness (`7%` to `100%`).
* **Right-Side Vertical Drag:** Controls relative player volume (`Player Muted` to `100%`).

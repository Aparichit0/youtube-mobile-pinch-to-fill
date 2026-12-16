# ZeroButtons: YouTube Fullscreen Touch Gestures

A button-free userscript for Firefox on Android that brings native media player touch controls to fullscreen YouTube across both horizontal and vertical videos.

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

1. Install **Violentmonkey** or **Tampermonkey** from Firefox's Add-ons menu.
2. Open `zerobuttons-youtube-mobile-gestures.user.js` in this repository and select **Raw**.
3. Confirm installation in your userscript manager.
4. Launch mobile YouTube, enter fullscreen on any vertical or horizontal video, and use pinch or vertical swipe gestures.

## Gesture Reference

* **Two-Finger Spread (Fullscreen):** Activates **Zoomed to fill** (`Zoomed` pill).
* **Two-Finger Pinch (Fullscreen):** Restores `Original` aspect ratio.
* **Left-Side Vertical Drag (Fullscreen):** Controls relative player brightness (`7%` to `100%`).
* **Right-Side Vertical Drag (Fullscreen):** Controls relative player volume (`Player Muted` to `100%`).



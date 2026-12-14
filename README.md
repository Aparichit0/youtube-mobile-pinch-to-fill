# ZeroButtons: YouTube Mobile Gestures

A lightweight userscript for **Firefox for Android** that recreates native mobile media player gestures on mobile YouTube—allowing you to eliminate black letterbox bars and adjust player brightness or volume without any on-screen buttons or UI clutter.

## Features

* **Pinch Out to Fit Width:** Spread two fingers apart on the video player to snap the video cleanly to your screen's horizontal edges (`Fit to width`).
* **Pinch In to Reset:** Pinch two fingers together to return the video to its default aspect ratio (`Original`).
* **Fullscreen Brightness & Volume Swipes:** Swipe up or down on the left half of the screen for **Player Brightness** (`7%`–`100%`) or the right half for **Player Volume** (`Player Muted`–`100%`) in 15 discrete steps.
* **Adaptive Visual Feedback:** Displays a center badge and 4-corner indicators that morph between rounded and sharp corners to match the active mode.
* **Button-Free Experience:** Zero floating buttons or permanent overlays blocking your video.
* **Automatic Reset:** Resets cleanly back to `Original` when switching to a new video.

> **Why "Player" Brightness & Volume?**
> Due to browser security restrictions on Android, web pages and browser extensions cannot read or control your phone's hardware screen backlight or system media volume. Instead, these gestures adjust the web player's own brightness and volume levels relative to whatever your device's physical sliders are currently set to.

## Installation (Firefox for Android)

1. Open **Firefox** on your Android device.
2. Tap the **three-dot menu** → **Extensions** and install **Violentmonkey** (or **Tampermonkey**).
3. Open `zerobuttons-youtube-mobile-gestures.user.js` in this repository and tap **Raw**.
4. Tap **Confirm Installation** when Violentmonkey prompts you.
5. Open or refresh mobile YouTube and use two-finger pinch or fullscreen vertical swipe gestures on any video.

## Usage

| Gesture | Action |
| :--- | :--- |
| **Pinch Out** (spread 2 fingers) | Switches to **Fit to width** mode |
| **Pinch In** (bring 2 fingers together) | Switches back to **Original** aspect ratio |
| **Swipe Up / Down (Left Half, Fullscreen)** | Adjusts **Player Brightness** (`7%` – `100%`) |
| **Swipe Up / Down (Right Half, Fullscreen)** | Adjusts **Player Volume** (`Player Muted` – `100%`) |
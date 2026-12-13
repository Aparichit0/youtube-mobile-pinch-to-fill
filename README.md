# YouTube Mobile Pinch-to-Fill

A lightweight userscript for **Firefox for Android** that recreates the native YouTube mobile app's pinch-to-fit gesture—allowing you to eliminate black letterbox bars and fill your screen width without any on-screen buttons or UI clutter.

## Features

* **Pinch Out to Fit Width:** Spread two fingers apart on the video player to snap the video cleanly to your screen's horizontal edges (`Fit to width`).
* **Pinch In to Reset:** Pinch two fingers together to return the video to its default aspect ratio (`Original`).
* **Adaptive Visual Feedback:** Displays a center badge and 4-corner indicators that morph between rounded and sharp corners to match the active mode.
* **Button-Free Experience:** Zero floating buttons or permanent overlays blocking your video.
* **Automatic Reset:** Resets cleanly back to `Original` when switching to a new video.

## Installation (Firefox for Android)

1. Open **Firefox** on your Android device.
2. Tap the **three-dot menu** → **Extensions** and install **Violentmonkey** (or **Tampermonkey**).
3. Open `youtube-mobile-pinch-to-fill.user.js` in this repository and tap **Raw**.
4. Tap **Confirm Installation** when Violentmonkey prompts you.
5. Open or refresh mobile YouTube and pinch out or in with two fingers on any video.

## Usage

| Gesture | Action |
| :--- | :--- |
| **Pinch Out** (spread 2 fingers) | Switches to **Fit to width** mode |
| **Pinch In** (bring 2 fingers together) | Switches back to **Original** aspect ratio |
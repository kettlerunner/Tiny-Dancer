# Tiny Dancer for Android

The entire band now fits in one pocket. The dog still requires two seats.

[Download Tiny Dancer for Android](https://github.com/kettlerunner/Tiny-Dancer/releases/download/android-v0.3.0/Tiny-Dancer-0.3.0.apk) · [Release notes and checksum](https://github.com/kettlerunner/Tiny-Dancer/releases/tag/android-v0.3.0)

This is a signed preview for direct installation. Open the APK on your phone, review the Android prompts and choose **Install**. The app is free and includes no music.

Use a phone running Android 8 or newer with a current Android System WebView. **Choose music** opens the system picker for one or more songs. Use **Library → Add folder** for a local collection. Choose a folder containing audio, then give the phone time to analyze the tracks. Use **Rescan** if you change the files. Android's codecs and document providers determine which files can play. Try **Silent demo** without adding tracks.

- **Player** has the live stage, artwork, queue, repeat, shuffle and settings. Tap a dancer to cheer. Android media controls handle background playback.
- **Discover** maps the local collection by sound. Drag the map, choose a track or dismiss a suggestion. **Library → Dismissed** lets you undo that last bit of editorial genius.
- **Moves** learns from your votes on this device. Move codes work across Android and desktop. The optional desktop Ollama integration stays on desktop.
- **Club** reads public move posts only when requested. Sharing opens a GitHub draft for you to review. No GitHub account is required for local playback.

## What's inside

This is a standalone Android app. Android handles file permissions, local SQLite storage, analysis, playback, audio focus and media controls. A bundled WebView runs the same stage, editor and map as the Python edition. No computer or server is needed. The native analyzer estimates sound and timing independently, so classifications can differ between devices. It never asks for a microphone. Use on-device files for offline listening. A cloud folder may need its provider online. Clearing the app's data erases local preferences, index and learning.

## Build from this repository

Install JDK 21, Python 3.10+ and the Android SDK. Set ANDROID_HOME and put the JDK and Android command-line tools on PATH. Run from the repository root.

```sh
sdkmanager "platforms;android-36" "build-tools;36.0.0"
python android/build.py
```

The verified APK lands at `android/out/Tiny-Dancer.apk`. Default builds use a temporary signing key, so rebuilding with a new key requires uninstalling the old build and loses its app data. For upgrades, keep your own signing keystore outside the repository and set TINY_DANCER_KEY to its path and TD_STORE_PASS to its password in your private build environment. Never check in signing material.

`python android/build.py --test` produces a separate, disposable .check APK. Only run it in a fresh emulator. It creates synthetic test files in the emulator media library. The [Android soundcheck](../.github/workflows/android.yml) shows the complete test.

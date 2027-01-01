# Tiny Dancer · My MP3s Have Unionized

**Tiny Dancer** is a local music player for Android and Python desktops. I added an equalizer. Five people moved in.

They call themselves **Local 404**. They have a drummer, a collective bargaining agreement, and a dog with absolutely no sense of professional boundaries.

![The band plays a high school dance under pennants and a tied scoreboard. Two guitarists face each other as hands wave in the foreground.](docs/homecoming.gif)

*Wheatus, “Teenage Dirtbag.” Eight silent seconds from the player. The gym is booked until 4:04. The guitars are in detention.*

Bring your own music. Only the animation is here. Every play gives the band a chance to do something different.

## Get the gig

**Android** · [Take the band on the road](android/README.md). Choose songs or a folder, then lock the screen. The drummer has been issued a background work permit.

**Desktop**

Use Python 3.11 through 3.14. Download the [source ZIP](https://github.com/kettlerunner/Tiny-Dancer/archive/refs/heads/main.zip) and unzip it. On Windows, double-click **Start Tiny Dancer.cmd**. The first run installs the Python dependencies into a private environment beside the launcher. Windows uses the Edge WebView2 runtime.

Or, from a terminal in this folder, run these commands in a virtual environment.

```sh
python -m pip install .
python -m local404
```

Choose **Add music** and pick a folder. Or pass individual files and folders on the command line.

```sh
python -m local404 "/path/to/Music" "/path/to/one very important song.flac"
```

Windows opens a desktop window. macOS and Linux can use the local browser UI. For a desktop window on those systems, install `python -m pip install ".[window]"` and the native GUI backend for [pywebview](https://pywebview.flowrl.com/). Use `--browser` to opt into a tab. In browser mode Ctrl+C in the terminal ends the local server. If there's no folder picker, pass the path when starting the app.

No music yet? Try **Library → Try the silent stage**. HR would like you to know attendance is optional. Spark disagrees.

## The employees

| Musician | Job description | Incident report |
| --- | --- | --- |
| Bea | Drums | Brought a full kit to an acoustic set. |
| Sol | Dancing | Has personally located the space between every beat. |
| June | Vocals and piano | Will hold the high note through your entire quarterly review. |
| Otis | Lead guitar | Has filed for sole custody of the spotlight. |
| Spark | Keys, climbing, light industrial sabotage | Somehow got above the song title. Again. |

When the room settles down, you might get a park, a grand piano, and a dog playing fetch. When the guitars come back, look for the front row. **Someone brought a lighter.** Nobody knows how they got it past the USB port.

<details>
<summary>Exhibit B. The lighter.</summary>

![Five animated musicians on a green stage, a crowd and one extremely committed lighter](docs/stage.gif)

*Silent soundcheck. No MP3s were harmed, uploaded, or provided with dental insurance.*

</details>

### A scientifically irresponsible listening test

Bring your own recordings. Try *Livin’ on a Prayer*, then *Comptine d’un autre été, l’après-midi*, then *United States of Whatever*. On the third one click **Moves → Rehearse track**. The band studies the difference between the quieter stretches and the loud returns in your recording. Look for the shrug. The shrug took engineering.

## Make it yours

- **Settings → Stage for this song** remembers your choice for this track on this device. Set **Default stage** to **Follow the music** for automatic changes. Try “Teenage Dirtbag” in the gym, “Livin’ on a Prayer” in the stadium, a gentle piano piece in the park and “United States of Whatever” in the garage. The band chooses scenery from titles, tags and acoustic cues. It stays put until the song changes. **Use default** clears an individual pick.
- **Library** reads tags and embedded artwork, remembers the queue, and caches acoustic features. Use **Rescan** after adding or moving files. The original files are read-only. MP3, FLAC, WAV, Ogg, Opus, AAC and M4A are indexed. Actual playback depends on your web engine and codec. No DRM support.
- **Discover** gives you a rotating 3D map. Drag right to pull the near side right. Scroll to zoom, press Home to reset and change the color dimension to compare energy, tempo, genre and sound. Pick a dot or choose a song by name. The sound groups are estimates, separate from genre tags.
- **Give feedback** with the heart, **+** to queue, or **×** on a recommendation. A dismissal removes the pick and nudges future suggestions away from similar songs. **Library → Dismissed → Restore** reverses it. Your files remain intact.
- **Settings** lets you rename the club, change the lights, adjust energy per performer, rename the cast, choose a scene and reduce motion.
- **Moves** is the rehearsal room. Combine footwork, arms and timing into up to eight four-beat steps. Try them on one dancer or the whole group. A guitarist with both hands full can decline. Save a move locally or copy a portable code.
- **Train** by cheering a dancer when they improvise or rating routines. Click **Learn a mix** to have a small open-source local model combine those examples. The model starts fresh on your machine. [How the choreography works](docs/CHOREOGRAPHY.md).

## The move exchange

**Community → Load from GitHub** reads recent [public routines](https://github.com/kettlerunner/Tiny-Dancer/issues). Follow a creator locally, preview a routine, remix it, or join its public discussion. **Share** prepares an issue in your browser. Review the draft and post it yourself. Your GitHub handle, the move name, step numbers, remix credit and anything you add will be public. Only post moves you have the right to share under MIT. Please don't attach songs or album art.

The app never asks for a GitHub token. The feed reads the latest 100 open issue entries and skips malformed submissions. Public API limits apply. You can trade codes directly with a friend without GitHub. Paste them in **Moves → Import**. Shared moves carry numbers and a name, never executable scripts.

## Local means local

- No cloud sign-in, subscription, telemetry, ads, or little green man asking to manage your calendar.
- The local Python server binds only to loopback on a random port. It serves the interface and streams your own tracks. Treat its temporary browser address as private.
- The SQLite library contains paths, tags, scores, rehearsal results, feedback and settings. It lives in `%LOCALAPPDATA%\Local404` on Windows or `~/.local/share/Local404` elsewhere. Use `--data-dir` for a separate profile. Close the app before moving a profile. Keep the database private.
- The optional community features contact GitHub only when requested. The optional **Guest coach** can ask a local Ollama server for a routine using style and step numbers. Pick a local model, not a cloud-backed one. No microphone or audio upload is involved.

## Contribute

Fork it. Change a move. Give Sol a metronome. Open a PR with a test and a silent demonstration using original graphics. Start in [the choreography guide](docs/CHOREOGRAPHY.md). Tests use synthetic inputs. Please keep private libraries, path dumps, credentials and third-party media out of contributions.

```sh
python -m pip install -e .
python -m unittest discover -s tests -v
python -m pip install playwright
python -m playwright install chromium
python tests/browser_check.py
```

[MIT license](LICENSE). No warranties. Especially about Sol.

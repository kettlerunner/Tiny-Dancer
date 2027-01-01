# How to teach a very small band

The Python app owns your library, analysis, training and move exchange. The local webview owns audio playback and the canvas. You can change the renderer without moving the database.

## Pick a step

Each step lasts four beats. The step ID is `feet + 4 * arms + 20 * timing`.

| Part | Options in numeric order, starting at zero |
| --- | --- |
| Feet | Rock, slide, bounce, tiptoe |
| Arms | Wrist roll, scoop, low swing, snap, point |
| Timing | On beat, offbeat, elastic |

There are 60 combinations. A move has 1–8 steps. The editor previews these on a silent clock. **Try on stage** uses the actual beat. The independent dance engine keeps instrument, partner and park assignments ahead of free choreography.

```json
{"v":1,"name":"The Emergency Meeting","steps":[0,18,27,42],"parent":0}
```

A remix puts the original GitHub issue number in `parent`. Export uses the prefix `404-DANCE:` and URL-safe Base64 JSON. This is a transport format, not encryption. The server validates the exact schema, integer bounds and short name before use. Posts can be edited by their authors. Preview before saving.

## What actually learns

1. **Within a style**, the stage remembers cheers per dancer and per combination, explores variations, and lets performers teach moves to one another. A click during a solo can cheer the soloist without creating a training label. The canvas also works with the arrow keys and Enter.
2. **Across examples**, the Python coach keeps the latest 512 local votes and samples four distinct steps. A kernel regression weights agreements on feet, hands and timing. Style, tempo and energy affect how much a past example counts. Suggestions are a starting point. Edit the numbers in the studio. This is preference learning over procedural moves, not motion capture.
3. **Within a recording**, Rehearse track fits two clusters to short windows of low, mid and upper band energy. It merges tiny gaps and saves coarse time intervals. The model has a 20-minute limit. It does not identify lyrics or transcribe notes. A compressed mix can fool it. Separate live animation logic remembers a bounded number of peaks across plays. The live spectrum decides whether a cue earns a cheer.
4. **Discovery** samples up to 24 seconds from each file, estimates a tempo using onset autocorrelation and builds a 12-value descriptor. Bass, brightness, dynamics, transient regularity and tempo inform the map and recommendations. Similarity is a heuristic. Untagged tracks keep the tag “Untagged”. A few named music arrangements supplement the live detector. The app ships no private trained weights.

### Bring a guest choreographer

The default learner needs only NumPy. Optionally start your own Ollama service on the same computer with a local model installed. Replace NAME with its installed name.

```sh
python -m local404 --ollama-model NAME
```

**Guest coach** sends the current style and four proposed step numbers to `127.0.0.1:11434/api/generate`. This is inference only. No weights are fine-tuned. The result is checked by the same move validator before preview. If the model is absent, slow or improvises invalid JSON, use Learn a mix.

### Change the code

- [venues.js](../local404/static/venues.js) picks a setting when the track changes. Add a title or genre rule in `venueFor`, or paint another backdrop in `paintSet`. The scenery is drawn once per setting and the lights respond to the beat. Keep the bottom 54 units for the original stage, dancers and crowd. Settings for a single song take priority over the player's default.
- [stage.js](../local404/static/stage.js) contains the cast, poses, drum and guitar handoffs, park, front row, lighter and letter climbing. Search for `function variation`, `function person` and `function cueShow`.
- [studio.js](../local404/static/studio.js) contains the editor and local votes. [moves.py](../local404/moves.py) contains the learner, schema and public board. Replace `train` to try another model. Keep the same validated output.
- [rehearsal.py](../local404/rehearsal.py) fits local song sections. [audio.py](../local404/audio.py) extracts acoustic features. [library.py](../local404/library.py) ranks recommendations.
- [map.js](../local404/static/map.js) projects the sound cloud. [club.css](../local404/static/club.css) controls palette and layout.

The band and its stage were adapted from an original private desktop renderer. The standalone version uses its own library and audio analysis. The gym GIF is a silent canvas capture during local playback. The lighter demo uses a synthetic spectrum. Neither includes audio, album art or reusable audio data. Source code, choreography and original club graphics in this repository are MIT-licensed. Your recordings belong to their respective owners.

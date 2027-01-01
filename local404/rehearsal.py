"""Fit two acoustic states to ONE user's recording, without storing PCM or pitches."""

import av
import numpy as np


def observations(path):
    # 100 ms windows. Retain only three log energy measures.
    with av.open(str(path), options={"protocol_whitelist": "file"}) as src:
        converter = av.AudioResampler(format="flt", layout="mono", rate=12000)
        chunk = np.empty(0)
        for frame in src.decode(audio=0):
            for buffer in converter.resample(frame):
                chunk = np.concatenate([chunk, buffer.to_ndarray().ravel()])
                while len(chunk) >= 1200:
                    window, chunk = chunk[:1200], chunk[1200:]
                    spec = np.abs(np.fft.rfft(window * np.hanning(1200))) ** 2
                    yield np.log1p(
                        [spec[4:20].mean(), spec[20:145].mean(), spec[145:490].mean()]
                    )


def fit(rows):
    """Robust local two-means and run-length smoothing. Return stage cues in seconds."""
    x = np.asarray(rows, dtype=float)
    if len(x) < 30 or not np.isfinite(x).all():
        return []
    lo, hi = np.percentile(x, [12, 88], axis=0)
    if (hi - lo).mean() < 0.4:
        return []
    x = np.clip((x - lo) / np.maximum(0.6, hi - lo), -0.25, 1.25)
    centers = np.array([np.zeros(3), np.ones(3)])
    for _ in range(16):
        # Give the rhythm section more sway than a loud spoken interjection.
        label = (((x[:, None, :] - centers) ** 2) @ [5.0, 1.0, 1.0]).argmin(axis=1)
        if len(np.unique(label)) < 2:
            return []
        next_centers = np.array([x[label == k].mean(axis=0) for k in range(2)])
        if np.allclose(centers, next_centers):
            break
        centers = next_centers
    loud = label == centers.mean(axis=1).argmax()
    active = np.convolve(loud, np.ones(5), mode="same") >= 3
    edges = np.flatnonzero(np.diff(np.r_[0, active, 0]))
    spans = []
    for start, end in edges.reshape(-1, 2):
        if end - start < 4:
            continue
        if spans and start - spans[-1][1] <= 5:
            spans[-1][1] = int(end)
        else:
            spans.append([int(start), int(end)])
    return [[a / 10, b / 10] for a, b in spans if b - a >= 7][:256]


def rehearse(path):
    rows = []
    for obs in observations(path):
        if len(rows) >= 12000:
            raise ValueError("Rehearsal supports up to 20 minutes per track.")
        rows.append(obs)
    return fit(rows)

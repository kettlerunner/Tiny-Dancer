"""Read-only tags, cover art and short, in-memory sound analysis."""

import base64
import math
from io import BytesIO
from pathlib import Path

import av
import mutagen
import numpy as np
from PIL import Image, ImageOps

TYPES = {".flac", ".ogg", ".oga", ".opus", ".m4a", ".mp3", ".wav", ".aac"}
RATE = 11025
BANDS = ["Warm & open", "Lift & swing", "Bright & driving", "Midrange grit"]


def metadata(path: Path):
    media = mutagen.File(path, easy=True)
    if media is None or not hasattr(media, "info"):
        raise ValueError("Unsupported audio header")

    def first(*keys, default=""):
        for key in keys:
            val = media.get(key)
            if val:
                return (
                    str(val[0] if isinstance(val, list) else val).strip()[:300]
                    or default
                )
        return default

    length = float(media.info.length)
    if not math.isfinite(length) or length <= 0:
        raise ValueError("No playable duration")
    return dict(
        title=first("title", "TIT2", default=path.stem),
        artist=first("artist", "TPE1", default="Unknown artist"),
        album=first("album", "TALB", default="Unknown album"),
        genre=first("genre", "TCON", default="Untagged"),
        track=first("tracknumber", "TRCK"),
        duration=round(length, 3),
    )


def cover(path):
    media = mutagen.File(path)
    tags = media.tags or {}
    art = getattr(media, "pictures", [])
    data = None
    if art:
        data = art[0].data
    elif hasattr(tags, "getall") and tags.getall("APIC"):
        data = tags.getall("APIC")[0].data
    elif tags.get("covr"):
        data = bytes(tags["covr"][0])
    elif tags.get("metadata_block_picture"):
        from mutagen.flac import Picture

        data = Picture(base64.b64decode(tags["metadata_block_picture"][0])).data
    if not data or len(data) > 16_000_000:
        return None
    with Image.open(BytesIO(data)) as image:
        if image.width * image.height > 25_000_000:
            return None
        image.thumbnail((640, 640))
        result = BytesIO()
        ImageOps.exif_transpose(image).convert("RGB").save(
            result, format="JPEG", quality=85
        )
        return result.getvalue()


def sample(path, length):
    """Use up to 24 seconds across the recording. Never persist the PCM."""
    chunks = []
    with av.open(str(path), options={"protocol_whitelist": "file"}) as src:
        audio = src.streams.audio[0]
        sections = (
            [(0, 24)]
            if length < 32
            else [(max(0, length * r - 4), 8) for r in (0.18, 0.5, 0.82)]
        )
        for pos, seconds in sections:
            if pos:
                try:
                    src.seek(int(pos * av.time_base))
                except av.error.FFmpegError:
                    break
            resampler = av.AudioResampler(format="flt", layout="mono", rate=RATE)
            frames = []
            size = 0
            for frame in src.decode(audio):
                if frame.time is not None and frame.time + 0.1 < pos:
                    continue
                for buf in resampler.resample(frame):
                    frames.append(buf.to_ndarray().ravel())
                    size += buf.samples
                if size >= seconds * RATE:
                    break
            if frames:
                chunks.append(np.concatenate(frames)[: seconds * RATE])
    if not chunks:
        raise ValueError("No samples")
    return np.concatenate(chunks)


def features(samples):
    """Compact descriptor for comparison. Genre is a separate tag."""
    x = np.nan_to_num(np.array(samples, dtype=float))
    if x.size < 1024 or np.max(np.abs(x)) < 1e-5:
        return None
    frames = np.lib.stride_tricks.sliding_window_view(x, 1024)[::256]
    windows = frames * np.hanning(1024)
    mag = np.abs(np.fft.rfft(windows))
    rms = np.sqrt(np.mean(frames**2, axis=1))
    level = np.percentile(rms, 80)
    keep = rms > max(level * 0.05, 1e-6)
    if not np.any(keep):
        return None
    freqs = np.fft.rfftfreq(1024, 1 / RATE)
    mags = mag[keep]
    norm = mags / (mags.sum(axis=1, keepdims=True) + 1e-9)
    bins = [0, 95, 200, 400, 800, 1600, 3200, 5600]
    bands = np.array(
        [
            norm[:, (freqs >= lo) & (freqs < hi)].sum(axis=1).mean()
            for lo, hi in zip(bins, bins[1:])
        ]
    )
    brightness = float(np.clip((norm @ freqs).mean() / 2200, 0, 1))
    dynamics = float(np.clip(np.std(rms) / (level + 1e-6), 0, 1))
    flux = np.maximum(0, np.diff(np.sqrt(mag), axis=0)).mean(axis=1)
    bpm = 0
    strength = 0
    if len(flux) > 220:
        diff = flux - flux.mean()
        corr = np.correlate(diff, diff, "full")[len(diff) - 1 :]
        periods = np.arange(14, 44)
        scores = corr[periods] / (corr[0] + 1e-9)
        best = scores.argmax()
        strength = float(max(0, scores[best]))
        if strength > 0.13:
            bpm = round(60 * RATE / 256 / periods[best])
    # A close-miked piano may be loud and very regular, yet mellow.
    drive = float(
        np.clip(
            0.65 * min(level, 0.35)
            + 0.3 * strength
            + 0.45 * brightness
            + 0.17 * min(1, bpm / 145),
            0,
            1,
        )
    )
    grit = float(np.clip((bands[3] + bands[4]) * 1.65, 0, 1))
    sound = (
        BANDS[0]
        if brightness < 0.38 and drive < 0.56
        else BANDS[2]
        if drive > 0.61
        else BANDS[1]
        if strength > 0.26
        else BANDS[3]
        if grit > 0.58
        else BANDS[0]
    )
    vector = np.r_[np.sqrt(bands), brightness, dynamics, drive, strength, bpm / 200]
    return dict(
        sound=sound,
        bpm=bpm,
        energy=round(drive, 3),
        brightness=round(brightness, 3),
        pulse=round(strength, 3),
        vec=vector.round(4).tolist(),
    )

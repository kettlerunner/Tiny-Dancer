"""A choreography packet is data. No URLs, scripts, templates or media."""

import base64
import json
import re
from urllib.parse import urlencode
from urllib.request import Request, urlopen

import numpy as np

REPO = "kettlerunner/my-mp3s-have-unionized"
COMMUNITY = f"https://github.com/{REPO}/issues"
INDEX = f"https://api.github.com/repos/{REPO}/issues?state=open&per_page=100"
PREFIX = "404-DANCE:"
STYLES = "flamenco salsa reggae swing blues disco street rock groove".split()


def validate(move):
    if not isinstance(move, dict) or set(move) != {"v", "name", "steps", "parent"}:
        raise ValueError("Expected a Tiny Dancer move.")
    if type(move["v"]) is not int or move["v"] != 1:
        raise ValueError("Unsupported move version.")
    name = move["name"]
    if (
        not isinstance(name, str)
        or not 1 <= len(name) <= 40
        or not re.fullmatch(r"[\w '\-!?.&]+", name)
        or not name.strip()
    ):
        raise ValueError(
            "Give it a short name using letters, numbers or simple punctuation."
        )
    steps = move["steps"]
    if (
        not isinstance(steps, list)
        or not 1 <= len(steps) <= 8
        or not all(type(i) is int and 0 <= i < 60 for i in steps)
    ):
        raise ValueError("Use one to eight four-beat moves, each numbered 0 to 59.")
    if type(move["parent"]) is not int or not 0 <= move["parent"] < 10**9:
        raise ValueError("Invalid remix reference.")
    return dict(v=1, name=name.strip(), steps=list(steps), parent=move["parent"])


def encode(move):
    raw = json.dumps(validate(move), separators=(",", ":")).encode()
    return PREFIX + base64.urlsafe_b64encode(raw).decode()


def decode(code):
    if (
        not isinstance(code, str)
        or len(code) > 1024
        or not re.fullmatch(PREFIX + r"[\w=-]+", code)
    ):
        raise ValueError("Paste one complete dance code.")
    return validate(
        json.loads(base64.b64decode(code[len(PREFIX) :], altchars=b"-_", validate=True))
    )


def compose(move):
    packet = validate(move)
    credit = f"Remix of #{packet['parent']}\n\n" if packet["parent"] else ""
    return (
        COMMUNITY
        + "/new?"
        + urlencode(
            dict(
                title="[Move] " + packet["name"],
                body=(
                    credit
                    + "I made this choreography available under the project's MIT license.\n\n"
                    "Paste this code into Tiny Dancer → Moves to rehearse it.\n\n"
                    + encode(packet)
                    + "\n"
                ),
            )
        )
    )


def read_posts(posts):
    results = []
    for post in posts:
        if (
            not isinstance(post, dict)
            or "pull_request" in post
            or not str(post.get("title", "")).startswith("[Move] ")
        ):
            continue
        try:
            number = post["number"]
            login = post["user"]["login"]
            if (
                type(number) is not int
                or not 0 < number < 10**9
                or not re.fullmatch("[a-zA-Z0-9-]{1,39}", login)
            ):
                continue
            body = post["body"]
            if not isinstance(body, str) or len(body) > 8192:
                continue
            (code,) = [
                line.strip()
                for line in body.splitlines()
                if line.strip().startswith(PREFIX)
            ]
            move = decode(code)
            results.append(
                dict(
                    move=move,
                    author=login,
                    number=number,
                    applause=int(post.get("reactions", {}).get("+1", 0)),
                    comments=int(post.get("comments", 0)),
                )
            )
        except (KeyError, ValueError, TypeError, AttributeError, RecursionError):
            continue
    return results


def feed():
    with urlopen(
        Request(INDEX, headers={"User-Agent": "Local404-Move-Exchange"}), timeout=10
    ) as r:
        body = r.read(3_000_001)
    if len(body) > 3_000_000:
        raise ValueError("The board is too busy. Try again later.")
    return read_posts(json.loads(body))


def context(style, tempo, energy):
    if style not in STYLES or not (0 <= tempo <= 400 and 0 <= energy <= 1):
        raise ValueError("Invalid dance context.")
    return [STYLES.index(style), round(tempo / 30), round(energy * 4)]


def train(examples, style, tempo, energy, rng=None):
    """Kernel regression over actual listener feedback. Sample four steps without replacement."""
    rng = rng or np.random.default_rng()
    ctx = context(style, tempo, energy)
    ids = np.arange(60)
    parts = np.column_stack((ids % 4, ids // 4 % 5, ids // 20))
    scores = np.zeros(60)
    support = np.ones(60)
    for step, other, vote in examples[-512:]:
        if type(step) is not int or step not in range(60) or vote not in (-1, 1):
            raise ValueError("Bad example.")
        weight = (1 if ctx[0] == other[0] else 0.2) * np.exp(
            -0.24 * abs(ctx[1] - other[1]) - 0.35 * abs(ctx[2] - other[2])
        )
        # Prefer an exact routine over the many two-part near matches.
        kernel = weight * ((parts == parts[step]).mean(axis=1) ** 5)
        scores += vote * kernel
        support += kernel
    prob = np.exp(5 * scores / support)
    return rng.choice(ids, size=4, p=prob / prob.sum(), replace=False).tolist()


def local_model(model, style, steps):
    """An explicit optional call to an already running local Ollama server."""
    if not model:
        raise ValueError("Start with --ollama-model NAME to enable this option.")
    prompt = (
        f"Create four movement IDs for {style} dancing. Each integer is footwork (0-3) "
        "+ 4 * arms (0-4) + 20 * timing (0-2). Build on this locally learned sequence "
        f"{steps}. Return JSON only, with a single steps array of four integers."
    )
    payload = dict(model=model, prompt=prompt, stream=False, format="json")
    request = Request(
        "http://127.0.0.1:11434/api/generate",
        json.dumps(payload).encode(),
        {"Content-Type": "application/json"},
    )
    with urlopen(request, timeout=45) as response:
        proposed = json.loads(json.loads(response.read(32768))["response"])["steps"]
    return validate(dict(v=1, name="Guest choreographer", steps=proposed, parent=0))[
        "steps"
    ]

"""Keeps the message board agents/ small by itself. Git keeps what goes.

    python3 engine/board.py                            clear it now
    python3 engine/board.py post <sender> <topic>      a new post, its text from stdin

Runs with every update, log and sync, after every push that touches agents/ and twice a day (.github/workflows/board.yml)."""
import os, re, sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

BOARD = Path(__file__).resolve().parent.parent / "agents"
HOURS, POSTS, LETTERS = 24, 10, 2000        # how long a post lives, how many there are at most, how long one may be
NAME = re.compile(r"(\d{8}T\d{6})Z-[a-z0-9-]+\.md")


def written(path):
    """When the post was written, from its name; None if the name does not say."""
    found = NAME.fullmatch(path.name)
    try:
        return datetime.strptime(found[1], "%Y%m%dT%H%M%S").replace(tzinfo=timezone.utc) if found else None
    except ValueError:
        return None


def tidy(board=BOARD, now=None):
    """Removes posts that are closed, older than HOURS, without a time in their name, or more than POSTS. Returns their names."""
    now = now or datetime.now(timezone.utc)
    kept, gone = [], []
    for path in sorted(p for p in board.glob("**/*") if p.is_file() and p != board / "README.md"):
        at = written(path) if path.parent == board else None
        lives = at and timedelta(hours=-1) <= now - at < timedelta(hours=HOURS)
        closed = lives and re.search(r"^- State \| closed\b", path.read_text("utf-8", "replace"), re.M)
        (kept if lives and not closed else gone).append(path)
    gone += kept[:-POSTS]                   # by name, so the oldest first
    for path in gone:
        path.unlink()
    return [p.name for p in gone]


def post(sender, topic, text, board=BOARD):
    text = text.strip()
    if not text or len(text) > LETTERS:
        sys.exit(f"A post has 1 to {LETTERS} letters, this one {len(text)}. What should last belongs into research/ or the commit message.")
    slug = re.sub(r"[^a-z0-9]+", "-", f"{sender} {topic}".lower()).strip("-")
    path = board / f"{datetime.now(timezone.utc):%Y%m%dT%H%M%SZ}-{slug}-{os.urandom(2).hex()}.md"
    path.write_text(text + "\n", "utf-8")
    return path


if __name__ == "__main__":
    if len(sys.argv) == 4 and sys.argv[1] == "post":
        print(post(*sys.argv[2:], sys.stdin.read()))
    elif len(sys.argv) > 1:
        sys.exit(__doc__)
    gone = tidy()
    print(f"{len(gone)} posts cleared" if gone else "nothing to clear")

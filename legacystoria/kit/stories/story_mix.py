"""kit/mix.py for story episodes (the step story_build.py runs). Since 23 Dec the shared mix handles every voice the
same way: the extra compression and louder pauses the lowered Kokoro narrators needed are gone.

    .venv/bin/python kit/stories/story_mix.py <ep>"""
import sys
from pathlib import Path

KIT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(KIT))
import mix  # noqa: E402

if __name__ == "__main__":
    mix.main()

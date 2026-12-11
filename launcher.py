import sys
import multiprocessing

from pathlib import Path
from streamlit.web import cli


def main():
    root = Path(__file__).resolve().parent
    target = root / "src" / "uniplanner" / "main.py"

    sys.argv = [
        "streamlit",
        "run",
        str(target),
        "--global.developmentMode=false",
        "--server.headless=false",
        "--server.showEmailPrompt=false",
        "--server.address=localhost",
        "--server.port=8501",
        "--server.fileWatcherType=none",
        "--browser.gatherUsageStats=false",
    ]

    sys.exit(cli.main())


if __name__ == "__main__":
    multiprocessing.freeze_support()
    main()
"""Launch the desktop, or use --browser to open the same local UI in a tab."""

import argparse
import os
import threading
import webbrowser
from pathlib import Path

from .library import Library
from .server import Host


def main():
    cli = argparse.ArgumentParser(
        description="Tiny Dancer • a tiny band for your music library"
    )
    cli.add_argument(
        "music",
        type=Path,
        nargs="*",
        help="Music folders or individual tracks. Remembered on this computer.",
    )
    cli.add_argument(
        "--data-dir",
        type=Path,
        default=Path(os.environ.get("LOCALAPPDATA", Path.home() / ".local" / "share"))
        / "Local404",
    )
    cli.add_argument(
        "--browser", action="store_true", help="Open a tab instead of a native window"
    )
    cli.add_argument(
        "--ollama-model",
        help="Optional installed local model, used only by Guest coach",
    )
    args = cli.parse_args()
    lib = Library(args.data_dir)
    lib.scan(args.music)
    with Host(lib, args.ollama_model) as server:
        try:
            if not args.browser:
                import webview
            else:
                webview = None
        except ImportError:
            webview = None
        if webview:
            window = webview.create_window(
                "Tiny Dancer",
                server.url,
                width=1260,
                height=856,
                min_size=(380, 620),
                background_color="#142823",
            )

            def pick():
                result = window.create_file_dialog(webview.FileDialog.FOLDER)
                return result[0] if result else None

            server.pick_folder = pick
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                webview.start(private_mode=True)
            finally:
                lib.stop.set()
                server.shutdown()
        else:

            def pick():
                import tkinter as tk
                from tkinter.filedialog import askdirectory

                app = tk.Tk()
                app.withdraw()
                try:
                    return askdirectory(parent=app, title="Choose your music folder")
                finally:
                    app.destroy()

            # On macOS Tk must run on the main thread.
            import sys

            if sys.platform != "darwin":
                try:
                    import tkinter

                    if tkinter:
                        server.pick_folder = pick
                except ImportError:
                    pass
            print("Tiny Dancer is running. Press Ctrl+C here when you're done.")
            if not webbrowser.open(server.url):
                print("Open this private address locally:", server.url)
            try:
                server.serve_forever()
            except KeyboardInterrupt:
                lib.stop.set()


if __name__ == "__main__":
    main()

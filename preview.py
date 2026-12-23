"""Run only the guest site, on the loopback interface. No pip dependencies."""
import http.server
from functools import partial
from pathlib import Path
import webbrowser
import sys

if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv)>1 else 8080
    root = Path(__file__).resolve().parent / "frontend/public/guest"
    class Static(http.server.SimpleHTTPRequestHandler):
        extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
                          ".mjs": "text/javascript", ".js": "text/javascript"}
    with http.server.ThreadingHTTPServer(("127.0.0.1",port),partial(Static,directory=str(root))) as server:
        url = f"http://127.0.0.1:{server.server_port}/"
        print(f"NYRA guest editor at {url}  (Ctrl+C to stop)",flush=True)
        webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass

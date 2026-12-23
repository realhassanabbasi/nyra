"""Build a Cloudflare Pages Direct Upload ZIP with index.html at the root."""
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile
from sys import argv
root = Path(__file__).resolve().parents[1]
source = root / "frontend/public/guest"
files = sorted(f.relative_to(source).as_posix() for f in source.rglob("*")
               if f.is_file() and f.name != "guest.js"
               and f.suffix in {".html", ".css", ".js", ".mjs", ".ttf", ".txt", ".webp", ".json"})
assert {"index.html","review.js","pdf-export.js","context.json","readers/pdf.worker.min.mjs"} <= set(files)
out = Path(argv[1]) if len(argv)>1 else root.parent/"NYRA-Cloudflare.zip"
with ZipFile(out, "w", compression=ZIP_DEFLATED, compresslevel=9) as package:
    for name in files:
        package.write(source/name, name)
    package.writestr("_headers", """/*
  Referrer-Policy: no-referrer
  X-Content-Type-Options: nosniff
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'
""")
with ZipFile(out) as package:
    assert package.testzip() is None
    assert all(b"localhost:" not in package.read(f) for f in ["index.html","motion.js","style.css"])
print(out.resolve())

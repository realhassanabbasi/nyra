"""Create a local secret once. No third-party Python modules are required."""

import secrets
from pathlib import Path

if __name__ == "__main__":
    path = Path(__file__).parent / ".env"
    if not path.exists():
        path.write_text(
            "JWT_SECRET="
            + secrets.token_urlsafe(48)
            + "\nORIGIN=http://localhost:3000\n"
        )
        path.chmod(0o600)
        print("Created a private .env")
    else:
        print("Kept existing .env")

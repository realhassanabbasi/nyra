"""Local operator command. Promote an existing account and expire old tokens."""

import sys

from main import db

if __name__ == "__main__":
    email = sys.argv[1].strip().lower()
    if not db.users.update_one(
        {"email": email}, {"$set": {"role": "admin"}, "$inc": {"revision": 1}}
    ).matched_count:
        sys.exit("Register the account first")
    print("Promoted. Sign in again.")

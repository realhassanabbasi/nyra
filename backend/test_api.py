"""Run against an ephemeral MongoDB database with a unique name."""

import os
import secrets
import unittest
import uuid

os.environ["DB_NAME"] = "nyra_test_" + uuid.uuid4().hex
os.environ["JWT_SECRET"] = secrets.token_hex(32)
import jwt
from fastapi.testclient import TestClient
from main import app, client, db, key


class API(unittest.TestCase):
    def test_flow(self):
        with TestClient(app) as c:
            try:
                self.run_flow(c)
            finally:
                client.drop_database(db.name)

    def run_flow(self, c):
        for path in ["/metrics", "/history", "/profiles", "/admin/users"]:
            self.assertEqual(c.get(path).status_code, 401)
        self.assertEqual(c.post("/predict", json={"text": "abc"}).status_code, 401)
        self.assertEqual(
            c.post("/register", json={"email": "X", "password": "1"}).status_code, 422
        )

        def login(email):
            return {
                "Authorization": "Bearer "
                + c.post(
                    "/token", data={"username": email, "password": password}
                ).json()["access_token"]
            }

        password = secrets.token_hex(16) + "1X"
        for email in ["amy@example.org", "lee@example.org"]:
            reg = dict(email=email, password=password, role="admin")
            self.assertEqual(c.post("/register", json=reg).status_code, 201)
            self.assertEqual(c.post("/register", json=reg).status_code, 409)
            self.assertTrue(
                db.users.find_one({"email": email})["hash"].startswith("$argon2")
            )
        a = login("amy@example.org")
        b = login(email)
        self.assertEqual(c.get("/admin/users", headers=a).status_code, 403)
        self.assertEqual(c.get("/metrics", headers=b).json()["stats"]["test"], 915)
        token = jwt.decode(a["Authorization"][7:], key, algorithms=["HS256"])
        expired = jwt.encode(dict(token, exp=0), key, algorithm="HS256")
        self.assertEqual(
            c.get("/me", headers={"Authorization": "Bearer " + expired}).status_code,
            401,
        )
        cfg = {"profile": "Engineer", "locations": False}
        pid = c.post("/profiles", headers=a, json=cfg).json()["id"]
        self.assertEqual(
            c.put(
                "/profiles/" + pid, headers=a, json={"profile": "General"}
            ).status_code,
            200,
        )
        self.assertEqual(c.get("/profiles", headers=a).json()[0]["profile"], "General")
        self.assertEqual(c.delete("/profiles/" + pid, headers=b).status_code, 404)
        self.assertEqual(c.delete("/profiles/" + pid, headers=a).status_code, 200)
        text = "Amina Khan — Amina Khan, test42@example.org. CNIC 11111-1111111-1. Call 03001234567 in Lahore. password=demoONLY12. private99"
        r = c.post(
            "/predict", headers=a, json=dict(text=text, manual=["private99"])
        ).json()
        self.assertEqual(r["count"], 8, r)
        self.assertEqual(r["revised"].count("Sara Malik"), 2)
        self.assertNotIn("demoONLY12", r["revised"])
        self.assertEqual(
            "".join(x if isinstance(x, str) else x["original"] for x in r["parts"]),
            text,
        )
        for name in db.list_collection_names():
            self.assertNotIn("private99", str(list(db[name].find())))
        self.assertEqual(c.get("/history", headers=a).json(), [])
        self.assertEqual(c.post("/examples/0", headers=a).status_code, 200)
        self.assertEqual(len(c.get("/history", headers=a).json()), 1)
        self.assertEqual(c.get("/history", headers=b).json(), [])
        db.users.update_one({"email": email}, {"$set": {"role": "admin"}})
        b = login(email)
        self.assertEqual(len(c.get("/admin/history", headers=b).json()), 1)
        self.assertEqual(c.post("/admin/retrain", headers=b).status_code, 200)
        self.assertEqual(c.delete("/history", headers=a).json()["deleted"], 1)
        uid = c.get("/me", headers=a).json()["id"]
        c.post("/logout", headers=a)
        self.assertEqual(c.get("/me", headers=a).status_code, 401)
        self.assertEqual(c.delete("/admin/users/" + uid, headers=b).status_code, 200)


if __name__ == "__main__":
    unittest.main()

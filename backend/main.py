"""NYRA API. Use a single service process per local course instance."""

import os
import re
import secrets
import threading
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import VerificationError
from bson import ObjectId
from detector import SAMPLES, Profile, Prompt, Review, detect
from fastapi import Depends, FastAPI, HTTPException, Query
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from ml.model import load, train
from pydantic import BaseModel, Field, field_validator
from pymongo import MongoClient
from pymongo.errors import DuplicateKeyError, PyMongoError

key = os.environ["JWT_SECRET"]
if len(key) < 32:
    raise RuntimeError("Set JWT_SECRET to at least 32 random characters")
client = MongoClient(os.environ["MONGO_URI"], serverSelectionTimeoutMS=5000)
db = client[os.getenv("DB_NAME", "nyra")]
hashes = PasswordHasher()
dummy = hashes.hash(secrets.token_hex(32))
lock = threading.Lock()


def install(bundle):
    model, summary = bundle
    db.metrics.replace_one({"version": summary["version"]}, dict(summary), upsert=True)
    app.state.bundle = bundle


@asynccontextmanager
async def lifespan(app):
    db.users.create_index("email", unique=True)
    db.metrics.create_index("version", unique=True)
    db.profiles.create_index([("owner", 1), ("profile", 1)], unique=True)
    install(load())
    yield
    client.close()


app = FastAPI(title="NYRA", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[os.getenv("ORIGIN", "http://localhost:3000")],
    allow_methods=["GET", "POST", "PUT", "DELETE"],
    allow_headers=["Authorization", "Content-Type"],
)


@app.middleware("http")
async def privacy(req, next_call):
    res = await next_call(req)
    res.headers["Cache-Control"] = "no-store"
    return res


@app.exception_handler(RequestValidationError)
async def invalid(req, err):
    return JSONResponse(
        {"detail": "Invalid fields. Check email, password and text length."}, 422
    )


@app.exception_handler(DuplicateKeyError)
async def duplicate(req, err):
    return JSONResponse({"detail": "Account or preset already exists."}, 409)


@app.exception_handler(PyMongoError)
async def unavailable(req, err):
    return JSONResponse({"detail": "Database unavailable."}, 503)


class Credentials(BaseModel):
    email: str = Field(max_length=200)
    password: str = Field(min_length=10, max_length=128)

    @field_validator("email")
    @classmethod
    def valid(cls, v):
        v = v.strip().lower()
        if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", v):
            raise ValueError()
        return v

    @field_validator("password")
    @classmethod
    def strength(cls, v):
        if not re.search("[A-Za-z]", v) or not re.search("[0-9]", v):
            raise ValueError()
        return v


class Preset(BaseModel):
    profile: Profile
    names: bool = True
    locations: bool = True


def now():
    return datetime.now(timezone.utc)


def public(u):
    return dict(id=str(u["_id"]), email=u["email"], role=u["role"])


def oid(v):
    if not ObjectId.is_valid(v):
        raise HTTPException(404, "Record not found")
    return ObjectId(v)


@app.get("/health")
def health():
    return {
        "database": db.command("ping")["ok"] == 1,
        "model": app.state.bundle[1]["version"],
    }


@app.post("/register", status_code=201)
def register(data: Credentials):
    db.users.insert_one(
        dict(email=data.email, hash=hashes.hash(data.password), role="user", revision=0)
    )
    return {"created": True}


auth = OAuth2PasswordBearer(tokenUrl="token")


def deny():
    raise HTTPException(
        401,
        "Sign in required or credentials invalid",
        headers={"WWW-Authenticate": "Bearer"},
    )


@app.post("/token")
def token(data: OAuth2PasswordRequestForm = Depends()):
    u = db.users.find_one({"email": data.username.strip().lower()})
    if len(data.password) > 128:
        deny()
    try:
        hashes.verify(u["hash"] if u else dummy, data.password)
    except VerificationError:
        deny()
    if not u:
        deny()
    payload = dict(
        sub=str(u["_id"]),
        role=u["role"],
        rev=u["revision"],
        exp=now() + timedelta(minutes=20),
    )
    return dict(
        access_token=jwt.encode(payload, key, algorithm="HS256"), token_type="bearer"
    )


def get_current_user(token: str = Depends(auth)):
    try:
        data = jwt.decode(
            token,
            key,
            algorithms=["HS256"],
            options={"require": ["exp", "sub", "role", "rev"]},
        )
        if not ObjectId.is_valid(data["sub"]):
            deny()
    except jwt.InvalidTokenError:
        deny()
    u = db.users.find_one(
        {"_id": ObjectId(data["sub"]), "role": data["role"], "revision": data["rev"]}
    )
    if not u:
        deny()
    return public(u)


user = Depends(get_current_user)


def admin(u=user):
    if u["role"] != "admin":
        raise HTTPException(403, "Admin only")
    return u


guard = Depends(admin)


@app.get("/me")
def me(u=user):
    return u


@app.post("/logout")
def logout(u=user):
    db.users.update_one({"_id": oid(u["id"])}, {"$inc": {"revision": 1}})
    return {"ok": True}


@app.post("/predict", response_model=Review)
def predict(p: Prompt, u=user):
    if not p.text.strip():
        raise HTTPException(422, "Enter a prompt")
    model, stats = app.state.bundle
    res = detect(model, stats["version"], p)
    db.totals.update_one(
        {"_id": "all"}, {"$inc": {"scans": 1, "matches": res.count}}, upsert=True
    )
    return res


@app.get("/metrics")
def metrics(u=user):
    return db.metrics.find_one({"version": app.state.bundle[1]["version"]}, {"_id": 0})


@app.post("/examples/{index}")
def example(index: int, u=user):
    if not 0 <= index < len(SAMPLES):
        raise HTTPException(404, "Unknown example")
    result = predict(Prompt(text=SAMPLES[index]), u)
    db.history.insert_one(
        dict(
            owner=u["id"],
            timestamp=now(),
            sample=index,
            original=SAMPLES[index],
            output=result.revised,
            version=result.version,
        )
    )
    return result


@app.get("/history")
def history(limit: int = Query(20, ge=1, le=100), u=user):
    return list(
        db.history.find({"owner": u["id"]}, {"_id": 0}).sort("_id", -1).limit(limit)
    )


@app.delete("/history")
def clear_history(u=user):
    return {"deleted": db.history.delete_many({"owner": u["id"]}).deleted_count}


@app.get("/profiles")
def profiles(u=user):
    return [
        dict(id=str(p.pop("_id")), **p)
        for p in db.profiles.find({"owner": u["id"]}, {"owner": 0})
    ]


@app.post("/profiles", status_code=201)
def create(p: Preset, u=user):
    return {
        "id": str(
            db.profiles.insert_one(dict(owner=u["id"], **p.model_dump())).inserted_id
        )
    }


@app.put("/profiles/{pid}")
def update(pid: str, p: Preset, u=user):
    if not db.profiles.update_one(
        {"_id": oid(pid), "owner": u["id"]}, {"$set": p.model_dump()}
    ).matched_count:
        raise HTTPException(404, "Unknown preset")
    return {"ok": True}


@app.delete("/profiles/{pid}")
def delete(pid: str, u=user):
    if not db.profiles.delete_one({"_id": oid(pid), "owner": u["id"]}).deleted_count:
        raise HTTPException(404, "Unknown preset")
    return {"ok": True}


@app.get("/admin/users")
def users(u=guard):
    return [public(x) for x in db.users.find({}, {"hash": 0}).limit(100)]


@app.delete("/admin/users/{uid}")
def remove(uid: str, u=guard):
    if not db.users.delete_one({"_id": oid(uid), "role": "user"}).deleted_count:
        raise HTTPException(404, "Unknown ordinary user")
    for c in [db.history, db.profiles]:
        c.delete_many({"owner": uid})
    return {"ok": True}


@app.get("/admin/history")
def logs(u=guard):
    return list(db.history.find({}, {"_id": 0}).sort("_id", -1).limit(100))


@app.get("/admin/pipeline")
def pipeline(u=guard):
    m = app.state.bundle[1]
    return {
        "source": "Gretel English_train",
        "counts": m["stats"],
        "features": m["dimensions"],
        "version": m["version"],
        "totals": db.totals.find_one({"_id": "all"}, {"_id": 0}) or {},
    }


@app.post("/admin/retrain")
def retrain(u=guard):
    if not lock.acquire(False):
        raise HTTPException(409, "Training in progress")
    try:
        install(train())
        return pipeline(u)
    finally:
        lock.release()

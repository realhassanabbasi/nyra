// Same-origin gateway keeps the signed token out of browser JavaScript.
import express from "express";
const app = express();
app.disable("x-powered-by");
const origin = process.env.ORIGIN || "http://localhost:3000";
const api = process.env.API_URL || "http://127.0.0.1:8000";
app.use(express.json({ limit: "100kb" }));
app.use(async (req, res) => {
  res.set("Cache-Control", "no-store");
  if (
    req.method !== "GET" &&
    (req.headers.origin !== origin || req.get("X-Nyra") !== "1")
  )
    return res.sendStatus(403);
  if (
    !/^\/(register|token|logout|predict|me|profiles|history|metrics|examples|admin)(\/[a-z0-9-]+)*$/.test(
      req.path,
    )
  )
    return res.sendStatus(404);
  const cookie = req.headers.cookie
    ?.split("; ")
    .find((s) => s.startsWith("nyra="))
    ?.slice(5);
  const login = req.path === "/token";
  const headers = {
    "Content-Type": login
      ? "application/x-www-form-urlencoded"
      : "application/json",
  };
  if (cookie) headers.Authorization = "Bearer " + cookie;
  const options = {
    httpOnly: true,
    secure: origin.startsWith("https:"),
    sameSite: "strict",
    path: "/",
  };
  try {
    const data = login
      ? new URLSearchParams(req.body)
      : JSON.stringify(req.body);
    const result = await fetch(api + req.originalUrl, {
      method: req.method,
      headers,
      body: ["POST", "PUT"].includes(req.method) ? data : undefined,
      signal: AbortSignal.timeout(90000),
    });
    const resultBody = await result.json();
    if (login && result.ok) {
      res.cookie("nyra", resultBody.access_token, {
        ...options,
        maxAge: 1200000,
      });
      return res.json({ ok: true });
    }
    if (req.path === "/logout" || (result.status === 401 && !login))
      res.clearCookie("nyra", options);
    res.status(result.status).json(resultBody);
  } catch {
    res.status(503).json({ detail: "Cannot reach the NYRA service." });
  }
});
app.use((err, req, res, next) =>
  res.status(400).json({ detail: "Invalid request." }),
);
app.listen(4000, "0.0.0.0");

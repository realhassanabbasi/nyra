"use client";
import { useState, useEffect } from "react";
export async function api(path, method = "GET", data) {
  const r = await fetch("/api/" + path, {
    method,
    cache: "no-store",
    headers: { "Content-Type": "application/json", "X-Nyra": "1" },
    body: data ? JSON.stringify(data) : undefined,
  });
  const json = await r.json().catch(() => ({ detail: "API unavailable." }));
  if (r.status === 401 && path !== "token") {
    location.replace("/login");
    throw Error("Sign in again.");
  }
  if (!r.ok) throw Error(json.detail || "Request failed.");
  return json;
}
export function useSession() {
  const [user, set] = useState(null),
    [error, fail] = useState("");
  useEffect(() => {
    api("me")
      .then(set)
      .catch((e) => fail(e.message));
  }, []);
  return { user, error };
}
export function Shell({ children, user }) {
  const [error, set] = useState("");
  return (
    <div className="app">
      <div className="top">
        <a className="logo" href="/">
          NYRA
        </a>
        <div>
          <a href="/dashboard">Workspace</a>
          <a href="/metrics">Metrics</a>
          <a href="/docs">Help</a>
          {user?.role === "admin" && <a href="/admin">Admin</a>}
          {user ? (
            <button
              onClick={async () => {
                try {
                  await api("logout", "POST", {});
                  location.replace("/");
                } catch (e) {
                  set(e.message);
                }
              }}
            >
              Sign out
            </button>
          ) : (
            <a href="/login">Sign in</a>
          )}
        </div>
      </div>
      <Notice error={error} />
      {children}
    </div>
  );
}
export function Notice({ error, children }) {
  return (
    <div role="status" className={error ? "warn" : "detail"}>
      {error || children}
    </div>
  );
}
export function Loading({ error }) {
  return (
    <Shell>
      <Notice error={error}>{"Loading workspace…"}</Notice>
    </Shell>
  );
}
export function Field({ label, ...props }) {
  return (
    <label>
      {label}
      <input required {...props} />
    </label>
  );
}
export function Panel({ title, children }) {
  return (
    <section className="panel">
      <h2>{title}</h2>
      {children}
    </section>
  );
}
export function Auth({ register = false }) {
  const [email, E] = useState(""),
    [pass, P] = useState(""),
    [busy, B] = useState(false),
    [error, F] = useState("");
  async function submit(e) {
    e.preventDefault();
    B(true);
    F("");
    try {
      if (register) await api("register", "POST", { email, password: pass });
      await api("token", "POST", { username: email, password: pass });
      location.replace("/dashboard");
    } catch (err) {
      F(err.message);
      B(false);
    }
  }
  return (
    <Shell>
      <form className="auth panel" onSubmit={submit}>
        <h1>{register ? "Create account" : "Welcome back"}</h1>
        <p>Review your prompt in a private workspace.</p>
        <Field
          label="Email"
          value={email}
          type="email"
          maxLength={200}
          autoComplete="email"
          onChange={(e) => E(e.target.value)}
        />
        <Field
          label="Password"
          type="password"
          value={pass}
          autoComplete={register ? "new-password" : "current-password"}
          minLength={10}
          maxLength={128}
          pattern="(?=.*[a-zA-Z])(?=.*[0-9]).{10,128}"
          onChange={(e) => P(e.target.value)}
        />
        <p>Use 10–128 characters with a letter and a number.</p>
        <Notice error={error} />
        <button disabled={busy} className="solid">
          {busy ? "Please wait…" : register ? "Register" : "Sign in"}
        </button>
        <p>
          <a href={register ? "/login" : "/register"}>
            {register ? "Already registered? Sign in" : "Create an account"}
          </a>{" "}
          · <a href="/#editor">Try as guest</a>
        </p>
      </form>
    </Shell>
  );
}

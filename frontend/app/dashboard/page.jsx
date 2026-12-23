"use client";
import {
  Shell,
  Panel,
  useSession,
  Loading,
  Notice,
  api,
} from "../../components/Common";
import Editor from "../../components/Editor";
import { useState, useEffect } from "react";
const base = { profile: "General", names: true, locations: true };
export default function Workspace() {
  const { user, error } = useSession();
  const [cfg, configure] = useState(base),
    [saved, presets] = useState([]),
    [history, log] = useState([]),
    [busy, working] = useState(false),
    [err, fail] = useState(""),
    [note, tell] = useState(""),
    [ur, lang] = useState(false),
    [sample, pick] = useState(0);
  const tr = (en, roman) => (ur ? roman : en);
  async function run(fn) {
    working(true);
    fail("");
    tell("");
    try {
      await fn();
    } catch (e) {
      fail(e.message);
    } finally {
      working(false);
    }
  }
  async function load() {
    const [a, b] = await Promise.all([api("profiles"), api("history")]);
    presets(a);
    log(b);
  }
  useEffect(() => {
    if (user) run(load);
  }, [user]);
  if (!user) return <Loading error={error} />;
  const profile = saved.find((p) => p.profile === cfg.profile);
  return (
    <Shell user={user}>
      <div className="row">
        <h1>{tr("Workspace", "Aap ka editor")}</h1>
        <button onClick={() => lang(!ur)}>
          {ur ? "English" : "Roman Urdu"}
        </button>
      </div>
      <p>
        {tr(
          "Scans run on the server in memory. Use fictional data.",
          "Server par jaanch hoti hai. Asli raaz ya password mat likhein.",
        )}
      </p>
      <Panel title={tr("Protection preset", "Hifazat ki settings")}>
        <div className="row">
          <label>
            {tr("Profile", "Mode")}
            <select
              disabled={busy}
              value={cfg.profile}
              onChange={(e) => {
                let profile = e.target.value;
                let p = saved.find((x) => x.profile === profile);
                configure(
                  p
                    ? { profile, names: p.names, locations: p.locations }
                    : { ...base, profile },
                );
              }}
            >
              {["General", "Student", "Teacher", "Engineer", "Custom"].map(
                (x) => (
                  <option key={x}>{x}</option>
                ),
              )}
            </select>
          </label>
          {["names", "locations"].map((k) => (
            <label key={k}>
              <input
                disabled={busy}
                type="checkbox"
                checked={cfg[k]}
                onChange={() => configure({ ...cfg, [k]: !cfg[k] })}
              />
              {k === "names" ? tr("Names", "Naam") : tr("Cities", "Shehar")}
            </label>
          ))}
          <button
            disabled={busy}
            onClick={() =>
              run(async () => {
                await api(
                  profile ? "profiles/" + profile.id : "profiles",
                  profile ? "PUT" : "POST",
                  cfg,
                );
                await load();
                tell("Preset saved.");
              })
            }
          >
            {profile ? "Update" : "Save"} preset
          </button>
          {profile && (
            <button
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await api("profiles/" + profile.id, "DELETE");
                  await load();
                  configure(base);
                  tell("Preset removed.");
                })
              }
            >
              Delete preset
            </button>
          )}
        </div>
        <p>
          {["Teacher", "Student"].includes(cfg.profile)
            ? "Also checks unlabelled 6–8 digit student numbers."
            : cfg.profile === "Engineer"
              ? "Also checks IPv4-like addresses."
              : "Unchecked details stay visible and still count toward risk. Presets apply to your next scan."}
        </p>
        <Notice error={err}>{busy ? "Working…" : note}</Notice>
      </Panel>
      <div className="ny-card">
        <Editor
          preset={cfg}
          roman={ur}
          setRoman={lang}
          predict={(req) => api("predict", "POST", req)}
        />
      </div>
      <p><a href="/guest/index.html#editor" target="_blank" rel="noopener noreferrer">Review a document locally ↗</a></p>
      <Panel title="Practice history">
        <p>
          Only this action records a fixed fictional prompt and its result in
          MongoDB. Your own text is excluded.
        </p>
        <div className="row">
          <select
            disabled={busy}
            style={{ width: "auto" }}
            aria-label="Practice example"
            value={sample}
            onChange={(e) => pick(+e.target.value)}
          >
            {["Invoice", "Roman Urdu", "API key"].map((s, i) => (
              <option key={s} value={i}>
                {s}
              </option>
            ))}
          </select>
          <button
            disabled={busy}
            onClick={() =>
              run(async () => {
                await api("examples/" + sample, "POST", {});
                await load();
              })
            }
          >
            Run and save example
          </button>
          {history.length > 0 && (
            <button
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await api("history", "DELETE");
                  await load();
                })
              }
            >
              Clear history
            </button>
          )}
        </div>
        {busy ? (
          <p>Working…</p>
        ) : !history.length ? (
          <p>No practice runs yet.</p>
        ) : (
          history.map((h, i) => (
            <details key={h.timestamp + i}>
              <summary>
                {new Date(h.timestamp).toLocaleString()} · Example{" "}
                {h.sample + 1}
              </summary>
              <p>{h.original}</p>
              {h.output}
            </details>
          ))
        )}
      </Panel>
    </Shell>
  );
}

"use client";
import { useState, useEffect } from "react";
import {
  Shell,
  Panel,
  Loading,
  Notice,
  useSession,
  api,
} from "../../components/Common";
export default function Admin() {
  const { user, error } = useSession(),
    [data, set] = useState(null),
    [busy, B] = useState(false),
    [err, F] = useState("");
  async function load(action) {
    B(true);
    F("");
    try {
      if (action) await action();
      set(
        await Promise.all(
          ["users", "history", "pipeline"].map((k) => api("admin/" + k)),
        ),
      );
    } catch (e) {
      F(e.message);
    } finally {
      B(false);
    }
  }
  useEffect(() => {
    if (user?.role === "admin") load();
  }, [user]);
  if (!user) return <Loading error={error} />;
  if (user.role !== "admin")
    return <Shell user={user}>Administrator access required.</Shell>;
  return (
    <Shell user={user}>
      <h1>Admin</h1>
      <Notice error={err}>{busy ? "Working…" : ""}</Notice>
      {data && (
        <>
          <Panel title="Training pipeline">
            <p>
              {data[2].source} · {data[2].counts.train} training rows ·{" "}
              {data[2].features} features
            </p>
            <p>
              {data[2].version} · {data[2].totals.scans || 0} scans
            </p>
            <button
              className="solid"
              disabled={busy}
              onClick={() => load(() => api("admin/retrain", "POST", {}))}
            >
              Retrain from versioned data
            </button>
          </Panel>
          <Panel title="Users">
            {data[0].map((u) => (
              <div className="line" key={u.id}>
                {u.email} · {u.role}{" "}
                {u.role === "user" && (
                  <button
                    disabled={busy}
                    onClick={() => {
                      if (
                        confirm(
                          "Permanently remove this user and their presets and sample history?",
                        )
                      )
                        load(() => api("admin/users/" + u.id, "DELETE"));
                    }}
                  >
                    Delete account
                  </button>
                )}
              </div>
            ))}
          </Panel>
          <Panel title="Practice logs">
            {data[1].length
              ? data[1].map((x, i) => (
                  <p key={i}>
                    {x.timestamp} · {x.owner} · {x.output}
                  </p>
                ))
              : "No examples yet."}
          </Panel>
        </>
      )}
    </Shell>
  );
}

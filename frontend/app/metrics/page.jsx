"use client";
import { useRef, useEffect, useState } from "react";
import {
  useSession,
  Loading,
  Shell,
  Panel,
  api,
} from "../../components/Common";
function Chart({ name, draw, summary }) {
  const ref = useRef();
  useEffect(() => {
    let c = ref.current.getContext("2d");
    c.setTransform(2, 0, 0, 2, 0, 0);
    c.clearRect(0, 0, 270, 240);
    c.font = "14px sans-serif";
    c.fillStyle = "#161723";
    draw(c);
  }, [draw]);
  return (
    <Panel title={name}>
      <canvas
        width="540"
        height="480"
        ref={ref}
        role="img"
        aria-label={summary}
      />
      <p>{summary}</p>
    </Panel>
  );
}
export default function Metrics() {
  const { user, error } = useSession(),
    [m, set] = useState(null),
    [err, fail] = useState("");
  useEffect(() => {
    if (user)
      api("metrics")
        .then(set)
        .catch((e) => fail(e.message));
  }, [user]);
  if (!user || !m) return <Loading error={error || err} />;
  const labels = ["accuracy", "precision", "recall", "f1"];
  return (
    <Shell user={user}>
      <h1>Model performance</h1>
      <p>
        English name candidates · {m.stats.test} held-out phrases · Trained{" "}
        {new Date(m.version).toLocaleString()}
      </p>
      <div className="plots">
        <Chart
          name="Classification"
          summary={labels
            .map((k) => k + " " + (m[k] * 100).toFixed(1) + "%")
            .join(" · ")}
          draw={(c) =>
            labels.forEach((k, i) => {
              let y = 26 + 54 * i;
              c.fillStyle = "#171827";
              c.fillText(k, 5, y);
              c.fillText((100 * m[k]).toFixed(1) + "%", 210, y);
              c.fillStyle = "#504af7";
              c.fillRect(5, y + 9, 255 * m[k], 12);
            })
          }
        />
        <Chart
          name="Confusion matrix"
          summary="Rows are actual labels. Columns are predictions."
          draw={(c) => {
            c.fillText("Other", 90, 24);
            c.fillText("Name", 194, 24);
            m.matrix.forEach((a, i) =>
              a.forEach((n, j) => {
                c.fillStyle = "#171827";
                c.fillText(i ? "Name" : "Other", 4, 90 + 95 * i);
                c.fillStyle = i === j ? "#514afa" : "#f6dce0";
                c.fillRect(60 + j * 99, 36 + i * 95, 95, 91);
                c.fillStyle = i === j ? "white" : "black";
                c.fillText(n, 93 + j * 99, 90 + i * 95);
              }),
            );
          }}
        />
        <Chart
          name="ROC curve"
          summary={
            "False positive rate (x) and true positive rate (y). AUC " +
            m.auc.toFixed(3)
          }
          draw={(c) => {
            c.strokeStyle = "#9092a4";
            c.strokeRect(30, 12, 220, 198);
            c.fillText("0", 11, 224);
            c.fillText("1", 249, 229);
            c.fillText("1", 10, 19);
            c.beginPath();
            c.moveTo(30, 210);
            c.lineTo(250, 12);
            c.stroke();
            c.beginPath();
            m.roc.forEach(([x, y]) => c.lineTo(30 + 220 * x, 210 - 198 * y));
            c.lineWidth = 3;
            c.strokeStyle = "#514afa";
            c.stroke();
          }}
        />
      </div>
      <p>
        These scores measure the name classifier on synthetic data. They do not
        measure overall prompt protection. <a href="/model">Model card</a>
      </p>
    </Shell>
  );
}

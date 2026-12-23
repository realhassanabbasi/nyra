"use client";
import { useState, useRef } from "react";
import { detect, safety, key, weight, escapeRE } from "./detect.mjs";
import { tasks, directions } from "./enhance.mjs";

const examples = [
  "Draft a reply to Amina Khan about her invoice. Send it to amina@example.com and copy Amina Khan on the update.",
  "My name is Zoya Mir and I live in Islamabad. Write a short introduction for my class.",
  "Mera naam Daniyal Baig hai aur main Lahore mein rehta hoon. Meri teacher ko email likho.",
  "I am Nora from Bristol. Explain binary search for my exam.",
];
const why = {
  Name: "Identifies a person",
  Location: "Can reveal where someone lives",
  Address: "Can identify a household",
  Email: "Direct contact information",
  Phone: "Direct contact information",
  Secret: "Can give access to an account",
  CNIC: "National identity number",
  Account: "Bank identifier",
  Card: "Payment details",
  Host: "Network address",
  Organization: "Can identify an affiliation",
  "Date of birth": "Personal identifier",
  "Student ID": "Student record number",
  Custom: "Selected by you",
};
const isHit = (x) => typeof x !== "string";
const urls = {
  ChatGPT: "https://chatgpt.com/",
  Claude: "https://claude.ai/",
  Gemini: "https://gemini.google.com/",
};
function Pick({ name, value, items, onChange }) {
  return (
    <label>
      {name}
      <select
        aria-label={name}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {items.map((x) => (
          <option key={x}>{x}</option>
        ))}
      </select>
    </label>
  );
}
function Score({ label, parts, revised, roman }) {
  const { score, level } = safety(parts, revised);
  if (!parts.some(isHit))
    return (
      <div className="score">
        <div>{label}</div>
        <small>{roman ? "Koi tafseel nahi mili" : "No matches to score"}</small>
      </div>
    );
  return (
    <div className="score" data-level={level}>
      <div>
        {label}
        <strong>{score}%</strong>
      </div>
      <div className="meter">
        <i style={{ width: score + "%" }} />
      </div>
      <small>
        {roman
          ? {
              High: "Zyada khatra",
              Medium: "Darmiyana khatra",
              Low: "Kam khatra",
            }[level]
          : level + " risk"}{" "}
        · {roman ? "Hifazat ka andaza" : "Estimated safety"}
      </small>
    </div>
  );
}
export default function Editor({ predict, preset, roman, setRoman }) {
  const [ur, lang] = useState(false),
    sw = roman ?? ur,
    tr = (a, b) => (sw ? b : a);
  const container = useRef(),
    input = useRef(),
    out = useRef(),
    sample = useRef(0);
  const [draft, write] = useState(predict ? "" : examples[0]),
    [manual, mark] = useState([]),
    [parts, review] = useState(null);
  const [reply, paste] = useState(""),
    [restored, restore] = useState(""),
    [note, tell] = useState(""),
    [busy, wait] = useState(false);
  const [enhance, mode] = useState(false),
    [style, styleAs] = useState("realistic"),
    [localProfile, choose] = useState("General"),
    [settings, options] = useState(false);
  const [task, pick] = useState("Auto"),
    [target, aim] = useState("ChatGPT"),
    [tone, speak] = useState("Original"),
    [format, arrange] = useState("Auto");
  const profile = preset?.profile || localProfile;
  const hits = parts?.filter(isHit) || [],
    unique = [...new Map(hits.map((x) => [key(x), x])).values()];
  const visible = unique.filter((x) => x.keep).length;
  const revised =
    parts
      ?.map((x) => (isHit(x) ? (x.keep ? x.original : x.alias) : x))
      .join("") || "";
  const { kind, prefix, suffix } = enhance
    ? directions(revised, { task, target, tone, format, profile, roman: sw })
    : { prefix: "", suffix: "" };
  const output = prefix + revised + suffix;
  function forget() {
    tell("");
    paste("");
    restore("");
  }
  function reset(value) {
    forget();
    review(null);
    write(value);
    mark([]);
  }
  function toggle(hit) {
    forget();
    review(
      parts.map((x) =>
        isHit(x) && key(x) === key(hit) ? { ...x, keep: !x.keep } : x,
      ),
    );
  }
  function select() {
    const el = input.current,
      v = draft.slice(el.selectionStart, el.selectionEnd).trim();
    if (!v || manual.length >= 50)
      return tell(
        tr(
          "Select text in the prompt first. Up to 50 selections.",
          "Pehle lafz select karein. Zyada se zyada 50.",
        ),
      );
    mark([...new Set([...manual, v])]);
    tell(
      tr("All occurrences will be checked.", "Yeh lafz har jagah check hoga."),
    );
  }
  async function scan() {
    if (!draft.trim()) {
      input.current.focus();
      return tell(tr("Write a prompt first.", "Pehle prompt likhein."));
    }
    forget();
    wait(true);
    try {
      const request = { text: draft, manual, profile, style };
      const result = await (predict || detect)(request);
      // Always find both categories. Opt-outs stay visible, flagged and included in the risk.
      review(
        result.parts.map((x) =>
          isHit(x)
            ? {
                ...x,
                keep:
                  (x.kind === "Name" && preset?.names === false) ||
                  (x.kind === "Location" && preset?.locations === false),
              }
            : x,
        ),
      );
      options(false);
      requestAnimationFrame(() => {
        if (container.current?.getBoundingClientRect().top < 90)
          container.current.scrollIntoView({
            block: "start",
            behavior: "instant",
          });
      });
    } catch {
      tell(
        tr(
          "Scan failed. Your draft is still here. Please try again.",
          "Jaanch nahi hui. Dobara koshish karein.",
        ),
      );
    } finally {
      wait(false);
    }
  }
  function reverse() {
    const map = new Map(
      hits.filter((x) => !x.keep).map((x) => [x.alias, x.original]),
    );
    const alts = [...map.keys()]
      .sort((a, b) => b.length - a.length)
      .map(escapeRE);
    restore(
      alts.length
        ? reply.replace(
            new RegExp("(?<![\\w])(?:" + alts.join("|") + ")(?![\\w])", "g"),
            (x) => map.get(x),
          )
        : reply,
    );
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(output);
      tell(tr("Copied to your clipboard.", "Copy ho gaya."));
    } catch {
      const range = document.createRange();
      range.selectNodeContents(out.current);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      tell(
        tr(
          "Text selected. Use your device’s Copy command.",
          "Text select ho gaya. Copy karein.",
        ),
      );
    }
  }
  function change(fn) {
    return (v) => {
      forget();
      fn(v);
    };
  }
  return (
    <div ref={container} className="ny"
      onPointerMove={event => {
        if(event.pointerType !== "mouse" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
        const card=event.currentTarget, rect=card.getBoundingClientRect()
        card.style.setProperty("--light-x", (event.clientX-rect.left)+"px")
        card.style.setProperty("--light-y", (event.clientY-rect.top)+"px")
      }}
    >
      <div className="ny-head">
        <div className="ny-modes" role="group" aria-label="Editor mode">
          {[tr("Protect", "Hifazat"), tr("Enhance", "Behtar karein")].map(
            (x, i) => (
              <button
                key={i}
                disabled={busy}
                aria-pressed={enhance === !!i}
                onClick={() => change(mode)(!!i)}
              >
                {x}
              </button>
            ),
          )}
        </div>
        {!predict && (
          <button
            className="ny-lang"
            onClick={() => change(setRoman || lang)(!sw)}
          >
            {sw ? "English" : "Roman Urdu"}
          </button>
        )}
        <button disabled={busy} onClick={() => reset("")}>
          {tr("Clear", "Saaf karein")}
        </button>
      </div>
      {enhance && (
        <div className="ny-options">
          <Pick
            name={tr("For", "Kis ke liye")}
            items={["ChatGPT", "Claude", "Gemini", "Work", "Other"]}
            value={target}
            onChange={change(aim)}
          />
          <Pick
            name={tr("Task", "Kaam")}
            items={["Auto", ...Object.keys(tasks)]}
            value={task}
            onChange={change(pick)}
          />
          <Pick
            name={tr("Tone", "Lehja")}
            items={["Original", "Simple", "Friendly", "Professional"]}
            value={tone}
            onChange={change(speak)}
          />
          <Pick
            name={tr("Format", "Tarteeb")}
            items={["Auto", "Brief", "Bullets", "Steps", "Table"]}
            value={format}
            onChange={change(arrange)}
          />
          <small>
            {tr(
              "Protects details first, then adds task instructions locally. Nothing is sent to an AI.",
              "Pehle tafseel chhupayen, phir hidayaat shamil karein. AI ko kuch nahi bheja jata.",
            )}
          </small>
        </div>
      )}
      {!parts ? (
        <>
          <div className="ny-line">
            <label htmlFor="entry">
              {tr("Original prompt", "Asal prompt")}
            </label>
            <button
              disabled={busy}
              onClick={() => {
                sample.current = (sample.current + 1) % examples.length;
                reset(examples[sample.current]);
              }}
            >
              {tr("Next example", "Agli misaal")} ↗
            </button>
          </div>
          <textarea
            id="entry"
            onDragOver={e => {
              if (!predict && e.dataTransfer.types.includes("Files")) e.preventDefault();
            }}
            onDrop={e => {
              const file = e.dataTransfer.files[0];
              if (!predict && file) {
                e.preventDefault();
                window.nyraDocuments.attach(file, detect, reset);
              }
            }}
            ref={input}
            disabled={busy}
            aria-label={predict ? "Prompt" : "Original prompt"}
            spellCheck={false}
            autoComplete="off"
            maxLength={8000}
            placeholder={tr(
              "Type or paste a fictional prompt…",
              "Apna prompt yahan likhein…",
            )}
            value={draft}
            onChange={(e) => reset(e.target.value)}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === "Enter") scan();
            }}
          />
          <div className="ny-tools">
            {!predict && (
              <label className="attach native-picker" title={tr("Attach a document up to 12 MB","12 MB tak ki file lagayein")}>
                <span aria-hidden="true" />{tr("Attach","File")}
                <input id="document-input" type="file" disabled={busy}
                  aria-label={tr("Attach document","File kholein")}
                  onChange={e => {
                    const file = e.target.files[0];
                    e.target.value = "";
                    if (file) window.nyraDocuments.attach(file, detect, reset);
                  }}/>
              </label>
            )}
            <button
              disabled={busy}
              onMouseDown={(e) => e.preventDefault()}
              onClick={select}
            >
              {tr("Mark selection", "Lafz chunein")}
              {manual.length ? " (" + manual.length + ")" : ""}
            </button>
            <button
              aria-expanded={settings}
              disabled={busy}
              onClick={() => options(!settings)}
            >
              {tr("Options", "Settings")} {settings ? "−" : "+"}
            </button>
            <button className="ny-primary" disabled={busy} onClick={scan}>
              {busy
                ? "…"
                : enhance
                  ? tr("Enhance prompt", "Behtar karein")
                  : tr("Find details", "Jaanch karein")}
              <span aria-hidden="true"> ↗</span>
            </button>
          </div>
          {settings && (
            <div className="ny-options">
              {!predict && <>
                <button type="button" disabled={busy}
                  onClick={() => window.nyraDocuments.paste(detect, reset)}>
                  {tr("Paste document text","File ka matn paste karein")}
                </button>
                <button type="button" disabled={busy || !draft.trim()}
                  onClick={() => window.nyraDocuments.review(draft, detect, reset)}>
                  {tr("Check sharing risk","Share karne ka khatra dekhein")}
                </button>
              </>}
              {!predict && (
                <Pick
                  name="Profile"
                  items={[
                    "General",
                    "Student",
                    "Teacher",
                    "Engineer",
                    "Custom",
                  ]}
                  value={profile}
                  onChange={choose}
                />
              )}
              <Pick
                name={tr("Replace with", "Tabdeeli")}
                items={["Realistic aliases", "Placeholders"]}
                value={
                  style === "realistic" ? "Realistic aliases" : "Placeholders"
                }
                onChange={(v) =>
                  styleAs(v === "Placeholders" ? "placeholder" : "realistic")
                }
              />
              <small>
                {tr(
                  {
                    Student: "Also checks student numbers.",
                    Teacher: "Also checks student numbers.",
                    Engineer: "Also checks IPv4 addresses.",
                    Custom: "Select extra words to protect them.",
                  }[profile] ||
                    "Names, places, contact details, identifiers and common secrets.",
                  "Jo reh jaye usay select karein.",
                )}
              </small>
            </div>
          )}
          <div className="ny-note">
            {tr(
              "Use fictional details. Select anything a scan might miss.",
              "Farzi maloomat likhein. Jo reh jaye usay select karein.",
            )}
          </div>
        </>
      ) : (
        <>
          <div className="ny-scores" aria-live="polite">
            <Score label={tr("Original", "Asal")} parts={parts} roman={sw} />
            <Score
              label={enhance ? tr("Enhanced", "Behtar") : tr("Revised", "Naya")}
              parts={parts}
              revised
              roman={sw}
            />
          </div>
          <div className="ny-pair">
            <div>
              <div className="ny-label">
                {tr("Original prompt", "Asal prompt")}
              </div>
              <div className="ny-text">
                {parts.map((x, i) =>
                  isHit(x) ? <mark key={i}>{x.original}</mark> : x,
                )}
              </div>
            </div>
            <div>
              <div className="ny-label">
                {enhance
                  ? kind + " · " + target
                  : tr("Revised prompt", "Naya prompt")}
              </div>
              <div className="ny-text" id="result" ref={out}>
                {prefix}
                {parts.map((x, i) =>
                  isHit(x) ? (
                    <button
                      key={i}
                      title={x.kind + " · " + why[x.kind]}
                      className={"ny-token" + (x.keep ? " raw" : "")}
                      aria-pressed={!x.keep}
                      onClick={() => toggle(x)}
                    >
                      {x.keep ? x.original : x.alias}
                    </button>
                  ) : (
                    x
                  ),
                )}
                {suffix}
              </div>
            </div>
          </div>
          <div
            className={"ny-status" + (visible || !hits.length ? " danger" : "")}
            role="status"
          >
            {visible
              ? tr(
                  visible +
                    (visible === 1
                      ? " original detail is"
                      : " original details are") +
                    " visible. Review the red text before copying.",
                  visible +
                    " asli tafseel nazar aa rahi hain. Laal lafz check karein.",
                )
              : hits.length
                ? tr(
                    hits.length +
                      (hits.length === 1 ? " match" : " matches") +
                      " · Tap a replacement to restore it everywhere.",
                    hits.length +
                      " jagah · Asal lafz ke liye badle hue lafz par tap karein.",
                  )
                : tr(
                    "No matches found. NYRA can miss details. Edit and mark anything sensitive.",
                    "Kuch nahi mila. Dobara parhein aur zaroori lafz khud chunein.",
                  )}
          </div>
          <div className="ny-tools">
            <button
              onClick={() => {
                forget();
                review(null);
              }}
            >
              {tr("Edit original", "Asal badlein")}
            </button>
            {enhance && urls[target] && (
              <a target="_blank" rel="noopener noreferrer" href={urls[target]}>
                Open {target} ↗
              </a>
            )}
            <button className="ny-primary" onClick={copy}>
              {enhance
                ? tr("Copy enhanced", "Copy karein")
                : tr("Copy revised", "Copy karein")}
            </button>
          </div>
          <div className="ny-note">
            {tr(
              "Only detected risks count. Even 100% can miss details. Review before sharing.",
              "Sirf mili hui tafseel ka andaza hai. 100% par bhi share karne se pehle parhein.",
            )}
          </div>
          <details className="ny-details">
            <summary>
              {tr("Review changes & scoring", "Tabdeeli aur score dekhein")} ·{" "}
              {unique.length}
            </summary>
            <p>
              {tr(
                "Start at 100. Each distinct exposed value deducts points once, down to zero. Generated stand-ins are excluded. This score cannot predict whether someone could identify you.",
                "Har alag asli tafseel par 100 mein se number kam hote hain. Farzi lafz nahi gine jate.",
              )}
            </p>
            {unique.map((x) => (
              <div className="ny-item" key={key(x)}>
                <div>
                  <b>{x.kind}</b> · −{weight(x.kind)}{" "}
                  <small>
                    {why[x.kind]}
                    {x.kind === "Name"
                      ? x.confidence
                        ? " · Model " + Math.round(x.confidence * 100) + "%"
                        : " · Check this name"
                      : ""}
                  </small>
                </div>
                <div>
                  {x.original} → {x.keep ? tr("Visible", "Zahir") : x.alias}
                </div>
                <button aria-pressed={!x.keep} onClick={() => toggle(x)}>
                  {x.keep
                    ? tr("Protect", "Chhupayein")
                    : tr("Keep original", "Asal rakhein")}
                </button>
              </div>
            ))}
          </details>
          {hits.length > 0 && (
            <details className="ny-details">
              <summary>
                {tr(
                  "Restore an AI reply",
                  "AI ke jawab mein asal lafz wapas layein",
                )}
              </summary>
              <p>
                {tr(
                  "Only exact replacements can be restored. Keep this tab open.",
                  "Sirf wohi badle hue lafz wapas aa sakte hain. Tab khula rakhein.",
                )}
              </p>
              <textarea
                aria-label="AI response"
                autoComplete="off"
                spellCheck={false}
                placeholder="Paste a reply here…"
                maxLength={20000}
                value={reply}
                onChange={(e) => {
                  paste(e.target.value);
                  restore("");
                }}
              />
              <button disabled={!reply} onClick={reverse}>
                {tr(
                  predict ? "Restore locally" : "Restore original details",
                  "Asal tafseel wapas layein",
                )}
              </button>
              <div className="ny-reply" aria-live="polite">
                {restored}
              </div>
            </details>
          )}
        </>
      )}
      {note && (
        <div className="ny-notice" role="status">
          {note}
        </div>
      )}
    </div>
  );
}

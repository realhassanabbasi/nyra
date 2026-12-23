import data from "./detector.json" with { type: "json" };
export const escapeRE = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const stop = new Set(data.STOP);
const normalize = (v) => v.toLowerCase();
export const key = (x) => x.kind + "|" + normalize(x.original);
export const weight = (k) => data.WEIGHTS[k] ?? 20;
export function safety(parts, remaining = false) {
  const distinct = new Map();
  const plain = remaining
    ? normalize(parts.map((x) => (typeof x === "string" ? x : " ")).join(" "))
    : "";
  for (const x of parts)
    if (
      typeof x !== "string" &&
      (!remaining ||
        x.keep ||
        new RegExp(
          "(?<![\\w])" + escapeRE(normalize(x.original)) + "(?![\\w])",
        ).test(plain))
    )
      distinct.set(key(x), weight(x.kind));
  const risk = Math.min(
    100,
    [...distinct.values()].reduce((a, b) => a + b, 0),
  );
  return {
    score: 100 - risk,
    level: risk >= 55 ? "High" : risk >= 20 ? "Medium" : "Low",
    count: distinct.size,
  };
}
// Offline equivalent of the fitted char_wb TF-IDF + scaled lengths + word count pipeline.
export function nameProbability(text) {
  const words = normalize(text).split(/\s+/);
  const grams = new Map();
  for (let word of words) {
    const padded = " " + word + " ";
    for (let n = 2; n <= 4; n++) {
      for (let j = 0; j + n <= padded.length; j++) {
        const g = padded.slice(j, j + n);
        if (Object.hasOwn(data.grams, g)) grams.set(g, (grams.get(g) || 0) + 1);
      }
    }
  }
  let norm = 0,
    dot = 0;
  for (const [g, count] of grams) {
    const [idf, w] = data.grams[g],
      v = count * idf;
    dot += w * v;
    norm += v * v;
  }
  const shape = [
    text.length,
    words[0].length,
    words.at(-1).length,
    (text.match(/[aeiou]/gi) || []).length,
    new Set(normalize(text)).size,
  ];
  let z =
    data.bias +
    (norm ? dot / Math.sqrt(norm) : 0) +
    data.extra[words.length + 3];
  shape.forEach((x, i) => {
    z += ((x - data.mean[i]) / data.scale[i]) * data.extra[i];
  });
  return 1 / (1 + Math.exp(-z));
}
function alias(k, n, style) {
  if (style === "placeholder")
    return "[" + k.toUpperCase().replaceAll(" ", "_") + "_" + n + "]";
  const pad = (len, v = n) => String(v).padStart(len, "0");
  return (
    data.ALIASES[k]?.[n - 1] ??
    {
      Email: "contact" + n + "@example.org",
      CNIC: "00000-" + pad(7) + "-0",
      Phone: "+1 202 555 01" + pad(2),
      Address: "House " + n + ", Street 4, Example Colony",
      "Date of birth": pad(2, (n % 28) + 1) + "/01/1990",
      "Student ID": "DEMO-" + pad(4),
      Custom: "[Detail " + n + "]",
      Card: "[CARD-" + n + "]",
      Secret: "[SECRET-" + n + "]",
      Account: "[ACCOUNT-" + n + "]",
    }[k] ??
    "[" + k + " " + n + "]"
  );
}
export function detect({
  text,
  manual = [],
  profile = "General",
  style = "realistic",
}) {
  const hits = [];
  function add(a, b, kind, confidence = null) {
    if (b > a) hits.push({ a, b, kind, confidence });
  }
  for (const v of new Set(manual))
    if (v.trim())
      for (let m of text.matchAll(new RegExp(escapeRE(v), "gi")))
        add(m.index, m.index + v.length, "Custom");
  const patterns = [...data.PATTERNS];
  if (data.EXTRA[profile]) patterns.push(data.EXTRA[profile]);
  for (const [kind, pattern] of patterns)
    for (let m of text.matchAll(new RegExp(pattern, "gid")))
      add(...(m.indices[1] || m.indices[0]), kind);
  function capture(start, kind) {
    const begin = start;
    let end = start;
    for (let j = 0; j < 5; j++) {
      const word = text.slice(start).match(new RegExp("^" + data.TOKEN))?.[0];
      if (!word || stop.has(normalize(word))) break;
      end = start + word.length;
      let space = text.slice(end).match(/^[ \t]+/);
      if (!space) break;
      start = end + space[0].length;
    }
    add(begin, end, kind);
    const tail = text.slice(end).match(new RegExp("^" + data.TAIL, "i"));
    if (kind === "Name" && end > begin && tail)
      capture(end + tail[0].length, "Location");
  }
  const short = text.match(new RegExp(data.SHORT, "id"));
  if (short && !short[1].split(/ +/).some((w) => stop.has(normalize(w)))) {
    const city = data.PATTERNS.find(([kind]) => kind === "Location")[1];
    if (
      !short[0].includes(",") ||
      new RegExp("^" + city, "i").test(text.slice(short[0].length))
    ) {
      add(...short.indices[1], "Name");
      capture(short[0].length, "Location");
    }
  }
  for (const [kind, cue] of Object.entries(data.CUES))
    for (const m of text.matchAll(new RegExp(cue, "gi")))
      capture(m.index + m[0].length, kind);
  for (const m of text.matchAll(new RegExp(data.ROMAN, "gi"))) {
    const v = m[1].split(/ +/).at(-1),
      end = m.index + m[1].length;
    if (!stop.has(normalize(v))) add(end - v.length, end, "Location");
  }
  for (const m of text.matchAll(new RegExp(data.candidate, "g"))) {
    const a = m.index,
      b = a + m[0].length;
    if (
      normalize(m[0])
        .split(/\s+/)
        .some((w) => stop.has(w)) ||
      hits.some((h) => h.a < b && h.b > a && (a !== h.a || b !== h.b))
    )
      continue;
    const score = nameProbability(m[0]);
    if (score >= 0.5) add(a, b, "Name", score);
  }
  const places = new Set(
    hits.filter((h) => h.kind === "Location").map((h) => h.a + "," + h.b),
  );
  for (let i = hits.length - 1; i >= 0; i--) {
    const h = hits[i];
    if (h.kind === "Name" && places.has(h.a + "," + h.b)) hits.splice(i, 1);
  }
  const forms = new Map();
  for (const { a, b, kind } of hits)
    if (["Name", "Location", "Organization"].includes(kind)) {
      const name = text.slice(a, b),
        first = name.split(/\s+/)[0];
      forms.set(name, kind);
      if (kind === "Name" && first.length > 2) forms.set(first, kind);
    }
  for (const [v, kind] of forms)
    for (const m of text.matchAll(
      new RegExp("\\b" + escapeRE(v) + "\\b", "gi"),
    ))
      add(m.index, m.index + v.length, kind);
  const merged = [];
  for (const h of hits.sort((x, y) => x.a - y.a || y.b - x.b)) {
    const prev = merged.at(-1);
    if (!prev || h.a >= prev.b) merged.push(h);
    else if (h.b > prev.b)
      Object.assign(prev, { b: h.b, kind: "Custom", confidence: null });
    else if (
      h.a === prev.a &&
      h.b === prev.b &&
      h.kind === prev.kind &&
      h.confidence
    )
      prev.confidence = h.confidence;
  }
  const parts = [],
    lookup = new Map(),
    counts = {},
    source = normalize(text);
  const originalWords = new Set(source.match(/\w+/g) || []);
  let p = 0;
  for (const { a, b, kind, confidence } of merged) {
    if (p < a) parts.push(text.slice(p, a));
    const x = { kind, original: text.slice(a, b), confidence },
      id = key(x);
    if (!lookup.has(id)) {
      let n = (counts[kind] || 0) + 1;
      while (
        source.includes(normalize(alias(kind, n, style))) ||
        (kind === "Name" &&
          style === "realistic" &&
          n <= data.ALIASES.Name.length &&
          normalize(alias(kind, n, style))
            .split(" ")
            .some((v) => originalWords.has(v)))
      )
        n++;
      lookup.set(id, alias(kind, n, style));
      counts[kind] = n;
    }
    parts.push({ ...x, alias: lookup.get(id) });
    p = b;
  }
  if (p < text.length) parts.push(text.slice(p));
  return { parts, count: merged.length, version: data.version };
}

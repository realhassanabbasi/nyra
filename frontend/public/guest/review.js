(() => {
  const get = id => document.getElementById(id);
  const panel = get("document-review");
  const studio = get("studio");
  const exportOptions = get("export-options");
  const exportButton = get("export-text");
  const exportNote = get("export-note");
  const share = get("share-text");
  const save = get("save-text");
  const entry = get("file-text");
  const results = get("file-results");
  const summary = get("review-summary");
  const status = get("file-status");
  const nav = panel.querySelector(".risk-nav");
  const filters = get("risk-filters");
  const change = get("change-risk"), riskEditor = get("risk-editor");
  const replacement = get("replacement");
  const pdf = get("download-pdf"), info = get("pdf-info");
  const undo = [];
  let detect, useDraft, request, encoder, report, originalScore, geometry;
  let pdfURL, prepareTimer, positioned;
  function clearPDF() {
    clearTimeout(prepareTimer);
    if (pdfURL) URL.revokeObjectURL(pdfURL);
    pdfURL = null;
    pdf.removeAttribute("href");
    pdf.hidden = info.hidden = true;
    info.textContent = "";
  }
  function remember() {
    if (entry.value && entry.value !== undo.at(-1)) undo.push(entry.value);
    if (undo.length > 12) undo.shift();
  }
  function stopChange() {
    riskEditor.hidden = true;
    replacement.value = "";
    change.setAttribute("aria-expanded","false");
    panel.classList.remove("changing");
  }
  let note = "", filter = "All", selected = [], current = 0;

  function open(name) {
    request?.abort();
    request = new AbortController();
    studio.hidden = true;
    panel.hidden = false;
    get("file-name").textContent = name;
    get("file-review-body").hidden = true;
    get("scan-help").open = false;
    reset();
    panel.scrollIntoView({block:"nearest",behavior:"instant"});
    get("close-file").focus({preventScroll:true});
    return request.signal;
  }
  function closeExport() {
    if (save.hasAttribute("href")) {
      URL.revokeObjectURL(save.href);
      save.removeAttribute("href");
    }
    exportOptions.hidden = true;
    exportButton.setAttribute("aria-expanded","false");
    exportNote.textContent = "";
  }
  function reset() {
    closeExport();
    entry.value = "";
    entry.placeholder = "";
    entry.readOnly = false;
    clearPDF();
    stopChange();
    panel.classList.remove("scanning");
    undo.length = 0;
    originalScore = geometry = report = null;
    selected = [];
    results.replaceChildren();
    filters.replaceChildren();
    get("risk-description").textContent = "";
    get("file-status").textContent = "";
    note = "";
  }
  function close() {
    request?.abort();
    reset();
    get("file-name").textContent = "";
    panel.hidden = true;
    studio.hidden = false;
    studio.querySelector("#document-input")?.focus({preventScroll:true});
    studio.scrollIntoView({block:"nearest",behavior:"instant"});
  }
  function updateActions() {
    const length = entry.value.length;
    const blank = !entry.value.trim();
    get("check-file").disabled = blank || entry.readOnly;
    exportButton.disabled = blank || entry.readOnly;
    closeExport();
    get("use-text").hidden = length > 8000;
    get("use-text").disabled = blank || entry.readOnly;
    get("undo-file").hidden = !undo.length || entry.readOnly;
    status.textContent = [length.toLocaleString() + " characters", "Text only", length > 8000 ? "Shorten to 8,000 characters to use in the editor." : "", note].filter(Boolean).join(" · ");
  }
  function edit() {
    clearPDF();
    stopChange();
    report = null;
    selected = [];
    results.replaceChildren();
    results.hidden = summary.hidden = get("edit-file").hidden = get("hide-file").hidden = true;
    entry.hidden = get("check-file").hidden = get("file-review-body").hidden = false;
    entry.readOnly = false;
    updateActions();
  }
  function load(text,warning="") {
    entry.value = text;
    note = warning;
    edit();
    entry.scrollTop = 0;
    panel.scrollIntoView({block:"start",behavior:"instant"});
  }
  async function attach(file,detector,update) {
    detect = detector;
    useDraft = update;
    const signal = open(file.name);
    status.textContent = "Reading text on this device…";
    try {
      const {readDocument} = await import("./documents.mjs");
      const {text,note,layout} = await readDocument(file);
      if (signal.aborted) return;
      geometry = layout;
      load(text,note);
      await check();
    } catch (error) {
      if (signal.aborted) return;
      status.textContent = error.name === "Error" && !error.message.includes("import")
        ? error.message : "Unable to read this document. Try a smaller UTF-8 text file.";
    }
  };
  get("change-file").onchange = event => {
    const file = event.target.files[0];
    event.target.value = "";
    if (file) attach(file,detect,useDraft);
  };
  get("close-file").onclick = close;
  panel.onkeydown = event => {
    if (event.key !== "Escape") return;
    if (!riskEditor.hidden) { stopChange(); change.focus(); }
    else if (exportOptions.hidden) close();
    else { closeExport(); exportButton.focus(); }
  };
  entry.oninput = () => {
    updateActions();
  };
  get("edit-file").onclick = () => {
    remember();
    edit();
    entry.focus();
  };
  get("use-text").onclick = () => {
    if (entry.value.length > 8000) return;
    useDraft(entry.value);
    close();
    requestAnimationFrame(() => get("entry")?.focus({preventScroll:true}));
  };
  // Only export a newly generated text copy. Never pass the source file or its name.
  const asFile = () => new File([entry.value], "NYRA-review.txt", {type:"text/plain"});
  function shareMode(file) {
    if (typeof navigator.share !== "function") return "";
    try {
      if (navigator.canShare?.({files:[file]})) return "file";
      if (!navigator.canShare || navigator.canShare({text:entry.value})) return "text";
    } catch { /* Some embedded browsers deny Web Share. */ }
    return "";
  }
  exportButton.onclick = () => {
    if (!exportOptions.hidden) return closeExport();
    const file = asFile();
    save.href = URL.createObjectURL(file);
    const mode = shareMode(file);
    share.hidden = !mode;
    share.textContent = mode === "file" ? "Share .txt" : "Share text";
    exportOptions.hidden = false;
    exportButton.setAttribute("aria-expanded","true");
    const warning = report?.spans.length ? "Highlighted details are still included. Hide them first if needed. "
      : !report ? "Check the current text before sharing. " : "Review the text before sharing. ";
    exportNote.textContent = warning + (mode ? "Only this text copy will be shared." : "Save the .txt and attach it in your app, or copy the text.");
    exportOptions.scrollIntoView({block:"nearest"});
  };
  share.onclick = async () => {
    const signal = request.signal;
    const file = asFile();
    const mode = shareMode(file);
    try {
      if (!mode) throw Error("Share unavailable");
      await navigator.share(mode === "file" ? {files:[file]} : {text:entry.value});
      if (!signal.aborted) exportNote.textContent = "Text passed to the selected app.";
    } catch (err) {
      if (!signal.aborted && err.name !== "AbortError") {
        exportNote.textContent = "Sharing unavailable here. Save the .txt file and attach it in your app.";
      }
    }
  };
  get("copy-text").onclick = async () => {
    const signal = request.signal;
    try {
      await navigator.clipboard.writeText(entry.value);
      if (!signal.aborted) exportNote.textContent = "Text copied to your clipboard.";
    } catch {
      if (signal.aborted) return;
      if (!entry.hidden) {
        entry.focus();
        entry.select();
      } else {
        const range = document.createRange();
        range.selectNodeContents(results);
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
      }
      exportNote.textContent = "Text selected. Use your device’s Copy command.";
    }
  };
  function beginChange() {
    const span = selected[current];
    if (!span || entry.readOnly) return;
    closeExport();
    riskEditor.hidden = false;
    panel.classList.add("changing");
    change.setAttribute("aria-expanded","true");
    replacement.maxLength = 200000-entry.value.length+(span.end-span.start);
    replacement.value = entry.value.slice(span.start,span.end);
    replacement.focus({preventScroll:true});
    replacement.select();
    riskEditor.scrollIntoView({block:"nearest",behavior:"instant"});
  }
  change.onclick = () => riskEditor.hidden ? beginChange() : stopChange();
  get("cancel-risk").onclick = () => { stopChange(); change.focus({preventScroll:true}); };
  function applyChange(value) {
    const span = selected[current];
    if (!span || entry.readOnly) return;
    const next = entry.value.slice(0,span.start) + value + entry.value.slice(span.end);
    if (next === entry.value) return stopChange();
    if (!next.trim()) {
      replacement.value = "[hidden]";
      return applyChange("[hidden]");
    }
    commit(next,span.start);
  }
  riskEditor.onsubmit = event => {
    event.preventDefault();
    applyChange(replacement.value);
  };
  get("mask-risk").onclick = () => applyChange("[hidden]");
  function navigate(index) {
    if (!selected.length) return;
    stopChange();
    selected[current]?.mark.classList.remove("selected");
    current = (index + selected.length) % selected.length;
    const {mark,labels} = selected[current];
    mark.classList.add("selected");
    get("risk-description").textContent = labels.join(" · ");
    get("risk-index").textContent = (current+1) + " / " + selected.length;
    const delta = mark.getBoundingClientRect().top - results.getBoundingClientRect().top;
    results.scrollTop += delta - 45;
  }
  get("earlier").onclick = () => navigate(current-1);
  get("later").onclick = () => navigate(current+1);
  function highlight(group) {
    stopChange();
    filter = group;
    selected = [];
    const fragment = document.createDocumentFragment();
    let start = 0;
    for (const span of report.spans) {
      if (filter !== "All" && !span.labels.some(kind => report.groupOf(kind) === filter)) continue;
      fragment.append(entry.value.slice(start,span.start));
      const mark = document.createElement("mark");
      mark.textContent = entry.value.slice(span.start,span.end);
      mark.title = span.labels.join(" · ");
      mark.dataset.type = report.groupOf(span.labels[0]);
      const index = selected.length;
      mark.title += " · Change this passage";
      mark.onclick = () => { navigate(index); beginChange(); };
      selected.push({...span,mark});
      fragment.append(mark);
      start = span.end;
    }
    fragment.append(entry.value.slice(start));
    results.replaceChildren(fragment);
    for (const button of filters.children) button.setAttribute("aria-pressed",button.dataset.group === filter);
    nav.hidden = !selected.length;
    results.scrollTop = 0;
    navigate(0);
    get("hide-file").textContent = filter === "All" ? "Hide flagged text" : "Hide filtered text";
  }
  function render(anchor) {
    const {spans,level,groupOf,score} = report;
    if (originalScore == null) originalScore = score;
    get("doc-score").textContent = score + "%";
    get("old-score").textContent = originalScore === score ? "" : "Original " + originalScore + "%";
    panel.style.setProperty("--safety", score+"%");
    panel.dataset.risk = level;
    pdf.hidden = info.hidden = false;
    info.textContent = (spans.length ? "Visible highlights stay in the PDF. " : "") + "PDF includes reviewed text only.";
    if (!entry.value.trim()) pdf.hidden = true;
    pdf.href = "#download-pdf";
    if (entry.value.length < 18000) {
      prepareTimer = setTimeout(() => {
        if (!pdfURL && report && !entry.readOnly) {
          try { preparePDF(); } catch { /* The click handler can show export errors. */ }
        }
      }, 90);
    }
    const levelText = get("risk-level");
    levelText.textContent = level + " privacy risk";
    levelText.dataset.level = level;
    get("risk-total").textContent = spans.length ? spans.length + (spans.length === 1 ? " passage" : " passages") + " to review" : "No matches found. Review before sharing.";
    filters.replaceChildren();
    const warning = get("content-warning");
    const contentLabels = new Set(spans.flatMap(span => span.labels.filter(label => groupOf(label) === "Content")));
    warning.textContent = [...contentLabels].join(" · ");
    warning.hidden = !contentLabels.size;
    const groups = ["All",...new Set(spans.flatMap(span => span.labels.map(groupOf)))];
    if (groups.length > 1) for (const group of groups) {
      const button = document.createElement("button");
      button.dataset.group = group;
      const total = spans.filter(span => span.labels.some(kind => groupOf(kind) === group)).length;
      button.textContent = group === "All" ? group : group + " · " + total;
      button.onclick = () => highlight(group);
      filters.append(button);
    }
    entry.hidden = get("check-file").hidden = true;
    summary.hidden = results.hidden = get("edit-file").hidden = false;
    get("hide-file").hidden = !spans.length;
    highlight("All");
    if (anchor != null && selected.length) {
      const index = selected.findIndex(span => span.end > anchor);
      navigate(index === -1 ? selected.length - 1 : index);
    }
    updateActions();
    panel.scrollIntoView({block:"start",behavior:"instant"});
  }
  async function check(anchor) {
    const signal = request.signal;
    clearPDF();
    stopChange();
    panel.classList.add("scanning");
    entry.readOnly = true;
    updateActions();
    status.textContent = "Checking for sensitive details and context…";
    try {
      const {makeEncoder,scan,groupOf} = await import("./risks.mjs");
      if (!encoder) {
        const response = await fetch("./context.json",{signal});
        if (!response.ok) throw Error("Context model unavailable");
        encoder = makeEncoder(await response.json());
      }
      if (signal.aborted) return;
      const analysis = await scan(entry.value,detect,encoder,signal);
      if (signal.aborted) return;
      report = {...analysis,groupOf};
      entry.readOnly = false;
      render(anchor);
    } catch (error) {
      if (signal.aborted) return;
      edit();
      status.textContent = error.message.startsWith("Too many") ? error.message : "Check incomplete. Retry or review a shorter section.";
    } finally {
      if (!signal.aborted) panel.classList.remove("scanning");
    }
  }
  get("check-file").onclick = () => check();
  function commit(next,anchor) {
    remember();
    entry.value = next;
    edit();
    check(anchor);
  }
  function preparePDF() {
    const output = window.nyraPDF.build(entry.value,geometry);
    positioned = output.positioned;
    pdfURL = URL.createObjectURL(output.blob);
    pdf.href = pdfURL;
  }
  pdf.onclick = event => {
    if (!report || entry.readOnly || !riskEditor.hidden) return event.preventDefault();
    try {
      if (!pdfURL) preparePDF();
      info.textContent = (positioned ? "Original text positions used." : "Text arranged on new pages.") +
        (report.spans.length ? " Visible highlights are included." : " Review the PDF before sharing.");
    } catch (error) {
      event.preventDefault();
      info.textContent = "Couldn’t create the PDF. " + (error.message.startsWith("Too many") || error.message.startsWith("PDF too large") ? error.message : "Try a shorter section or use Share copy.");
    }
  };
  get("hide-file").onclick = () => {
    const source = entry.value;
    if (!selected.length || entry.readOnly) return;
    let start = 0;
    const chunks = [];
    for (const {start:from,end} of selected) {
      chunks.push(source.slice(start,from),"[hidden]");
      start = end;
    }
    commit(chunks.join("") + source.slice(start),selected[0].start);
  };
  get("undo-file").onclick = () => {
    if (!undo.length || entry.readOnly) return;
    entry.value = undo.pop();
    edit();
    check();
  };
  window.nyraDocuments = {
    attach,
    paste(detector,update) {
      detect = detector;
      useDraft = update;
      open("Document text");
      load("");
      entry.placeholder = "Paste text here, up to 200,000 characters.";
      entry.focus({preventScroll:true});
    },
    review(text,detector,update) {
      detect = detector;
      useDraft = update;
      open("Prompt review");
      load(text);
      check();
    },
  };
})();

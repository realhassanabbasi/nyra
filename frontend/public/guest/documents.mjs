const maxLength = 200000;
const maxBytes = 12 * 1024 * 1024;
const utf8 = new TextDecoder("utf-8", { fatal: true });
const unicode = new TextDecoder("utf-16le");
const western = new TextDecoder("windows-1252");
const view = bytes => new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
const tooLong = "Choose a shorter document (up to 200,000 characters).";

function plainText(bytes) {
  if (bytes[0] === 255 && bytes[1] === 254) return unicode.decode(bytes);
  if (bytes[0] === 254 && bytes[1] === 255) return new TextDecoder("utf-16be").decode(bytes);
  if (bytes.includes(0)) throw Error("This binary file has no supported text format.");
  try {
    return utf8.decode(bytes);
  } catch {
    throw Error("Save the text as UTF-8 or UTF-16 and try again.");
  }
}

async function pdfText(bytes) {
  const pdf = await import("./readers/pdf.min.mjs");
  pdf.GlobalWorkerOptions.workerSrc = new URL("./readers/pdf.worker.min.mjs", import.meta.url).href;
  const task = pdf.getDocument({data:bytes, isEvalSupported:false, useSystemFonts:true, stopAtErrors:true});
  try {
    const file = await task.promise;
    if (file.numPages > 200) throw Error("Choose a PDF with at most 200 pages.");
    const pages = [], layout = [];
    let length = 0, missing = 0;
    for (let i = 1; i <= file.numPages; i++) {
      const page = await file.getPage(i);
      const content = await page.getTextContent();
      // Only retain geometry. Never reuse the uploaded PDF as an export template.
      const viewport = page.getViewport({scale:1});
      const rows = [];
      let line = "", last, row = null;
      for (const item of content.items) {
        if (!("str" in item)) continue;
        if (last && !last.hasEOL && item.transform[4] > last.transform[4] + last.width + 1) line += " ";
        if (item.str.trim() && !row) {
          const [a,b,c,d,x,y] = pdf.Util.transform(viewport.transform,item.transform);
          row = {x, y:viewport.height-y, size:Math.abs(d), simple:a>0 && Math.abs(b)+Math.abs(c)<.01};
          rows.push(row);
        }
        if (item.hasEOL) row = null;
        line += item.str + (item.hasEOL ? "\n" : "");
        last = item;
      }
      if (!line.trim()) missing++;
      length += line.length;
      if (length > maxLength) throw Error(tooLong);
      pages.push(line);
      layout.push({width:viewport.width,height:viewport.height,rows});
      page.cleanup();
    }
    return { text:pages.join("\n"), layout, note:missing ? missing + " page(s) had no readable text. Check them separately." : "" };
  } catch (error) {
    if (error.name === "PasswordException") throw Error("Unlock the PDF before importing it.");
    if (error.name === "Error") throw error;
    throw Error("Couldn’t extract the PDF. Try exporting it as text.");
  } finally {
    await task.destroy();
  }
}

// Read only the XML parts that can contain document text. Bound decompression as it streams.
async function officeText(bytes) {
  const data = view(bytes);
  let end = bytes.length - 22;
  while (end >= 0 && end >= bytes.length - 65557 && data.getUint32(end,true) !== 0x06054b50) end--;
  if (end < 0 || end < bytes.length - 65557) throw Error("Invalid Word archive.");
  let cursor = data.getUint32(end + 16,true);
  const count = data.getUint16(end + 10,true);
  const parts = [];
  let budget = 16 * 1024 * 1024;
  for (let entry = 0; entry < count; entry++) {
    if (data.getUint32(cursor,true) !== 0x02014b50) throw Error("Invalid Word directory.");
    const method = data.getUint16(cursor + 10,true);
    const size = data.getUint32(cursor + 20,true);
    const nameSize = data.getUint16(cursor + 28,true);
    const local = data.getUint32(cursor + 42,true);
    const name = utf8.decode(bytes.subarray(cursor + 46,cursor + 46 + nameSize));
    cursor += 46 + nameSize + data.getUint16(cursor + 30,true) + data.getUint16(cursor + 32,true);
    if (!/^(word\/(document|header\d+|footer\d+|comments|footnotes|endnotes)|content)\.xml$/i.test(name)) continue;
    if (method !== 0 && method !== 8) throw Error("Unsupported Word compression.");
    const start = local + 30 + data.getUint16(local + 26,true) + data.getUint16(local + 28,true);
    let stream = new Blob([bytes.subarray(start,start + size)]).stream();
    if (method === 8) stream = stream.pipeThrough(new DecompressionStream("deflate-raw"));
    const reader = stream.getReader();
    const chunks = [];
    while (true) {
      const {done,value} = await reader.read();
      if (done) break;
      budget -= value.length;
      if (budget < 0) {
        await reader.cancel();
        throw Error("This document is too complex. Export it as plain text.");
      }
      chunks.push(value);
    }
    const xml = await new Blob(chunks).text();
    if (/<!DOCTYPE/i.test(xml)) throw Error("Unsupported XML format.");
    const dom = new DOMParser().parseFromString(xml,"application/xml");
    if (dom.querySelector("parsererror")) throw Error("Invalid document XML.");
    const text = [];
    if (name === "content.xml") {
      for (const node of dom.getElementsByTagName("*")) {
        if (["p","h"].includes(node.localName)) text.push(node.textContent,"\n");
      }
    } else {
      for (const node of dom.getElementsByTagName("*")) {
        if (node.localName === "p" || node.localName === "br") text.push("\n");
        if (node.localName === "tab") text.push("\t");
        if (node.localName === "t") text.push(node.textContent);
      }
    }
    parts.push(text.join(""));
  }
  if (!parts.length) throw Error("Choose a Word document or a text file.");
  return parts.join("\n");
}

// Word 97–2003 stores text in a compound file. The piece table maps character
// positions to byte offsets in the WordDocument stream, in UTF-16 or single-byte text.
function legacyWord(bytes) {
  const data = view(bytes);
  const size = 2 ** data.getUint16(30,true);
  const invalid = () => { throw Error("Couldn’t read this DOC. Save a copy as DOCX and try again."); };
  if (![512,4096].includes(size)) invalid();
  const sector = id => {
    if (id < 0 || (id + 2) * size > bytes.length) invalid();
    return bytes.subarray((id + 1) * size, (id + 2) * size);
  };
  function ids(block) {
    const v = view(block);
    return Array.from({length:block.length / 4}, (_,i) => v.getInt32(4*i,true));
  }
  const fatIds = ids(bytes.subarray(76,512));
  let extra = data.getInt32(68,true);
  const seen = new Set();
  while (extra >= 0) {
    if (seen.has(extra)) invalid();
    seen.add(extra);
    const block = ids(sector(extra));
    extra = block.pop();
    fatIds.push(...block);
  }
  const fat = [];
  for (const id of new Set(fatIds)) if (id >= 0) fat.push(...ids(sector(id)));
  function chain(first, length, table=fat, read=sector) {
    const chunks = [];
    let total = 0;
    const used = new Set();
    for (let id=first; id >= 0 && total < length; id=table[id]) {
      if (used.has(id) || id >= table.length) invalid();
      used.add(id);
      const chunk = read(id);
      chunks.push(chunk);
      total += chunk.length;
    }
    const out = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      out.set(chunk,offset);
      offset += chunk.length;
    }
    return out.subarray(0,length);
  }
  const directory = chain(data.getInt32(48,true),bytes.length);
  const entries = new Map();
  const dir = view(directory);
  for (let i=0; i+128 <= directory.length; i+=128) {
    const name = unicode.decode(directory.subarray(i,i+64)).split("\0")[0];
    entries.set(name,{start:dir.getInt32(i+116,true),length:dir.getUint32(i+120,true)});
  }
  if (entries.has("EncryptedPackage")) throw Error("Unlock the Word document before importing it.");
  function readStream(name) {
    const item = entries.get(name);
    if (!item || item.length > bytes.length) invalid();
    if (item.length >= 4096) return chain(item.start,item.length);
    const root = entries.get("Root Entry");
    if (!root) invalid();
    const mini = chain(root.start,root.length);
    const miniFat = ids(chain(data.getInt32(60,true),bytes.length));
    return chain(item.start,item.length,miniFat,id => mini.subarray(id*64,id*64+64));
  }
  const doc = readStream("WordDocument");
  const header = view(doc);
  const flags = header.getUint16(10,true);
  if (flags & 0x100) throw Error("Unlock the Word document before importing it.");
  const table = readStream(flags & 0x200 ? "1Table" : "0Table");
  const index = view(table);
  let at = header.getUint32(418,true);
  while (table[at] === 1) at += 3 + index.getUint16(at+1,true);
  if (table[at] !== 2) invalid();
  const count = (index.getUint32(at+1,true)-4)/12;
  if (!Number.isInteger(count) || count < 1 || count > 50000) invalid();
  at += 5;
  const text = [];
  for (let i=0;i<count;i++) {
    const start = index.getUint32(at+i*4,true);
    const end = index.getUint32(at+i*4+4,true);
    if (end > maxLength) throw Error(tooLong);
    if (start > end) invalid();
    const fc = index.getUint32(at+4*(count+1)+8*i+2,true);
    const compressed = Boolean(fc & 0x40000000);
    const offset = (fc & 0x3fffffff)/(compressed ? 2 : 1);
    const limit = offset + (end-start)*(compressed ? 1 : 2);
    if (limit > doc.length) invalid();
    text.push((compressed ? western : unicode).decode(doc.subarray(offset,limit)));
  }
  return text.join("").replace(/[\x00-\x09\x0b\x0c\x0e-\x1f]/g," ");
}

export async function readDocument(file) {
  if (file.size > maxBytes) throw Error("Choose a file under 12 MB.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const magic = Array.from(bytes.subarray(0,8)).join(",");
  let text, layout=null, note="";
  if (western.decode(bytes.subarray(0,1024)).includes("%PDF-")) {
    ({text,note,layout} = await pdfText(bytes));
  } else if (magic.startsWith("80,75,3,4,")) {
    text = await officeText(bytes);
  } else if (magic === "208,207,17,224,161,177,26,225") {
    text = legacyWord(bytes);
    note = "Legacy Word text may include field codes. Check the extraction.";
  } else {
    text = plainText(bytes);
    if (/^\{\\rtf/.test(text)) {
      text = text.replace(/\\(par|line)\b/g,"\n").replace(/\\'([a-f0-9]{2})/gi,(_,hex)=>western.decode(Uint8Array.of(parseInt(hex,16))))
        .replace(/\\u(-?\d+)\??/g,(_,code)=>String.fromCharCode(Number(code))).replace(/\\[a-z]+-?\d* ?|[{}]/gi,"");
      note = "RTF formatting may leave extra text. Check the extraction.";
    }
  }
  text = text.replace(/\r\n?/g,"\n").replace(/\n{4,}/g,"\n\n").trim();
  if (text.length > maxLength) throw Error(tooLong);
  if (!text || !/[\p{L}\p{N}]/u.test(text)) throw Error("No readable text found. For a scan, export the text with OCR first.");
  return {text,note,layout};
}

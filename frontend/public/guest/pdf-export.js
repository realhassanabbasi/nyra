/* Build a new PDF from the checked copy, with no original streams, annotations or history. */
(() => {
  const bytes = new TextEncoder();
  const ascii = s => bytes.encode(s);
  const n = x => String(Math.round(x * 100) / 100);
  const hex = x => x.toString(16).padStart(2, "0");
  const table = new Map();
  const decoded = new TextDecoder("windows-1252").decode(Uint8Array.from({length:256}, (_,i) => i));
  for (let i=32; i<256; i++) table.set(decoded[i],hex(i));
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  const pageLimit = 400;
  function width(text,size) {
    ctx.font = size + "px Arial, sans-serif";
    return ctx.measureText(text).width;
  }
  function clean(text) {
    return text.replace(/\t/g,"    ").replace(/[\x00-\x09\x0b-\x1f\x7f]/g,"");
  }
  function positionLines(text, layout) {
    if (!layout) return null;
    const lines = text.split("\n").filter(line => line.trim());
    let index = 0;
    const pages = [];
    for (const {width:w,height:h,rows} of layout) {
      if (!(w > 60 && w < 4000 && h > 60 && h < 4000) || !rows.length) return null;
      const page = {w,h,lines:[]};
      let previous = h;
      for (const {x,y,size,simple} of rows) {
        if (!simple || !(size >= 6 && size <= 90 && x>=0 && y>size*.2 && previous-y >= size*.85)) return null;
        const line = lines[index++]?.trim();
        if (!line || line.length > 600 || width(line,size)*1.03 > w-x-4) return null;
        page.lines.push({x,y,size,line});
        previous = y;
      }
      pages.push(page);
    }
    return index === lines.length ? pages : null;
  }
  function reflow(text) {
    const pages = [];
    const size=11.5, left=48, limit=482;
    let page, y=0;
    function put(line) {
      if (y < 50) {
        if (pages.length >= pageLimit) throw Error("Too many pages. Export a shorter section.");
        page = {w:595.28,h:841.89,lines:[]};
        pages.push(page);
        y=784;
      }
      if (line.trim()) page.lines.push({line, size, x:left, y});
      y-=17;
    }
    const segmenter = typeof Intl.Segmenter === "function" ? new Intl.Segmenter(undefined,{granularity:"grapheme"}) : null;
    for (const paragraph of text.split("\n")) {
      let line = "";
      for (let token of paragraph.match(/\S+|\s+/gu) || []) {
        if (line && width(line + token,size)>limit) {
          put(line.trimEnd());
          line = "";
          if (!token.trim()) continue;
        }
        if (width(token,size) > limit) {
          const chars = segmenter ? segmenter.segment(token) : token;
          for (const part of chars) {
            const char = part.segment ?? part;
            if (line && width(line + char,size) > limit) {
              put(line);
              line = "";
            }
            line += char;
          }
        } else line += token;
      }
      put(line.trimEnd());
    }
    return pages;
  }

  function build(text, layout) {
    text = clean(text);
    if (!text.trim()) throw Error("Add text before exporting.");
    const positioned = positionLines(text,layout);
    const pages = positioned || reflow(text);
    const objects = [null, null, null, [ascii("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>")]];
    const kids = [];
    let imageBytes = 0;
    function stream(info,data) {
      return objects.push([ascii("<< "+info+" /Length "+data.length+" >>\nstream\n"),data,ascii("\nendstream")])-1;
    }
    // Provide a searchable equivalent for browser-shaped lines. Each font map is
    // built solely from characters in this revision, never from the source PDF.
    const fonts = ["/F1 3 0 R"];
    const unicode = new Map();
    const subsets = [];
    function searchable(line,x,y,size,available) {
      let encoded = "", font = 0;
      const scale = Math.min(100, 100*available/(size*Array.from(line).length*.68));
      let commands = "BT 3 Tr "+n(scale)+" Tz "+n(x)+" "+n(y)+" Td ";
      for (const char of line) {
        if (!unicode.has(char)) {
          if (!subsets.length || subsets.at(-1).length===94) subsets.push([]);
          const startsAt = 33 + subsets.at(-1).length;
          const utf16 = char.split("").map(c=>c.charCodeAt(0).toString(16).padStart(4,"0")).join("");
          subsets.at(-1).push("<"+hex(startsAt)+"> <"+utf16+">");
          unicode.set(char,{font:subsets.length+1,code:hex(startsAt)});
        }
        const item=unicode.get(char);
        if (item.font!==font) {
          if (encoded) commands+="<"+encoded+"> Tj ";
          encoded="";
          font=item.font;
          commands+="/F"+font+" "+n(size)+" Tf ";
        }
        encoded+=item.code;
      }
      return commands+"<"+encoded+"> Tj 0 Tr 100 Tz ET\n";
    }
    const finished=[];
    for (const {w,h,lines} of pages) {
      const resources = [];
      let content = "0.08 0.10 0.15 rg\n";
      for (const {x,y,size,line} of lines) {
        const encoded = Array.from(line,c => table.get(c));
        if (!encoded.includes(undefined)) {
          content += "BT /F1 "+n(size)+" Tf "+n(x)+" "+n(y)+" Td <"+encoded.join("")+"> Tj ET\n";
          continue;
        }
        // Let the browser shape mixed scripts, including Urdu. Embed only the edited line.
        const scale = Math.min(3, 3840/(width(line,size)+4));
        const sw = Math.max(1,Math.ceil((width(line,size)+4)*scale)), sh=Math.ceil(size*1.48*scale);
        const surface=document.createElement("canvas");
        surface.width=sw; surface.height=sh;
        const painter=surface.getContext("2d",{alpha:false});
        painter.fillStyle="#ffffff"; painter.fillRect(0,0,sw,sh);
        painter.scale(scale,scale);
        painter.font=size+"px Arial, sans-serif";
        painter.fillStyle="#141a26";
        const rtl=/^[\s\d\p{P}]*[\u0590-\u08ff]/u.test(line);
        painter.direction=rtl?"rtl":"ltr";
        painter.fillText(line,rtl ? sw/scale-2 : 1,size*1.08);
        const uri=surface.toDataURL("image/jpeg",.96);
        surface.width=surface.height=1;
        if (!uri.startsWith("data:image/jpeg")) throw Error("This device could not render a line. Try a shorter section.");
        const data=Uint8Array.from(atob(uri.split(",")[1]),c=>c.charCodeAt(0));
        imageBytes += data.length;
        if (imageBytes>48*1024*1024) throw Error("PDF too large. Export a shorter section.");
        const id=stream("/Type /XObject /Subtype /Image /Width "+sw+" /Height "+sh+" /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode",data);
        resources.push("/I"+id+" "+id+" 0 R");
        const left = rtl && !positioned ? w-x-sw/scale : x;
        content += "q "+n(sw/scale)+" 0 0 "+n(sh/scale)+" "+n(left)+" "+n(y+size*1.08-sh/scale)+" cm /I"+id+" Do Q\n";
        // PDF readers reorder visually stored right-to-left runs on extraction.
        const visual = line.replace(/[\u0590-\u08ff]+(?:[ \t]+[\u0590-\u08ff]+)*/gu,
          run => Array.from(run).reverse().join(""));
        content += searchable(visual,left,y,size,sw/scale);
      }
      finished.push({w,h,resources,contents:stream("",ascii(content))});
    }
    subsets.forEach((mapping,i)=>{
      const cmap = "/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /Review"+i+" def\n/CMapType 2 def\n1 begincodespacerange\n<00> <FF>\nendcodespacerange\n"+mapping.length+" beginbfchar\n"+mapping.join("\n")+"\nendbfchar\nendcmap\nCMapName currentdict /CMap defineresource pop\nend\nend";
      const ref = stream("",ascii(cmap));
      const id = objects.push([ascii("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding /ToUnicode "+ref+" 0 R >>")])-1;
      fonts.push("/F"+(i+2)+" "+id+" 0 R");
    });
    for(const {w,h,resources,contents} of finished) {
      const page = "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 "+n(w)+" "+n(h)+"] /Resources << /Font << "+fonts.join(" ")+" >> /XObject << "+resources.join(" ")+" >> >> /Contents "+contents+" 0 R >>";
      kids.push((objects.push([ascii(page)])-1)+" 0 R");
    }
    objects[1]=[ascii("<< /Type /Catalog /Pages 2 0 R >>")];
    objects[2]=[ascii("<< /Type /Pages /Count "+pages.length+" /Kids ["+kids.join(" ")+"] >>")];
    let length=0;
    const chunks=[];
    function push(chunk) {chunks.push(chunk);length+=chunk.length;}
    push(ascii("%PDF-1.7\n%\u00e2\u00e3\u00cf\u00d3\n"));
    const offsets=["0000000000 65535 f \n"];
    for (let i=1;i<objects.length;i++) {
      offsets.push(String(length).padStart(10,"0")+" 00000 n \n");
      push(ascii(i+" 0 obj\n"));
      objects[i].forEach(push);
      push(ascii("\nendobj\n"));
    }
    const xref=length;
    push(ascii("xref\n0 "+objects.length+"\n"+offsets.join("")+"trailer\n<< /Size "+objects.length+" /Root 1 0 R >>\nstartxref\n"+xref+"\n%%EOF\n"));
    return {blob:new Blob(chunks,{type:"application/pdf"}), positioned:!!positioned};
  }
  window.nyraPDF = {build};
})();

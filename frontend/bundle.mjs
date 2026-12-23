import { build } from "esbuild";
import { readFileSync, writeFileSync } from "node:fs";
const dir = "public/guest/";
await build({
  entryPoints: ["guest-entry.jsx"],
  bundle: true,
  minify: true,
  jsx: "automatic",
  target: "es2022",
  outfile: dir + "editor.js",
  legalComments: "eof",
  define: { "process.env.NODE_ENV": '"production"' },
});
// The Next.js homepage lives one level above the guest assets.
// Resolve document assets against the script, never against user input.
const files = ["motion.js","pdf-export.js","review.js","editor.js"];
const sources = files.map(file => readFileSync(dir + file,"utf8")
  .replace('image.src = step.dataset.art;', 'image.src = "/guest/" + step.dataset.art;')
  .replace('fetch("./context.json"', 'fetch("/guest/context.json"'));
writeFileSync(dir+"guest.js",sources.join("\n;\n"));

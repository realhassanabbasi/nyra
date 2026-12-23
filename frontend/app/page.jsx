import fs from "node:fs";
import Script from "next/script";
export default function Home() {
  const html = fs
    .readFileSync("public/guest/index.html", "utf8")
    .split("<body>")[1]
    .split("</body>")[0]
    .replace(
      'href="#editor"><canvas></canvas><span>Try NYRA',
      'href="/dashboard"><canvas></canvas><span>Open workspace',
    )
    .replace('src="watch.webp"', 'src="/guest/watch.webp"')
    .replace(">Editor</a>", ">Guest</a>")
    .replace(">Prompt editor<", ">Guest editor<");
  return (
    <>
      <link rel="stylesheet" href="/guest/style.css" />
      <link rel="stylesheet" href="/guest/studio.css" />
      <div dangerouslySetInnerHTML={{ __html: html }} />
      <Script src="/guest/guest.js" strategy="afterInteractive" />
    </>
  );
}

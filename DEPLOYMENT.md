# NYRA public showcase

## Upload to Cloudflare Pages

Use the included **NYRA-Cloudflare.zip** inside the project folder for Direct Upload. The archive opens straight to index.html. It includes the guest editor, local model snapshot, fonts, license, images, animations and response headers. The full course project contains source code and training data and should stay separate from the hosted files.

1. Sign in to the [Cloudflare dashboard](https://dash.cloudflare.com/) and choose the intended account.
2. Open **Workers & Pages** and choose **Create application**. Under **Pages**, choose **Get started** and **Drag and drop your files**.
3. Choose an available project name such as `nyra-prompt`. Upload **NYRA-Cloudflare.zip** intact.
4. Choose **Deploy site**. Copy the production URL Cloudflare actually assigns. The requested name may be taken.
5. Open the URL in a private browser window. Check Home, Editor, Guide and Privacy. Add `#extension` to the address to show the planned Chrome extension. Its installation control stays disabled.
6. Test the fictional Zoya Mir example in the README. The original should read 55% and the revised version 100% before any manual changes.

For an update, select the existing Pages project, create a production deployment and upload the rebuilt ZIP. With Direct Upload, moving to Git integration later requires a separate Pages project. See [Cloudflare Pages Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/).

## Rebuild the ZIP

Run the following from the extracted project root with Node.js 24 and Python 3.12.

```sh
cd frontend
npm ci
npm run guest
cd ..
python tools/package_showcase.py
```

The script writes a fresh NYRA-Cloudflare.zip beside the project folder. It collects all public modules including the local PDF reader, worker and document classifier. Keep these assets together. It takes an optional path for a different output location. To refresh model weights after retraining, run `python export_guest.py` in backend first.

## Scope

The public editor runs in the browser. The Direct Upload package does not deploy a Python service or database. Accounts, the authenticated API, charts and administration run in the full application described in README.md. Use fictional examples.

After deployment, test Attach with examples/review-me.pdf. Check the result, change a highlight, download a PDF, and reopen it. Serve .mjs files as JavaScript. The browser needs same-origin access to context.json and its own PDF worker. Do not upload the full source ZIP as a static website.

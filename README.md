# NYRA — Prompt and document privacy

Air University Islamabad, Department of Creative Technologies  
Web Engineering & AI, BS AI, 17 December 2026  
Instructors Mr. Ammar Khan and Mr. Muhammad Abdullah

| Group member | Roll number |
| --- | --- |
| Hassan Basharat | 249551 |
| Muhammad Ibrahim | Pending |
| Uzair Ahmed | Pending |

NYRA helps writers find details that could identify a person before sharing a draft with an AI tool. The user decides what to hide, change or keep. The public demo includes the prompt editor, document scan, score comparison and PDF export. The full course app also includes accounts, an API, a database and charts.

## Live demo

**Try NYRA live: [nyra.tabtest131.workers.dev](https://nyra.tabtest131.workers.dev/)**

The public link runs the guest editor in your browser — prompt scan, document review and PDF export, with no account and nothing sent to a server. Accounts, the API, dashboard and admin run in the full local app described below.

## Start with the demo

1. Extract the entire ZIP. Use fictional data.
2. With Python 3.10 or newer, run `python3 preview.py` from this folder. On Windows, double-click **DEMO-WINDOWS.cmd** or run `py -3 preview.py`.
3. Open [the local demo](http://127.0.0.1:8080/) in a modern browser. Use the server for the modules and model files. Opening index.html directly may block them.
4. Choose **Attach** and select [review-me.pdf](examples/review-me.pdf). The fictional sample should score 71%. Replace the email with “the team inbox” and tap **Apply**. The score should rise to 83%. Change the remaining sentence to “I work in healthcare.” to see 100%. Download the PDF and reopen it. Use Ctrl+C to stop the server.

The demo requires no database. Select **Options → Paste document text** if the device cannot open attachments. A score of 100% means the scan found no remaining flags. Check every exported file yourself.

![Reviewing the sample document](screenshots/document-review.png)

![Guest landing page](screenshots/landing.png)

## Project documents

- [Updated project proposal and showcase](NYRA-Showcase.pdf)
- [Illustrated project documentation](NYRA-Project-Documentation.pdf) and [editable Word copy](NYRA-Project-Documentation.docx)
- [Engineering report](REPORT.md) and [static publishing notes](DEPLOYMENT.md)

The guide supports Pause, Resume, previous, next and swiping. The privacy examples cover identity, location and passwords. The Chrome extension remains a preview. Use Back to top in the footer.

## Run locally with Docker Desktop

Use Docker Compose v2 with Linux containers. On Windows, extract the entire archive, open Docker Desktop and double-click **RUN-WINDOWS.cmd**. On other systems, from the project root with Python 3 available, run

```sh
python3 setup.py
docker compose up --build -d
docker compose ps
```

Open [NYRA](http://localhost:3000), using localhost exactly. The origin must match the configured origin. The first build downloads dependencies and trains the model. If a page still starts up, check `docker compose logs api gateway web`. The [interactive API](http://localhost:8000/docs) is available after MongoDB and FastAPI start. Only the web and API ports are published to the local device. Stop with `docker compose down`. The named MongoDB volume survives a normal stop.

To create an administrator, register a local account first. Replace the example email with the registered address, then sign in again.

```sh
docker compose exec api python promote.py demo@example.org
```

Never commit the generated .env. There are no built-in accounts. Docker configuration is supplied for convenience. The guest demo can run independently of the four-service stack.

## Native development setup

Use Python 3.12, Node 24, npm and MongoDB Community 7. The following are POSIX shell commands. On Windows, use Docker Desktop or an equivalent PowerShell environment. Start MongoDB with a writable data directory on 127.0.0.1 port 27017, then open three terminals at the project root. MongoDB must be running for the API lifespan check. The DB name defaults to nyra.

**Terminal 1 · FastAPI**

```sh
python3 setup.py
python3 -m venv .venv
. .venv/bin/activate
pip install -r backend/requirements.txt
set -a
. ./.env
set +a
export MONGO_URI=mongodb://127.0.0.1:27017
cd backend
python -m ml.model
python -m uvicorn main:app --host 127.0.0.1 --port 8000 --no-access-log
```

**Terminal 2 · Express gateway**

```sh
cd frontend
npm ci
node gateway.mjs
```

**Terminal 3 · Next.js** (after npm ci)

```sh
cd frontend
npm run build
npm start -- -H 127.0.0.1
```

For a native administrator, run `python promote.py demo@example.org` from backend with the same environment. Use one backend process so retraining replaces the active model for every request. For development, the gateway uses API_URL and Next reads GATEWAY at build time. Defaults point to the local ports 8000 and 4000.

## Three-minute demonstration

1. Open the landing page and choose Guest. Find details in a sample and toggle one change. The guest engine runs locally. Options lets you choose a profile and switch between realistic aliases and placeholders.
2. Choose Open workspace, register using a fictional address, and pick a profile. Save the preset, change the city toggle and update it. Delete it to demonstrate complete CRUD.
3. Enter “Write to Amina Khan at amina@example.org. Send Amina Khan the invoice for Lahore.” Scan and check that both names have the same replacement. Hover a highlight for the match category. Compare both safety estimates and tap the repeated name to see both occurrences change together.
4. Paste “Hello Sara Malik!” into Restore an AI reply. Choose Restore locally. Use Clear to remove the working text. Custom input is absent from history.
5. Run and save a fixed practice example. Review the history entry. Open Metrics to see the three live charts. Try the admin route as an ordinary user, then repeat as an administrator.

![Prompt comparison](screenshots/guest-review.png)

![Review and aliases](screenshots/workspace.png)

## Show the name and location test

Paste this fictional prompt into either editor.

> My name is Zoya Mir and I live in Islamabad. Write a short email to Zoya Mir.

Protect should show **55%** for the original, with 30 points deducted for the name and 15 for the city. The two matching names use the same alias. The fully replaced result shows **100%** for known risks. Tap the name once to restore both occurrences. The revised estimate drops to **70%**. Tap again to protect both. Expand **Review changes & scoring** for the list of deductions. A prompt with no detected items has no rating in the interface.

Switch to **Enhance** without pasting the prompt again. Pick a task, tone, destination and format. For example, choose Email, Professional, ChatGPT and Brief. Only the revised text is used in the template. Check the output, then copy it yourself. The optional service links contain no prompt. Work and Other generate text for manual use. Switch back to **Protect** to remove the instructions.

Use **Edit original**, select missed text, choose **Mark selection** and rescan. If you deliberately restore a real value it will be included in copied text. Never try this with a real password or live account details.

## Feature coverage

| Area | Guest | Signed in |
| --- | --- | --- |
| Document review, edits, scoring and PDF export | Runs locally in the browser | Opens the guest review in a separate tab |
| Protect, Enhance, compare, copy and restore | In this tab | Same controls, detection runs in FastAPI |
| General, Student, Teacher, Engineer and Custom profiles | Per session | Save, update or delete a preset |
| English and Roman Urdu | Common introductions and selectable guidance | Same, plus account workspace controls |
| Model | Exported weights | Current Python model |
| Practice history, charts, administrator controls | Unavailable | MongoDB, restricted by account role |

The enhancer uses local templates. No AI account or key is needed. Roman Urdu spelling varies and some labels remain English. The classifier was trained on synthetic English phrases. Single unlabelled names, unusual spellings, family relationships and locations can be missed. Check generated aliases too, since a fictional name can coincide with a real one. Reply restoration depends on exact alias spelling. Clear does not clear the device clipboard.

## Results from the included data

| Test set | Accuracy | Precision | Recall | F1 | ROC AUC |
| --- | ---: | ---: | ---: | ---: | ---: |
| 915 synthetic English candidate phrases | 96.94% | 95.75% | 97.94% | 96.83% | 0.9911 |

![Live charts](screenshots/metrics.png)

Confusion matrix by actual row and predicted column, ordered other then name, is [[459,19],[9,428]]. These are name classifier results on a curated phrase split. They do not establish the accuracy of the whole detector, Roman Urdu or an unseen real-world population.

## Verification

Run `node tests/guest.mjs` and `node tests/documents.mjs` from the project root with Node 24. The browser engine and Python detector both use the 40 cases in `tests/prompts.json`. These fixtures test exact spans and ordinary sentences separately from the held-out model scores. Guest tests also check the score update after restoring a name, consistent placeholders, a partial selection inside an email and task-specific instructions.

From the backend directory with dependencies active and MONGO_URI set, use `python -m unittest -v test_detector test_api`. The integration test builds a temporary database named nyra_test plus a random suffix, tests roles, CRUD, persistence and retraining, then removes that test database. Run tests in a disposable development environment. Tests retrain the local model artifact.

For an end-to-end test against a separately running disposable instance, install Playwright in a development environment, run `python -m playwright install chromium`, then run `python tests/browser.py` from the repository root. You can set CHROMIUM to a compatible installed browser executable. It creates a random test account and screenshots. It does not delete that account.

With the local demo running, install Playwright and PyMuPDF in your test environment, then install Chromium as above. Run `python tests/pdf_roundtrip.py`. This opens the fictional sample, checks all three document scores and verifies the text in the downloaded PDF.

## Rebuilding the guest editor

Start the guest page using `python3 preview.py`. The checked-in editor includes the current attachment controls. The React source and build script rebuild those controls. Run `python tools/train_context.py` from the project root with the backend dependencies to regenerate the sentence weights. The supplied weights are ready to use. When changing shared detection rules or retraining, run `python export_guest.py` from backend using the local model. Run `npm run guest` from frontend to rebuild browser files, or use `npm run build` to rebuild them together with Next.js. Rerun both test suites after changes. An admin retrain alone does not update a published guest snapshot.

## Submission notes

See [REPORT.md](REPORT.md) for the pipeline, API, limitations, source attribution and privacy exception. Complete the two pending roll numbers before submission. Confirm dataset and the history policy with the instructor before submitting. The project is prepared for one repository, with no remote configured. Review the code and verify you can explain the parts you submit.

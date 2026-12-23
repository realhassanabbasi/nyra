# NYRA · Engineering report

**Course** — Web Engineering & AI, Air University Islamabad  
**Team** — Hassan Basharat (249551), Muhammad Ibrahim, Uzair Ahmed

## Problem and scope

People often put identifying details into otherwise ordinary requests. A writer needs to see precisely which words will change, keep the relationship between repeated values, and restore an answer without giving a third-party model the originals. NYRA combines a guest demonstration with a protected analysis service. It provides review assistance. It cannot certify de-identification.

## System and rendering choices

The guest demonstration is independent of the server. In the full application, the browser uses a same-origin API path. Next.js forwards the request to Express, which sends the JWT to FastAPI. PyMongo handles persistence. The signed-in editor renders text nodes and buttons for spans. The browser retains a temporary alias mapping for exact-match reply restoration. Editing the original resets the review. Closing the tab loses the mapping.

| Route | Strategy | Purpose |
| --- | --- | --- |
| / | SSG with local interaction scripts | Fast public introduction, no user data |
| /docs | SSG | Stable usage and data policy |
| /model | ISR, 3,600 seconds | Public methodology and limitations, independent of private metrics |
| /login and /register | Client forms | Validation, busy state and server errors |
| /dashboard | CSR | Per-user presets, transient prompts, review and example history |
| /metrics | CSR | Three Canvas charts drawn from the active authenticated metrics response |
| /admin | CSR | Role checks, users, practice logs and model controls |

Next prebuilds the client page shells. Their authenticated data is fetched in the browser through the useSession hook. Middleware checks for a cookie before navigation. FastAPI validates the JWT and account on every protected request. The shared UI includes Shell, Notice, Loading, Field, Panel and Auth. Both paths render the same React Editor component. The guest entry point uses esbuild to bundle that component with exported feature weights, context rules and local enhancement templates. The Next.js landing page loads the combined motion and editor scripts. The signed-in page calls the existing authenticated prediction service. The enhancer has no external model or network request.

## Document review

Select Attach in guest mode or open the local review link from the dashboard. The browser reads a file up to 12 MiB, 200,000 extracted characters and 200 PDF pages. It rejects encrypted PDFs and cannot read a scan without a text layer. PDF.js extracts text locally. Word and plain text readers live in documents.mjs. The .docs and .word suffixes only work when the underlying format is supported.

The review combines the prompt detector, context rules and a small English neural classifier. tools/train_context.py generates 8,847 unique synthetic training examples, encodes 1,805 individual words and word pairs and trains a network with hidden layers of 36 and 16 units. Its seven outputs cover access, finance, health, identity, location, routine and other. risks.mjs checks the model suggestion against sentence cues. Separate rules flag possible threats, crime and explicit words. These alerts do not prove intent. No independent accuracy estimate is available for this network.

Each merged passage contributes its largest weight. Sensitive records add 75 points, other personal clues add 20 and content-only flags add 10. With P total points the estimate is round(10000 / (100 + P)). A sensitive personal match or five personal passages raises the privacy label to High. Content alone does not raise that label. Selecting a filter changes the visible highlights only. Hide filtered text can leave other risks visible in the copy.

Apply, Hide and Undo rescan the working copy. Full-text edits require Check sharing risk. The export creates a fresh PDF from the current text. It can reuse the coordinates of simple lines or lay the text out on new pages. It does not copy old streams, original pictures, form fields, metadata or revision history. Unchanged flagged text stays visible. Share copy offers local text export and supported device sharing. Review the new PDF before sending it. Close the review to discard its undo history. Downloaded files and clipboard data remain outside the app.

## Machine learning

1. **Gather.** The public [Gretel synthetic finance dataset](https://huggingface.co/datasets/gretelai/synthetic_pii_finance_multilingual) supplies labelled spans. Run `python -m ml.gather` from backend to rebuild from a digest-checked parquet download, or supply a local parquet path as the final argument. The versioned JSONL subset ships with the repository. Pydantic accepts phrase, person label and document index. Logs report rejected row numbers, never raw records. See data/NOTICE.md.
2. **Clean.** Invalid or missing rows are discarded because an absent label cannot safely be inferred. Case and whitespace are normalized, duplicates removed and contradictory labels dropped. The 9,600 extracted candidates yielded 4,573 unique phrases. A seeded, stratified 80/20 split reserved 915. A training-only length IQR filter removed 26 training outliers, leaving 3,632 rows for fitting.
3. **Engineer features.** The input array contains text, character count, first and last word lengths, vowel count, distinct character count and word count. Training learns character TF-IDF n-grams, standard scaling for five numeric features and one-hot encoding for word count. The fitted vector has 10,442 dimensions. The serialized scikit-learn pipeline contains the transformations and classifier together.
4. **Model.** Logistic regression gives a name probability for capitalized two- and three-word candidates. The threshold is 0.5. The startup lifespan loads a locally created model or trains it when missing. Model binaries are excluded from distribution. Only load artifacts generated in a trusted environment. English and Roman Urdu cues capture self-introductions, family names, labelled dates of birth and places. Repeated names are matched without regard to case. Separate patterns cover emails, Pakistan phone formats, CNIC-like identifiers, labelled secrets, addresses, cards, accounts, known locations and identifiers. Student and Teacher also flag unlabelled six-to-eight-digit numbers. Engineer checks IP-like strings. Custom selections are per scan. Structured identifiers use clearly fictional examples or explicit placeholders. A matching rule is not proof of a valid identifier.
5. **Evaluate.** The 915 held-out phrases produced 459 true negatives, 19 false positives, 9 false negatives and 428 true positives. Accuracy was 96.94%, precision 95.75%, recall 97.94%, F1 96.83%, ROC AUC 0.9911. The FastAPI service saves timestamped snapshots in MongoDB and exposes results through GET /metrics. Confidence applies to scored name candidates only. The risk estimate is a separate capped heuristic.

The prompt comparison deducts 80 points per distinct secret, 70 per card, 65 per CNIC or account, 40 per address, 30 per name or date of birth, 15 per location and 20 per other detected detail. Risk is capped at 100. From 55 points the label is High, from 20 it is Medium, otherwise Low. The safety percentage equals 100 minus the risk remaining in that version. Repeated values of the same type are charged once. The score excludes generated replacements. Restoring a match updates its deduction. These weights are design choices. They have no statistical calibration, and even a full score cannot rule out undetected information.

The split is phrase-level. Related source documents and recurring vocabulary may cross splits. The balanced source sampling, capitalization filter and synthetic English finance domain limit generalization. A stronger follow-up evaluation would hold out entire source documents and annotate Pakistani and Roman Urdu examples for span precision, recall and missed identifiers. Roman Urdu interface assistance covers core editor actions, not a translated model or full localization.

## API and roles

Actual routes and schema are available in the local FastAPI Swagger interface. Use the Authorize action with email as username after registration.

| Endpoint | Caller and behavior |
| --- | --- |
| POST /register, POST /token | Public registration and OAuth2 form login |
| GET /health | Database and model readiness |
| GET /me, POST /logout | Account identity and revision-based sign-out across sessions |
| POST /predict | Validated prompt, profile and manual phrases. Returns text spans, replacements, estimate and model version |
| GET /metrics | Authenticated live model results |
| GET and POST /profiles, PUT and DELETE /profiles/{id} | Per-owner preset CRUD. Only enumerated profile and toggle values are stored |
| POST /examples/{index} | Save a fixed practice input and output with user ID, time and model version |
| GET /history?limit=20 and DELETE /history | Read or clear own practice records |
| GET /admin/users and DELETE /admin/users/{id} | List users and delete ordinary accounts and their records |
| GET /admin/history and GET /admin/pipeline | Practice logs and counts for the active data pipeline |
| POST /admin/retrain | Re-clean the versioned subset, refit, evaluate, save and activate. Public collection stays an explicit offline step |

FastAPI validates email format, password strength and request lengths. Argon2id hashes are salted. Registration always creates a user. Admin promotion is an operator command. Tokens expire after 20 minutes. Express keeps the token in an HttpOnly SameSite Strict cookie, sets Secure for HTTPS, and checks origin and a custom header before state changes. CORS allows one configured origin. Sign-out increments the account revision. Sensitive API responses use no-store. Access logs are disabled in the documented FastAPI start commands.

## Privacy and grading tradeoff

The university rubric requests storing the user, input, output and timestamp for every prediction. NYRA deliberately limits full history to user-triggered, server-defined fictional examples. Arbitrary prompts increment global scan and match counters only. The application does not persist the user's custom prompt, mapping, reply or selected values. The operator should confirm this exception and the public synthetic dataset with the instructor. The group must submit its own GitHub link.

A checkout is for local coursework. It is not certified for sensitive production use. Before public deployment, configure authenticated database access and TLS, deploy behind rate limiting, inspect reverse-proxy logging, audit dependency versions, implement account recovery and abuse controls, and independently review the threat model. Clipboard and external AI applications are outside NYRA's control.

## Scope for expansion

NYRA could bring the existing review step into a Chrome extension. The landing page marks this as coming soon. The disabled control is a preview and does not install software. The public demo remains browser-based. The shared Editor and exported model could support broader use after separate evaluation and a permissions review.

## Course evidence

| Requirement | Where to inspect it |
| --- | --- |
| A1 · Reusable UI, hook and controlled forms | frontend/components/Common.jsx and Editor.jsx |
| A2 · Rendering and route checks | frontend/app, frontend/middleware.js and the route table above |
| A3 · Three live charts | frontend/app/metrics/page.jsx and GET /metrics |
| B1–B5 · Five training stages | backend/ml, backend/data/raw and backend/artifacts/nyra.json |
| B4 · Per-prediction storage | Partial coverage. See the history exception above. |
| B6 · REST and persistence | backend/main.py, including the profiles routes and exception handlers |
| C · Authentication and roles | frontend/gateway.mjs, backend/main.py and backend/test_api.py |
| D5 · Evidence and acknowledgment | README.md, screenshots, backend/data/NOTICE.md and the credits below |

## Attribution

The home screen draws on the team's lighting and scale references. The NYRA title uses original SVG lettering inspired by the curved typography of Dune. Generative image tools produced the desktop and portrait backgrounds and the eye on a monitor for the privacy lesson. The lesson illustrates [how several details can identify a person indirectly](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/personal-information-what-is-it/what-is-personal-data/can-we-identify-an-individual-indirectly/). Motion studies included Monads, Details.so, Smooothy, Osmo Supply and Annnimate. The custom NYRA vector wordmark and canvas effects are implemented in the code. DM Sans is included with its OFL license. The dataset attribution and Apache 2.0 text are in backend/data. The project uses Next.js, React, Express, Python, FastAPI, Pydantic, PyMongo, MongoDB, PyJWT, Argon2-cffi, NumPy, scikit-learn, joblib, PyArrow and Playwright. The project used generative AI assistance for code, visual design, documentation, data transformation and tests.


## Release notes for the document edition

The supplied source incorporates the version 16 guest site. The course workspace remains a separate local service. The PDF reader uses Mozilla PDF.js under the Apache 2.0 license in frontend/public/guest/readers. The PDF writer is local project code. The document examples use fictional data. The safety score is a rule-based estimate and cannot certify anonymity. File checks and context predictions are separate from the held-out name classification results.

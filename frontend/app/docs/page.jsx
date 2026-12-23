import { Shell, Panel } from "../../components/Common";
export default function Docs() {
  return (
    <Shell>
      <h1>Before you share.</h1>
      <Panel title="Guest or workspace?">
        <p>
          Guest mode runs a snapshot of the trained classifier and context rules
          in this tab. Signed-in scans send your text to FastAPI for in-memory
          processing. Avoid real secrets. Always review highlighted replacements
          and any details left in the prompt.
        </p>
      </Panel>
      <Panel title="Check a document">
        <p>Use the guest editor to attach a PDF, Word or text file. It stays in your
        browser. Tap a highlight to edit it. Apply checks the new text again. The
        document score uses weighted findings, so 100% only means no match was
        detected. Download PDF creates a text copy without the original images,
        form fields or metadata. Always read the copy before sharing.</p>
        <a href="/guest/index.html#editor">Open document review</a>
      </Panel>
      <Panel title="Review and restore">
        <p>
          Choose a profile. Highlight missed text and mark it before scanning.
          Tap a replacement to toggle the original. Copy the revised prompt to
          your AI tool. In this same tab, paste the reply and restore exact
          aliases. Review the result locally. Clear removes both texts and their
          temporary mapping, but leaves your clipboard alone.
        </p>
      </Panel>
      <Panel title="Protect or enhance">
        <p>
          Protect keeps your wording. Enhance adds a local template for the
          task, audience and response format after protection. Switch back at
          any time to remove those instructions. Links open a blank AI service.
          You decide what to paste.
        </p>
      </Panel>
      <Panel title="What gets saved?">
        <p>
          MongoDB stores login details with password hashes, profile settings,
          evaluation metrics and anonymous totals. Only the labelled practice
          button saves a fixed fictional example to history. Custom prompts,
          aliases and replies are never written to the application database. The
          safety estimate starts at 100. It deducts points for distinct original
          details still visible. Open the scoring panel for each deduction.
          Missed details do not affect the estimate.
        </p>
        <a href="/model">Read the model card</a>
      </Panel>
    </Shell>
  );
}

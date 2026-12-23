import { Shell, Panel } from "../../components/Common";
export const revalidate = 3600;
export default function Model() {
  return (
    <Shell>
      <h1>Model card</h1>
      <Panel title="English name detection">
        <p>
          Logistic regression evaluates two- and three-word capitalized phrases
          using character patterns and word shape. Training data comes from{" "}
          <a href="https://huggingface.co/datasets/gretelai/synthetic_pii_finance_multilingual">
            Gretel’s synthetic finance dataset
          </a>
          . Phrase-level scores cannot measure end-to-end privacy or Roman Urdu
          accuracy.
        </p>
        <p>
          Single names, unusual spelling, other languages and indirect clues can
          be missed. Some headings may look like people. Separate rules handle
          identifiers and a small vocabulary of locations.
        </p>
        <a href="/metrics">See measured results</a>
      </Panel>
      <p>Page generated {new Date().toISOString()} · hourly revalidation</p>
    </Shell>
  );
}

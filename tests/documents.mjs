import assert from 'node:assert/strict';
import fs from 'node:fs';
import {makeEncoder,scan} from '../frontend/public/guest/risks.mjs';
import {readDocument} from '../frontend/public/guest/documents.mjs';
import {detect} from '../frontend/components/detect.mjs';
const read = p => fs.readFileSync(new URL(p, import.meta.url));
const model = makeEncoder(JSON.parse(read('../frontend/public/guest/context.json')));
const file = new File([read('../examples/review-me.txt')], 'review-me.txt');
const {text} = await readDocument(file);
const revised = text.replace('amina@example.com','the team inbox');
const final = revised.replace('I am the only nurse in my village.', 'I work in healthcare.');
const cases = [
  [text, 71, 2], [revised, 83, 1], [final, 100, 0],
  ['I have diabetes.',57,1], ['Please explain the history of diabetes.',100,0],
  ['My daughter walks home alone every afternoon.',83,1],
  ['This news report discusses robbery.',91,1],
  ['My name is [hidden].',100,0]
];
for (const [source,expected,count] of cases) {
  const result = await scan(source,detect,model);
  assert.equal(result.score,expected,source);
  assert.equal(result.spans.length,count,source);
}
console.log('PASS',cases.length,'document score and context cases');

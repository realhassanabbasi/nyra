// The sentence encoder uses the same binary word and word-pair features as train_context.py.
export function makeEncoder(model) {
  const terms = new Map(model.terms.map((term, index) => [term,index]));
  return sentence => {
    const words = sentence.toLowerCase().replace(/\bi['’]m\b/g,"i am").match(/[a-z0-9]+/g) || [];
    const active = new Set();
    words.forEach((word,i) => {
      if (terms.has(word)) active.add(terms.get(word));
      const pair = words[i-1] + " " + word;
      if (terms.has(pair)) active.add(terms.get(pair));
    });
    if (active.size < 3) return null;
    let pairs = Array.from(active, i => [i,1]);
    for (const layer of model.layers) {
      const values = layer.bias.slice();
      for (const [i,value] of pairs) {
        const weights = layer.weights[i];
        for (let j=0;j<values.length;j++) values[j] += value * weights[j];
      }
      if (layer === model.layers.at(-1)) {
        const best = Math.max(...values);
        const probability = 1 / values.reduce((sum,x) => sum + Math.exp(x-best),0);
        return probability >= .78 ? model.labels[values.indexOf(best)] : null;
      }
      pairs = Array.from(values.entries()).filter(([,value]) => value > 0);
    }
  };
}

const anchors = {
  "Health information": /\b(?:diagnos\w*|illness|disease|treatment|cancer|hiv|diabet\w+|disorder|depression|anxiety|asthma|hepatitis|ptsd|leukemia|epilepsy|schizophrenia|tuberculosis|heart condition)\b/i,
  "Identity clue": /\b(sole|only|first|single|last|one person)\b/i,
  "Location clue": /\b(near|next to|opposite|across|behind|beside|above|past|from|front of|doors down)\b/i,
  "Routine": /\b(alone|every|unlocked|empty|daily|each|weekdays?|weekends?|always|usually|routinely|nights?|morning|evening|unattended|\d{1,2}[: ]?\d{0,2}\s*[ap]m)\b/i,
  "Financial information": /\b(earn\w*|salary|income|debt|rent|owe|balance|paid|wages|paycheck)\b/i,
  "Access clue": /\b(keys?|code|card|pin|combination)\b/i,
};
const contextRules = [
  ["Identity clue", /\b(i am|i['’]m|he is|she is|my \w+ is|mein|main) (?:the )?(?:only|sole|akela|akeli|wahid) .{2,90}\b(at|in|on|for|who|mein|hoon)\b/i],
  ["Health information", /\b(?:my|her|his|their|our|patient['’]s) (?:medical history|diagnosis|test results?|prescription|mental health|blood type|blood group)\b|\b(?:i|she|he|they|my \w+) (?:was |were |has been |have been )?(?:diagnosed with|tested positive for|undergoing treatment for|(?:am |is |are )?pregnant|(?:have|has) (?:diabetes|asthma|hiv|cancer|epilepsy|depression))\b|\b(?:mujhe|meri \w+ ko|mujhay) (?:cancer|diabetes|sugar|asthma|depression)\b/i],
  ["Financial information", /\b(?:my|his|her|their) (?:monthly |annual |yearly )?(?:pay|salary|income|bank balance|debt) (?:is|was|of|:)|\b(?:i earn|meri salary|meri tankhwa)\b.{0,45}\d/i],
  ["Location clue", /\b(?:i live|my house|my home|my flat|mera ghar|main rehta|main rehti)\b.{0,60}\b(?:behind|next to|near|across from|opposite|beside|paas|samne|peechay)\b/i],
  ["Routine", /\b(?:i|we|my \w+|our \w+)\b.{0,40}\b(?:walks?|leaves?|picks? up|drops? off|arrives?|returns?|comes? home|alone|empty|unlocked)\b.{0,55}\b(?:every|each|daily|usually|weekdays|at \d+|until \d+|while|after school)\b/i],
  ["Private records", /\b(?:confidential (?:medical|personal|client|financial|business|company|employee)|strictly confidential|internal use only|do not (?:share|distribute)|private (?:messages?|chats?|photos?|records?)|without (?:their|his|her|my|the owner['’]s) (?:permission|consent)|patient records?|client list|classified material|non.disclosure agreement)\b/i],
  ["Possible crime or threat", /\b(?:blackmail\w*|extort\w*|fraud(?:ulent)?|robbery|rape|bribery|stolen|murder\w*|kidnap\w*|money laundering|phishing|identity theft|shoplift\w*|burglary|assault\w*|scam(?:s|ming)?|doxx?\w*|criminal activity|illegal|theft|chori|qat[l]*|dhamki)\b|\b(?:steal|rob|kill|hurt|shoot|stab|threaten|hack into|break into|leak|forge)\b.{0,45}\b(?:you|him|her|them|people|bank|house|account|money|passwords?|documents?|data|phone|car|card|someone|person|boss|family|credentials|signature|photos?)\b/i],
];
const vulgar = /\b(?:fuck(?:ing|er|ed|s)?|motherfucker|shit(?:ty|head)?|bullshit|bitch(?:es)?|asshole|bastard|dickhead|cunt|piss off|porn(?:ography)?|explicit sex|nudes?|bakwas|chutiya|madarchod|behenchod|harami)\b/gi;
const critical = new Set(["Secret","Card","CNIC","Account","Access clue","Private records","Health information","Financial information","Address","Passport"]);
const content = new Set(["Possible crime or threat","Explicit or vulgar language"]);
export const groupOf = label => content.has(label) ? "Content" : anchors[label] || label === "Private records" ? "Context" : "Personal details";

function isLikelyDetail(kind,value,preceding) {
  if (/^\[?hidden\]?$/i.test(value)) return false;
  if (kind === "Secret") {
    return !/^(?:reset|policy|security|management|should|must|to|for|and|protected|manager|field|is|change|protection|requirements)$/i.test(value);
  }
  if (kind !== "Name" || !/^[a-z]/.test(value)) return true;
  if (/\b(?:name|naam|named|call me|dear|mr|mrs|ms|dr)\b.{0,9}$/i.test(preceding)) return true;
  if (/\b(?:this is|my (?:daughter|son|wife|husband|brother|sister|mother|father|friend))\s*$/i.test(preceding)) return false;
  return !/^(?:walks?|leaves?|has|have|feels?|working|trying|looking|planning|studying|going|sharing|writing|learning|asking|happy|alone|worried|currently|sure|sorry|doing|sick|tired|not|using|sending|taking|from|available|ready|diagnosed|living|having|getting)\b/i.test(value);
}
function classify(sentence,encode) {
  const kinds = new Set();
  for (const [label,pattern] of contextRules) if (pattern.test(sentence)) kinds.add(label);
  const kind = encode(sentence);
  if (anchors[kind]?.test(sentence) && /\b(i|my|we|our|she|he|they|her|his|their|me)\b/i.test(sentence)) kinds.add(kind);
  return kinds;
}
export async function scan(text, detect, encode, signal) {
  const hits = [];
  function add(start,end,label) {
    if (hits.length >= 6000) throw Error("Too many matches. Review the document in smaller sections.");
    hits.push({start,end,label});
  }
  const lines = /[^\n.!?]+(?:[.!?]+|(?=\n|$))/g;
  let lastYield = performance.now();
  // Bounded chunks keep the original name detector responsive on long documents.
  let offset = 0;
  while (offset < text.length) {
    if (signal?.aborted) throw new DOMException("Cancelled","AbortError");
    if (performance.now() - lastYield > 24) {
      await new Promise(resolve => setTimeout(resolve,0));
      lastYield = performance.now();
    }
    let end = Math.min(offset + 3200,text.length);
    if (end < text.length) {
      const gap = text.lastIndexOf("\n",end-1);
      if (gap > offset+1600) end = gap+1;
    }
    const block = text.slice(offset,Math.min(text.length,end+180));
    let at = offset;
    for (const part of detect({text:block,profile:"Engineer",style:"placeholder"}).parts) {
      if (at >= end) break;
      if (typeof part === "string") at += part.length;
      else {
        const value = part.original;
        if (isLikelyDetail(part.kind,value,text.slice(Math.max(0,at-32),at))) {
          add(at,at+value.length,part.kind);
        }
        at += value.length;
      }
    }
    offset = end;
  }
  for (const match of text.matchAll(vulgar)) add(match.index,match.index+match[0].length,"Explicit or vulgar language");
  for (const match of text.matchAll(/\b(passport|otp|one[- ]time code|security code|ssn|national id|aadhaar|cvv|verification code)(?: number| no\.?)?\s*(?:is\s+|[:=#-]\s*)?([a-z0-9-]*\d[a-z0-9-]{2,})\b/gid)) {
    add(...match.indices[2],/passport/i.test(match[1]) ? "Passport" : /ssn|national|aadhaar/i.test(match[1]) ? "National ID" : "Secret");
  }
  for (const item of text.matchAll(lines)) {
    if (performance.now() - lastYield > 24) {
      await new Promise(resolve => setTimeout(resolve,0));
      if (signal?.aborted) throw new DOMException("Cancelled","AbortError");
      lastYield = performance.now();
    }
    for (let i=0; i<item[0].length; i+=800) {
      const sentence = item[0].slice(i,i+800).trim();
      if (!sentence) continue;
      const start = item.index + item[0].indexOf(sentence,i);
      for (const kind of classify(sentence,encode)) add(start,start+sentence.length,kind);
    }
  }
  hits.sort((a,b) => a.start-b.start || b.end-a.end);
  const spans = [];
  for (const {start,end,label} of hits) {
    const prev = spans.at(-1);
    if (prev && prev.end > start) {
      prev.end = Math.max(prev.end,end);
      if (!prev.labels.includes(label)) prev.labels.push(label);
    } else spans.push({start,end,labels:[label]});
  }
  const personal = spans.filter(span => span.labels.some(kind => !content.has(kind)));
  const high = personal.length >= 5 || hits.some(hit => critical.has(hit.label) || hit.label === "National ID");
  // Score the broadest overlapping passage just once, using its strongest finding.
  const points = spans.reduce((sum, span) => sum + Math.max(...span.labels.map(kind =>
    critical.has(kind) || kind === "National ID" ? 75 : content.has(kind) ? 10 : 20)), 0);
  const score = Math.round(10000 / (100 + points));
  return {spans,score,level:high ? "High" : personal.length ? "Moderate" : "Low"};
}

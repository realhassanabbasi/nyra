// Template choices are fixed so no original prompt is ever interpolated into instructions.
export const tasks = {
  Email: [
    "email|e-mail|invoice|letter|mail|reply|jawab",
    "Draft a subject line and a ready-to-send message. State the request early and close with the next action. Leave missing dates and amounts blank.",
    "Subject aur email likhein. Pehle darkhwast aur aakhir mein agla qadam batayein. Tareekh ya raqam khud se na daalein.",
  ],
  Code: [
    "code|debug|function|python|javascript|sql|error|bug",
    "Explain the cause or approach briefly. Include a minimal working example, one test case and its expected result.",
    "Tareeqa samjhayein, chhoti si code misaal dein aur ek test ka nateeja batayein.",
  ],
  Study: [
    "explain|study|teach|learn|exam|viva|samjha|samjhao|parhai",
    "Start with a plain explanation. Work through one concrete example, then ask a short question to check understanding.",
    "Asaan alfaaz mein samjhayein. Ek hal shuda misaal aur samajh jaanchne ke liye ek chhota sawal dein.",
  ],
  Compare: [
    "compare|difference|versus|vs|better|behtar",
    "Use the same criteria for each option. Explain the main trade-off and which constraint would change the recommendation.",
    "Har option ko aik hi mayaar par parkhein. Faida, nuqsan aur faislay ki wajah batayein.",
  ],
  Summary: [
    "summarize|summarise|summary|khulasa",
    "State the main point first. Separate supporting facts from unresolved questions. Preserve any stated numbers and dates.",
    "Pehle markazi baat batayein. Haqaiq aur baqi sawalat alag rakhein. Di hui tareekhein aur adad na badlein.",
  ],
  Plan: [
    "plan|schedule|roadmap|strategy|routine|timetable",
    "Put the actions in order, identify dependencies and give one way to check progress at each stage.",
    "Qadam tarteeb se batayein. Har qadam ke liye zaroori cheez aur taraqqi jaanchne ka tareeqa dein.",
  ],
  Writing: [
    "write|draft|create|post|caption|likho|likhein",
    "Provide a polished first draft for the intended audience. Keep the original point of view and remove repetition.",
    "Diye gaye maqsad ke mutabiq mukammal draft likhein. Baat dohrane se bachein.",
  ],
  General: [
    "",
    "Lead with a direct answer. Use the supplied context to give one specific example and a useful next step.",
    "Seedha jawab dein, phir ek misaal aur amli qadam batayein.",
  ],
};
const audience = {
  General: "",
  Student: "Define unfamiliar terms the first time they appear.",
  Teacher: "Include one common misconception to address in class.",
  Engineer: "State assumptions and include one edge case.",
  Custom: "",
};
export function directions(
  text,
  { task, target, tone, format, profile, roman },
) {
  const kind =
    task === "Auto"
      ? Object.keys(tasks).find(
          (k) =>
            k !== "General" &&
            new RegExp("\\b(?:" + tasks[k][0] + ")\\b", "i").test(text),
        ) || "General"
      : task;
  const list = [tasks[kind][roman ? 2 : 1]];
  if (
    !roman &&
    audience[profile] &&
    ["Study", "Code", "General"].includes(kind)
  )
    list.push(audience[profile]);
  if (tone !== "Original")
    list.push(
      roman
        ? {
            Friendly: "Dostana lehja rakhein.",
            Professional: "Pesha warana lehja rakhein.",
            Simple: "Asaan alfaaz chunein.",
          }[tone]
        : "Use a " + tone.toLowerCase() + " tone.",
    );
  if (format !== "Auto")
    list.push(
      roman
        ? {
            Bullets: "Jawab nukaat mein dein.",
            Steps: "Jawab qadam ba qadam dein.",
            Table: "Jawab table mein dein.",
            Brief: "Jawab 100 alfaaz tak rakhein.",
          }[format]
        : {
            Bullets: "Use concise bullet points.",
            Steps: "Number each step.",
            Table: "Use a table with clear column headings.",
            Brief: "Keep the answer under 100 words.",
          }[format],
    );
  list.push(
    roman
      ? "Roman Urdu mein jawab dein. Naam aur badli hui tafseel bilkul waise hi rakhein. Agar koi zaroori baat kam ho to pehle poochhein."
      : "Keep names and placeholders exactly as written. If an essential detail is missing, ask before assuming it.",
  );
  const body = list.join(" ");
  const [prefix, suffix] = roman
    ? {
        ChatGPT: ["Darkhwast\n", "\n\nHidayaat\n" + body],
        Claude: [
          "<request>\n",
          "\n</request>\n\n<instructions>\n" + body + "\n</instructions>",
        ],
        Gemini: ["## Darkhwast\n", "\n\n## Hidayaat\n- " + list.join("\n- ")],
        Work: [
          "Kaam ki tafseel\n",
          "\n\nNateeja\n" + body + " Haqaiq aur tajaveez alag rakhein.",
        ],
        Other: ["", "\n\n" + body],
      }[target]
    : {
        ChatGPT: ["Task\n", "\n\nResponse requirements\n" + body],
        Claude: [
          "<request>\n",
          "\n</request>\n\n<instructions>\n" + body + "\n</instructions>",
        ],
        Gemini: [
          "## Request\n",
          "\n\n## Expected answer\n- " + list.join("\n- "),
        ],
        Work: [
          "Work brief\n",
          "\n\nDeliverable\n" +
            body +
            " Distinguish confirmed information from proposed next steps.",
        ],
        Other: ["", "\n\n" + body],
      }[target];
  return { kind, prefix, suffix };
}

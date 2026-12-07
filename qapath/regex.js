// Regex tester: runs a pattern safely against sample text and returns
// matches, capture groups and highlight segments. Never throws.

const VALID_FLAGS = /^[dgimsuyv]*$/;
const MAX_MATCHES = 500;

/**
 * @param {string} pattern
 * @param {string} flags
 * @param {string} text
 * @returns {{ ok: boolean, error?: string, matches: {index:number, match:string, groups:string[], named:Record<string,string>}[], segments: {text:string, hit:boolean}[], truncated: boolean }}
 */
export function testRegex(pattern, flags, text) {
  const empty = { ok: false, matches: [], segments: [{ text: String(text ?? ""), hit: false }], truncated: false };
  flags = String(flags || "");
  if (!pattern) return { ...empty, error: "Type a pattern to start." };
  if (!VALID_FLAGS.test(flags) || new Set(flags).size !== flags.length) return { ...empty, error: `"${flags}" is not a valid set of flags. Use any of d g i m s u y, each once.` };
  let re;
  try { re = new RegExp(pattern, flags.includes("g") ? flags : flags + "g"); }
  catch (e) { return { ...empty, error: friendly(e.message) }; }

  const src = String(text ?? "");
  const matches = [];
  let m, truncated = false;
  while ((m = re.exec(src))) {
    matches.push({ index: m.index, match: m[0], groups: m.slice(1).map((g) => g ?? ""), named: { ...(m.groups || {}) } });
    if (m[0] === "") re.lastIndex++;
    if (!flags.includes("g")) break;
    if (matches.length >= MAX_MATCHES) { truncated = true; break; }
  }
  const segments = [];
  let at = 0;
  for (const x of matches) {
    if (x.match === "") continue;
    if (x.index > at) segments.push({ text: src.slice(at, x.index), hit: false });
    segments.push({ text: x.match, hit: true });
    at = x.index + x.match.length;
  }
  if (at < src.length) segments.push({ text: src.slice(at), hit: false });
  return { ok: true, matches, segments, truncated };
}

function friendly(msg) {
  const m = msg.replace(/^Invalid regular expression: /, "");
  if (/Unterminated group/i.test(m)) return "A group is opened with ( but never closed with ).";
  if (/Unmatched '\)'/i.test(m)) return "There is a ) without a matching (.";
  if (/Unterminated character class/i.test(m)) return "A character class is opened with [ but never closed with ].";
  if (/Nothing to repeat/i.test(m)) return "A quantifier like *, + or ? has nothing before it to repeat.";
  if (/Invalid escape|\\ at end/i.test(m)) return "The pattern ends with a lone backslash or uses an escape this engine does not know.";
  return "This pattern is not valid: " + m;
}

/** Common patterns testers reach for, with fictional sample text. */
export const PRESETS = [
  { name: "Email", pattern: "[\\w.+-]+@[\\w-]+\\.[\\w.]+", flags: "gi" },
  { name: "ISO date", pattern: "(?<year>\\d{4})-(?<month>\\d{2})-(?<day>\\d{2})", flags: "g" },
  { name: "HTTP status", pattern: "\\b(?:[45]\\d{2})\\b", flags: "g" },
  { name: "UUID", pattern: "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}", flags: "gi" },
];

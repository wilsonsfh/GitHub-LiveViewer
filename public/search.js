// This is keyword and typo matching, not a model-generated answer.
const stop = new Set('a an and are as at be best build can could create do does find for from help how i in is it make me my need of on or please recommend repo repository repositories skill skills that the to use want what which with would'.split(' '));
const aliases = {
  animation: ['animate', 'motion'], animate: ['animation', 'motion'],
  diagram: ['visual', 'visualization'], visual: ['diagram', 'visualization'],
  spreadsheet: ['excel', 'sheets', 'xlsx'], excel: ['spreadsheet', 'sheets', 'xlsx'],
  website: ['web', 'frontend', 'site'], web: ['website', 'frontend', 'site'],
  code: ['coding', 'programming', 'developer'], coding: ['code', 'programming'],
  document: ['docs', 'docx'], presentation: ['slides', 'pptx'],
};
function words(value) {
  return String(value || '').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().match(/[a-z0-9]+/g) || [];
}
function near(a, b) {
  if (a === b) return 1;
  if (a.length >= 4 && (b.startsWith(a) || a.startsWith(b)) && Math.abs(a.length - b.length) <= 3) return .8;
  if (a.length < 4 || Math.abs(a.length - b.length) > 1) return 0;
  let i = 0, j = 0, edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++edits > 1) return 0;
    if (a.length >= b.length) i++;
    if (b.length >= a.length) j++;
  }
  return edits + (i < a.length || j < b.length ? 1 : 0) <= 1 ? .7 : 0;
}
export function searchScore(query, name, description = '', extra = '') {
  const terms = words(query).filter(word => !stop.has(word));
  if (!terms.length) return query.trim() ? 0 : 1;
  const title = words(name), details = words(`${description} ${extra}`);
  let total = 0, matched = 0;
  for (const term of terms) {
    const variants = [term, ...(aliases[term] || [])];
    let best = 0;
    for (const variant of variants) {
      for (const word of title) best = Math.max(best, near(variant, word) * (variant === term ? 4 : 2.5));
      for (const word of details) best = Math.max(best, near(variant, word) * (variant === term ? 1 : .6));
    }
    if (best) { matched++; total += best; }
  }
  return matched ? total * (matched / terms.length) : 0;
}

const SKILLS_HINT = 'Press Enter to open Skills';
let skillsUrl = '';
export const isSkillsCommand = value => !!skillsUrl && value.trim().toLowerCase() === '/skills';
// Does nothing unless skills are enabled (SKILLS_ENABLED in wrangler.jsonc).
export function initSkillsCommand(input, status, url) {
  if (!url) return;
  skillsUrl = url;
  let previous = null;
  input.addEventListener('input', () => {
    if (isSkillsCommand(input.value)) {
      if (previous === null && status.textContent !== SKILLS_HINT) previous = status.textContent;
      status.textContent = SKILLS_HINT;
    } else if (previous !== null) {
      if (status.textContent === SKILLS_HINT) status.textContent = previous;
      previous = null;
    }
  });
  input.addEventListener('keydown', event => {
    if (event.key === 'Enter' && isSkillsCommand(input.value)) {
      event.preventDefault();
      window.location.assign(skillsUrl);
    }
  });
}

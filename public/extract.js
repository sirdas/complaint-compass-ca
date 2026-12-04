// Pulls the company, the dollar amount and the event dates out of a complaint
// with regexes and heuristics. The OpenRouter decider has no locate question,
// so this prefills the Company, Amount and date fields; the user can edit all of them.

import { daysInMonth, formatDate, parseDate, todayIso } from './deadlines.js';

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH_NAME = '(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|' +
  'Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)';
const NAMED_DATE = new RegExp(`\\b${MONTH_NAME}\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:,?\\s+(\\d{4})\\b)?`, 'g');
const SLASH_DATE = /\b(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})\b/g;
const ISO_DATE = /\b(\d{4})-(\d{2})-(\d{2})\b/g;
const YEAR = /(?<![$\d,.])\b(?:19|20)\d{2}\b(?!\d|,\d)/g;

const AMOUNT = /\$\s?\d{1,3}(?:,\d{3})+(?:\.\d{2})?|\$\s?\d+(?:\.\d{2})?/;
const AMOUNT_IN_WORDS = /\b(\d{1,3}(?:,\d{3})+|\d+)(\.\d{2})? dollars\b/i;

const NOT_A_NAME = new Set(('I My Me The A An This That These Those They Their Them We Our It Its He She His Her ' +
  'You Your On In At Of For To From After Before When Then But And So If Since Also Now Today Yesterday ' +
  'Please Hi Hello Dear Thanks Thank Sincerely Last Next Every Each Monday Tuesday Wednesday Thursday Friday ' +
  'Saturday Sunday January February March April May June July August September October November December ' +
  'Jan Feb Mar Apr Jun Jul Aug Sep Sept Oct Nov Dec California CA Visa Mastercard MasterCard Amex Discover ' +
  'HMO PPO EPO MRI CT ER ID SSN SB AB DMHC DFPI CFPB FTC IMR CLRA Medi-Cal Medicare Medicaid').split(' '));
const BUSINESS_WORDS = new Set(('Plan Health Gym Fitness Furniture Group Inc LLC Corp Corporation Company Co ' +
  'Bank Union Insurance Recovery Services Service Store Stores Motors Auto Airlines Airways Wireless Mobile ' +
  'Energy Electric Financial Capital Lending Loans Collections Associates Partners Medical Hospital Clinic ' +
  'Center Market Shop Club Telecom Communications Realty Properties Management Agency').split(' '));
const NAME_RUN = /[A-Z][\w'’&-]*\.?(?:\s+(?:of\s+|&\s+)?[A-Z][\w'’&-]*\.?)*/g;

function plainWord(token) {
  return token.replace(/['’].*$/, '').replace(/\.$/, '');
}

function trimRun(words) {
  let start = 0;
  let end = words.length;
  while (start < end && NOT_A_NAME.has(plainWord(words[start]))) start += 1;
  while (end > start && NOT_A_NAME.has(plainWord(words[end - 1]))) end -= 1;
  return words.slice(start, end);
}

function scoreName(words, sentenceStart) {
  const last = plainWord(words[words.length - 1]);
  return (BUSINESS_WORDS.has(last) ? 3 : 0) + (words.length > 1 ? 2 : 0) + (sentenceStart ? 0 : 1);
}

function findCompany(text) {
  let best = null;
  for (const match of text.matchAll(NAME_RUN)) {
    const raw = match[0].split(/\s+/);
    const words = trimRun(raw);
    if (words.length === 0) continue;
    const sentenceStart = words[0] === raw[0] && /(^|[.!?]\s+)$/.test(text.slice(0, match.index));
    const score = scoreName(words, sentenceStart);
    if (score > 0 && (!best || score > best.score)) best = { name: words.join(' ').replace(/\.$/, ''), score };
  }
  return best ? best.name : null;
}

function findAmount(text) {
  const match = text.match(AMOUNT);
  if (match) return match[0].replace(/\s/g, '');
  const words = text.match(AMOUNT_IN_WORDS);
  return words ? `$${words[1]}${words[2] ?? ''}` : null;
}

function monthIndex(name) {
  return MONTHS.indexOf(name.slice(0, 3).toLowerCase()) + 1;
}

function fullYear(value) {
  if (!value) return null;
  const n = Number(value);
  return value.length === 2 ? 2000 + n : n;
}

// Every date mention in text order as { index, y (or null), m, d }.
function dateMentions(text) {
  const named = [...text.matchAll(NAMED_DATE)].map((m) => ({ index: m.index, y: fullYear(m[3]),
    m: monthIndex(m[1]), d: Number(m[2]) }));
  const slashed = [...text.matchAll(SLASH_DATE)].map((m) => ({ index: m.index, y: fullYear(m[3]),
    m: Number(m[1]), d: Number(m[2]) }));
  const iso = [...text.matchAll(ISO_DATE)].map((m) => ({ index: m.index, y: Number(m[1]), m: Number(m[2]),
    d: Number(m[3]) }));
  return [...named, ...slashed, ...iso].sort((a, b) => a.index - b.index);
}

// A year written elsewhere: the nearest one before the date, else the first one after it.
function yearNear(years, index) {
  const before = years.filter((y) => y.index < index);
  if (before.length) return before[before.length - 1].year;
  return years.length ? years[0].year : null;
}

// With no year in the text: the latest such date that is not after today.
function latestNotAfter(m, d, today) {
  const t = parseDate(today) ?? parseDate(todayIso());
  for (let y = t.y; y > t.y - 8; y -= 1) {
    const candidate = formatDate({ y, m, d });
    if (d <= daysInMonth(y, m) && candidate <= formatDate(t)) return candidate;
  }
  return null;
}

function findDates(text, today) {
  const years = [...text.matchAll(YEAR)].map((m) => ({ index: m.index, year: Number(m[0]) }));
  const found = [];
  for (const mention of dateMentions(text)) {
    const y = mention.y ?? yearNear(years, mention.index);
    const iso = y ? formatDate({ y, m: mention.m, d: mention.d }) : latestNotAfter(mention.m, mention.d, today);
    if (iso && parseDate(iso) && !found.includes(iso)) found.push(iso);
  }
  return found;
}

// today is 'YYYY-MM-DD'; it only matters for dates written without a year.
export function extractFacts(text, today = todayIso()) {
  const value = String(text ?? '');
  return { company: findCompany(value), amount: findAmount(value), dates: findDates(value, today) };
}

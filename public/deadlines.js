// Calendar-date math on 'YYYY-MM-DD' strings (what <input type="date"> gives).
// Arithmetic runs in UTC so a daylight-saving change never shifts a day.

const DAY_MS = 86_400_000;
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

function pad(n) {
  return String(n).padStart(2, '0');
}

function fromUtc(ms) {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export function daysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

// Returns { y, m, d } (m is 1-12) or null for anything that is not a real calendar date.
export function parseDate(value) {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime())
      ? null
      : { y: value.getFullYear(), m: value.getMonth() + 1, d: value.getDate() };
  }
  const match = typeof value === 'string' ? value.match(ISO_DATE) : null;
  if (!match) return null;
  const [y, m, d] = match.slice(1).map(Number);
  if (m < 1 || m > 12 || d < 1 || d > daysInMonth(y, m)) return null;
  return { y, m, d };
}

export function formatDate({ y, m, d }) {
  return `${y}-${pad(m)}-${pad(d)}`;
}

function toUtc(value) {
  const p = parseDate(value);
  return p ? Date.UTC(p.y, p.m - 1, p.d) : null;
}

export function addDays(date, n) {
  const ms = toUtc(date);
  return ms === null ? null : fromUtc(ms + n * DAY_MS);
}

// Clamps to the last day of the target month: Aug 31 + 6 months is Feb 28 (or 29).
export function addMonths(date, n) {
  const p = parseDate(date);
  if (!p) return null;
  const index = p.y * 12 + (p.m - 1) + n;
  const y = Math.floor(index / 12);
  const m = (index % 12) + 1;
  return formatDate({ y, m, d: Math.min(p.d, daysInMonth(y, m)) });
}

export function todayIso(now = new Date()) {
  return formatDate(parseDate(now));
}

export const cardDisputeBy = (statementDate) => addDays(statementDate, 60);
export const dmhcEligibleFrom = (grievanceFiledDate) => addDays(grievanceFiledDate, 30);
export const imrApplyBy = (planDecisionDate) => addMonths(planDecisionDate, 6);
export const clraDamagesFrom = (letterReceivedDate) => addDays(letterReceivedDate, 30);

// Whole days from today to target; negative once the target has passed.
export function daysLeft(target, today = todayIso()) {
  const a = toUtc(target);
  const b = toUtc(today);
  return a === null || b === null ? null : Math.round((a - b) / DAY_MS);
}

// Channel data names its deadline by function name; the UI looks it up here.
export const DEADLINES = { cardDisputeBy, dmhcEligibleFrom, imrApplyBy, clraDamagesFrom };

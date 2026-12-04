// Shared logic for the browser, the server and the tests. Thresholds turn the
// decider's probabilities into UI decisions.

export const ISSUE_CONFIDENCE_MIN = 0.5; // at or above: route automatically; below: ask "Which fits best?"
export const URGENT_MIN = 0.3; // low on purpose: a missed urgent case costs far more than a false alarm
export const PRESENT_MIN = 0.6; // at or above: the checklist item is present
export const MISSING_MAX = 0.4; // at or below: missing; in between: unclear

export const URGENT_MESSAGE =
  'If this is urgent, contact the DMHC Help Center now: 1-888-466-2219 — urgent cases can be reviewed in days.';

export const COMPLETENESS_LABELS = {
  has_company: 'Company',
  has_amount: 'Amount',
  has_dates: 'Dates',
  has_what_happened: 'What happened',
  has_resolution: 'What you want',
  has_evidence: 'Evidence',
};

export const COMPLETENESS_HINTS = {
  has_company: 'Name the company or business you are complaining about.',
  has_amount: 'Add the dollar amount you paid or are disputing.',
  has_dates: 'Add the date you were charged or denied.',
  has_what_happened: 'Say what happened, step by step.',
  has_resolution: 'Say what you want: a refund, approval, cancellation, or removal.',
  has_evidence: 'List your evidence: receipts, letters, screenshots, photos, or statements.',
};

// 'present', 'missing' or 'unclear' for a has_* probability.
export function completenessStatus(probability) {
  if (probability >= PRESENT_MIN) return 'present';
  if (probability <= MISSING_MAX) return 'missing';
  return 'unclear';
}

export { ISSUE_TYPES, PAYMENT_METHODS, PLAN_TYPES, CHOICE_QUESTIONS, NOUL_QUESTIONS } from './questions.js';
export { CHANNELS, NOTES, DMHC_PHONE, route } from './channels.js';
export {
  addDays,
  addMonths,
  cardDisputeBy,
  dmhcEligibleFrom,
  imrApplyBy,
  clraDamagesFrom,
  daysLeft,
  todayIso,
  DEADLINES,
} from './deadlines.js';
export { TEMPLATES, TEMPLATE_TITLES } from './templates.js';
export { redact, REDACTED } from './redact.js';
export { extractFacts } from './extract.js';

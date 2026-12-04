// Mock decider: deterministic keyword rules that answer the same ten questions
// in the same typed shape as the live API, for development and tests.

import { CHOICE_QUESTIONS, NOUL_QUESTIONS } from './public/questions.js';
import { extractFacts } from './public/rules.js';

export const MOCK_MODEL = 'mock-keyword-rules';

// Each option scores the weights of the patterns it matches; the last option is
// the fallback and gets a fixed baseline so it wins when nothing matches.
const SIGNALS = {
  issue_type: {
    health_plan_denial: [
      [/\b(hmo|ppo|epo|health plan|health insurance|insurer|medi-cal|medicare|kaiser|blue shield|blue cross)\b/, 2],
      [/\b(denied|denial|deny|denies|refused to cover|prior authori[sz]ation|not medically necessary|appeal|grievance)\b/, 2],
      [/\b(mri|surgery|treatment|medication|prescription|therapy|chemo\w*|procedure|scan|specialist)\b/, 1],
    ],
    medical_debt_credit: [
      [/\b(credit reports?|credit bureaus?|equifax|experian|transunion|credit score)\b/, 3],
      [/\b(medical|hospital|urgent care|doctor'?s?|clinic|ambulance|emergency room|lab)\s+(bills?|debts?|invoices?)\b/, 2],
    ],
    financial_company: [
      [/\b(bank|credit union|lender|loans?|debt collector|collection agency|overdraft|payday|earned wage)\b/, 2],
      [/\b(afterpay|klarna|affirm|buy now,? pay later|bnpl)\b/, 2],
      [/\b(fees?|interest)\b/, 1],
    ],
    card_charge_dispute: [
      [/\b(never (arrived|came|delivered)|not delivered|did ?n[o']t arrive|double[- ]charged|charged (me )?twice)\b/, 3],
      [/\b(billed incorrectly|wrong amount|unauthori[sz]ed charge|chargeback|dispute the charge)\b/, 3],
    ],
    subscription_cancel: [
      [/\b(cancel\w*|subscriptions?|memberships?|auto-?renew\w*|renewed|recurring)\b/, 2],
      [/\bkeeps? charging\b|\bcharg\w+\b.*\bagain\b/, 1],
    ],
    deceptive_sale: [
      [/\b(advertised|misrepresent\w*|not as described|fake|counterfeit|listing)\b/, 2],
      [/\b(defective|cracked|broke|broken|damaged|faulty|stopped working)\b/, 1],
      [/\b(refuse[sd]? (a |to )?(refund|repair)|all sales are final|won'?t (refund|repair))\b/, 2],
    ],
    other: 0.5,
  },
  payment_method: {
    credit_card: [[/\bcredit card\b/, 3], [/\b(visa|mastercard|amex|american express|discover card)\b/, 1]],
    debit_card: [[/\bdebit card\b/, 3]],
    bank_transfer_or_p2p: [[/\b(zelle|venmo|cash app|paypal|wire transfer|bank transfer|ach|direct debit)\b/, 3]],
    cash_or_check: [[/\b(in cash|with cash|by check|a check|cashier'?s check|money order)\b/, 3]],
    buy_now_pay_later: [[/\b(afterpay|klarna|affirm|sezzle|buy now,? pay later|bnpl)\b/, 3]],
    not_applicable_or_unknown: 1,
  },
  plan_type: {
    hmo_or_managed_care: [[/\b(hmo|medi-cal|managed care|kaiser|dmhc)\b/, 3]],
    ppo_insurance_policy: [[/\b(ppo|epo|insurance policy|insurer)\b/, 3]],
    employer_self_funded: [[/\b(self[- ]funded|erisa|through my (job|employer|work))\b/, 3]],
    medicare: [[/\bmedicare\b/, 3]],
    not_health_or_unknown: 1,
  },
};

// "Urgent care bill" and "ER visit" name a place, not an emergency (the medical debt example).
const FACILITY = /\b(urgent care|emergency room|er)\s+(bills?|debts?|charges?|invoices?|visits?|clinics?|centers?|statements?)\b/g;
const URGENT = /\b(urgent\w*|emergency|immediately|right away|life[- ]threatening|can'?t wait|cannot wait|this week|getting worse|severe)\b/;
const HEALTH = /\b(health|medical\w*|doctors?|hospital|surgery|treatment|mri|medication|prescription|therapy|chemo\w*|cancer|pain|symptoms?|hmo|ppo|insurer|care)\b/;

const GENERIC_COMPANY = /\b(company|business|store|merchant|seller|website|gym|bank|insurer|lender|plan)\b/;
const VAGUE_DATE = /\b(january|february|march|april|may|june|july|august|september|october|november|december|yesterday|today|last (week|month|year)|ago)\b/;
const RESOLUTION = /\b(i want|i'd like|i would like|please|refund\w*|cancel\w*|remove\w*|approv\w*|fix|repair|replace\w*|money back)\b/;
const EVIDENCE = /\b(receipts?|letters?|screenshots?|photos?|pictures?|statements?|emails?|contract|invoices?|listing|records?|documents?)\b/;

const round = (n) => Math.round(n * 10_000) / 10_000;

function scoreOf(signal, text) {
  if (typeof signal === 'number') return signal;
  return signal.reduce((sum, [pattern, weight]) => sum + (pattern.test(text) ? weight : 0), 0);
}

// Softmax over the scores; confidence is how far the top option stands above a uniform guess.
function choiceAnswer(signals, text) {
  const options = Object.keys(signals);
  const weights = options.map((option) => Math.exp(scoreOf(signals[option], text)));
  const total = weights.reduce((a, b) => a + b, 0);
  const probabilities = Object.fromEntries(options.map((option, i) => [option, round(weights[i] / total)]));
  const top = Math.max(...weights) / total;
  const choice = options[weights.indexOf(Math.max(...weights))];
  const uniform = 1 / options.length;
  return { type: 'choice', choice, probabilities, confidence: round((top - uniform) / (1 - uniform)) };
}

function urgentHealth(text) {
  const withoutFacilities = text.replace(FACILITY, ' ');
  if (!HEALTH.test(withoutFacilities)) return 0.03;
  return URGENT.test(withoutFacilities) ? 0.8 : 0.12;
}

function wordScore(text) {
  const words = text.split(/\s+/).filter(Boolean).length;
  if (words >= 25) return 0.88;
  return words >= 12 ? 0.5 : 0.2;
}

const pick = (found, yes, no) => (found ? yes : no);

function nouls(text, raw) {
  const facts = extractFacts(raw);
  return {
    urgent_health: urgentHealth(text),
    has_company: pick(facts.company, 0.92, pick(GENERIC_COMPANY.test(text), 0.25, 0.08)),
    has_amount: pick(facts.amount, 0.95, 0.08),
    has_dates: pick(facts.dates.length, 0.9, pick(VAGUE_DATE.test(text), 0.5, 0.08)),
    has_what_happened: wordScore(text),
    has_resolution: pick(RESOLUTION.test(text), 0.86, 0.15),
    has_evidence: pick(EVIDENCE.test(text), 0.84, 0.12),
  };
}

export function mockDecide(raw) {
  const text = String(raw ?? '').toLowerCase();
  const answers = {};
  for (const name of Object.keys(CHOICE_QUESTIONS)) answers[name] = choiceAnswer(SIGNALS[name], text);
  const probabilities = nouls(text, String(raw ?? ''));
  for (const name of Object.keys(NOUL_QUESTIONS)) answers[name] = { type: 'noul', noul: probabilities[name] };
  return { model: MOCK_MODEL, answers, usage: { input_tokens: 0, output_tokens: 0, cost: 0 }, costUsd: 0 };
}

// What the page shows for a triage result, as plain data: no DOM here, so node --test
// covers it. view.js turns this into HTML and app.js wires it to events.

import {
  CHANNELS,
  COMPLETENESS_HINTS,
  COMPLETENESS_LABELS,
  DEADLINES,
  ISSUE_CONFIDENCE_MIN,
  ISSUE_TYPES,
  TEMPLATES,
  URGENT_MIN,
  completenessStatus,
  daysLeft,
  route,
  todayIso,
} from './rules.js';

export const CLOSE_DAYS = 7; // a 'by' countdown at or under this many days turns red
export const PASSED_MESSAGE = 'Passed — check the agency site, late filings are sometimes accepted';
export const NETWORK_MESSAGE = 'Could not reach Complaint Compass. Check that the server is running, then try again.';
export const FACT_KEYS = ['name', 'company', 'amount', 'resolution'];

const CHANNEL_BY_ID = Object.fromEntries(CHANNELS.map((channel) => [channel.id, channel]));
const SYMBOLS = { present: '✓', missing: '✗', unclear: '?' };
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const TWO_SIGNIFICANT = new Intl.NumberFormat('en-US', {
  minimumSignificantDigits: 2,
  maximumSignificantDigits: 2,
  useGrouping: false,
});

export const channelById = (id) => CHANNEL_BY_ID[id];

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// The last day of a free model's free period, for the models whose end date is announced.
const FREE_UNTIL = { 'perplexity/pplx-decider-v1.3:free': 'December 10, 2026' };

// status is the body of GET /api/status or POST /api/triage: { mode, model }.
export function badgeText(status) {
  if (status?.mode === 'mock') return 'Mock mode';
  if (status?.mode !== 'live') return 'Mode unknown';
  const until = FREE_UNTIL[status.model];
  const free = until ? ` (free until ${until})` : ' (free)';
  const name = String(status.model ?? '').replace(/^perplexity\//, '').replace(/:free$/, free);
  return `Live · ${name} via OpenRouter`;
}

// $0.00 for nothing; otherwise at least two significant digits, never exponent notation.
export function formatCost(usd) {
  const n = Number(usd);
  if (!Number.isFinite(n) || n <= 0) return '$0.00';
  return `$${n >= 1 ? n.toFixed(2) : TWO_SIGNIFICANT.format(n)}`;
}

export function costLine(result) {
  const tokens = Number(result?.usage?.input_tokens) || 0;
  return `Analysis cost: ${formatCost(result?.costUsd)} · ${tokens.toLocaleString('en-US')} tokens`;
}

export function isUrgent(answers) {
  return (answers?.urgent_health?.noul ?? 0) >= URGENT_MIN;
}

// The issue type to route on: the user's pick, else the decider's choice when it is confident enough.
export function issueState(answers, picked) {
  const answer = answers?.issue_type ?? {};
  const confidence = Number(answer.confidence) || 0;
  if (picked) return { issueType: picked, confidence, picked: true, needsPick: false };
  const sure = confidence >= ISSUE_CONFIDENCE_MIN && Object.hasOwn(ISSUE_TYPES, answer.choice);
  return { issueType: sure ? answer.choice : null, confidence, picked: false, needsPick: !sure };
}

// The n most likely issue types, ties kept in ISSUE_TYPES order.
export function topIssues(probabilities, n = 3) {
  const p = (id) => Number(probabilities?.[id]) || 0;
  return Object.keys(ISSUE_TYPES).sort((a, b) => p(b) - p(a)).slice(0, n);
}

export function chooserOptions(chooser, answers) {
  if (chooser === 'top') return topIssues(answers?.issue_type?.probabilities);
  return chooser === 'all' ? Object.keys(ISSUE_TYPES) : [];
}

export function checklist(answers) {
  return Object.entries(COMPLETENESS_LABELS).map(([key, label]) => {
    const p = answers?.[key]?.noul;
    const status = typeof p === 'number' ? completenessStatus(p) : 'unclear';
    return { key, label, status, symbol: SYMBOLS[status], hint: status === 'present' ? null : COMPLETENESS_HINTS[key] };
  });
}

// The ranked channels for an issue type, routed with the decider's payment method and plan type.
export function plan(issueType, answers) {
  const { channels, notes } = route({
    issueType,
    paymentMethod: answers?.payment_method?.choice,
    planType: answers?.plan_type?.choice,
  });
  return { channels: channels.map(({ id, reason }) => ({ channel: CHANNEL_BY_ID[id], reason })), notes };
}

export const rankLabel = (index) => (index === 0 ? '1. Start here' : `${index + 1}. Then`);

// kind 'by' is the last day to act. Kind 'from' is the day the next step opens, so a past
// 'from' date means the step is available: it is never red and never "Passed".
export function countdown(kind, days) {
  if (!Number.isInteger(days)) return null;
  if (kind === 'from') {
    if (days > 0) return { text: `Opens in ${plural(days, 'day')}`, tone: 'wait' };
    return { text: 'Open now: you can take this step', tone: 'open' };
  }
  if (days < 0) return { text: PASSED_MESSAGE, tone: 'urgent' };
  const text = days === 0 ? 'Today is the last day' : `${plural(days, 'day')} left`;
  return { text, tone: days <= CLOSE_DAYS ? 'urgent' : 'normal' };
}

// null until a valid date is entered, so a cleared input shows nothing rather than NaN.
export function deadlineView(deadline, inputDate, today = todayIso()) {
  const fn = DEADLINES[deadline?.fn];
  const date = fn && inputDate ? fn(inputDate) : null;
  if (!date) return null;
  return { label: deadline.resultLabel, date, countdown: countdown(deadline.kind, daysLeft(date, today)) };
}

export function prefillFrom(extracted) {
  return { name: '', company: extracted?.company ?? '', amount: extracted?.amount ?? '', resolution: '' };
}

// A field the user changed from its last prefill keeps the user's value; an untouched one takes the new prefill.
export function mergeFacts(current, previousPrefill, nextPrefill) {
  const merged = {};
  for (const key of FACT_KEYS) {
    const value = current?.[key] ?? '';
    merged[key] = value !== (previousPrefill?.[key] ?? '') ? value : (nextPrefill?.[key] ?? '');
  }
  return merged;
}

// Re-check keeps every fact the user typed. A new analysis is a new case, so it keeps only the name.
export function nextFacts(origin, current, previousPrefill, nextPrefill) {
  if (origin === 'recheck') return mergeFacts(current, previousPrefill, nextPrefill);
  return { ...nextPrefill, name: current?.name ?? '' };
}

export function draftText(channel, facts, dates, story) {
  return TEMPLATES[channel.templateId]({ ...facts, dates, story });
}

export const draftFileName = (channel) => `complaint-compass-${channel.id.replaceAll('_', '-')}.txt`;

// The open draft survives a re-route only when its channel is still listed.
export function keepDraft(draft, channelIds) {
  return draft && channelIds.includes(draft.channelId) ? draft : null;
}

export function formatDateLabel(iso) {
  const [y, m, d] = String(iso).split('-').map(Number);
  return MONTHS[m - 1] && d ? `${MONTHS[m - 1]} ${d}, ${y}` : String(iso);
}

// Plain text for the notice under the input; empty when nothing was redacted.
export function redactionNotice(count) {
  if (!count) return '';
  const what = count === 1 ? '1 number' : `${count} numbers`;
  return `Removed ${what} that looked like a Social Security, card or account number before sending. ` +
    'It shows as [REDACTED] in what was sent and in your drafts.';
}

// A readable sentence for a failed POST /api/triage; body is its JSON, when there was any.
export function errorMessage(status, body) {
  if (status === 400) return 'Describe what happened in the box above, then press Analyze.';
  if (status === 413) return 'That description is too long. Shorten it and try again.';
  if (status === 502) {
    const upstream = body?.upstreamStatus;
    if (upstream === 429) return 'The decision model is busy right now. Wait a few seconds, then try again.';
    const why = upstream ? `it answered with HTTP ${upstream}` : 'it could not be reached';
    return `The decision model did not answer (${why}). Try again in a moment.`;
  }
  return `Something went wrong on the server (HTTP ${status}). Try again in a moment.`;
}

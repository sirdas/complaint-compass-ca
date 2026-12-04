// Complaint Compass CA page: holds the case in memory, calls the server and wires events.
// present.js decides what to show and view.js renders it. Refreshing the page clears everything.

import { EXAMPLES } from './examples.js';
import { extractFacts, redact, todayIso } from './rules.js';
import {
  NETWORK_MESSAGE,
  badgeText,
  channelById,
  checklist,
  chooserOptions,
  costLine,
  deadlineView,
  draftFileName,
  draftText,
  errorMessage,
  isUrgent,
  issueState,
  keepDraft,
  nextFacts,
  plan,
  prefillFrom,
  redactionNotice,
} from './present.js';
import {
  renderChannels,
  renderChecklist,
  renderCost,
  renderDeadlineResult,
  renderDraft,
  renderExampleChips,
  renderFacts,
  renderIssue,
  renderUrgent,
} from './view.js';

const $ = (id) => document.getElementById(id);
const els = {
  badge: $('mode-badge'),
  form: $('triage-form'),
  text: $('complaint'),
  chips: $('example-chips'),
  analyze: $('analyze'),
  redaction: $('redaction-notice'),
  error: $('form-error'),
  results: $('results'),
};
const slots = Object.fromEntries(['urgent', 'issue', 'checklist', 'facts', 'channels', 'draft', 'cost']
  .map((id) => [id, $(id)]));

const state = {
  busy: false,
  result: null, // the last POST /api/triage body
  story: '', // the redacted text that result answers; it is the drafts' story
  dates: [],
  picked: null, // the issue type the user chose; a re-check keeps it
  chooser: null, // null, 'top' (low confidence) or 'all'
  facts: prefillFrom(null),
  prefill: prefillFrom(null),
  deadlineDates: {}, // channel id -> 'YYYY-MM-DD'
  lastDateInput: null, // channel id of the date input focused last
  draft: null, // { channelId, text, edited }
};

function setBadge(status) {
  els.badge.textContent = badgeText(status);
  els.badge.dataset.mode = status?.mode ?? 'unknown';
}

async function loadStatus() {
  try {
    const res = await fetch('/api/status');
    setBadge(res.ok ? await res.json() : null);
  } catch {
    setBadge(null);
  }
}

function showMessage(el, text) {
  if (!el) return;
  el.textContent = text;
  el.hidden = !text;
}

// An error shows beside the button that asked: the input card for Analyze, the checklist for Re-check.
const errorSlot = (origin) =>
  (origin === 'recheck' ? slots.checklist.querySelector('[data-role="recheck-error"]') : els.error);

function setBusy(on) {
  state.busy = on;
  const recheck = slots.checklist.querySelector('[data-action="recheck"]');
  for (const [button, idle, busy] of [[els.analyze, 'Analyze', 'Analyzing…'], [recheck, 'Re-check', 'Re-checking…']]) {
    if (!button) continue;
    button.disabled = on;
    button.setAttribute('aria-busy', String(on));
    button.textContent = on ? busy : idle;
  }
}

async function postTriage(text) {
  let res;
  try {
    res = await fetch('/api/triage', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text }),
    });
  } catch {
    throw new Error(NETWORK_MESSAGE);
  }
  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.answers) throw new Error(errorMessage(res.status, body));
  return body;
}

// 'analyze' starts a new case and keeps only the user's name. 'recheck' re-reads the edited text and
// keeps every key fact the user typed, their issue pick, their deadline dates and the open draft.
async function analyze(origin) {
  if (state.busy) return;
  showMessage(els.error, '');
  showMessage(errorSlot('recheck'), '');
  const { text, count } = redact(els.text.value);
  showMessage(els.redaction, redactionNotice(count));
  if (!text.trim()) return showMessage(errorSlot(origin), errorMessage(400));
  setBusy(true);
  let done = false;
  try {
    applyResult(await postTriage(text), text, origin);
    done = true;
  } catch (err) {
    showMessage(errorSlot(origin), err.message);
  } finally {
    setBusy(false);
  }
  if (!done) return;
  (origin === 'recheck' ? slots.checklist.querySelector('[data-action="recheck"]') : $('issue-title')).focus();
}

function applyResult(result, story, origin) {
  const extracted = extractFacts(story);
  const prefill = prefillFrom(extracted);
  state.facts = nextFacts(origin, state.facts, state.prefill, prefill);
  Object.assign(state, { result, story, prefill, dates: extracted.dates });
  if (origin === 'analyze') Object.assign(state, { picked: null, deadlineDates: {}, lastDateInput: null, draft: null });
  state.chooser = issueState(result.answers, state.picked).needsPick ? 'top' : null;
  setBadge(result);
  const { answers } = result;
  els.results.hidden = false;
  slots.urgent.innerHTML = renderUrgent(isUrgent(answers));
  slots.checklist.innerHTML = renderChecklist(checklist(answers));
  slots.facts.innerHTML = renderFacts(state.facts, state.dates);
  slots.cost.innerHTML = renderCost(costLine(result));
  renderRoute();
}

function renderIssueCard() {
  const { answers } = state.result;
  slots.issue.innerHTML = renderIssue(issueState(answers, state.picked), state.chooser,
    chooserOptions(state.chooser, answers));
}

// Everything that follows from the issue type: its card, the ranked channels and the open draft.
function renderRoute() {
  renderIssueCard();
  const { issueType } = issueState(state.result.answers, state.picked);
  const routePlan = issueType ? plan(issueType, state.result.answers) : null;
  slots.channels.innerHTML = renderChannels(routePlan, state.deadlineDates, todayIso());
  state.draft = keepDraft(state.draft, routePlan ? routePlan.channels.map((entry) => entry.channel.id) : []);
  if (state.draft && !state.draft.edited) state.draft.text = freshDraft(state.draft.channelId);
  renderDraftPanel();
}

const freshDraft = (channelId) => draftText(channelById(channelId), state.facts, state.dates, state.story);

function renderDraftPanel() {
  slots.draft.innerHTML = renderDraft(state.draft, state.draft && channelById(state.draft.channelId));
}

function toggleChooser() {
  state.chooser = state.chooser === 'all' ? null : 'all';
  renderIssueCard();
  slots.issue.querySelector(state.chooser ? '[data-action="pick-issue"]' : '[data-action="change-issue"]').focus();
}

function seeAllIssues() {
  state.chooser = 'all';
  renderIssueCard();
  slots.issue.querySelector('[data-action="pick-issue"]').focus();
}

function pickIssue(issueType) {
  state.picked = issueType;
  state.chooser = null;
  renderRoute();
  $('channels-title').focus();
}

function setDeadline(channelId, value) {
  state.deadlineDates[channelId] = value;
  const view = deadlineView(channelById(channelId).deadline, value, todayIso());
  $(`deadline-result-${channelId}`).innerHTML = renderDeadlineResult(view);
}

// Fills the date input focused last; with none (or one no longer listed) it only explains.
function useDate(date) {
  const status = slots.facts.querySelector('[data-role="date-status"]');
  const id = state.lastDateInput;
  const input = id && $(`deadline-${id}`);
  if (!input) {
    status.textContent = 'First select a date box on one of the cards below, then tap a date.';
    return;
  }
  input.value = date;
  setDeadline(id, date);
  status.textContent = `Filled "${channelById(id).deadline.label}" with ${date}.`;
}

function onFactInput(key, value) {
  state.facts[key] = value;
  if (!state.draft || state.draft.edited) return;
  state.draft.text = freshDraft(state.draft.channelId);
  $('draft-text').value = state.draft.text;
}

function openDraft(channelId) {
  if (state.draft?.channelId !== channelId) {
    state.draft = { channelId, text: freshDraft(channelId), edited: false };
    renderDraftPanel();
  }
  $('draft-title').focus();
}

function closeDraft() {
  const { channelId } = state.draft;
  state.draft = null;
  renderDraftPanel();
  slots.channels.querySelector(`[data-action="draft"][data-channel="${channelId}"]`)?.focus();
}

const draftStatus = (text) => (slots.draft.querySelector('[data-role="draft-status"]').textContent = text);

async function copyDraft() {
  const area = $('draft-text');
  try {
    await navigator.clipboard.writeText(area.value);
    draftStatus('Copied to the clipboard.');
  } catch {
    area.select();
    draftStatus('This browser blocked copying. The text is selected: press Ctrl+C (or ⌘C) to copy it.');
  }
}

function downloadDraft() {
  const url = URL.createObjectURL(new Blob([$('draft-text').value], { type: 'text/plain;charset=utf-8' }));
  const link = Object.assign(document.createElement('a'), {
    href: url,
    download: draftFileName(channelById(state.draft.channelId)),
  });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  draftStatus(`Downloading ${link.download}.`);
}

const ACTIONS = {
  'change-issue': toggleChooser,
  'see-all': seeAllIssues,
  'pick-issue': (button) => pickIssue(button.dataset.issue),
  recheck: () => analyze('recheck'),
  'use-date': (button) => useDate(button.dataset.date),
  draft: (button) => openDraft(button.dataset.channel),
  copy: copyDraft,
  download: downloadDraft,
  'close-draft': closeDraft,
};

function onResultsInput(event) {
  const { target } = event;
  if (target.dataset.fact) onFactInput(target.dataset.fact, target.value);
  else if (target.dataset.deadline) setDeadline(target.dataset.deadline, target.value);
  else if (target.id === 'draft-text') Object.assign(state.draft, { text: target.value, edited: true });
}

els.chips.innerHTML = renderExampleChips(EXAMPLES);
els.chips.addEventListener('click', (event) => {
  const chip = event.target.closest('[data-example]');
  if (chip) els.text.value = EXAMPLES.find((example) => example.id === chip.dataset.example).text;
});
els.form.addEventListener('submit', (event) => {
  event.preventDefault();
  analyze('analyze');
});
els.results.addEventListener('click', (event) => {
  const button = event.target.closest('[data-action]');
  if (button && ACTIONS[button.dataset.action]) ACTIONS[button.dataset.action](button);
});
els.results.addEventListener('input', onResultsInput);
// Some browsers report a date picked from the calendar only as a change.
els.results.addEventListener('change', (event) => {
  if (event.target.dataset.deadline) setDeadline(event.target.dataset.deadline, event.target.value);
});
els.results.addEventListener('focusin', (event) => {
  if (event.target.dataset?.deadline) state.lastDateInput = event.target.dataset.deadline;
});

loadStatus();

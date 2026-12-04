// HTML for each part of the results, as strings built from present.js data. Every value
// that can come from the user or the server goes through esc(); app.js inserts the strings.

import { DMHC_PHONE, ISSUE_TYPES, TEMPLATE_TITLES, URGENT_MESSAGE } from './rules.js';
import { deadlineView, formatDateLabel, rankLabel } from './present.js';

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ENTITIES[ch]);
}

const telHref = (phone) => `tel:+${phone.replace(/\D/g, '')}`;
const phoneLink = (phone) => `<a href="${telHref(phone)}">${esc(phone)}</a>`;
const siteLink = (url, label) =>
  `<a class="button secondary" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${label}</a>`;

export function renderExampleChips(examples) {
  return examples
    .map((e) => `<button type="button" class="chip" data-example="${esc(e.id)}">${esc(e.label)}</button>`)
    .join('');
}

export function renderUrgent(show) {
  if (!show) return '';
  const message = esc(URGENT_MESSAGE).replace(esc(DMHC_PHONE), phoneLink(DMHC_PHONE));
  return `<div class="banner urgent fade" role="alert">${message}</div>`;
}

function chooser(issue, mode, options) {
  if (!mode) return '';
  const buttons = options.map((id) => {
    const pressed = id === issue.issueType ? 'true' : 'false';
    return `<button type="button" class="option" aria-pressed="${pressed}" data-action="pick-issue" ` +
      `data-issue="${esc(id)}">${esc(ISSUE_TYPES[id].label)}</button>`;
  });
  const more = mode === 'top' ? '<button type="button" class="link" data-action="see-all">See all types</button>' : '';
  return `<fieldset class="chooser"><legend>Which fits best?</legend><div class="options">${buttons.join('')}</div>` +
    `${more}</fieldset>`;
}

function issueSummary(issue) {
  if (!issue.issueType) {
    return '<p class="issue-label">We are not sure what kind of problem this is.</p>' +
      '<p class="muted">Pick the option that fits best to see where to file.</p>';
  }
  const label = `<p class="issue-label">${esc(ISSUE_TYPES[issue.issueType]?.label ?? issue.issueType)}</p>`;
  if (issue.picked) return `${label}<p class="muted">You chose this.</p>`;
  const percent = Math.round(issue.confidence * 100);
  return `${label}<div class="meter" role="img" aria-label="Confidence ${percent}%">` +
    `<span style="width: ${percent}%"></span></div><p class="muted">Confidence ${percent}%</p>`;
}

// issue is issueState(); mode is null, 'top' (the automatic low-confidence chooser) or 'all'.
export function renderIssue(issue, mode, options) {
  const change = issue.needsPick ? '' : `<button type="button" class="link" data-action="change-issue" ` +
    `aria-expanded="${mode === 'all'}">Not right? Change</button>`;
  return `<section class="card fade" aria-labelledby="issue-title">` +
    `<h2 id="issue-title" class="card-title" tabindex="-1">Your problem</h2>${issueSummary(issue)}${change}` +
    `${chooser(issue, mode, options)}</section>`;
}

function checkItem(item) {
  const hint = item.hint ? `<span class="hint">${esc(item.hint)}</span>` : '';
  return `<li class="check check-${item.status}"><span class="check-mark" aria-hidden="true">${item.symbol}</span>\n` +
    `<span class="check-body"><strong>${esc(item.label)}</strong><span class="sr-only"> (${item.status})</span>` +
    `${hint}</span></li>`;
}

export function renderChecklist(items) {
  return `<section class="card fade" aria-labelledby="check-title">` +
    `<h2 id="check-title" class="card-title">Make it stronger</h2>` +
    `<ul class="checklist">${items.map(checkItem).join('')}</ul>` +
    `<p class="muted">Add anything missing to your description above, then re-check.</p>` +
    `<button type="button" class="button secondary" data-action="recheck">Re-check</button>` +
    `<p class="error" data-role="recheck-error" role="alert" hidden></p></section>`;
}

const FACT_FIELDS = [
  ['name', 'Your name', 'autocomplete="name"'],
  ['company', 'Company', 'autocomplete="organization"'],
  ['amount', 'Amount', 'placeholder="For example: $49.99"'],
  ['resolution', 'Resolution', 'placeholder="For example: a full refund"'],
];

function dateChips(dates) {
  if (!dates.length) return '<p class="muted">No dates found in your description. Enter them on the cards below.</p>';
  const chips = dates.map((d) => `<button type="button" class="chip" data-action="use-date" data-date="${esc(d)}">` +
    `${esc(formatDateLabel(d))}</button>`);
  return `<p class="muted" id="dates-label">Dates in your description. Select a date box on a card below, ` +
    `then tap a date to fill it.</p><div class="chips" role="group" aria-labelledby="dates-label">${chips.join('')}` +
    `</div><p class="hint" data-role="date-status" aria-live="polite"></p>`;
}

export function renderFacts(facts, dates) {
  const fields = FACT_FIELDS.map(([key, label, extra]) => `<div class="field">` +
    `<label for="fact-${key}">${label}</label>` +
    `<input type="text" id="fact-${key}" data-fact="${key}" ${extra} value="${esc(facts?.[key])}"></div>`);
  return `<section class="card fade" aria-labelledby="facts-title">` +
    `<h2 id="facts-title" class="card-title">Key facts</h2>` +
    `<p class="muted">These go into your drafts. Edit anything that is wrong.</p>` +
    `<div class="fields">${fields.join('')}</div>${dateChips(dates)}</section>`;
}

export function renderDeadlineResult(view) {
  if (!view) return '';
  const { countdown } = view;
  const count = countdown ? `<span class="countdown tone-${countdown.tone}">${esc(countdown.text)}</span>` : '';
  return `<span class="deadline-label">${esc(view.label)}</span> ` +
    `<time datetime="${esc(view.date)}">${esc(view.date)}</time> ${count}`;
}

function deadlineBlock(channel, value, today) {
  const { deadline, id } = channel;
  if (!deadline) return '';
  const result = renderDeadlineResult(deadlineView(deadline, value, today));
  return `<div class="deadline"><label for="deadline-${id}">${esc(deadline.label)}</label>` +
    `<input type="date" id="deadline-${id}" data-deadline="${id}" value="${esc(value ?? '')}">` +
    `<p class="deadline-result" id="deadline-result-${id}" aria-live="polite">${result}</p></div>`;
}

function channelCard({ channel, reason }, index, deadlineDates, today) {
  const phone = channel.phone ? `<dt>Phone</dt><dd>${phoneLink(channel.phone)}</dd>` : '';
  const site = channel.url ? siteLink(channel.url, 'Open site') : '';
  return `<li class="card channel fade" data-channel="${channel.id}"><p class="rank">${rankLabel(index)}</p>` +
    `<h3>${esc(channel.name)}</h3><p class="reason">${esc(reason)}</p>` +
    `<dl><dt>What it can do</dt><dd>${esc(channel.canDo)}</dd><dt>Before you file</dt><dd>${esc(channel.prereq)}</dd>` +
    `${phone}</dl>${deadlineBlock(channel, deadlineDates[channel.id], today)}` +
    `<div class="actions"><button type="button" class="button primary" data-action="draft" ` +
    `data-channel="${channel.id}">Draft</button>${site}</div></li>`;
}

// routePlan is present.plan(), or null while the user still has to pick an issue type.
export function renderChannels(routePlan, deadlineDates, today) {
  const head = '<h2 id="channels-title" class="section-title" tabindex="-1">Where to file</h2>';
  if (!routePlan) {
    return `<section aria-labelledby="channels-title">${head}` +
      '<p class="card muted">Pick the kind of problem above to see where to file.</p></section>';
  }
  const notes = routePlan.notes.map((note) => `<p class="card note" role="note">${esc(note)}</p>`).join('');
  const cards = routePlan.channels.map((entry, i) => channelCard(entry, i, deadlineDates, today)).join('');
  return `<section aria-labelledby="channels-title">${head}${notes}<ol class="channel-list">${cards}</ol></section>`;
}

// draft is { channelId, text }; channel is its CHANNELS entry.
export function renderDraft(draft, channel) {
  if (!draft || !channel) return '';
  const site = channel.url ? siteLink(channel.url, 'Open official site') : '';
  return `<section class="card draft fade" aria-labelledby="draft-title">` +
    `<h2 id="draft-title" class="card-title" tabindex="-1">Draft: ${esc(TEMPLATE_TITLES[channel.templateId])}</h2>` +
    `<p class="muted">For: ${esc(channel.name)}</p>` +
    `<p class="muted">Your description is pasted as written under "In my own words". Edit it for the reader, ` +
    `and add back any number marked [REDACTED] if they need it.</p>` +
    `<label for="draft-text">Your draft. Fill in the [brackets] and edit anything here.</label>\n` +
    `<textarea id="draft-text" rows="16">${esc(draft.text)}</textarea>` +
    `<div class="actions"><button type="button" class="button primary" data-action="copy">Copy</button>` +
    `<button type="button" class="button secondary" data-action="download">Download .txt</button>${site}` +
    `<button type="button" class="link" data-action="close-draft">Close draft</button></div>` +
    `<p class="hint" data-role="draft-status" aria-live="polite"></p>` +
    `<p class="review-note">Review and edit before sending. You file this yourself.</p></section>`;
}

export function renderCost(line) {
  return `<p class="cost">${esc(line)}</p>`;
}

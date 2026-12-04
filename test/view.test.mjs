import test from 'node:test';
import assert from 'node:assert/strict';
import { mockDecide } from '../mock-decider.mjs';
import { EXAMPLES } from '../public/examples.js';
import { CHANNELS, URGENT_MESSAGE } from '../public/rules.js';
import { checklist, deadlineView, issueState, plan } from '../public/present.js';
import {
  esc,
  renderChannels,
  renderChecklist,
  renderCost,
  renderDeadlineResult,
  renderDraft,
  renderExampleChips,
  renderFacts,
  renderIssue,
  renderUrgent,
} from '../public/view.js';

const answersFor = (id) => mockDecide(EXAMPLES.find((e) => e.id === id).text).answers;
const channel = (id) => CHANNELS.find((c) => c.id === id);
const count = (html, pattern) => (html.match(pattern) ?? []).length;
const TODAY = '2026-12-04';

test('esc neutralises markup in anything the user typed', () => {
  assert.equal(esc(`<img src=x onerror="a('b')">&`), '&lt;img src=x onerror=&quot;a(&#39;b&#39;)&quot;&gt;&amp;');
  assert.equal(esc(null), '');
});

test('the five example chips carry their case ids', () => {
  const html = renderExampleChips(EXAMPLES);
  assert.equal(count(html, /<button type="button" class="chip" data-example=/g), 5);
  assert.match(html, /data-example="vague">Vague</);
});

test('the urgent banner is an alert carrying the DMHC message, or nothing', () => {
  assert.equal(renderUrgent(false), '');
  const html = renderUrgent(true);
  assert.match(html, /role="alert"/);
  assert.match(html, /href="tel:\+18884662219"/);
  assert.ok(html.replace(/<[^>]+>/g, '').includes(URGENT_MESSAGE));
});

test('a confident issue shows its label, a confidence bar and the Change link', () => {
  const html = renderIssue(issueState(answersFor('health'), null), null, []);
  assert.match(html, /Health plan denial/);
  assert.match(html, /class="meter"[^>]*aria-label="Confidence \d+%"/);
  assert.match(html, /data-action="change-issue"[^>]*>Not right\? Change</);
  assert.doesNotMatch(html, /data-action="pick-issue"/);
});

test('a vague issue asks "Which fits best?" with three options and a way to see them all', () => {
  const html = renderIssue(issueState(answersFor('vague'), null), 'top',
    ['subscription_cancel', 'other', 'health_plan_denial']);
  assert.match(html, /Which fits best\?/);
  assert.equal(count(html, /data-action="pick-issue"/g), 3);
  assert.match(html, /data-issue="subscription_cancel">Subscription or membership</);
  assert.match(html, /data-action="see-all"/);
  assert.doesNotMatch(html, /class="meter"/);
});

test('a picked issue says the user chose it and marks the current option in the full chooser', () => {
  const html = renderIssue(issueState(answersFor('vague'), 'deceptive_sale'), 'all', Object.keys({
    health_plan_denial: 1, deceptive_sale: 1 }));
  assert.match(html, /Deceptive sale or broken promise/);
  assert.match(html, /You chose this/);
  assert.match(html, /aria-pressed="true" data-action="pick-issue" data-issue="deceptive_sale"/);
  assert.match(html, /aria-expanded="true"/);
});

test('the checklist shows ✓, ✗ and ? with hints only where something is missing or unclear', () => {
  const html = renderChecklist(checklist({ has_company: { noul: 0.9 }, has_amount: { noul: 0.1 } }));
  assert.equal(count(html, /<li /g), 6);
  assert.match(html, /✓<\/span>\s*<span class="check-body"><strong>Company<\/strong>/);
  assert.match(html, /✗<\/span>\s*<span class="check-body"><strong>Amount<\/strong>[^]*?Add the dollar amount/);
  assert.match(html, /data-action="recheck"[^>]*>Re-check</);
});

test('key facts are four labelled inputs holding escaped values, plus a chip per date', () => {
  const html = renderFacts({ name: 'Ana "A"', company: 'Golden Valley Health Plan', amount: '', resolution: '' },
    ['2026-11-03', '2026-11-10']);
  for (const [id, label] of [['name', 'Your name'], ['company', 'Company'], ['amount', 'Amount'],
    ['resolution', 'Resolution']]) {
    assert.match(html, new RegExp(`<label for="fact-${id}">${label}</label>`));
    assert.match(html, new RegExp(`id="fact-${id}" data-fact="${id}"`));
  }
  assert.match(html, /value="Golden Valley Health Plan"/);
  assert.match(html, /value="Ana &quot;A&quot;"/);
  assert.match(html, /data-action="use-date" data-date="2026-11-03">Nov 3, 2026</);
  assert.doesNotMatch(renderFacts({}, []), /data-action="use-date"/);
});

test('channel cards are ranked and carry reason, what they can do, prerequisite, phone and buttons', () => {
  const html = renderChannels(plan('health_plan_denial', answersFor('health')), {}, TODAY);
  assert.match(html, /1\. Start here[^]*Your health plan&#39;s grievance or appeal/);
  assert.match(html, /2\. Then[^]*DMHC Help Center/);
  const dmhc = html.slice(html.indexOf('data-channel="dmhc_imr"'));
  assert.match(dmhc, /independent review can overturn the denial/);
  assert.match(dmhc, /Independent doctors review the denial/);
  assert.match(dmhc, /Apply within 6 months/);
  assert.match(dmhc, /href="tel:\+18884662219">1-888-466-2219</);
  assert.match(dmhc, /<label for="deadline-dmhc_imr">Date on your plan&#39;s grievance decision letter<\/label>/);
  assert.match(dmhc, /<input type="date" id="deadline-dmhc_imr" data-deadline="dmhc_imr" value="">/);
  assert.match(dmhc, /data-action="draft" data-channel="dmhc_imr">Draft</);
  assert.match(dmhc, /href="https:\/\/www\.dmhc\.ca\.gov\/FileAComplaint"[^>]*>Open site</);
  const grievance = html.slice(0, html.indexOf('data-channel="dmhc_imr"'));
  assert.doesNotMatch(grievance, /Open site/);
});

test('a channel card shows the entered deadline date and its countdown, and notes show as a card', () => {
  const html = renderChannels(plan('health_plan_denial', { plan_type: { choice: 'medicare' } }),
    { plan_grievance: '2026-10-01' }, TODAY);
  assert.match(html, /value="2026-10-01"/);
  assert.match(html, /DMHC complaint or IMR possible from[^]*2026-10-31[^]*Open now/);
  assert.match(html, /class="card note"[^>]*>Your plan uses a federal appeal process/);
});

test('with no issue type yet, the channel list asks for a pick and shows no cards', () => {
  const html = renderChannels(null, {}, TODAY);
  assert.doesNotMatch(html, /data-channel=/);
  assert.match(html, /Where to file/);
});

test('a deadline result is red when close, and empty when there is no date', () => {
  assert.equal(renderDeadlineResult(null), '');
  const close = renderDeadlineResult(deadlineView(channel('card_dispute').deadline, '2026-10-08', TODAY));
  assert.match(close, /Dispute by[^]*<time datetime="2026-12-07">2026-12-07<\/time>/);
  assert.match(close, /class="countdown tone-urgent">3 days left</);
});

test('the draft panel holds the escaped text in a labelled textarea with its actions', () => {
  const html = renderDraft({ channelId: 'dmhc_imr', text: 'Dear <plan> & co' }, channel('dmhc_imr'));
  assert.match(html, /Independent Medical Review summary/);
  assert.match(html,
    /<label for="draft-text">[^<]+<\/label>\s*<textarea id="draft-text"[^>]*>Dear &lt;plan&gt; &amp; co<\/textarea>/);
  assert.match(html, /data-action="copy">Copy</);
  assert.match(html, /data-action="download">Download \.txt</);
  assert.match(html, /href="https:\/\/www\.dmhc\.ca\.gov\/FileAComplaint"[^>]*>Open official site</);
  assert.match(html, /Review and edit before sending\. You file this yourself\./);
  const clra = renderDraft({ channelId: 'clra_letter', text: '' }, channel('clra_letter'));
  assert.doesNotMatch(clra, /Open official site/);
  assert.equal(renderDraft(null, null), '');
});

test('the cost readout is one line', () => {
  assert.match(renderCost('Analysis cost: $0.00 · 0 tokens'), />Analysis cost: \$0\.00 · 0 tokens</);
});

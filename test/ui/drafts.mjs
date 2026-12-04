// Journeys on the health case: the prefilled Company, the IMR draft, the DMHC deadline and its
// countdown, the date chips, and Copy and Download .txt.

import { readFile } from 'node:fs/promises';
import { PASSED_MESSAGE, countdown } from '../../public/present.js';
import { TEMPLATE_TITLES, addDays, daysLeft, imrApplyBy, todayIso } from '../../public/rules.js';
import { analyze, chooseExample, textOf } from './harness.mjs';

const COMPANY = 'Golden Valley Health Plan';
const NO_FOCUS_MESSAGE = 'First select a date box on one of the cards below, then tap a date.';
const draftButton = (channelId) => `[data-action="draft"][data-channel="${channelId}"]`;
// What a 'by' card shows for a deadline n days away (present.js, unit-tested): its text, and red or not.
function byCountdown(n) {
  const { text, tone } = countdown('by', n);
  return { text, red: tone === 'urgent' };
}

// A decision-letter date whose six-month IMR deadline is 2 to 7 days from today, so it shows red.
function closeDecisionDate(today = todayIso()) {
  for (let back = 170; back < 200; back += 1) {
    const date = addDays(today, -back);
    const left = daysLeft(imrApplyBy(date), today);
    if (left >= 2 && left <= 7) return { date, left };
  }
  throw new Error(`no decision date puts the IMR deadline 2 to 7 days after ${today}`);
}

// The card's computed date and countdown, and whether the countdown wears the page's danger red.
function deadlineResult(page, channelId) {
  return page.$eval(`#deadline-result-${channelId}`, (result) => {
    const count = result.querySelector('.countdown');
    const probe = document.body.appendChild(document.createElement('span'));
    probe.style.background = 'var(--danger)';
    const danger = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return {
      text: result.textContent.replace(/\s+/g, ' ').trim(),
      red: count ? getComputedStyle(count).backgroundColor === danger : false,
    };
  });
}

// Sets a deadline input and sends only the one event named. Chromium sends input and change for
// every edit, so this is how a check tells app.js's input and change handlers apart.
function sendDateEvent(page, channelId, value, type) {
  return page.$eval(`#deadline-${channelId}`, (input, { value, type }) => {
    input.value = value;
    input.dispatchEvent(new Event(type, { bubbles: true }));
  }, { value, type });
}

async function companyAndImrDraft(page, t) {
  t.same('check 4: the Company field reads Golden Valley Health Plan', await page.inputValue('#fact-company'), COMPANY);
  await page.click(draftButton('dmhc_imr'));
  t.same('check 4: Draft on the DMHC card opens the IMR summary', await textOf(page, '#draft-title'),
    `Draft: ${TEMPLATE_TITLES.imr_summary}`);
  t.includes('check 4: the IMR summary names Golden Valley Health Plan', await page.inputValue('#draft-text'), COMPANY);
}

async function dmhcDeadline(page, t, triageSent) {
  const sentBefore = triageSent.length;
  const today = todayIso();
  await page.focus('#deadline-dmhc_imr');
  await page.keyboard.type('11202026');
  const typed = byCountdown(daysLeft('2027-05-20', today));
  t.same('check 5: typing 2026-11-20 on the DMHC card shows Apply by 2027-05-20 and its countdown',
    await deadlineResult(page, 'dmhc_imr'), { text: `Apply by 2027-05-20 ${typed.text}`, red: typed.red });
  const close = closeDecisionDate(today);
  await sendDateEvent(page, 'dmhc_imr', close.date, 'input');
  t.same(`check 5: an input event alone updates the card, and ${close.left} days left shows red`,
    await deadlineResult(page, 'dmhc_imr'),
    { text: `Apply by ${imrApplyBy(close.date)} ${byCountdown(close.left).text}`, red: true });
  await sendDateEvent(page, 'dmhc_imr', '2026-01-01', 'change');
  t.same('check 5: a change event alone updates the card, and a past date shows Passed',
    await deadlineResult(page, 'dmhc_imr'), { text: `Apply by 2026-07-01 ${PASSED_MESSAGE}`, red: true });
  await page.fill('#deadline-dmhc_imr', '');
  t.same('clearing the date removes the computed date and countdown', await deadlineResult(page, 'dmhc_imr'),
    { text: '', red: false });
  t.same('check 5: no new analysis ran while dates changed', triageSent.length, sentBefore);
}

async function useDate(page, inputChannelId, date) {
  if (inputChannelId) await page.focus(`#deadline-${inputChannelId}`);
  await page.click(`[data-action="use-date"][data-date="${date}"]`);
}

// Review focus 5: right after an analysis no date input has had focus, so a chip only explains.
async function chipWithoutFocus(page, t) {
  await useDate(page, null, '2026-11-10');
  t.same('a date chip with no date box selected only explains what to do',
    await textOf(page, '[data-role="date-status"]'), NO_FOCUS_MESSAGE);
}

async function chipsFillFocusedLast(page, t) {
  await useDate(page, 'plan_grievance', '2026-11-10');
  t.includes('a date chip fills the focused grievance date and its card updates',
    (await deadlineResult(page, 'plan_grievance')).text, 'DMHC complaint or IMR possible from 2026-12-10');
  await useDate(page, 'dmhc_imr', '2026-11-03');
  const values = {
    plan: await page.inputValue('#deadline-plan_grievance'),
    dmhc: await page.inputValue('#deadline-dmhc_imr'),
  };
  t.same('a date chip fills only the date input focused last', values, { plan: '2026-11-10', dmhc: '2026-11-03' });
}

async function healthDeadlines({ page, triageSent, ...t }) {
  await chooseExample(page, 'health');
  await analyze(page);
  await chipWithoutFocus(page, t);
  await companyAndImrDraft(page, t);
  await dmhcDeadline(page, t, triageSent);
  await chipsFillFocusedLast(page, t);
}

// Copy writes its status once the clipboard promise settles; an empty status after a wait fails the check.
async function draftStatus(page) {
  const status = '[data-role="draft-status"]';
  await page.waitForFunction((selector) => document.querySelector(selector).textContent !== '', status,
    { timeout: 3000 }).catch(() => {});
  return textOf(page, status);
}

async function copyAndDownload({ page, ...t }) {
  await chooseExample(page, 'health');
  await analyze(page);
  await page.click(draftButton('dmhc_imr'));
  await page.focus('#draft-text');
  await page.keyboard.press('Control+End');
  await page.keyboard.type(' Edited in the browser check.');
  const text = await page.inputValue('#draft-text');
  await page.click('[data-action="copy"]');
  t.same('check 6: Copy reports success', await draftStatus(page), 'Copied to the clipboard.');
  t.same('check 6: Copy puts the edited draft on the clipboard',
    await page.evaluate(() => navigator.clipboard.readText()), text);
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('[data-action="download"]')]);
  t.same('check 6: Download .txt names the file for the channel', download.suggestedFilename(),
    'complaint-compass-dmhc-imr.txt');
  t.same('check 6: the downloaded file holds the edited draft', await readFile(await download.path(), 'utf8'), text);
}

export const DRAFT_JOURNEYS = [
  { name: 'Health case: Company, IMR draft, DMHC deadline and date chips (checks 4 and 5)', run: healthDeadlines },
  { name: 'Copy and Download .txt (check 6)', run: copyAndDownload },
];

// The filing channels and the routing table that ranks them for each kind of problem.
// A deadline names a function in deadlines.js and the date the user must enter;
// kind 'by' is a last day to act, kind 'from' is the first day the next step opens.

export const DMHC_PHONE = '1-888-466-2219';

export const CHANNELS = [
  {
    id: 'plan_grievance',
    name: "Your health plan's grievance or appeal",
    url: null,
    canDo: 'Your plan must decide within 30 days for most requests, or within about 3 days if your case is urgent.',
    prereq: 'File this first. For a state-regulated plan, you can go to the state regulator 30 days after filing, ' +
      'or sooner if urgent.',
    deadline: { fn: 'dmhcEligibleFrom', input: 'grievanceFiledDate', kind: 'from',
      label: 'Date you filed the grievance with your plan', resultLabel: 'State review possible from' },
    templateId: 'imr_summary',
  },
  {
    id: 'dmhc_imr',
    name: 'DMHC Help Center: Independent Medical Review or complaint',
    url: 'https://www.dmhc.ca.gov/FileAComplaint',
    phone: DMHC_PHONE,
    canDo: 'Independent doctors review the denial; if they side with you, the plan must provide the service. Free.',
    prereq: "Apply within 6 months of the plan's written grievance decision.",
    deadline: { fn: 'imrApplyBy', input: 'planDecisionDate', kind: 'by',
      label: "Date on your plan's grievance decision letter", resultLabel: 'Apply by' },
    templateId: 'imr_summary',
  },
  {
    id: 'cdi_imr',
    name: 'California Department of Insurance: Independent Medical Review or complaint',
    url: 'https://www.insurance.ca.gov/01-consumers/101-help/',
    canDo: 'Independent Medical Review for plans sold as health insurance policies.',
    prereq: 'Apply within 6 months of the insurer upholding its denial.',
    deadline: { fn: 'imrApplyBy', input: 'planDecisionDate', kind: 'by',
      label: "Date on the insurer's letter upholding the denial", resultLabel: 'Apply by' },
    templateId: 'imr_summary',
  },
  {
    id: 'dfpi',
    name: 'DFPI complaint',
    url: 'https://dfpi.ca.gov/submit-a-complaint/',
    canDo: 'The state regulator of state-chartered and state-licensed financial companies can investigate, ' +
      'order restitution and impose penalties.',
    prereq: 'For a national bank, use the CFPB instead.',
    deadline: null,
    templateId: 'dfpi_cfpb',
  },
  {
    id: 'cfpb',
    name: 'CFPB complaint',
    url: 'https://www.consumerfinance.gov/complaint/',
    canDo: 'Forwards your complaint to the company, which must respond.',
    prereq: 'No deadline; file while the facts are fresh.',
    deadline: null,
    templateId: 'dfpi_cfpb',
  },
  {
    id: 'card_dispute',
    name: 'Card issuer dispute (call the number on your card or use the app)',
    url: 'https://consumer.ftc.gov/articles/using-credit-cards-and-disputing-charges',
    canDo: 'Your card issuer can reverse the charge. Credit cards have the strongest protection.',
    prereq: "Credit cards: your letter must reach the issuer's billing-error address within 60 days after the " +
      'first statement showing the charge, so mail it early. Debit cards: report it to your bank within 60 days; ' +
      'refunds for goods never received are up to the bank.',
    deadline: { fn: 'cardDisputeBy', input: 'statementDate', kind: 'by',
      label: 'Date of the statement that first showed the charge', resultLabel: 'Dispute by' },
    templateId: 'card_dispute_letter',
  },
  {
    id: 'cancel_arl',
    name: "Cancel online under California's Automatic Renewal Law",
    url: null,
    canDo: 'A subscription started online must be cancelable online. Since July 1, 2025, you can also cancel the ' +
      'way you signed up, and retention offers cannot block it.',
    prereq: 'Do this first, and keep screenshots of every step.',
    deadline: null,
    templateId: 'cancel_request',
  },
  {
    id: 'ag_complaint',
    name: 'California Attorney General complaint',
    url: 'https://oag.ca.gov/contact/consumer-complaint-against-business-or-company',
    canDo: 'State enforcement covering subscriptions, deceptive practices, and medical debt on credit reports ' +
      '(illegal in California since 2025 under SB 1061).',
    prereq: 'No deadline; include copies of your evidence.',
    deadline: null,
    templateId: 'ag_complaint',
  },
  {
    id: 'clra_letter',
    name: 'Consumers Legal Remedies Act demand letter (Civil Code §1782)',
    url: null,
    canDo: 'A required step before suing for damages under the CLRA, and it often gets a refund on its own.',
    prereq: 'Send by certified or registered mail, return receipt requested; a damages claim is possible 30 days ' +
      'after the business receives it.',
    deadline: { fn: 'clraDamagesFrom', input: 'letterReceivedDate', kind: 'from',
      label: 'Date the business received the letter (on the return receipt)', resultLabel: 'Damages claim possible from' },
    templateId: 'clra_letter',
  },
  {
    id: 'small_claims',
    name: 'Small claims court',
    url: 'https://selfhelp.courts.ca.gov/small-claims',
    canDo: 'A judge decides; no lawyers are needed.',
    prereq: 'Individuals can claim up to $12,500. Ask the company to pay first, in writing if you can.',
    deadline: null,
    templateId: 'clra_letter',
  },
  {
    id: 'credit_dispute',
    name: 'Dispute the item with the credit bureau and the furnisher',
    url: null,
    canDo: 'Inaccurate or unlawful items must be investigated.',
    prereq: 'Send to each credit bureau that shows the item and to the company that reported it.',
    deadline: null,
    templateId: 'credit_dispute_letter',
  },
];

export const NOTES = {
  federalPlan: `Your plan uses a federal appeal process. The DMHC Help Center (${DMHC_PHONE}) can tell you where to go.`,
  unknownPlan:
    'Your insurance card or plan documents say whether DMHC or the Department of Insurance regulates your plan.',
  other: 'Describe the company, amount, dates, and what you want.',
};

const CARD_PAYMENTS = new Set(['credit_card', 'debit_card']);

const REASONS = {
  plan_grievance: 'Your plan must reconsider first; regulators expect a grievance before they step in.',
  dmhc_imr: 'The DMHC regulates HMOs and many PPO and EPO plans, and its independent review can overturn the denial.',
  cdi_imr: 'The Department of Insurance runs independent review for plans sold as health insurance policies.',
  credit_dispute: 'Credit bureaus must investigate and remove medical debt that California law bars.',
  dfpi: 'The DFPI regulates state-chartered banks and credit unions and state-licensed lenders, debt collectors ' +
    'and buy-now-pay-later firms.',
  cfpb: 'The CFPB sends your complaint to the company, which must respond.',
  card_dispute: 'You paid by card, so your card issuer may reverse the charge.',
  small_claims: 'If the company still will not pay, a judge can order it to.',
  cancel_arl: 'California law requires an online way to cancel a subscription started online.',
};

const AG_REASONS = {
  medical_debt_credit: 'The Attorney General enforces the 2025 ban on medical debt in credit reports.',
  subscription_cancel: "The Attorney General enforces California's auto-renewal law.",
  other: 'The Attorney General takes complaints about any business practice in California.',
};

const CLRA_REASONS = {
  subscription_cancel: 'A demand letter often gets a refund, and the CLRA requires one before suing for damages.',
  deceptive_sale: 'The CLRA covers misrepresented goods and services; this letter is the required first step.',
};

const HEALTH_ROUTES = {
  hmo_or_managed_care: { ids: ['plan_grievance', 'dmhc_imr'] },
  // Some PPO plans are regulated by the DMHC, so both regulators are listed.
  ppo_insurance_policy: { ids: ['plan_grievance', 'cdi_imr', 'dmhc_imr'], note: NOTES.unknownPlan },
  employer_self_funded: { ids: ['plan_grievance'], note: NOTES.federalPlan },
  medicare: { ids: ['plan_grievance'], note: NOTES.federalPlan },
  unknown: { ids: ['plan_grievance', 'dmhc_imr', 'cdi_imr'], note: NOTES.unknownPlan },
};

// 'card_dispute?' is included only when the person paid by credit or debit card.
const ROUTES = {
  medical_debt_credit: { ids: ['credit_dispute', 'ag_complaint'] },
  financial_company: { ids: ['dfpi', 'cfpb'] },
  card_charge_dispute: { ids: ['card_dispute', 'ag_complaint', 'small_claims'] },
  subscription_cancel: { ids: ['cancel_arl', 'card_dispute?', 'ag_complaint', 'clra_letter'] },
  deceptive_sale: { ids: ['clra_letter', 'card_dispute?', 'ag_complaint', 'small_claims'] },
  other: { ids: ['ag_complaint'], note: NOTES.other },
};

function reasonFor(id, issueType) {
  if (id === 'ag_complaint') {
    return AG_REASONS[issueType] ?? 'The Attorney General enforces laws against deceptive business practices.';
  }
  if (id === 'clra_letter') return CLRA_REASONS[issueType];
  return REASONS[id];
}

function pickRoute(issueType, planType) {
  if (issueType === 'health_plan_denial') {
    return Object.hasOwn(HEALTH_ROUTES, planType) ? HEALTH_ROUTES[planType] : HEALTH_ROUTES.unknown;
  }
  return ROUTES[issueType];
}

// Returns { channels: [{ id, reason }] in the order to act, notes: [string] }.
export function route({ issueType, paymentMethod, planType } = {}) {
  const known = issueType === 'health_plan_denial' || Object.hasOwn(ROUTES, issueType) ? issueType : 'other';
  const { ids, note } = pickRoute(known, planType);
  const paidByCard = CARD_PAYMENTS.has(paymentMethod);
  const channels = ids
    .filter((id) => !id.endsWith('?') || paidByCard)
    .map((id) => id.replace('?', ''))
    .map((id) => ({ id, reason: reasonFor(id, known) }));
  return { channels, notes: note ? [note] : [] };
}

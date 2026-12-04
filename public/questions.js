// The questions sent to the decider (no locate questions: the OpenRouter endpoint
// refuses them). Labels are for the UI; the
// descriptions are what the model reads, so they are concrete and distinct.

export const ISSUE_TYPES = {
  health_plan_denial: {
    label: 'Health plan denial',
    description:
      'A health plan or health insurer denied, delayed, or changed a requested medical service, treatment, or payment.',
  },
  medical_debt_credit: {
    label: 'Medical debt on a credit report',
    description:
      "Medical debt (a bill from a doctor, hospital, or other provider) appears on the person's credit report or is being reported to credit bureaus.",
  },
  financial_company: {
    label: 'Bank, lender or other financial company',
    description:
      'A problem with a bank, credit union, lender, debt collector, buy-now-pay-later or earned-wage-access provider, or other financial company: fees, errors, collections, or account problems.',
  },
  card_charge_dispute: {
    label: 'Card charge to dispute',
    description:
      'The person paid by card for goods or services that were not delivered, not as described, or billed incorrectly, and wants the money back.',
  },
  subscription_cancel: {
    label: 'Subscription or membership',
    description:
      'The text names a subscription, membership or automatic renewal that the person tried to cancel, could not cancel easily, or did not clearly agree to renew.',
  },
  deceptive_sale: {
    label: 'Deceptive sale or broken promise',
    description:
      'A business misrepresented goods or services, sold defective goods, or refused a promised refund or repair.',
  },
  other: {
    label: 'Something else',
    description: 'None of the above, or the text does not say enough to tell which of them applies.',
  },
};

export const PAYMENT_METHODS = {
  credit_card: { label: 'Credit card', description: 'The person paid with a credit card.' },
  debit_card: { label: 'Debit card', description: 'The person paid with a debit card.' },
  bank_transfer_or_p2p: {
    label: 'Bank transfer or payment app',
    description: 'The person paid by bank transfer, wire, ACH, Zelle, Venmo, PayPal, Cash App or a similar app.',
  },
  cash_or_check: { label: 'Cash or check', description: 'The person paid in cash, by check or by money order.' },
  buy_now_pay_later: {
    label: 'Buy now, pay later',
    description: 'The person paid with a buy-now-pay-later plan such as Affirm, Afterpay or Klarna.',
  },
  not_applicable_or_unknown: {
    label: 'Not stated',
    description: 'No payment is involved, or the text does not say how the person paid.',
  },
};

export const PLAN_TYPES = {
  hmo_or_managed_care: {
    label: 'HMO or managed care',
    description: 'An HMO, Medi-Cal managed care, or another plan regulated by the DMHC.',
  },
  ppo_insurance_policy: {
    label: 'PPO or insurance policy',
    description: 'A PPO or other health insurance policy regulated by the California Department of Insurance.',
  },
  employer_self_funded: {
    label: 'Self-funded employer plan',
    description: 'A self-funded employer health plan, governed by federal law (ERISA).',
  },
  medicare: { label: 'Medicare', description: 'Medicare or a Medicare Advantage plan.' },
  not_health_or_unknown: {
    label: 'Not a health plan, or unknown',
    description: 'The problem is not about a health plan, or the text does not say what kind of plan it is.',
  },
};

export const CHOICE_QUESTIONS = {
  issue_type: { instructions: 'What kind of consumer problem does the person describe?', options: ISSUE_TYPES },
  payment_method: { instructions: 'How did the person pay for the goods or services involved?', options: PAYMENT_METHODS },
  plan_type: { instructions: 'What kind of health plan or insurance does the person have?', options: PLAN_TYPES },
};

export const NOUL_QUESTIONS = {
  urgent_health:
    'The person describes a serious and immediate threat to their health that needs care within days.',
  has_company: 'The text names the specific company or business involved.',
  has_amount: 'The text states a dollar amount in dispute or paid.',
  has_dates: 'The text gives dates of the key events.',
  has_what_happened: 'The text explains what happened in concrete terms.',
  has_resolution: 'The text says what outcome the person wants (refund, approval, cancellation, removal).',
  has_evidence: 'The text mentions evidence such as receipts, letters, screenshots, photos, or statements.',
};

// Draft templates, one per filing channel. Each takes
// { name, company, amount, dates, story, resolution, evidence } and fills
// anything missing with a visible [bracketed] blank for the user to complete.

function fill(value, label) {
  const text = Array.isArray(value) ? value.filter(Boolean).join(', ') : String(value ?? '').trim();
  return text || `[${label}]`;
}

function facts(input = {}) {
  return {
    name: fill(input.name, 'Your full name'),
    company: fill(input.company, 'Company'),
    amount: fill(input.amount, 'Amount'),
    dates: fill(input.dates, 'Dates of the key events'),
    story: fill(input.story, 'Describe what happened, step by step'),
    resolution: fill(input.resolution, 'What you want'),
    evidence: fill(input.evidence, 'List your documents: receipts, letters, screenshots, photos, statements'),
  };
}

const lines = (...parts) => parts.join('\n');

// The user's description is pasted as written, under a note to edit it for the reader.
const ownWords = (f) => lines('[Edit this for the reader: keep the facts, in order]', `In my own words: ${f.story}`);

function imrSummary(input) {
  const f = facts(input);
  return lines(
    'Independent Medical Review request: summary',
    '',
    `Member: ${f.name}. Health plan: ${f.company}. Member ID: [Member ID from your insurance card].`,
    '',
    `Requested service: [The test, treatment, medication or procedure your doctor requested]. Key dates: ${f.dates}.`,
    '',
    'Denial reason, quoted from the plan\'s letter: "[Copy the exact reason from the denial letter]".',
    '',
    ownWords(f),
    '',
    'Why it is medically necessary: [Explain your symptoms, how long you have had them, the treatments ' +
      'already tried, and why your doctor says this service is needed now].',
    '',
    'Grievance: I filed a grievance with the plan on [Grievance date]. The outcome was [Upheld the denial, ' +
      'or no decision after 30 days].',
    '',
    `I ask the reviewers to overturn the denial and direct the plan to provide ${f.resolution}.`,
    '',
    `Documents attached: the denial letter, the grievance decision, my doctor's notes and ${f.evidence}.`,
    '',
    'Thank you for reviewing my case.',
  );
}

function dfpiCfpb(input) {
  const f = facts(input);
  return lines(
    `Complaint about ${f.company}`,
    '',
    `My name is ${f.name}. I am filing this complaint about ${f.company}, a financial company I have an ` +
      'account or loan with. Account number, last 4 digits only: [XXXX].',
    '',
    ownWords(f),
    '',
    `Amount involved: ${f.amount}. Key dates: ${f.dates}.`,
    '',
    `Steps I have already taken with the company: [When and how you contacted ${f.company}, who you spoke ` +
      'to, and what they said]. The problem has not been resolved.',
    '',
    `Resolution I am requesting: ${f.resolution}. I also ask that ${f.company} correct any related fees, ` +
      'interest, or credit reporting, and confirm the outcome to me in writing.',
    '',
    `Supporting documents: ${f.evidence}.`,
    '',
    'I am a California consumer. Please review this complaint, forward it to the company, and require a ' +
      'written response. I can provide more information on request.',
    '',
    `Sincerely,\n${f.name}`,
  );
}

function cardDisputeLetter(input) {
  const f = facts(input);
  return lines(
    '[Date]',
    '',
    '[Card issuer name]\n[Billing-error address from your statement]',
    '',
    'Re: Billing error dispute. Card ending in [XXXX]',
    '',
    `I am writing to dispute a charge from ${f.company} for ${f.amount}, charged on [Charge date] and shown ` +
      'on my statement dated [Statement date].',
    '',
    'This is a billing error: [the goods or services were not delivered as agreed, the amount is wrong, or I ' +
      'did not authorize the charge].',
    '',
    ownWords(f),
    '',
    `Other key dates: ${f.dates}.`,
    '',
    `Before writing to you, I tried to resolve this with ${f.company}: [When and how you contacted the ` +
      'merchant, and their answer]. They have not corrected the charge.',
    '',
    'Please reverse the charge, remove any related finance charges or fees, and send me written ' +
      'confirmation. [For a credit card: I understand I do not have to pay the disputed amount while you investigate.]',
    '',
    `Enclosed: ${f.evidence}.`,
    '',
    `Sincerely,\n${f.name}\n[Address]\n[Phone]`,
  );
}

function agComplaint(input) {
  const f = facts(input);
  return lines(
    `Complaint about ${f.company}`,
    '',
    `My name is ${f.name}, and I live in California. I am filing a complaint against ${f.company}.`,
    '',
    ownWords(f),
    '',
    `Amount involved: ${f.amount}. Key dates: ${f.dates}.`,
    '',
    'California law that seems relevant: [Choose one: the Automatic Renewal Law (Business and Professions ' +
      'Code §17600 and following) for subscriptions; SB 1061 (Civil Code §§1785.13 and 1785.27) for medical debt on credit ' +
      'reports; or the Consumers Legal Remedies Act (Civil Code §1750 and following) for deceptive sales].',
    '',
    `I contacted ${f.company} on [Date] to resolve this, and [What they said or did].`,
    '',
    `Outcome I am requesting: ${f.resolution}. I also ask your office to look into whether this practice ` +
      'affects other California consumers.',
    '',
    `Supporting documents I can provide: ${f.evidence}.`,
    '',
    'Thank you for your attention to this complaint.',
  );
}

function clraLetter(input) {
  const f = facts(input);
  return lines(
    '[Date]',
    '',
    `${f.company}\n[Address where you bought it, or the company's main California office]`,
    '',
    'Re: Notice and demand under the Consumers Legal Remedies Act, California Civil Code §1782',
    '',
    `On [Purchase date], I bought [Goods or services] from ${f.company} for ${f.amount}.`,
    '',
    ownWords(f),
    '',
    `Key dates: ${f.dates}.`,
    '',
    'This misrepresentation violates the Consumers Legal Remedies Act, Civil Code §1770, ' +
      'including [The subsection, for example (a)(5) or (a)(7)].',
    '',
    `Under Civil Code §1782, I demand that within 30 days of receiving this letter you correct, repair, ` +
      `replace, or refund the goods or services. Specifically, I request ${f.resolution}.`,
    '',
    'If you do not, I may file a claim for damages and any other relief the law allows.',
    '',
    `I have kept copies of: ${f.evidence}.`,
    '',
    `Sincerely,\n${f.name}\n[Address]\n[Phone or email]`,
    '',
    'Send this letter by certified or registered mail, return receipt requested.',
  );
}

function creditDisputeLetter(input) {
  const f = facts(input);
  return lines(
    '[Date]',
    '',
    '[Credit bureau or furnisher name]\n[Dispute address]',
    '',
    'Re: Request to delete an inaccurate and unlawful item',
    '',
    `My name is ${f.name}. Date of birth: [Date of birth]. Address: [Address].`,
    '',
    `I dispute the following account on my credit report: ${f.company}, account number ending in [XXXX], ` +
      `balance ${f.amount}. Dates: ${f.dates}.`,
    '',
    ownWords(f),
    '',
    'This account is medical debt. Since 2025, California law (SB 1061) bars credit bureaus from reporting ' +
      'medical debt (Civil Code §1785.13(a)(7)) and bars companies from furnishing it (Civil Code §1785.27). ' +
      'from consumer credit reports. [If it is not medical debt, explain why it is inaccurate instead.]',
    '',
    `Please investigate, delete this item, and send me an updated copy of my credit report. I request ${f.resolution}.`,
    '',
    `Enclosed: a copy of my ID, proof of address, and ${f.evidence}.`,
    '',
    `Sincerely,\n${f.name}`,
  );
}

function cancelRequest(input) {
  const f = facts(input);
  return lines(
    '[Date]',
    '',
    `To ${f.company}:`,
    '',
    `I am cancelling my subscription or membership, account [Account number or email], effective immediately.`,
    '',
    ownWords(f),
    '',
    `Key dates: ${f.dates}.`,
    '',
    "California's Automatic Renewal Law (Business and Professions Code §17602) requires you to let me " +
      'cancel easily, including online when I signed up online. I first tried to cancel on [Date of your ' +
      'first cancellation attempt].',
    '',
    `Please confirm the cancellation in writing within 7 days, stop all future charges, and refund every ` +
      `charge made after my first cancellation attempt, totaling ${f.amount}. I also request ${f.resolution}.`,
    '',
    `I have kept records of my attempts: ${f.evidence}.`,
    '',
    'If you believe you cannot cancel my account as requested, tell me in writing why, and what you need from me.',
    '',
    `Sincerely,\n${f.name}\n[Phone or email]`,
  );
}

export const TEMPLATES = {
  imr_summary: imrSummary,
  dfpi_cfpb: dfpiCfpb,
  card_dispute_letter: cardDisputeLetter,
  ag_complaint: agComplaint,
  clra_letter: clraLetter,
  credit_dispute_letter: creditDisputeLetter,
  cancel_request: cancelRequest,
};

export const TEMPLATE_TITLES = {
  imr_summary: 'Independent Medical Review summary',
  dfpi_cfpb: 'Financial regulator complaint',
  card_dispute_letter: 'Card dispute letter',
  ag_complaint: 'Attorney General complaint',
  clra_letter: 'CLRA demand letter',
  credit_dispute_letter: 'Credit report dispute letter',
  cancel_request: 'Cancellation request',
};

// A real pplx-decider-v1.3:free response, observed on 2026-12-04.
// OpenRouter reports the model without its ':free' suffix.
export const VERIFIED_FREE = {
  model: 'perplexity/pplx-decider-v1.3-20261112',
  answers: {
    is_health: { type: 'noul', noul: 0.997 },
    kind: {
      type: 'choice',
      choice: 'health_plan_denial',
      probabilities: { health_plan_denial: 0.996, auto_insurance: 0.001, bank_or_credit: 0.0009, other: 0.002 },
      confidence: 0.994,
    },
    urgency: {
      type: 'score',
      score: 0.86,
      legend: { 0: 'deadline close or health at risk', 1: 'money at stake' },
      probabilities: { 0: 0.14, 1: 0.86 },
      confidence: 0.72,
    },
  },
  usage: { input_tokens: 225, output_tokens: 3, cost: 0 },
  provider: 'Perplexity',
};

# Complaint Compass CA

Find where to file your complaint in California, see your deadline, and get a draft letter.

**Live demo:** [complaint-compass-ca.vercel.app](https://complaint-compass-ca.vercel.app/)

Complaint Compass CA is a free, open-source self-help tool for California consumers. Describe a problem with a
company in plain English. The app works out what kind of problem it is, tells you which state and federal agencies
can make the company respond and in what order, computes your filing deadlines, and drafts an editable complaint,
appeal or demand letter for each one.

It covers health insurance denials and Independent Medical Review, subscriptions you can't cancel, credit card
disputes, deceptive sales, medical debt on your credit report, and problems with banks, lenders and debt collectors.

> **Not legal advice.** Complaint Compass is an information and drafting tool. You review, edit and file everything
> yourself. See the [Disclaimer](#disclaimer). The example cases use fictional companies.

![Describe your problem, or start from an example](docs/screenshots/home.png)

## How it works

**1. Describe the problem.** Type what happened, or pick one of the five examples. A small decision model classifies
it as one of six problem types (or "something else"): health plan denial, medical debt, bank or lender, card charge,
subscription, or deceptive sale.

**2. Make it stronger.** A checklist shows whether your description names the company, the amount, the dates, what
happened, what you want and your evidence, with a hint for anything missing. Add it and press Re-check.

![Checklist of what the complaint is missing](docs/screenshots/checklist.png)

**3. See where to file.** The channels that fit your problem are listed in the order to use them, such as your
health plan's grievance, the DMHC, the DFPI, the CFPB, a card dispute, the Attorney General or small claims court.
Enter a date and the card shows your deadline with a countdown.

![Ranked filing channels with a computed deadline](docs/screenshots/where-to-file.png)

**4. Get a draft.** Each channel has a draft filled in from your description. Fill in the `[brackets]`, edit, then
copy it or download it as a `.txt` file, and file it yourself through the official site.

![Editable Independent Medical Review draft](docs/screenshots/draft.png)

## What it covers

| Your problem | Where to file, in order |
|---|---|
| Health plan denied a treatment, test or medication | Your plan's grievance, then an Independent Medical Review: the DMHC for HMOs and many PPO plans, or the California Department of Insurance for plans sold as insurance policies. Your insurance card says which. |
| A subscription or membership you can't cancel | Cancel online under California's Automatic Renewal Law, a card dispute if you paid by card, the Attorney General, a Consumers Legal Remedies Act (CLRA) demand letter |
| A card charge for something not delivered, not as described or billed wrong | A dispute (chargeback) with your card issuer, the Attorney General, small claims court |
| A deceptive sale or broken promise | A CLRA demand letter, a card dispute if you paid by card, the Attorney General, small claims court |
| Medical debt on your credit report | A dispute with the credit bureau and the company that reported it, the Attorney General |
| A bank, credit union, lender, debt collector or buy-now-pay-later company | The DFPI, California's financial regulator, and the federal Consumer Financial Protection Bureau (CFPB). For a national bank, the CFPB. |
| Something else | The California Attorney General's consumer complaint form |

Self-funded employer health plans and Medicare follow federal appeal rules, so for those the app lists your plan's
grievance and points you to the DMHC Help Center for the next step.

## Quick start

You need [Node.js](https://nodejs.org/) 20 or later. The app has no runtime dependencies, so there is nothing to
install.

```sh
git clone https://github.com/sirdas/complaint-compass-ca.git
cd complaint-compass-ca
npm start
```

Open <http://localhost:3000>.

With no API key, the app runs in **mock mode**: keyword rules stand in for the model. Everything works offline and
at no cost.

### Use the real model

Classification uses Perplexity's `pplx-decider` model through [OpenRouter](https://openrouter.ai/). The default
model, `perplexity/pplx-decider-v1.3:free`, is free until December 10, 2026. After that, set `DECIDER_MODEL` to a paid
model such as `perplexity/pplx-decider-v1.2`.

```sh
cp .env.example .env    # then set OPENROUTER_API_KEY in .env
npm start
```

Reading `.env` needs Node 20.12 or later. On older versions, set the variables in your shell instead. The badge in
the page header shows which mode is running.

## Configuration

| Variable | Default | Description |
|---|---|---|
| `OPENROUTER_API_KEY` | empty | Your OpenRouter key. When it is set, live mode is the default. |
| `DECIDER_MODEL` | `perplexity/pplx-decider-v1.3:free` | The OpenRouter model to use. |
| `DECIDER_MODE` | `live` with a key, `mock` without | `live` or `mock`. Choosing `live` without a key stops the server with an error. |
| `PORT` | `3000` | The port to listen on. |

Variables set in your shell win over `.env`.

## Running the tests

```sh
npm test           # unit and server tests; never calls the live API
```

The browser check drives the page in headless Chromium against a mock-mode server:

```sh
pnpm install                              # once: installs Playwright
pnpm exec playwright install chromium     # once, if Chromium is not installed yet
npm run test:ui
```

## Privacy

- Before your text is sent, the page and the server replace anything that looks like a Social Security number or a
  card or account number with `[REDACTED]`.
- In live mode, the redacted text goes to OpenRouter and on to Perplexity. In mock mode, nothing leaves your machine.
- The server stores nothing. It logs only the method, path, status and latency of each request. When you run it
  locally, it listens on `127.0.0.1` only.
- The page loads no analytics, trackers, CDN scripts or web fonts.

## Limitations

- California only, in English. There are no accounts, and refreshing the page clears everything.
- The model can be wrong. When it is unsure, it asks you to choose the problem type, and **Not right? Change** lets
  you switch at any time.
- The company, amount and dates are pulled from your text by heuristics. Check them in **Key facts** before drafting.
- Deadlines are simplified. A deadline shown as passed may still have exceptions, so check with the agency.
- It is not for emergencies. The page warns you when a case looks urgent, but that warning depends on the model
  noticing it, so it can miss. If your health is at risk, call 911 in an emergency, or ask your plan for an urgent
  review and call the DMHC Help Center at 1-888-466-2219.

## Project layout

The app is plain JavaScript (ES modules) on Node.js built-ins: no framework, no build step and no runtime
dependencies. An LLM decision model classifies the problem, flags urgency and checks what your description is missing.
Routing, deadlines and drafts are plain code that you can read and test.

```text
server.mjs          HTTP server: serves public/, plus GET /api/status and POST /api/triage
decider.mjs         OpenRouter client for the decision model
mock-decider.mjs    Offline keyword rules used in mock mode
public/             The single-page app, with no build step
test/               Unit and server tests (node --test)
test/ui/            Browser check (Playwright)
```

## Disclaimer

Complaint Compass gives general information and fill-in templates. It is not legal advice, it is not a law firm or
a legal service, and using it creates no attorney-client relationship. It is provided as is, with no guarantee that
it is complete, accurate or current. Laws, agency rules and deadlines change, so confirm with the agency before you
rely on a deadline. For advice about your situation, talk to a lawyer or a legal aid organization.

The legal details were last reviewed in December 2026.

## License

[MIT](LICENSE)

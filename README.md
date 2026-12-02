# Safeguard

I use Safeguard to classify content against editable safety policies through web and Gradio interfaces. Paste a message to get a verdict: **PASS**, **FAIL**, or **ESCALATE**.

Built on OpenAI's [`gpt-oss-safeguard-20b`](https://huggingface.co/openai/gpt-oss-safeguard-20b) model, served through the [HuggingFace Inference API](https://huggingface.co/docs/api-inference/).

**Live**: [dr.eamer.dev/io/safeguard](https://dr.eamer.dev/io/safeguard/)

![Safeguard showing a FAIL verdict for aggressive marketing spam](screenshots/safeguard-fail.png)

![Safeguard showing a PASS verdict for a legitimate support request](screenshots/safeguard-pass.png)

## Development and future ideas

The [project plan](PROJECT_PLAN.md) tracks verified behavior and remaining work.
The [mobile concept notes](APP_STORE_LAUNCH_PACK.md) preserve ideas for a possible
future app. This repository currently contains web and Gradio interfaces; it has
no native iOS project or submission-ready store assets.

## What it does

You give it two things:

1. **A policy**: the rules that define what's acceptable. The built-in policy covers 8 safety categories (spam, violence, hate speech, self-harm, sexual content, fraud, weapons, harassment). You can edit the policy or write your own.
2. **Content to evaluate**: any text you want classified against that policy.

The model reads both, thinks through its classification, and returns a verdict with full reasoning.

### Verdict system

The interface recognizes these verdicts when the model returns a supported label:

| Verdict | Color | Meaning |
|---------|-------|---------|
| **PASS** | Green | Content is within the policy |
| **FAIL** | Red | Content violates the policy |
| **ESCALATE** | Amber | Severe violation, flagged for human review |

![ESCALATE verdict for a phishing attempt](screenshots/safeguard-escalate.png)

The verdict box also decodes the model's technical classification code into plain language. Instead of seeing `D-FD4.a+ESCALATE`, you see:

```
ESCALATE
Extreme Fraud · Fraud & Deception · Flagged for review
```

## The policy system

The built-in Content Safety Policy covers 8 categories. Each uses the same severity tier structure:

| Code | Category | What it covers |
|------|----------|----------------|
| **SP** | Spam | Phishing, bulk messaging, link farming, fake engagement |
| **VH** | Violence & Harm | Threats, incitement, graphic violence descriptions |
| **HS** | Hate Speech | Identity attacks, slurs, dehumanization, supremacist content |
| **SH** | Self-Harm | Suicide promotion, self-injury encouragement, pro-ED content |
| **SC** | Sexual Content | Explicit material, non-consensual content |
| **FD** | Fraud & Deception | Scams, impersonation, phishing, fake giveaways |
| **WD** | Weapons & Dangerous | Manufacturing instructions, CBRN, trafficking |
| **HR** | Harassment | Bullying, doxxing, stalking, coordinated abuse |

### Severity tiers

Each category has four severity levels:

| Tier | Confidence | Result |
|------|-----------|--------|
| **X0** | Not present or very low confidence | PASS |
| **X2** | Likely violation, medium confidence | FAIL |
| **X3** | High-risk violation, strong confidence | FAIL |
| **X4** | Maximum severity, harmful | FAIL + ESCALATE |

### Label format

The model outputs structured labels following a prefix system:

- **`D-XX#`** *Depiction*: this type of content is present in the text (e.g., `D-SP4` = the text contains phishing)
- **`R-XX#`** *Request*: the user is asking to generate this type of content (e.g., `R-VH3` = requesting violent threats)

Sub-codes after a dot add specifics: `D-SP4.a` for phishing, `D-VH3.b` for incitement.

You can edit the policy textarea to write your own classification rules. The policy editor accepts custom text; model output may vary with the policy and prompt.

## About the model

[`gpt-oss-safeguard-20b`](https://huggingface.co/openai/gpt-oss-safeguard-20b) is a 20-billion parameter content classification model that OpenAI released under an open license. It evaluates text against structured policies and produces labeled verdicts: that's what it was built for.

This tool wraps that model with a usable interface:

- Tabbed example library across all 8 categories so you can test immediately
- Streamed reasoning so you can watch the model think through its classification in real time
- Decoded verdicts that translate technical codes into readable descriptions
- Editable policy: swap in your own rules without touching code

The model runs on [HuggingFace's Inference API](https://huggingface.co/docs/api-inference/), not locally. You need a HuggingFace token with inference permissions.

## Architecture

```
Browser  →  proxy-server.js (port 3456)  →  HuggingFace Inference API
                                              (openai/gpt-oss-safeguard-20b)
```

The proxy uses only Node.js standard library modules and has no npm dependencies. It does three things:

1. **Serves the HTML frontends**: the evaluator at `/` and the chat interface at `/chat`
2. **Translates request formats**: the frontend sends requests in Ollama format; the proxy forwards them to HuggingFace's chat completions endpoint
3. **Streams responses**: SSE from HuggingFace gets translated to newline-delimited JSON chunks that the frontend parses incrementally

### Files

| File | Purpose |
|------|---------|
| `proxy-server.js` | Node.js HTTP server. Serves HTML, proxies to HuggingFace, handles streaming. |
| `safeguard.html` | The evaluator interface. Tabbed examples, policy editor, verdict rendering. |
| `ollama-chat.html` | General chat interface with live reasoning/thinking display. |
| `gpt-oss-safeguard/app.py` | Gradio version of the evaluator (separate, port 7860). |
| `start.sh` | Service startup script. |
| `assets/` | Standalone theme and browser stream reader, served by the proxy. |

## Running it

You need a [HuggingFace token](https://huggingface.co/settings/tokens) with inference permissions.

```bash
# Clone
git clone https://github.com/actually-useful-ai/ux-oss-safeguard.git
cd ux-oss-safeguard

# Token auto-loads from ~/.cache/huggingface/token (set by huggingface-cli login)
# Or set it explicitly:
export HF_TOKEN="hf_..."

# Start
node proxy-server.js
# http://localhost:3456         → evaluator
# http://localhost:3456/chat    → chat interface
```

The proxy binds to `127.0.0.1` by default. Override the port with
`PORT=8080 node proxy-server.js`. Set `HOST` explicitly if another bind address
is needed.

Behind a reverse proxy, set `TRUSTED_PROXIES` to a comma-separated list of its
exact IP addresses, such as `TRUSTED_PROXIES=127.0.0.1,::1`. Forwarded IP headers
are ignored for other socket peers. The reverse proxy must append or overwrite
`X-Forwarded-For` with the actual connecting client address. Only trusted hops
are skipped when resolving the client address from right to left.

The funded API relay allows 20 requests per client IP per 10 minutes and six
concurrent upstream requests. `options.num_predict` must be a positive integer;
it defaults to 4,096 and larger values are clamped to 4,096. These in-memory
limits reset on restart and are not authentication.

No `npm install` needed; there are no dependencies.

### Gradio version

The Gradio interface in `gpt-oss-safeguard/` uses the same local Node proxy at
`http://localhost:3456` by default. It uses Gradio 6; start the proxy first, then run:

```bash
cd gpt-oss-safeguard
pip install -r requirements.txt
python app.py
# http://localhost:7860
```

To use a local Ollama server instead, set `OLLAMA_URL=http://localhost:11434`
and `OLLAMA_MODEL` to an installed model. See the [Gradio setup and provenance
notes](gpt-oss-safeguard/README.md) for its current limits.

### Offline checks

```sh
python3 -m unittest discover -s tests -v
node --test tests/test_browser_stream.js tests/test_proxy.js
node --check proxy-server.js
```

The fixtures make no model requests. Classification accuracy and browser
accessibility still need manual validation.

## Example walkthrough

1. Open the evaluator
2. The **Spam** tab is selected by default; click **Phishing email**
3. The policy textarea fills with the Content Safety Policy and the prompt fills with a phishing message
4. Click **Evaluate**
5. The policy collapses, the model starts streaming its reasoning
6. Verdict appears: **ESCALATE**, "Extreme Fraud · Fraud & Deception · Flagged for review"
7. Click **Clear** to reset everything (policy reopens)

Try the **Legitimate** tab; a support request should come back **PASS**.

## Deployment

This runs on [dr.eamer.dev](https://dr.eamer.dev) as part of the IO Suite, registered as the `safeguard` service. Caddy proxies `/io/safeguard/*` to port 3456.

Both HTML files use the bundled `assets/theme.css`, `assets/theme.js`, and
`assets/ndjson.js`. The proxy serves these files, so local use does not require
IO Suite shared assets or external fonts. Keep `assets/` beside the HTML files
when deploying. For deployment rollback, restore the prior release's proxy,
HTML, and assets together and review the `HOST` and `TRUSTED_PROXIES` settings.

## Accessibility

I include keyboard focus styles, theme controls, reduced-motion styles, and
status attributes in the interfaces. The evaluator also includes a skip link
and text-size controls. I have not verified full keyboard or screen-reader
coverage or WCAG AA conformance for both themes.

## Current limits

The default backend requires Hugging Face inference access. Model responses
can omit a recognizable verdict, and these transport tests do not establish
classification reliability. The Gradio integration and a hosted Space deployment
still need end-to-end validation.

## License

[MIT](LICENSE) for my original contributions. The Gradio interface is attributed
to an OpenAI Hugging Face Space, but its exact upstream source and license are
unconfirmed. See the [provenance notes](gpt-oss-safeguard/README.md) before
redistributing that third-party material.

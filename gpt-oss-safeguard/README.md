---
title: Safety GPT-OSS 20B
emoji: 🔥
colorFrom: green
colorTo: purple
sdk: gradio
sdk_version: 6.27.0
app_file: app.py
pinned: false
---

# Gradio evaluator

I use this interface to evaluate a prompt against an editable policy with
`gpt-oss-safeguard-20b`. It displays reasoning and verdict text as they arrive.

## Setup

From the repository root, start the sibling proxy with a Hugging Face inference token:

```sh
export HF_TOKEN="hf_..."
node proxy-server.js
```

In another terminal, from the repository root:

```sh
cd gpt-oss-safeguard
pip install -r requirements.txt
python app.py
```

Open `http://localhost:7860`. The app currently listens on all network interfaces.
`requirements.txt` requires Gradio 6 and Requests 2; the Space metadata selects
Gradio 6.27.0 within that range. The Node proxy defaults to `http://localhost:3456`.
To use a local Ollama backend, set `OLLAMA_URL=http://localhost:11434` and
`OLLAMA_MODEL` to an installed model before starting the app.

The app also reads `MAX_NEW_TOKENS`, `TEMPERATURE`, `TOP_P`, and
`REPETITION_PENALTY` from the environment. The sibling proxy caps output at
4,096 tokens. Inference through Hugging Face requires network access and an
account with inference permissions; the Space metadata alone does not start
or provision a backend.

From the repository root, run the offline transport fixtures with:

```sh
python3 -m unittest discover -s tests -v
```

These fixtures check response handling, including separate thinking/content
fields and legacy verdict markers. They do not measure classification accuracy
or verify a hosted Space deployment.

## Provenance and license

The `app.py` docstring attributes the original interface to an OpenAI Hugging
Face Space. The repository does not identify its exact source URL, revision,
or upstream license. I cannot establish redistribution rights from that
attribution alone. The root [MIT license](../LICENSE) covers my original
contributions; it does not resolve the license of the attributed
third-party interface. Source and required upstream notices still need to be
confirmed before redistribution.

# [TinyLM](https://tinylm.saad.sh)

![TinyLM offering key, mushroom, map, flower and star to complete “The little fox found a …”](docs/playground.png)

TinyLM is a browser playground for learning how a language model predicts the next word. Start with a story or train a model on your own writing. Your examples stay on your device.

- **Play** — Pick a word to continue the story. Open **Why these?** to see how the model ranked its guesses.
- **Teach** — Paste one example per line or import text or JSONL. Choose **Quick** for fast experiments or **Accurate** to train a recurrent network in a WebAssembly worker.
- **Test** — Try a sentence the model hasn’t seen. Replay its guesses or compare how much context helps.

Reloading clears the session. To reuse an Accurate model, save both the model and its examples, then import them together.

## Run locally

Use Node.js 22.12+ and npm.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). Run `npm run build` to create the web app in `dist/` and a standalone page in `.offline/offline.html`. Use `npm run preview` to check the production build.

## Development

```sh
npm run typecheck && npm run lint && npm run check
npm test
npm run build
npx playwright install chromium firefox webkit
npm run test:browser
```

The [browser trainer](src/engine/trainer.worker.ts) uses a bundled 64-unit GRU. After editing [gru.c](trainer/gru.c), rebuild it with `npm run build:trainer` using Zig 0.17.1. Regular builds need no Zig or Python.

Serve over HTTPS for Web Crypto. If you set a Content Security Policy, allow `blob:` in `worker-src` and `'wasm-unsafe-eval'` in `script-src`. Training needs no server endpoint.

Run `npm run build:static` to render the home page into `dist/client/`. To publish that directory to the configured domain, sign in with the Cloudflare CLI and run `npm run deploy`.

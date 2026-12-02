# AI Museum — Bring History to Life

Prototype for the Astana Innovations case: digitize any exhibit from a phone, get a Kazakh-styled QR code automatically, and let visitors hear the exhibit's story from an AI guide that never invents facts. Kazakh, Russian, English.

> Work in progress. Sections marked TODO are filled in as features land. Full plan: [PLAN.md](PLAN.md).

## Run it

Requirements: Node.js 22.13+ (tested on Node 24).

```bash
npm install
cp .env.example .env      # then fill in the keys
npm run check-keys        # verifies every API key and lists available models
npm run seed              # loads the 5 demo exhibits
npm run dev               # http://localhost:3000
```

To open cards from a phone, set `PUBLIC_BASE_URL` in `.env` to your computer's LAN address (for example `http://192.168.1.50:3000`) and run `npm run dev -- -H 0.0.0.0`.

## Brief → features

| Brief item | Feature | Where to check |
|---|---|---|
| 3.1 Upload photo, name, description | TODO | TODO |
| 3.1 Digital card + unique QR, automatically | TODO | TODO |
| 3.2 Card opens from QR, no app install, mobile | TODO | TODO |
| 3.3 Engaging story from museum data | TODO | TODO |
| 3.3 Follow-up questions | TODO | TODO |
| 3.3 Kazakh and Russian | TODO | TODO |
| 3.3 Never invents facts | TODO | TODO |
| 3.4 Voice narration | TODO | TODO |
| 3.4 Interactive quiz | TODO | TODO |
| 3.4 3D visualization | TODO | TODO |
| 3.4 Story adapted to age | TODO | TODO |
| Extra: gesture navigation | TODO | TODO |

## How we used Claude Code

See [CLAUDE_CODE_LOG.md](CLAUDE_CODE_LOG.md).

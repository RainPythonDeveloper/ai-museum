# Demo exhibits

Loaded automatically into an empty database on first start (`src/lib/exhibits/seed.ts`). `npm run reset` clears `storage/` so they load again. `scripts/build-demo-data.mjs` rebuilds them from Wikipedia and Wikimedia Commons; the jury never needs to run it.

One folder per exhibit:

```
data/exhibits/
  khilvet/
    exhibit.json
    photo.jpg
```

`exhibit.json`:

```json
{
  "id": "khilvet",
  "era": { "kk": "XII ғ.", "ru": "XII в.", "en": "12th c." },
  "inventoryNo": null,
  "tourScene": "Подземный комплекс",
  "photo": { "file": "photo.jpg", "credit": "author", "license": "CC BY-SA 2.0", "source": "https://commons.wikimedia.org/..." },
  "texts": {
    "ru": { "name": "Хильвет", "description": "…", "source": "https://ru.wikipedia.org/...", "origin": "wikipedia" }
  }
}
```

| Field | Required | Rules |
|---|---|---|
| `id` | yes | lowercase latin letters, digits, `-`; 3–64 chars. Appears in the QR URL `/e/<id>` |
| `texts` | at least one language | keys `kk`, `ru`, `en`. `description` is the **only source of facts** for the AI guide: copy it verbatim, do not paraphrase |
| `texts.*.origin` | no, default `museum` | `museum`, `wikipedia`, `curator`, `machine_translation` |
| `photo.file` | yes | file in the same folder; JPEG, PNG or WebP, up to 15 MB |
| `category` | no, default `monument` | `monument` (architecture, heritage sites), `batyr` (historical heroes: monuments, portraits), `nature` (landscapes, natural sites), `artifact` (museum objects). Groups the home page |
| `era`, `inventoryNo`, `tourScene`, `photo.credit/license/source`, `texts.*.source` | no | may be `null` |

A broken folder is skipped with a warning naming the problem; the others still load. `src/lib/exhibits/seed.test.ts` checks that every folder here is valid.

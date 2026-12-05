# Knowledge base search

`embed.js` wraps the Gemini embedding model; `search.js` loads pre-computed embeddings and
ranks them by similarity to a query.

`index.json` in this folder is **generated** by `npm run ingest` (see `scripts/ingest.js`),
from the markdown docs in the root `kb/` folder. It's committed so a fresh clone can search the
knowledge base immediately, with no setup step. If you change anything in `kb/*.md`, regenerate
it with:

```
npm run ingest
```

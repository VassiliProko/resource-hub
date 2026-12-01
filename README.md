# Resource Hub

Personal curated resource list. Notion database → Astro static site (Vercel).

## One-time setup
1. Create a Notion database with properties: `Name` (title), `URL` (url), `Category` (select), `Description` (text), `Tags` (multi-select), `Order` (number), `Published` (checkbox).
2. notion.so/profile/integrations → new internal integration → copy token. Open the database → ⋯ → Connections → add the integration.
3. `cp .env.example .env` and fill `NOTION_TOKEN`, `NOTION_DATABASE_ID` (and `DEPLOY_HOOK_URL` after step 5).
4. Import bookmarks: export from Chrome (Bookmarks Manager → ⋮ → Export), then
   `npm run import -- bookmarks.html --dry-run`, then without `--dry-run`.
5. Push to GitHub, import in Vercel, add `NOTION_TOKEN` / `NOTION_DATABASE_ID` env vars, create a Deploy Hook.

## Adding a resource
1. Add a row in Notion (name, URL, category, check `Published`).
2. `npm run shots` — captures screenshots for new rows (`-- --refresh <pageId|all>` to redo).
3. Commit + push (`public/shots/`), or `npm run deploy` to trigger a rebuild.

## Dev
`npm run dev` — uses built-in sample data if no Notion env is set.

## Save to Hub (Chrome extension)

One-click saving from any page: adds the Notion row, then commits the screenshot and icon to `main`, which triggers a deploy.

1. `npm run ext:config` pre-fills the Notion values from `.env` (writes the gitignored `extension/config.local.json`).
2. Create a fine-grained GitHub token for this repo only, with **Contents: Read and write** (GitHub → Settings → Developer settings → Fine-grained tokens).
3. Chrome → `chrome://extensions` → turn on Developer mode → Load unpacked → pick the `extension/` folder.
4. Click the extension (or press Cmd+Shift+S), paste the GitHub token in the setup screen, and save.
5. On any page: click the extension, pick a category, Save (Cmd+Enter). The screenshot is the visible part of the tab, so scroll first if you want a different area.

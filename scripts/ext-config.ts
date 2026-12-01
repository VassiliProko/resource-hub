// Usage: npm run ext:config
// Writes extension/config.local.json (gitignored) with the Notion values from .env so the
// extension's setup screen is pre-filled. You still paste a GitHub token yourself.
import { writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
const { NOTION_TOKEN, NOTION_DATABASE_ID } = process.env;
if (!NOTION_TOKEN || !NOTION_DATABASE_ID) throw new Error('Set NOTION_TOKEN and NOTION_DATABASE_ID in .env first');
const repo = execSync('git remote get-url origin').toString().trim().replace(/^.*github\.com[:/]/, '').replace(/\.git$/, '');
writeFileSync('extension/config.local.json', JSON.stringify({ notionToken: NOTION_TOKEN, databaseId: NOTION_DATABASE_ID, repo }, null, 2));
console.log('Wrote extension/config.local.json for', repo);

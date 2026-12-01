// Does the network work so it finishes even if the popup closes mid-save.
const NOTION = 'https://api.notion.com/v1';
const NOTION_VERSION = '2025-09-03';

async function settings() {
  const { settings: s } = await chrome.storage.local.get('settings');
  if (!s?.notionToken || !s?.databaseId || !s?.githubToken || !s?.repo) throw new Error('Open Settings and fill in all fields.');
  return { branch: 'main', ...s };
}

async function notion(s, path, method = 'GET', body) {
  const r = await fetch(NOTION + path, {
    method,
    headers: { Authorization: `Bearer ${s.notionToken}`, 'Notion-Version': NOTION_VERSION, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!r.ok) throw new Error(`Notion ${r.status}: ${(await r.text()).slice(0, 160)}`);
  return r.json();
}

async function gh(s, path, method = 'GET', body) {
  const r = await fetch(`https://api.github.com/repos/${s.repo}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${s.githubToken}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!r.ok) throw new Error(`GitHub ${r.status}: ${(await r.text()).slice(0, 160)}`);
  return r.json();
}

let dsCache;
async function dataSourceId(s) {
  if (dsCache?.db === s.databaseId) return dsCache.id;
  const db = await notion(s, `/databases/${s.databaseId}`);
  const id = db.data_sources?.[0]?.id;
  if (!id) throw new Error('Could not find the Notion data source.');
  dsCache = { db: s.databaseId, id };
  return id;
}

const norm = (u) => u.replace(/#.*$/, '').replace(/\/+$/, '').toLowerCase();

async function load(url) {
  const s = await settings();
  const id = await dataSourceId(s);
  const ds = await notion(s, `/data_sources/${id}`);
  const categories = (ds.properties?.Category?.select?.options ?? []).map((o) => o.name);
  const host = new URL(url).hostname;
  const found = await notion(s, `/data_sources/${id}/query`, 'POST', {
    filter: { property: 'URL', url: { contains: host.replace(/^www\./, '') } },
    page_size: 20,
  });
  const matches = found.results.map((p) => ({ url: p.properties.URL?.url ?? '', name: p.properties.Name?.title?.[0]?.plain_text ?? '' }));
  return {
    categories,
    exact: matches.find((m) => norm(m.url) === norm(url)) ?? null,
    sameHost: matches.filter((m) => norm(m.url) !== norm(url)).map((m) => m.name),
  };
}

async function save({ url, name, category, description, shot, icon }) {
  const s = await settings();
  const data_source_id = await dataSourceId(s);
  const page = await notion(s, '/pages', 'POST', {
    parent: { type: 'data_source_id', data_source_id },
    properties: {
      Name: { title: [{ text: { content: name } }] },
      URL: { url },
      Category: { select: { name: category } },
      Description: { rich_text: description ? [{ text: { content: description } }] : [] },
      Published: { checkbox: true },
    },
  });
  try {
    const ref = await gh(s, `/git/ref/heads/${s.branch}`);
    const base = await gh(s, `/git/commits/${ref.object.sha}`);
    const files = [
      [`public/shots/${page.id}.webp`, shot],
      [`public/icons/${page.id}.png`, icon],
    ];
    const tree = [];
    for (const [path, content] of files) {
      const blob = await gh(s, '/git/blobs', 'POST', { content, encoding: 'base64' });
      tree.push({ path, mode: '100644', type: 'blob', sha: blob.sha });
    }
    const t = await gh(s, '/git/trees', 'POST', { base_tree: base.tree.sha, tree });
    const c = await gh(s, '/git/commits', 'POST', { message: `Add ${name}`, tree: t.sha, parents: [ref.object.sha] });
    await gh(s, `/git/refs/heads/${s.branch}`, 'PATCH', { sha: c.sha });
  } catch (e) {
    // Don't leave a row behind without its images.
    await notion(s, `/pages/${page.id}`, 'PATCH', { in_trash: true }).catch(() => {});
    throw e;
  }
  return { id: page.id };
}

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  const run = msg.type === 'load' ? load(msg.url) : msg.type === 'save' ? save(msg) : Promise.reject(new Error('unknown message'));
  run
    .then((r) => {
      if (msg.type === 'save') flash('✓', '#16a34a');
      reply({ ok: true, ...r });
    })
    .catch((e) => {
      if (msg.type === 'save') flash('!', '#dc2626');
      reply({ ok: false, error: e.message });
    });
  return true;
});

function flash(text, color) {
  chrome.action.setBadgeBackgroundColor({ color });
  chrome.action.setBadgeText({ text });
  setTimeout(() => chrome.action.setBadgeText({ text: '' }), 4000);
}

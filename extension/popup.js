const $ = (id) => document.getElementById(id);
const FIELDS = ['notionToken', 'databaseId', 'githubToken', 'repo'];
let tab, shotB64, iconB64;

const send = (msg) => chrome.runtime.sendMessage(msg);
const say = (text, cls = '') => { $('msg').textContent = text; $('msg').className = cls; };

async function getSettings() {
  const { settings } = await chrome.storage.local.get('settings');
  return settings ?? {};
}

// Optional: extension/config.local.json (made by `npm run ext:config`) pre-fills the settings.
async function importLocalConfig() {
  try {
    const r = await fetch(chrome.runtime.getURL('config.local.json'));
    if (!r.ok) return;
    const cfg = await r.json();
    const merged = { ...cfg, ...(await getSettings()) };
    await chrome.storage.local.set({ settings: merged });
  } catch {}
}

function showSetup() {
  $('main').hidden = true;
  $('setup').hidden = false;
  getSettings().then((s) => FIELDS.forEach((f) => ($(f).value = s[f] ?? '')));
}

$('openSettings').onclick = showSetup;
$('saveSettings').onclick = async () => {
  const s = Object.fromEntries(FIELDS.map((f) => [f, $(f).value.trim()]));
  s.repo = s.repo.replace(/^https?:\/\/github\.com\//, '').replace(/\.git$/, '');
  if (FIELDS.some((f) => !s[f])) return ($('setupMsg').textContent = 'Fill in all four fields.');
  await chrome.storage.local.set({ settings: s });
  init();
};

const blobToB64 = (blob) =>
  new Promise((res) => {
    const fr = new FileReader();
    fr.onload = () => res(String(fr.result).split(',')[1]);
    fr.readAsDataURL(blob);
  });

async function render(source, width, type, quality) {
  const bmp = await createImageBitmap(source);
  const w = Math.min(width, bmp.width);
  const h = Math.round((bmp.height * w) / bmp.width);
  const c = new OffscreenCanvas(w, h);
  c.getContext('2d').drawImage(bmp, 0, 0, w, h);
  return c.convertToBlob({ type, quality });
}

async function captureShot() {
  const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' });
  const png = await (await fetch(dataUrl)).blob();
  const webp = await render(png, 800, 'image/webp', 0.78);
  $('shot').src = URL.createObjectURL(webp);
  shotB64 = await blobToB64(webp);
}

async function captureIcon() {
  const u = new URL(chrome.runtime.getURL('/_favicon/'));
  u.searchParams.set('pageUrl', tab.url);
  u.searchParams.set('size', '128');
  const blob = await (await fetch(u)).blob();
  iconB64 = await blobToB64(await render(blob, 128, 'image/png'));
}

async function pageInfo() {
  try {
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => {
        const m = (sel) => document.querySelector(sel)?.content?.trim() || '';
        return { title: document.title, site: m('meta[property="og:site_name"]'), desc: m('meta[name="description"]') || m('meta[property="og:description"]') };
      },
    });
    return result;
  } catch {
    return { title: tab.title ?? '', site: '', desc: '' };
  }
}

const shorten = (t, n = 90) => (t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t);

async function init() {
  $('setup').hidden = true;
  $('main').hidden = true;
  await importLocalConfig();
  const s = await getSettings();
  if (FIELDS.some((f) => !s[f])) return showSetup();

  [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  $('main').hidden = false;
  if (!/^https?:/.test(tab?.url ?? '')) {
    $('save').disabled = true;
    return say('This page cannot be saved.', 'err');
  }
  say('Loading…');
  $('save').disabled = true;

  const [info, data] = await Promise.all([
    pageInfo(),
    send({ type: 'load', url: tab.url }),
    captureShot().catch((e) => say('Screenshot failed: ' + e.message, 'err')),
    captureIcon().catch(() => {}),
  ]).then(([a, b]) => [a, b]);

  $('name').value = info.site || info.title.split(/\s+[|\-–—·]\s+/)[0].trim() || new URL(tab.url).hostname;
  $('desc').value = shorten(info.desc);

  if (!data.ok) return say(data.error, 'err');
  const { lastCategory } = await chrome.storage.local.get('lastCategory');
  $('category').innerHTML = data.categories.map((c) => `<option>${c.replace(/&/g, '&amp;')}</option>`).join('');
  if (data.categories.includes(lastCategory)) $('category').value = lastCategory;

  if (data.exact) return say(`Already in the hub as “${data.exact.name}”.`, 'err');
  say(data.sameHost.length ? `Same site already saved: ${data.sameHost.slice(0, 2).join(', ')}` : '');
  $('save').disabled = !shotB64;
  $('name').select();
}

$('save').onclick = async () => {
  const name = $('name').value.trim();
  if (!name) return say('Add a name.', 'err');
  $('save').disabled = true;
  say('Saving…');
  const category = $('category').value;
  const res = await send({
    type: 'save',
    url: tab.url,
    name,
    category,
    description: $('desc').value.trim(),
    shot: shotB64,
    icon: iconB64,
  });
  if (!res.ok) {
    $('save').disabled = false;
    return say(res.error, 'err');
  }
  await chrome.storage.local.set({ lastCategory: category });
  say('Saved. Live in about a minute.', 'ok');
  setTimeout(() => window.close(), 1200);
};

document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !$('save').disabled) $('save').click();
});

init();

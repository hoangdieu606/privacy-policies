import { cp, mkdir, readFile, writeFile, mkdtemp, rename, rm, readdir } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { card, policy } from '../src/render.js';
import { initial, validate, policyText } from '../src/catalog.js';
import { publicCards } from '../src/publication.js';

const site = 'https://privacy.hoquocdieu.workers.dev';
const uploaded = /^\/covers\/[0-9a-f-]{36}$/;
const segment = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const slot = '<div id="cards" class="cards">';

async function download(origin, path) {
  const response = await fetch(origin + '/api/publication/' + path, {
    redirect: 'error',
    signal: AbortSignal.timeout(30000),
    headers: { 'Cache-Control': 'no-cache' },
  });
  if (!response.ok) throw new Error('Publication request failed: HTTP ' + response.status);
  return response;
}

function checkRevision(value) {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error('Invalid publication revision');
  return value;
}

export async function generate({ revision, cards, policies }, output, getCover) {
  checkRevision(revision);
  const template = await readFile('public/index.html', 'utf8');
  if (!template.includes(slot + '</div>')) throw new Error('Missing card slot');
  await cp('public', output, { recursive: true });
  const reserved = new Set(await readdir('public'));
  for (const route of ['api', 'covers', 'policies', 'assets', 'index', 'cdn-cgi']) reserved.add(route);
  const paths = new Set();
  for (const { id, name, text, aliases } of policies) {
    if (!segment.test(id) || !Array.isArray(aliases)) throw new Error('Invalid document');
    const html = policy(name, policyText(text));
    for (const alias of aliases) {
      if (!segment.test(alias) || alias.length > 80 || reserved.has(alias))
        throw new Error('Invalid or reserved policy path');
    }
    for (const path of ['policies/' + id, ...aliases]) {
      if (paths.has(path)) throw new Error('Duplicate policy path');
      paths.add(path);
      const dir = join(output, path);
      await mkdir(dir, { recursive: true });
      await writeFile(join(dir, 'index.html'), html, { flag: 'wx' });
    }
  }

  const covers = new Set();
  const html =
    cards
      .map((item) => {
        const custom = uploaded.test(item.art);
        // Revalidate links and art on the build side. No raw HTML from the feed.
        const app = validate(
          { ...item, inline: false, hidden: false },
          '',
          null,
          custom ? item.art : null,
        );
        if (custom) {
          covers.add(item.art);
          app.art += '.webp';
        }
        return card(app);
      })
      .join('') || '<p>No apps available yet.</p>';
  if (covers.size) {
    await mkdir(join(output, 'covers'), { recursive: true });
    for (const cover of covers) {
      const bytes = await getCover(cover);
      if (
        bytes.length > 225000 ||
        bytes.toString('ascii', 0, 4) !== 'RIFF' ||
        bytes.toString('ascii', 8, 12) !== 'WEBP'
      )
        throw new Error('Invalid WebP cover');
      await writeFile(join(output, cover + '.webp'), bytes);
    }
    // Keep the old extensionless URLs working for cached HTML.
    await writeFile(
      join(output, '_redirects'),
      [...covers].map((path) => path + ' ' + path + '.webp 302').join('\n') + '\n',
    );
  }
  await writeFile(
    join(output, 'index.html'),
    template.replace(slot, () => slot + html),
  );
  await writeFile(join(output, 'published.json'), JSON.stringify({ revision }) + '\n');
  return { revision, cards: cards.length, covers: covers.size, paths: paths.size };
}

async function build() {
  const local = process.env.WRANGLER_COMMAND === 'dev';
  const origin = local ? process.env.LOCAL_PUBLICATION_ORIGIN : site;
  if (local && origin && !/^http:\/\/127\.0\.0\.1:\d+$/.test(origin))
    throw new Error('Use a local Worker');
  const stage = await mkdtemp('.publish-');
  try {
    const snapshot = origin
      ? await (await download(origin, 'snapshot')).json()
      : { revision: 0, cards: publicCards(initial.items), policies: [] };
    if (!local) {
      const requested = JSON.parse(await readFile('publication.json', 'utf8'));
      if (snapshot.revision < requested.revision) throw new Error('Refusing an outdated snapshot');
    }
    const summary = await generate(snapshot, stage, async (cover) =>
      Buffer.from(await (await download(origin, cover.slice(1))).arrayBuffer()),
    );
    if (origin) {
      const latest = await (await download(origin, 'revision')).json();
      if (latest.revision !== summary.revision)
        throw new Error('Catalog changed while publishing. Retry.');
    }
    // Only replace generated assets after all pages and images have passed checks.
    await rm('dist', { recursive: true, force: true });
    await rename(stage, 'dist');
    console.log('Static publication', summary);
  } finally {
    await rm(stage, { recursive: true, force: true });
  }
}

if (import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await build();

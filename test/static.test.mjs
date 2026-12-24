import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { generate } from '../scripts/build.mjs';
import { initial } from '../src/catalog.js';

const cover = '/covers/12345678-0000-1234-1234-000000000000';
const uploaded = { ...initial.items[0], art: cover, privacy: '/word-game/', name: 'One $& <game>' };
const document = {
  id: 'game',
  aliases: ['word-game', 'old-game'],
  name: 'Words',
  text: '## Test\n\n<script>x</script>',
};
const snapshot = { revision: 23, cards: [uploaded, initial.items[4]], policies: [document] };
const bytes = Buffer.from('RIFF0000WEBP');
async function directory(t) {
  const path = await mkdtemp(join(tmpdir(), 'directory-test-'));
  t.after(() => rm(path, { recursive: true, force: true, maxRetries: 3 }));
  return path;
}

test('One complete static build serves the home page, WebP and every policy URL without APIs', async (t) => {
  const dir = await directory(t);
  const get = (file) => readFile(join(dir, file), 'utf8');
  const result = await generate(snapshot, dir, async (path) => {
    assert.equal(path, cover);
    return bytes;
  });
  assert.deepEqual(result, { revision: 23, cards: 2, covers: 1, paths: 3 });
  const html = await get('index.html');
  assert.ok(html.includes('One $&amp; &lt;game&gt;'));
  assert.ok(html.includes('href="/word-game/"'));
  assert.ok(html.includes('src="' + cover + '.webp"'));
  assert.deepEqual(await readFile(join(dir, cover + '.webp')), bytes);
  assert.equal((await get('_redirects')).trim(), cover + ' ' + cover + '.webp 302');
  assert.ok(html.indexOf('One $') < html.indexOf('Lịch Việt'));
  assert.doesNotMatch(html + (await get('browse.js')), /\/api\/|fetch\(/);
  assert.equal(JSON.parse(await get('published.json')).revision, 23);
  const page = await get('word-game/index.html');
  assert.equal(page, await get('old-game/index.html'));
  assert.equal(page, await get('policies/game/index.html'));
  assert.match(page, /&lt;script&gt;/);
  assert.doesNotMatch(page, /<script|\/api\//);
  for (const item of initial.items)
    assert.equal(
      await get(item.id + '/index.html'),
      await readFile('public' + item.privacy + 'index.html', 'utf8'),
    );
});

test('Refuse incomplete builds and any attempts to overwrite admin, fixed pages or other policies', async (t) => {
  for (const alias of [
    'admin',
    'api',
    'lich-viet',
    '../outside',
    'a/b',
    'index',
    'foo.bar',
    'word-game',
  ]) {
    const dir = await directory(t);
    await assert.rejects(
      generate(
        {
          ...snapshot,
          policies: [document, { ...document, id: 'other', aliases: [alias] }],
        },
        dir,
      ),
      /path/,
    );
  }
  await assert.rejects(
    generate(snapshot, await directory(t), async () => Buffer.from('broken')),
    /WebP/,
  );
  await assert.rejects(
    generate({ ...snapshot, cards: [{ ...uploaded, privacy: 'javascript:bad' }] }, await directory(t)),
    /HTTPS/,
  );
});

test('Static files have priority for all public URLs and no revision depends on a visitor call', async () => {
  const config = JSON.parse(await readFile('wrangler.jsonc', 'utf8'));
  assert.equal(config.assets.directory, './dist');
  assert.deepEqual(config.assets.run_worker_first, ['/api/*']);
  assert.equal(config.build.command, 'node scripts/build.mjs');
});

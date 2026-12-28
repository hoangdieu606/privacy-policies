import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initial, upgradeItem, validate, reorder, FormError } from '../src/catalog.js';
import { card, policy } from '../src/render.js';

test('Five existing apps have local artwork, live policy files and no default store links', () => {
  assert.deepEqual(
    initial.items.map((a) => a.name),
    ['Matchstick', 'Lotus Flame', 'Aquascape', 'Copy Paste', 'Lịch Việt'],
  );
  for (const app of initial.items) {
    assert.equal(app.play, '');
    assert.equal(app.apple, '');
    assert.match(card(app), /<button class="apple" disabled/);
    assert.match(readFileSync('public' + app.privacy + 'index.html', 'utf8'), /privacy policy/i);
    assert.match(readFileSync('public/art/' + app.art + '.svg', 'utf8'), /<svg/);
    assert.deepEqual(validate(app, app.id, app), app);
  }
});

const sample = initial.items[0];

test('Store and policy links are checked and an empty Play field disables the button', () => {
  const apple = 'https://apps.apple.com/vn/app/id123';
  const item = validate({ ...sample, apple, play: '' }, sample.id);
  assert.equal(item.play, '');
  assert.match(card(item), /<a class="apple"/);
  for (const invalid of [
    { play: 'https://play.google.com.example.org/app' },
    { apple: 'https://example.org/app' },
    { web: 'javascript:alert(1)' },
    { privacy: '//example.org' },
    { privacy: 'javascript:alert(1)' },
    { name: ' ' },
    { art: '/covers/other' },
    { description: 'a'.repeat(321) },
  ])
    assert.throws(() => validate({ ...sample, ...invalid }, sample.id), FormError);
});

test('Edited card and policy text is rendered as plain text', () => {
  const sampleText = '<b>"Names" & text</b>';
  for (const html of [
    card({ ...sample, name: sampleText, description: sampleText }),
    policy(sampleText, sampleText),
  ]) {
    assert.ok(!html.includes('<b>'));
    assert.ok(html.includes('&lt;b&gt;&quot;Names&quot; &amp; text&lt;/b&gt;'));
  }
  assert.match(policy('Lịch Việt', '## Liên hệ\n\nĐịa chỉ'), /<h2>Liên hệ<\/h2>/);
});

test('An inline policy uses a stable address when an app is renamed', () => {
  const fields = { ...sample, inline: true, privacy: '' };
  const original = validate(fields, sample.id);
  const next = validate({ ...fields, name: 'New name' }, sample.id);
  assert.equal(original.privacy, next.privacy);
  assert.equal(original.privacy, '/policies/matchstick-puzzle/');
});

test('Reordering preserves hidden apps and existing fields and requires a complete permutation', () => {
  const items = [{ ...sample, hidden: true }, ...initial.items.slice(1)];
  const ids = items.map((a) => a.id);
  const moved = reorder(items, [...ids.slice(1), ids[0]]);
  assert.deepEqual(moved, [...items.slice(1), items[0]]);
  assert.equal(moved.at(-1).hidden, true);
  for (const order of [
    undefined,
    ids.slice(1),
    [...ids, 'extra'],
    [...ids.slice(1), ids[1]],
    [...ids.slice(1), 'unknown'],
  ])
    assert.throws(() => reorder(items, order), FormError);
});

test('Inline policies accept a custom root address without taking over a fixed page', () => {
  const input = { ...sample, inline: true, slug: 'my-game-2' };
  const item = validate(input, 'some-id');
  assert.equal(item.privacy, '/my-game-2/');
  assert.equal(validate({ ...input, slug: '' }, item.id, item).privacy, '/policies/some-id/');
  for (const slug of [
    'admin',
    'api',
    'art',
    'policies',
    'covers',
    'fonts',
    '../login',
    'a/b',
    'bad?query',
    'two--dashes',
    '-bad',
    'x'.repeat(81),
    ...initial.items.map((a) => a.id),
  ])
    assert.throws(() => validate({ ...input, slug }, item.id, item), FormError);
  const link = validate(
    { ...input, inline: false, privacy: 'https://example.org/legal' },
    item.id,
    item,
  );
  assert.ok(!link.slug);
  assert.equal(link.privacy, 'https://example.org/legal');
});

test('The home page uses an accessible icon-only login and English navigation', () => {
  const html = readFileSync('public/index.html', 'utf8');
  assert.match(html, /<html lang="en">/);
  assert.match(html, /Apps <span>&amp;<\/span> Games/);
  assert.match(html, /placeholder="Search apps\.\.\."/);
  assert.match(html, /class="brand"[^>]*><img[^>]*>HO QUOC DIEU<\/a>/);
  assert.match(html, /href="\/admin\/" aria-label="Admin login"[^>]*>\s*<svg[^]*?<\/svg>\s*<\/a>/);
});

test('The admin row has a keyboard-enabled drag handle and three app actions', () => {
  const html = readFileSync('public/admin/index.html', 'utf8');
  assert.match(html, /class="grip"[^>]*aria-keyshortcuts="ArrowUp ArrowDown"/);
  assert.deepEqual(
    [...html.matchAll(/data-action="([^"]+)"/g)].map((m) => m[1]),
    ['visibility', 'edit', 'delete'],
  );
});

test('Legacy links, clickable names and independent web and store buttons', () => {
  const old = { ...sample, web: undefined, play: 'https://play.google.com/store/apps/dev?id=8683815083759387091' };
  const html = card(upgradeItem(old));
  assert.equal(html.match(/ disabled/g).length, 3);
  assert.ok(html.includes(`<h2><a href="${sample.privacy}"`));
  const lunar = upgradeItem({ ...old, id: 'lich-viet' });
  assert.match(card(lunar), /class="web" href="https:\/\/iqviet.net\/lich-am"/);
  assert.equal(upgradeItem(validate({ ...lunar, web: '' }, lunar.id, lunar)).web, '');
  const play = 'https://play.google.com/store/apps/details?id=com.example';
  assert.equal(upgradeItem({ ...old, play }).play, play);
  assert.match(card(validate({ ...sample, play }, sample.id)), /<a class="play"/);
});

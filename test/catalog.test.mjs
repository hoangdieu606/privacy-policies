import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initial, developer, validate, FormError } from '../src/catalog.js';
import { card, policy } from '../src/render.js';

test('Five existing apps have local artwork, live policy files and the shared Play destination', () => {
  assert.deepEqual(
    initial.items.map((a) => a.name),
    ['Matchstick', 'Lotus Flame', 'Aquascape', 'Copy Paste', 'Lịch Việt'],
  );
  for (const app of initial.items) {
    assert.equal(app.play, developer);
    assert.equal(app.apple, '');
    assert.match(card(app), /<button class="apple" disabled/);
    assert.match(readFileSync('public' + app.privacy + 'index.html', 'utf8'), /privacy policy/i);
    assert.match(readFileSync('public/art/' + app.art + '.svg', 'utf8'), /<svg/);
    assert.deepEqual(validate(app, app.id, app), app);
  }
});

const sample = initial.items[0];

test('Store and policy links are checked and an empty Play field restores the developer page', () => {
  const apple = 'https://apps.apple.com/vn/app/id123';
  const item = validate({ ...sample, apple, play: '' }, sample.id);
  assert.equal(item.play, developer);
  assert.match(card(item), /<a class="apple"/);
  for (const invalid of [
    { play: 'https://play.google.com.example.org/app' },
    { apple: 'https://example.org/app' },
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

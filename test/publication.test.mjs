import test from 'node:test';
import assert from 'node:assert/strict';
import { publication } from '../src/publication.js';
import { initial } from '../src/catalog.js';

test('Export only public cards and published policy fields, retaining all historical addresses', async () => {
  const entries = [
    ['account', { hash: 'PRIVATE' }],
    ['attempts', ['PRIVATE']],
    ['policy:former', { name: 'Policy', text: 'Published text', other: 'PRIVATE' }],
    ['slug:first', 'former'],
    ['slug:second', 'former'],
    ['slug:missing', 'unpublished'],
  ];
  const result = await publication(
    {
      list: ({ prefix }) => new Map(entries.filter(([key]) => key.startsWith(prefix))),
    },
    {
      revision: 12,
      items: [
        { ...initial.items[0], internal: 'PRIVATE' },
        { name: 'PRIVATE', hidden: true },
      ],
    },
  );
  assert.equal(result.revision, 12);
  assert.equal(result.cards.length, 1);
  assert.equal(result.cards[0].name, 'Matchstick');
  assert.ok(!JSON.stringify(result).includes('PRIVATE'));
  assert.deepEqual(result.policies, [
    { id: 'former', name: 'Policy', text: 'Published text', aliases: ['first', 'second'] },
  ]);
});

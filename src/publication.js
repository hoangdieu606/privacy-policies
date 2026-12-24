// Only the fields rendered on public cards, never admin data or unlisted cards.
export function publicCards(items) {
  return items
    .filter((item) => !item.hidden)
    .map(({ name, description, art, privacy, play, apple }) => ({
      name,
      description,
      art,
      privacy,
      play,
      apple,
    }));
}

// As before, removing a card does not unpublish its privacy document. Include
// every published path, including older addresses still in use by app stores.
export async function publication(storage, { revision, items }) {
  const documents = await storage.list({ prefix: 'policy:' });
  const aliases = await storage.list({ prefix: 'slug:' });
  const policies = new Map();
  for (const [key, { name, text }] of documents) {
    const id = key.slice('policy:'.length);
    policies.set(id, { id, name, text, aliases: [] });
  }
  for (const [key, id] of aliases) {
    policies.get(id)?.aliases.push(key.slice('slug:'.length));
  }
  return { revision, cards: publicCards(items), policies: [...policies.values()] };
}

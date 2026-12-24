import { readFile, writeFile } from 'node:fs/promises';

const site = 'https://privacy.hoquocdieu.workers.dev';
async function readRevision(path, optional = false) {
  const response = await fetch(site + path, {
    redirect: 'error',
    signal: AbortSignal.timeout(30000),
    headers: { 'Cache-Control': 'no-cache' },
  });
  if (optional && response.status === 404) return -1;
  if (!response.ok) throw new Error('Could not check publication status: ' + response.status);
  const { revision } = await response.json();
  if (!Number.isSafeInteger(revision) || revision < 0) throw new Error('Invalid revision');
  return revision;
}

const [revision, published] = await Promise.all([
  readRevision('/api/publication/revision'),
  readRevision('/published.json', true),
]);

if (published >= revision) {
  console.log('Directory is up to date.');
} else {
  // A push triggers Workers Builds. Keep content and artwork out of Git history.
  const last = JSON.parse(await readFile('publication.json', 'utf8'));
  const attempt = last.revision === revision ? last.attempt + 1 : 1;
  if (attempt > 3 && process.env.GITHUB_EVENT_NAME !== 'workflow_dispatch')
    throw new Error('Check the last Cloudflare build and rerun this workflow manually.');
  await writeFile('publication.json', JSON.stringify({ revision, attempt }) + '\n');
  console.log('Requesting publication of revision', revision);
}

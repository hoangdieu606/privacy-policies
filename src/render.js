export const escape = (text) =>
  text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');

const play = `<svg aria-hidden="true" viewBox="0 0 24 24"><path fill="#3c93ff" d="M3 2 13 12 3 22Q2 21.5 2 20V4q0-1.5 1-2"/><path fill="#36bb76" d="M3 2Q4 1 6 2l11 6-4 4Z"/><path fill="#ffcd43" d="m17 8 4 2.3q2.3 1.7 0 3.4L17 16l-4-4Z"/><path fill="#ff4b51" d="m3 22 10-10 4 4-11 6q-2 1-3 0"/></svg>`;
const apple = `<svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"><path d="M17 1c.1 2.3-1.6 5-4.6 5.1C12 3.6 14.4 1.2 17 1ZM20.7 8.1c-3.5 2-3.1 7 .7 8.4-1.4 3.6-3.6 6.6-5.5 6.5-1.5-.1-2.1-.9-3.9-.9-1.6 0-2.5 1-3.9.9C5 22.9 1.2 15.5 2.8 10.5 4 6.8 7 5.3 10 6.4l2.1.8c1.8 0 5.2-3 8.6.9Z"/></svg>`;
const shield = `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2c3 2 5 3 9 3.6V11c0 5.2-3.1 8.6-9 11-5.9-2.4-9-5.8-9-11V5.6C7 5 9 4 12 2Z"/><path d="m8.3 11.8 2.5 2.5 5-5"/></svg>`;

export function card(app) {
  const link = (url, icon, label, style, external = false) =>
    url
      ? `<a class="${style}" href="${escape(url)}" ${external ? 'target="_blank" rel="noopener noreferrer"' : ''}>${icon}${label}</a>`
      : `<button class="${style}" disabled title="Not available on the App Store yet">${icon}${label}</button>`;
  const image = app.art.startsWith('/') ? app.art : '/art/' + app.art + '.svg';
  return `<article class="card">
    <img class="cover" src="${escape(image)}" alt="" width="720" height="268">
    <div class="body"><h2>${escape(app.name)}</h2>
    <p>${escape(app.description)}</p>
    <div class="links">
      ${link(app.play, play, 'CH Play', 'play', true)}
      ${link(app.apple, apple, 'App Store', 'apple', true)}
      ${link(app.privacy, shield, 'Privacy', 'privacy')}
    </div></div></article>`;
}

export function policy(name, body) {
  const paragraphs = escape(body)
    .split(/\n\s*\n/)
    .map((block) =>
      block.startsWith('## ') ? '<h2>' + block.slice(3) + '</h2>' : '<p>' + block + '</p>',
    )
    .join('\n');
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <title>Privacy Policy · ${escape(name)}</title><link rel="stylesheet" href="/site.css"></head>
    <body><main class="policy"><a href="/">← HO QUOC DIEU</a>
    <h1>Privacy Policy · ${escape(name)}</h1>${paragraphs}</main></body></html>`;
}

import { DurableObject } from 'cloudflare:workers';
import { initial, validate, readCover, FormError, developer, policyText } from './catalog.js';
import { card, policy } from './render.js';
import { activeSessions, signIn, sessionId, setSession } from './auth.js';

const security = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy':
    "default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
};
const json = (value, status = 200, headers = {}) =>
  Response.json(value, { status, headers: { ...security, ...headers } });
const missing = () => new Response('Không tìm thấy trang.', { status: 404, headers: security });

async function inputOf(request) {
  if (
    request.method !== 'POST' ||
    request.headers.get('Origin') !== new URL(request.url).origin ||
    request.headers.get('Content-Type')?.split(';')[0] !== 'application/json'
  )
    throw new FormError('Yêu cầu không hợp lệ.', 403);
  if (!request.body) throw new FormError('Thiếu nội dung.');
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let size = 0,
    body = '';
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 500000) throw new FormError('Dữ liệu quá lớn.', 413);
    body += decoder.decode(value, { stream: true });
  }
  let data;
  try {
    data = JSON.parse(body + decoder.decode());
  } catch {}
  if (!data || typeof data !== 'object' || Array.isArray(data))
    throw new FormError('Dữ liệu không hợp lệ.');
  return data;
}

export class AppDirectory extends DurableObject {
  async alarm() {
    await this.ctx.storage.delete('attempts');
  }

  async catalog() {
    return (await this.ctx.storage.get('catalog')) ?? initial;
  }

  async render(path) {
    const store = this.ctx.storage;
    const { items } = await this.catalog();
    if (path === '/')
      return items
        .filter((a) => !a.hidden)
        .map(card)
        .join('');
    if (/^\/covers\/[0-9a-f-]{36}$/.test(path)) {
      if (!items.some((a) => !a.hidden && a.art === path)) return missing();
      const blob = await store.get(path);
      return blob
        ? new Response(blob, {
            headers: {
              ...security,
              'Content-Type': 'image/webp',
              'Cache-Control': 'public, max-age=86400, immutable',
            },
          })
        : missing();
    }
    const match = path.match(/^\/policies\/([a-z0-9-]+)\/?$/);
    if (!match) return missing();
    const doc = await store.get('policy:' + match[1]);
    return doc
      ? new Response(policy(doc.name, doc.text), {
          headers: { ...security, 'Content-Type': 'text/html; charset=utf-8' },
        })
      : missing();
  }

  async mutate(input) {
    const store = this.ctx.storage;
    const current = await this.catalog();
    if (input.revision !== current.revision)
      throw new FormError('Danh sách đã thay đổi ở cửa sổ khác. Hãy tải lại trang.', 409);
    const items = [...current.items];
    const idx = items.findIndex((item) => item.id === input.id);
    const item = items[idx];
    const { action } = input;
    if (!item && !(action === 'save' && input.id === ''))
      throw new FormError('Không tìm thấy ứng dụng.', 404);
    const updates = {};
    if (action === 'save') {
      const id = item?.id ?? crypto.randomUUID();
      const art = input.upload ? '/covers/' + crypto.randomUUID() : null;
      if (art) updates[art] = readCover(input.upload);
      const record = validate(input, id, item, art);
      if (input.inline) updates['policy:' + id] = { name: record.name, text: policyText(input.text) };
      if (!item) items.push(record);
      else items[idx] = record;
    } else if (action === 'visibility') {
      items[idx] = { ...item, hidden: !item.hidden };
    } else if (action === 'delete') {
      items.splice(idx, 1);
    } else if (action === 'up' || action === 'down') {
      const to = idx + (action === 'up' ? -1 : 1);
      if (!items[to]) throw new FormError('Đã ở cuối hoặc đầu danh sách.');
      [items[idx], items[to]] = [items[to], items[idx]];
    } else throw new FormError('Thao tác không hợp lệ.');

    const catalog = { revision: current.revision + 1, items };
    if (new TextEncoder().encode(JSON.stringify(catalog)).length > 1000000)
      throw new FormError('Danh sách đã đạt giới hạn lưu trữ.', 413);
    // Preserve published policies even if an app is hidden or removed from the directory.
    await store.transaction(async (tx) => {
      await tx.put({ ...updates, catalog });
      if (item?.art.startsWith('/covers/') && !items.some((a) => a.art === item.art))
        await tx.delete(item.art);
    });
    return catalog;
  }

  async api(request, path, input) {
    const store = this.ctx.storage;
    const account = await store.get('account');
    const id = await sessionId(request);
    const sessions = activeSessions(account);
    const valid = id && sessions.some((s) => s.id === id);
    if (path === '/api/session' && request.method === 'GET')
      return json({ authenticated: !!valid, setup: !account });
    if (path === '/api/login' && input) {
      const cookie = await signIn(store, request, account, input, this.env.BOOTSTRAP_SHA256, false);
      return json({ ok: true }, 200, { 'Set-Cookie': cookie });
    }
    if (!valid) throw new FormError('Hãy đăng nhập lại để tiếp tục.', 401);
    if (!input && /^\/api\/covers\/[0-9a-f-]{36}$/.test(path)) {
      const bytes = await store.get(path.slice(4));
      return bytes
        ? new Response(bytes, { headers: { ...security, 'Content-Type': 'image/webp' } })
        : missing();
    }
    if (path === '/api/logout' && input) {
      await store.put('account', { ...account, sessions: sessions.filter((s) => s.id !== id) });
      return json({ ok: true }, 200, { 'Set-Cookie': setSession() });
    }
    if (path === '/api/password' && input) {
      const cookie = await signIn(store, request, account, input, null, true);
      return json({ ok: true }, 200, { 'Set-Cookie': cookie });
    }
    if (path === '/api/catalog') {
      const data = input ? await this.mutate(input) : await this.catalog();
      return json({ ...data, developer });
    }
    if (!input && /^\/api\/policy\/[0-9a-z-]+$/.test(path))
      return json((await store.get('policy:' + path.split('/').pop())) ?? { text: '' });
    return missing();
  }

  async fetch(request) {
    try {
      const path = new URL(request.url).pathname;
      const input = request.method === 'GET' ? null : await inputOf(request);
      // Serialize mutations (including initial setup), but never wait on network input under the lock.
      return await this.ctx.blockConcurrencyWhile(async () => {
        try {
          return await this.api(request, path, input);
        } catch (error) {
          if (error instanceof FormError) return json({ error: error.message }, error.status);
          throw error;
        }
      });
    } catch (error) {
      if (error instanceof FormError) return json({ error: error.message }, error.status);
      return json({ error: 'Chưa xử lý được yêu cầu. Vui lòng thử lại.' }, 500);
    }
  }
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    const directory = env.DIRECTORY.getByName('ho-quoc-dieu');
    if (pathname.startsWith('/api/')) return directory.fetch(request);
    if (!['GET', 'HEAD'].includes(request.method)) return missing();
    if (pathname.startsWith('/covers/') || pathname.startsWith('/policies/'))
      return directory.render(pathname);
    const file = await env.ASSETS.fetch(request);
    if (pathname !== '/' || !file.ok || request.method === 'HEAD') return file;
    const cards = await directory.render('/');
    const result = new HTMLRewriter()
      .on('#cards', {
        element(el) {
          el.setInnerContent(cards || '<p>Chưa có ứng dụng nào.</p>', { html: true });
        },
      })
      .transform(file);
    const headers = new Headers(result.headers);
    headers.delete('ETag');
    headers.delete('Last-Modified');
    for (const [name, value] of Object.entries(security)) headers.set(name, value);
    return new Response(result.body, { headers });
  },
};

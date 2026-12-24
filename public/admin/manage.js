import { enableSorting } from './sort.js';
const $ = (selector) => document.querySelector(selector);
const login = $('#login');
const dashboard = $('#dashboard');
const editor = $('#editor');
const form = $('#editor form');
const credentials = $('#credentials');
const field = (name) => form.elements.namedItem(name);
const imageFile = $('#choose input');
const statusBox = $('#status');
const list = $('#apps');
let fadeTimer, clearTimer, savingOrder;
let catalog,
  current,
  upload,
  busy = false;

async function api(path, data) {
  const response = await fetch('/api/' + path, {
    method: data ? 'POST' : 'GET',
    cache: 'no-store',
    keepalive: data?.action === 'reorder' && data.ids.length < 1000,
    headers: data ? { 'Content-Type': 'application/json' } : {},
    body: data ? JSON.stringify(data) : undefined,
  });
  const result = await response.json();
  if (!response.ok) {
    if (response.status === 401 && path !== 'login' && path !== 'password') {
      location.reload();
    }
    throw new Error(result.error || 'Không thể lưu thay đổi.');
  }
  return result;
}

function message(text, error = false) {
  clearTimeout(fadeTimer);
  clearTimeout(clearTimer);
  if (!text) {
    statusBox.classList.remove('visible');
    clearTimer = setTimeout(() => (statusBox.textContent = ''), 200);
    return;
  }
  statusBox.textContent = text;
  statusBox.classList.toggle('error', error);
  statusBox.classList.add('visible');
  fadeTimer = setTimeout(() => message(''), error ? 8000 : 2500);
}

async function run(task, owner) {
  if (busy) return;
  busy = true;
  const alert = owner?.querySelector('[role="alert"]');
  const submit = owner?.querySelector('.primary');
  message('');
  if (alert) alert.textContent = '';
  if (submit) submit.disabled = true;
  try {
    if (orderTimer) flushOrder();
    if (savingOrder && !(await savingOrder)) return;
    await task();
  } catch (e) {
    const text =
      e instanceof TypeError || e instanceof SyntaxError
        ? 'Không thể kết nối. Hãy kiểm tra mạng và thử lại.'
        : e.message;
    if (alert) alert.textContent = text;
    else message(text, true);
  } finally {
    busy = false;
    if (submit) submit.disabled = false;
  }
}

function passwordData(target) {
  const data = new FormData(target);
  if (data.has('next') && data.get('next') !== data.get('confirm'))
    throw new Error('Hai mật khẩu mới chưa khớp.');
  data.delete('confirm');
  return Object.fromEntries(data);
}

async function openDashboard() {
  catalog = await api('catalog');
  login.hidden = true;
  login.reset();
  dashboard.hidden = false;
  draw();
}

function cover(art) {
  return art.startsWith('/covers/') ? '/api' + art : '/art/' + art + '.svg';
}

let publicationTimer;
async function checkPublication() {
  clearTimeout(publicationTimer);
  const revision = catalog.revision;
  const label = $('#published');
  try {
    const response = await fetch('/published.json', { cache: 'no-store' });
    if (!response.ok) throw new Error();
    const live = (await response.json()).revision;
    if (catalog.revision !== revision) return;
    const pending = live < revision;
    label.textContent = pending ? 'Chờ xuất bản' : 'Đã xuất bản';
    label.classList.toggle('pending', pending);
    if (!pending) return;
  } catch {
    if (catalog.revision !== revision) return;
    label.textContent = 'Chưa kiểm tra được';
  }
  // Poll only a small static file while an update is pending.
  publicationTimer = setTimeout(checkPublication, 30000);
}

let orderTimer;
const sorting = enableSorting(
  list,
  () => !busy,
  (keyboard) => {
    clearTimeout(orderTimer);
    if (keyboard) orderTimer = setTimeout(flushOrder, 180);
    else flushOrder();
  },
);

function flushOrder() {
  clearTimeout(orderTimer);
  orderTimer = null;
  savingOrder ??= Promise.resolve().then(saveOrder);
}
window.addEventListener('pagehide', () => {
  if (orderTimer) flushOrder();
});

// Keep moving instantly even on slow connections. Only send the latest
// outstanding order after the previous revision has been acknowledged.
async function saveOrder() {
  try {
    while (true) {
      const ids = Array.from(list.children, (row) => row.dataset.id);
      if (ids.every((id, i) => id === catalog.items[i].id)) break;
      catalog = await api('catalog', { action: 'reorder', ids, revision: catalog.revision });
    }
    checkPublication();
    message('Đã lưu thứ tự. Trang công khai sẽ tự cập nhật.');
    return true;
  } catch (error) {
    sorting.cancel();
    draw();
    message(error instanceof TypeError ? 'Chưa lưu được thứ tự. Hãy thử lại.' : error.message, true);
    return false;
  } finally {
    savingOrder = null;
  }
}

function draw() {
  checkPublication();
  const existing = new Map(Array.from(list.children, (row) => [row.dataset.id, row]));
  $('#total').textContent = catalog.items.length + ' ứng dụng';
  $('#sortHint').hidden = catalog.items.length < 2;
  catalog.items.forEach((item, i) => {
    const row = existing.get(item.id) ?? $('#row').content.firstElementChild.cloneNode(true);
    existing.delete(item.id);
    row.dataset.id = item.id;
    row.classList.toggle('muted', item.hidden);
    const title = row.querySelector('h2');
    if (title.textContent !== item.name) title.textContent = item.name;
    row.querySelector('a').href = item.privacy;
    const image = row.querySelector('img');
    if (image.getAttribute('src') !== cover(item.art)) image.src = cover(item.art);
    row.querySelector('[data-action="visibility"]').textContent = item.hidden ? 'Hiện' : 'Ẩn';
    if (list.children[i] !== row) list.insertBefore(row, list.children[i] || null);
  });
  for (const row of existing.values()) row.remove();
  sorting.refresh();
}

list.addEventListener('click', (event) => {
  const action = event.target.closest('button')?.dataset.action;
  if (!['visibility', 'edit', 'delete'].includes(action)) return;
  const item = catalog.items.find((app) => app.id === event.target.closest('.row').dataset.id);
  if (action === 'edit') return run(() => edit(item));
  if (
    action === 'delete' &&
    !confirm('Xóa “' + item.name + '” khỏi danh sách? Trang Privacy đã công bố vẫn được giữ.')
  )
    return;
  run(async () => {
    catalog = await api('catalog', { action, id: item.id, revision: catalog.revision });
    draw();
    message('Đã lưu danh sách. Trang công khai sẽ tự cập nhật.');
  });
});

function suggestSlug() {
  const name = field('name').value;
  let slug = name
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replaceAll('đ', 'd')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  if (current?.privacy === '/' + slug + '/') slug += '-privacy';
  return slug.slice(0, 80).replace(/-$/, '');
}

let autoSlug;
function previewUrl() {
  if (autoSlug) field('slug').value = suggestSlug();
  const slug = field('slug').value.trim();
  const invalid = slug && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug);
  const warning = invalid ? 'Dùng chữ thường không dấu, số và dấu gạch ngang giữa các từ.' : '';
  field('slug').setCustomValidity(warning);
  $('#urlPreview').textContent =
    warning ||
    (slug
      ? location.origin + '/' + slug + '/'
      : current
        ? location.origin + '/policies/' + current.id + '/'
        : 'Để trống để dùng đường dẫn tự động.');
}

field('slug').oninput = () => {
  autoSlug = false;
  previewUrl();
};
field('name').oninput = () => {
  if (autoSlug && field('mode').value === 'inline') previewUrl();
};

function policyMode() {
  const inline = field('mode').value === 'inline';
  $('#policyLink').hidden = inline;
  $('#policyText').hidden = !inline;
  field('privacy').required = !inline;
  field('text').required = inline;
  field('slug').disabled = !inline;
  if (inline) previewUrl();
}
field('mode').onchange = policyMode;

function selectArt() {
  const art = field('art').value;
  imageFile.value = '';
  upload = '';
  $('#choose').hidden = art !== 'upload';
  imageFile.required = art === 'upload';
  $('#preview').src = cover(art === 'saved' ? current.art : art === 'upload' ? 'shapes' : art);
}
field('art').onchange = selectArt;

async function edit(item) {
  current = item;
  form.reset();
  $('#editor [role="alert"]').textContent = '';
  $('#editTitle').textContent = item ? 'Sửa ứng dụng' : 'Thêm ứng dụng';
  const inline = !!item?.slug || item?.privacy === '/policies/' + item?.id + '/';
  autoSlug = !inline;
  field('slug').value = item?.slug ?? '';
  field('name').value = item?.name ?? '';
  field('description').value = item?.description ?? '';
  field('play').value = item?.play ?? catalog.developer;
  field('apple').value = item?.apple ?? '';
  field('mode').value = inline ? 'inline' : 'link';
  field('privacy').value = inline ? '' : (item?.privacy ?? '');
  field('hidden').checked = item?.hidden ?? false;
  const custom = item?.art.startsWith('/covers/');
  field('art').querySelector('[value="saved"]').hidden = !custom;
  field('art').value = custom ? 'saved' : (item?.art ?? 'shapes');
  if (item) field('text').value = (await api('policy/' + item.id)).text;
  policyMode();
  selectArt();
  editor.showModal();
  editor.scrollTop = 0;
}

imageFile.onchange = async () => {
  const file = imageFile.files[0];
  upload = '';
  if (!file) return;
  const error = $('#editor [role="alert"]');
  error.textContent = '';
  try {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 8 * 1024 * 1024)
      throw Error('Vui lòng chọn ảnh JPG, PNG hoặc WebP dưới 8 MB.');
    const image = await createImageBitmap(file);
    if (imageFile.files[0] !== file) {
      image.close();
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 402;
    const scale = Math.max(canvas.width / image.width, canvas.height / image.height);
    const w = image.width * scale,
      h = image.height * scale;
    canvas.getContext('2d').drawImage(image, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
    image.close();
    let result = canvas.toDataURL('image/webp', 0.86);
    if (result.length > 300000) result = canvas.toDataURL('image/webp', 0.69);
    if (!result.startsWith('data:image/webp') || result.length > 300000)
      throw Error('Không thể nén ảnh. Hãy thử ảnh khác hoặc dùng Chrome.');
    upload = result;
    $('#preview').src = upload;
  } catch (e) {
    imageFile.value = '';
    error.textContent = e instanceof DOMException ? 'Không đọc được ảnh.' : e.message;
  }
};

form.onsubmit = (event) => {
  event.preventDefault();
  run(async () => {
    const art = field('art').value;
    if (art === 'upload' && !upload) throw Error('Chờ ảnh bìa tải xong rồi lưu lại.');
    const data = Object.fromEntries(new FormData(form));
    catalog = await api('catalog', {
      ...data,
      action: 'save',
      id: current?.id ?? '',
      revision: catalog.revision,
      hidden: field('hidden').checked,
      inline: data.mode === 'inline',
      art: art === 'saved' ? current.art : art,
      upload,
    });
    editor.close();
    draw();
    message('Đã lưu ứng dụng. Trang công khai sẽ tự cập nhật.');
  }, form);
};

$('#new').onclick = () => run(() => edit(null));
document.querySelectorAll('[data-close]').forEach((button) => {
  button.onclick = () => button.closest('dialog').close();
});
$('#password').onclick = () => {
  credentials.querySelector('[role="alert"]').textContent = '';
  credentials.showModal();
};
credentials.onclose = () => credentials.querySelector('form').reset();
credentials.querySelector('form').onsubmit = (event) => {
  event.preventDefault();
  run(async () => {
    await api('password', passwordData(event.target));
    credentials.close();
    message('Đã đổi mật khẩu.');
  }, event.target);
};
$('#logout').onclick = () =>
  run(async () => {
    await api('logout', {});
    location.replace('/');
  });
login.onsubmit = (event) => {
  event.preventDefault();
  run(async () => {
    await api('login', passwordData(login));
    await openDashboard();
  }, login);
};
window.addEventListener('pageshow', (event) => {
  if (event.persisted) location.reload();
});
run(async () => {
  const waiting = setTimeout(() => message('Đang kiểm tra phiên đăng nhập…'), 450);
  const state = await api('session').finally(() => {
    clearTimeout(waiting);
    message('');
  });
  if (state.authenticated) return openDashboard();
  $('#welcome').textContent = state.setup
    ? 'Nhập mã kích hoạt riêng và đặt mật khẩu cho lần đăng nhập tiếp theo.'
    : 'Quản lý ứng dụng và liên kết trên trang chủ.';
  if (state.setup) {
    $('#login h1').textContent = 'Kích hoạt quản trị';
    $('#passwordLabel').textContent = 'Mã kích hoạt';
    $('.setup').hidden = false;
    $('.setup')
      .querySelectorAll('input')
      .forEach((input) => (input.disabled = false));
    $('#login button').textContent = 'Kích hoạt và đăng nhập';
  }
  login.hidden = false;
});

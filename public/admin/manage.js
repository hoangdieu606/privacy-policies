'use strict';
const $ = (selector) => document.querySelector(selector);
const login = $('#login');
const dashboard = $('#dashboard');
const editor = $('#editor');
const form = $('#editor form');
const credentials = $('#credentials');
const field = (name) => form.elements.namedItem(name);
const imageFile = $('#choose input');
const statusBox = $('#status');
let catalog,
  current,
  upload,
  busy = false;

async function api(path, data) {
  const response = await fetch('/api/' + path, {
    method: data ? 'POST' : 'GET',
    cache: 'no-store',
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
  statusBox.textContent = text;
  statusBox.classList.toggle('error', error);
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

function draw() {
  const list = $('#apps');
  list.replaceChildren();
  $('#total').textContent = catalog.items.length + ' ứng dụng';
  catalog.items.forEach((item, i) => {
    const row = $('#row').content.firstElementChild.cloneNode(true);
    row.classList.toggle('muted', item.hidden);
    row.querySelector('h2').textContent = item.name;
    row.querySelector('a').href = item.privacy;
    row.querySelector('img').src = cover(item.art);
    row.querySelector('[data-action="visibility"]').textContent = item.hidden ? 'Hiện' : 'Ẩn';
    row.querySelector('[data-action="up"]').disabled = i === 0;
    row.querySelector('[data-action="down"]').disabled = i === catalog.items.length - 1;
    row.querySelector('.tools').onclick = (event) => {
      const action = event.target.closest('button')?.dataset.action;
      if (!action) return;
      if (action === 'edit') return run(() => edit(item));
      if (
        action === 'delete' &&
        !confirm('Xóa “' + item.name + '” khỏi danh sách? Trang Privacy đã công bố vẫn được giữ.')
      )
        return;
      run(async () => {
        catalog = await api('catalog', { action, id: item.id, revision: catalog.revision });
        draw();
        message('Đã cập nhật danh sách.');
      });
    };
    list.append(row);
  });
}

function policyMode() {
  const inline = field('mode').value === 'inline';
  $('#policyLink').hidden = inline;
  $('#policyText').hidden = !inline;
  field('privacy').required = !inline;
  field('text').required = inline;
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
  const inline = item?.privacy === '/policies/' + item?.id + '/';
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
    message('Đã lưu ứng dụng.');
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
  const state = await api('session');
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

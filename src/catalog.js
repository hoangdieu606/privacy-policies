const developer = 'https://play.google.com/store/apps/dev?id=8683815083759387091';
const entries = [
  [
    'matchstick-puzzle',
    'Matchstick',
    'Move one matchstick to solve 900 math puzzles and logic brain teasers.',
    'match',
  ],
  [
    'lotus-flame',
    'Lotus Flame',
    'Tap to fly, dodge obstacles and chase high scores across 4 difficulty levels.',
    'lotus',
  ],
  [
    'aquascape',
    'Aquascape',
    'Pick two schools and watch them swim in a full-screen virtual aquarium.',
    'fish',
  ],
  [
    'copy-paste',
    'Copy Paste',
    '1-tap copy & paste, ultra-fast lightweight notes, privacy lock & zero ads.',
    'notes',
  ],
  [
    'lich-viet',
    'Lịch Việt',
    'Xem lịch âm dương, giờ hoàng đạo, tử vi, bản đồ sao, bói Tarot và thần số học.',
    'moon',
  ],
];

const defaultWeb = (id) => id === 'lich-viet' ? 'https://iqviet.net/lich-am' : '';

export function upgradeItem(item) {
  if (item.web !== undefined) return item;
  return { ...item, play: item.play === developer ? '' : item.play, web: defaultWeb(item.id) };
}

export const initial = {
  revision: 0,
  items: entries.map(([id, name, description, art]) => ({
    id,
    name,
    description,
    art,
    privacy: '/' + id + '/',
    play: '',
    web: defaultWeb(id),
    apple: '',
    hidden: false,
  })),
};

export class FormError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

function field(value, label, max, optional = false) {
  if (typeof value !== 'string' || value.length > max || (!optional && !value.trim()))
    throw new FormError('Hãy kiểm tra ' + label + ' (tối đa ' + max + ' ký tự).');
  return value.trim();
}

function link(value, label, host) {
  const href = field(value, label, 1200);
  if (label === 'Privacy' && /^\/[a-z0-9-]+(?:\/[a-z0-9-]+)*\/?$/i.test(href)) return href;
  try {
    const url = new URL(href);
    if (
      url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      (!host || (url.host === host && url.pathname !== '/'))
    )
      return url.href;
  } catch {}
  throw new FormError('Liên kết ' + label + ' phải dùng HTTPS' + (host ? ' trên ' + host : '') + '.');
}

const reserved = new Set([
  'admin',
  'api',
  'covers',
  'policies',
  'fonts',
  'art',
  'assets',
  'index',
  'cdn-cgi',
  ...entries.map(([id]) => id),
]);

function policySlug(value) {
  const slug = field(value, 'tên đường dẫn', 80, true);
  if (slug && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))
    throw new FormError('Tên đường dẫn chỉ gồm chữ thường không dấu, số và dấu gạch ngang giữa các từ.');
  if (reserved.has(slug)) throw new FormError('Đường dẫn này đã được dùng. Hãy chọn tên khác.');
  return slug;
}

export function validate(input, id, existing, customArt) {
  const { name, description, play, apple, web = existing?.web ?? '', art, privacy, hidden } = input;
  if (
    !customArt &&
    !entries.some((item) => item[3] === art) &&
    art !== 'shapes' &&
    !(existing && existing.art === art && art.startsWith('/covers/'))
  )
    throw new FormError('Vui lòng chọn ảnh bìa.');
  if (typeof hidden !== 'boolean') throw new FormError('Trạng thái không hợp lệ.');
  const slug = input.inline ? policySlug(input.slug ?? existing?.slug ?? '') : '';
  return {
    id,
    name: field(name, 'tên ứng dụng', 80),
    description: field(description, 'mô tả', 320),
    art: customArt || art,
    hidden,
    web: web === '' ? '' : link(web, 'Web'),
    play: play === '' ? '' : link(play, 'CH Play', 'play.google.com'),
    apple: apple === '' ? '' : link(apple, 'App Store', 'apps.apple.com'),
    ...(slug ? { slug } : {}),
    privacy: input.inline
      ? slug
        ? '/' + slug + '/'
        : '/policies/' + id + '/'
      : link(privacy, 'Privacy'),
  };
}

export function policyText(value) {
  return field(value, 'nội dung chính sách', 40000);
}

export function readCover(value) {
  if (
    typeof value !== 'string' ||
    value.length > 300000 ||
    !/^data:image\/webp;base64,[A-Za-z0-9+/]+=*$/.test(value)
  )
    throw new FormError('Hãy tải lại ảnh bìa.');
  let bytes;
  try {
    bytes = atob(value.split(',')[1]);
  } catch {
    throw new FormError('Ảnh bị lỗi.');
  }
  if (!bytes.startsWith('RIFF') || bytes.slice(8, 12) !== 'WEBP')
    throw new FormError('Định dạng ảnh không hợp lệ.');
  return Uint8Array.from(bytes, (ch) => ch.charCodeAt(0));
}

// Only the order can come from the browser. Keep all stored fields, including
// the visibility of unlisted apps and references to their published policies.
export function reorder(items, ids) {
  const byId = new Map(items.map((item) => [item.id, item]));
  if (
    !Array.isArray(ids) ||
    ids.length !== items.length ||
    new Set(ids).size !== items.length ||
    !ids.every((id) => byId.has(id))
  )
    throw new FormError('Thứ tự ứng dụng không hợp lệ.');
  return ids.map((id) => byId.get(id));
}

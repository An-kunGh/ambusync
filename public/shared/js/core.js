/* =============================================================
   Utilitas bersama: format angka/waktu, ikon, badge, pemanggilan
   API, toast, modal, dan dialog konfirmasi.
   Dipakai dengan:  import { api, toast } from '/shared/js/core.js';
   ============================================================= */

export const $ = (s, root = document) => root.querySelector(s);
export const $$ = (s, root = document) => [...root.querySelectorAll(s)];

export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const num = v => Number(v ?? 0).toLocaleString('id-ID');
export const rupiah = v => (v === null || v === undefined || v === '' ? '—' : 'Rp ' + Number(v).toLocaleString('id-ID', { maximumFractionDigits: 2 }));

/* ---------- Waktu ----------
   Database mengirim waktu sebagai teks "YYYY-MM-DD HH:MM:SS" dalam WIB.
   Teks itu diformat langsung, tanpa konversi zona waktu browser. */
const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

export function formatWaktu(s) {
  if (!s) return '—';
  const [tgl, jam] = String(s).split(' ');
  const [y, m, d] = tgl.split('-');
  return `${d} ${BULAN[Number(m) - 1]} ${y}${jam ? ', ' + jam : ''} WIB`;
}

export function formatTanggalPendek(s) {
  const [, m, d] = String(s).split('-');
  return `${Number(d)} ${BULAN[Number(m) - 1]}`;
}

export function jamSaja(s) {
  return s ? String(s).split(' ')[1] || '' : '';
}

export function hariIni() {
  return new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' });
}

export function geserHari(ymd, n) {
  const t = new Date(ymd + 'T00:00:00Z');
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}

/* ---------- Ikon (SVG garis) ---------- */
const PATHS = {
  bus: '<rect x="4" y="3" width="16" height="16" rx="3"/><path d="M4 12h16M8 3v9m8-9v9M7 19v2m10-2v2"/><path d="M7 15h1m8 0h1"/>',
  home: '<path d="m3 10 9-7 9 7v11h-6v-7H9v7H3z"/>',
  route: '<circle cx="5" cy="18" r="3"/><circle cx="19" cy="6" r="3"/><path d="M8 18h4a4 4 0 0 0 4-4v-1a4 4 0 0 0-4-4H8a2 2 0 0 1 0-4h8"/>',
  stop: '<path d="M3 21h18M5 21V9h14v12M3 9l3-5h12l3 5H3m5 4h8m-8 4h8"/>',
  card: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M7 15h5"/>',
  users: '<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2M16 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5"/>',
  history: '<path d="M3 12a9 9 0 1 1 3 7M3 6v6h6m3-5v5l3 2"/>',
  chart: '<path d="M4 20V11m5 9V6m6 14v-9m5 9V3"/>',
  db: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 4 16 4 16 0V5M4 12c0 4 16 4 16 0"/>',
  swap: '<path d="M4 7h16l-4-4m4 4-4 4M20 17H4l4-4m-4 4 4 4"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
  tap: '<rect x="3" y="8" width="13" height="11" rx="2"/><path d="M6 12h5m6-6a7 7 0 0 1 4 6m-4-3a3 3 0 0 1 2 3"/>',
  in: '<path d="M10 17l5-5-5-5m5 5H3m14-9h4v18h-4"/>',
  out: '<path d="m17 17 5-5-5-5m5 5H10M7 3H3v18h4"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  right: '<path d="m9 6 6 6-6 6"/>',
  left: '<path d="m15 6-6 6 6 6"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  edit: '<path d="m4 16-1 5 5-1L20 8l-4-4zM14 6l4 4"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6m4-6v6"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 11h18"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  x: '<path d="m6 6 12 12M18 6 6 18"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v.2"/>',
  warn: '<path d="m12 3 10 18H2zM12 9v5m0 3v.2"/>',
  refresh: '<path d="M20 7a9 9 0 0 0-15-2L3 8m0-5v5h5m-4 9a9 9 0 0 0 15 2l2-3m0 5v-5h-5"/>',
  server: '<rect x="3" y="3" width="18" height="7" rx="2"/><rect x="3" y="14" width="18" height="7" rx="2"/><path d="M7 6.5h.1M7 17.5h.1M11 6.5h6m-6 11h6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  save: '<path d="M4 3h13l4 4v14H3V3h1m3 0v7h10V3M7 21v-7h10v7"/>',
  logout: '<path d="M9 3H4v18h5m5-14 5 5-5 5m5-5H9"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/>',
  filter: '<path d="M3 5h18l-7 8v6l-4 2v-8z"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4"/>',
  list: '<path d="M9 6h12M9 12h12M9 18h12M3 6h1M3 12h1M3 18h1"/>',
  arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
  trend: '<path d="m3 17 6-6 4 4 8-9m-6 0h6v6"/>',
  shield: '<path d="M12 3 3 7v6c0 5 5 8 9 9 4-1 9-4 9-9V7zM8 12l3 3 5-6"/>',
  pause: '<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>',
  play: '<path d="M7 4v16l13-8z"/>',
  terminal: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m7 9 3 3-3 3m5 0h5"/>',
  zap: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  shuffle: '<path d="M3 6h4l10 12h4m0 0-3-3m3 3-3 3M3 18h4l3-3.6M14 9.6 17 6h4m0 0-3-3m3 3-3 3"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M3 3l18 18"/><path d="M10.6 10.6a3 3 0 0 0 4.2 4.2"/><path d="M9.9 5.1A10.4 10.4 0 0 1 12 5c6.5 0 10 7 10 7a16.8 16.8 0 0 1-3.2 4.3"/><path d="M6.6 6.6A16.5 16.5 0 0 0 2 12s3.5 7 10 7a10.2 10.2 0 0 0 4.5-1"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9m-3 3 3 3m-6 0 2 2"/>',
  copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>'
};

export function icon(nama, kelas = '') {
  return `<svg class="icon ${kelas}" viewBox="0 0 24 24" aria-hidden="true">${PATHS[nama] || PATHS.info}</svg>`;
}

export function badge(teks, warna = 'blue', titik = false) {
  return `<span class="badge ${warna}">${titik ? '<span class="dot"></span>' : ''}${esc(teks)}</span>`;
}

export const badgeJenis = jenis => badge(jenis, jenis === 'MASUK' ? 'green' : 'red');
export const badgeOnline = online => badge(online ? 'Online' : 'Offline', online ? 'green' : 'red', true);
export const badgePeran = peran => peran === 'primary'
  ? badge('Primary · read/write', 'blue')
  : peran === 'replica' ? badge('Replica · read-only', 'orange') : badge('Tidak diketahui', '');

export function kosong(pesan = 'Tidak ada data yang sesuai.') {
  return `<div class="empty">${icon('list')}${esc(pesan)}</div>`;
}

export function memuat(pesan = 'Memuat data…') {
  return `<div class="loading">${esc(pesan)}</div>`;
}

export function callout(jenis, html, ikon) {
  const ic = ikon || (jenis === 'error' || jenis === 'warning' ? 'warn' : jenis === 'success' ? 'check' : 'info');
  return `<div class="callout ${jenis}">${icon(ic)}<div>${html}</div></div>`;
}

/* Chip kecil yang menunjukkan data dibaca/ditulis dari node mana. */
export function chipSumber(sumber, awalan = 'Dibaca dari') {
  if (!sumber) return '';
  const peran = sumber.peran === 'tulis' ? 'node tulis' : 'node baca';
  return `<span class="source-chip">${icon('db', 'sm')}${esc(awalan)} ${esc(sumber.label)} (${peran})</span>`;
}

/* ---------- API ---------- */
export async function api(url, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch(url, {
      method,
      credentials: 'same-origin',
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : {},
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
  } catch {
    const e = new Error('Server aplikasi tidak dapat dihubungi. Pastikan "npm run dev" masih berjalan.');
    e.status = 0;
    throw e;
  }
  if (res.status === 401 && !url.startsWith('/api/auth/login')) {
    location.assign('/auth/login/?next=' + encodeURIComponent(location.pathname + location.search));
    throw new Error('Sesi berakhir.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const e = new Error(data.error || `Permintaan gagal (HTTP ${res.status}).`);
    e.status = res.status;
    e.kode = data.kode;
    throw e;
  }
  return data;
}

/* ---------- Toast ---------- */
let timerToast;
export function toast(pesan, jenis = 'success') {
  let el = $('#toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    document.body.appendChild(el);
  }
  el.className = 'toast ' + jenis;
  el.innerHTML = icon(jenis === 'error' ? 'warn' : jenis === 'info' ? 'info' : 'check') + `<span>${esc(pesan)}</span>`;
  el.hidden = false;
  clearTimeout(timerToast);
  timerToast = setTimeout(() => { el.hidden = true; }, 4200);
}

/* ---------- Modal ---------- */
let fokusSebelum = null;
let saatTutup = null;

function lapisanModal() {
  let m = $('#modal');
  if (!m) {
    m = document.createElement('div');
    m.id = 'modal';
    m.className = 'modal-layer';
    m.hidden = true;
    document.body.appendChild(m);
    m.addEventListener('click', e => {
      if (e.target === m || e.target.closest('[data-tutup-modal]')) tutupModal();
    });
  }
  return m;
}

export function bukaModal(judul, html, { onClose } = {}) {
  const m = lapisanModal();
  fokusSebelum = document.activeElement;
  saatTutup = onClose || null;
  m.innerHTML = `<section class="modal-box" role="dialog" aria-modal="true" aria-label="${esc(judul)}">
    <div class="modal-title"><h2>${esc(judul)}</h2><button type="button" class="icon-btn" data-tutup-modal aria-label="Tutup">${icon('x')}</button></div>
    <div class="modal-body">${html}</div></section>`;
  m.hidden = false;
  document.body.style.overflow = 'hidden';
  $('input:not([type=hidden]):not([readonly]), select, textarea', m)?.focus();
  return m;
}

export function tutupModal() {
  const m = $('#modal');
  if (!m || m.hidden) return;
  m.hidden = true;
  m.innerHTML = '';
  document.body.style.overflow = '';
  if (fokusSebelum?.isConnected) fokusSebelum.focus();
  const cb = saatTutup;
  saatTutup = null;
  cb?.();
}

/* Dialog konfirmasi. Mengembalikan Promise<boolean>. */
export function konfirmasi({ judul, pesan, label = 'Lanjutkan', bahaya = true }) {
  return new Promise(resolve => {
    let dijawab = false;
    const m = bukaModal(judul, `<p>${pesan}</p><div class="form-footer">
      <button type="button" class="btn" data-tutup-modal>Batal</button>
      <button type="button" class="btn ${bahaya ? 'danger solid' : 'primary'}" data-ya>${esc(label)}</button></div>`,
      { onClose: () => { if (!dijawab) resolve(false); } });
    $('[data-ya]', m).addEventListener('click', () => { dijawab = true; tutupModal(); resolve(true); });
    $('[data-ya]', m).focus();
  });
}

document.addEventListener('keydown', e => {
  const m = $('#modal');
  if (!m || m.hidden) return;
  if (e.key === 'Escape') { tutupModal(); return; }
  if (e.key === 'Tab') {
    const f = $$('button:not([disabled]), input:not([disabled]), select:not([disabled]), a[href]', m);
    if (!f.length) return;
    const awal = f[0], akhir = f[f.length - 1];
    if (e.shiftKey && document.activeElement === awal) { e.preventDefault(); akhir.focus(); }
    else if (!e.shiftKey && document.activeElement === akhir) { e.preventDefault(); awal.focus(); }
  }
});

/* ---------- Bantuan form ---------- */
export function sibuk(tombol, aktif, teks = 'Memproses…') {
  if (!tombol) return;
  if (aktif) {
    tombol.dataset.html = tombol.innerHTML;
    tombol.disabled = true;
    tombol.textContent = teks;
  } else {
    tombol.disabled = false;
    if (tombol.dataset.html) tombol.innerHTML = tombol.dataset.html;
  }
}

export function opsi(items, nilai = '', labelKosong = null) {
  return (labelKosong !== null ? `<option value="">${esc(labelKosong)}</option>` : '') +
    items.map(([v, t]) => `<option value="${esc(v)}" ${String(v) === String(nilai) ? 'selected' : ''}>${esc(t)}</option>`).join('');
}

export function inisial(email) {
  const nama = String(email || '').split('@')[0].replace(/[^a-zA-Z0-9]+/g, ' ').trim();
  const huruf = nama.match(/[a-zA-Z]/g) || ['?'];
  const angka = nama.match(/\d/);
  return (huruf[0] + (angka ? angka[0] : huruf[1] || '')).toUpperCase();
}

export async function salin(teks) {
  try {
    await navigator.clipboard.writeText(teks);
    toast('Perintah disalin.');
  } catch {
    toast('Tidak dapat menyalin otomatis. Pilih teks lalu salin manual.', 'error');
  }
}

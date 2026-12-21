/* =============================================================
   Kerangka halaman: topbar, sidebar, navigasi bawah (operator).
   Setiap halaman cukup menulis isi <main class="main"> di HTML-nya,
   lalu memanggil pasangLayout() dari script.js.

   <body data-role="admin" data-page="dashboard">
   ============================================================= */
import { $, $$, esc, icon, api, inisial } from './core.js';

const MENU = {
  admin: [
    { grup: '', item: [['dashboard', 'Dashboard', 'home']] },
    { grup: 'Master Data', item: [
      ['manajemen-koridor', 'Manajemen Koridor', 'route'],
      ['manajemen-halte', 'Manajemen Halte', 'stop'],
      ['manajemen-kartu', 'Manajemen Kartu', 'card'],
      ['manajemen-pengguna', 'Manajemen Pengguna', 'users']
    ] },
    { grup: 'Transaksi', item: [['riwayat-tap', 'Riwayat Tap', 'history']] },
    { grup: 'Laporan', item: [['laporan-penumpang', 'Laporan Penumpang', 'chart']] },
    { grup: 'Database', item: [
      ['monitoring-database', 'Status Node', 'db'],
      ['failover', 'Failover', 'swap']
    ] },
    { grup: 'Akun', item: [['profil', 'Profil Admin', 'user']] }
  ],
  operator: [
    { grup: 'Operasional', item: [['tap-kartu', 'Tap Kartu', 'tap']] },
    { grup: 'Akun', item: [['profil', 'Profil Operator', 'user']] }
  ]
};

const LABEL_ROLE = { admin: 'Administrator', operator: 'Operator BRT' };
const href = (role, page) => `/${role}/${page}/`;

function htmlTopbar(role) {
  return `<header class="topbar">
    <button class="icon-btn menu-toggle" data-layout="menu" aria-label="Buka menu" aria-expanded="false">${icon('menu')}</button>
    <a class="brand" href="${href(role, MENU[role][0].item[0][0])}">
      <div class="brand-mark"><img src="/shared/img/favicon.png" alt="Logo amBUSync"></div>
      <div><div class="brand-name">am<span>BUS</span>ync</div><div class="brand-sub">BRT Kota Semarang</div></div>
    </a>
    <form class="top-search" id="cari-menu" role="search" autocomplete="off">
      ${icon('search', 'sm')}
      <input id="cari-menu-q" type="search" placeholder="Cari halaman atau menu…" aria-label="Cari halaman">
      <div class="search-results" id="cari-menu-hasil" hidden></div>
    </form>
    <div class="top-actions">
      <a class="account" href="${href(role, 'profil')}" aria-label="Profil">
        <div class="avatar" id="akun-inisial">—</div>
        <div><strong id="akun-email">Memuat…</strong><small>${LABEL_ROLE[role]}</small></div>
      </a>
      <button class="icon-btn" data-layout="logout" aria-label="Keluar" title="Keluar">${icon('logout')}</button>
    </div>
  </header>`;
}

function htmlSidebar(role, page) {
  const grup = MENU[role].map(g => `<div class="nav-group">
      ${g.grup ? `<div class="nav-label">${esc(g.grup)}</div>` : ''}
      ${g.item.map(([p, label, ic]) => `<a class="nav-link ${p === page ? 'active' : ''}" href="${href(role, p)}" ${p === page ? 'aria-current="page"' : ''}>${icon(ic)}${esc(label)}</a>`).join('')}
    </div>`).join('');
  return `<aside class="sidebar" aria-label="Menu utama">${grup}
    <div class="side-footer"><strong>${icon('bus', 'sm')} amBUSync</strong>
      ${role === 'admin' ? 'Mode Admin · pemantauan' : 'Mode Operator · pencatatan tap'}<br>Kelompok 3 · Database Terdistribusi
    </div></aside><div class="scrim" data-layout="tutup-menu"></div>`;
}

function htmlBottomNav(role, page) {
  if (role !== 'operator') return '';
  const item = MENU.operator.flatMap(g => g.item);
  return `<nav class="bottom-nav" aria-label="Menu operator">${item.map(([p, label, ic]) =>
    `<a class="${p === page ? 'active' : ''}" href="${href(role, p)}">${icon(ic)}<span>${esc(label.replace(' Operator', ''))}</span></a>`).join('')}</nav>`;
}

async function keluar() {
  try { await api('/api/auth/logout', { method: 'POST' }); } catch {}
  location.assign('/auth/login/');
}

function pasangPencarian(role) {
  const form = $('#cari-menu');
  const input = $('#cari-menu-q');
  const hasil = $('#cari-menu-hasil');
  const semua = MENU[role].flatMap(g => g.item);
  const cocok = q => semua.filter(([, label]) => label.toLowerCase().includes(q.toLowerCase()));

  input.addEventListener('input', () => {
    const q = input.value.trim();
    if (!q) { hasil.hidden = true; return; }
    const daftar = cocok(q);
    hasil.innerHTML = daftar.length
      ? daftar.map(([p, label, ic]) => `<a href="${href(role, p)}">${icon(ic, 'sm')}${esc(label)}</a>`).join('')
      : '<p>Menu tidak ditemukan.</p>';
    hasil.hidden = false;
  });
  form.addEventListener('submit', e => {
    e.preventDefault();
    const pertama = cocok(input.value.trim())[0];
    if (pertama && input.value.trim()) location.assign(href(role, pertama[0]));
  });
  document.addEventListener('click', e => {
    if (!e.target.closest('#cari-menu')) hasil.hidden = true;
  });
}

/**
 * Memasang kerangka halaman dan memastikan pengguna login dengan role yang sesuai.
 * @returns {Promise<{id:string,email:string,role:string}>}
 */
export async function pasangLayout() {
  const role = document.body.dataset.role;
  const page = document.body.dataset.page;
  document.body.classList.add(role);
  document.body.insertAdjacentHTML('afterbegin', htmlTopbar(role) + htmlSidebar(role, page));
  document.body.insertAdjacentHTML('beforeend', htmlBottomNav(role, page));

  document.addEventListener('click', e => {
    const b = e.target.closest('[data-layout]');
    if (!b) return;
    const aksi = b.dataset.layout;
    if (aksi === 'logout') keluar();
    if (aksi === 'menu' || aksi === 'tutup-menu') {
      const buka = aksi === 'menu' && !$('.sidebar').classList.contains('open');
      $('.sidebar').classList.toggle('open', buka);
      $('.scrim').classList.toggle('open', buka);
      $('.menu-toggle').setAttribute('aria-expanded', String(buka));
    }
  });
  pasangPencarian(role);

  // Halaman yang dipulihkan dari cache tombol Back dimuat ulang agar datanya terbaru.
  window.addEventListener('pageshow', e => { if (e.persisted) location.reload(); });

  const { user, beranda } = await api('/api/auth/me');
  if (user.role !== role) {
    location.replace(beranda);
    throw new Error('Role tidak sesuai.');
  }
  $('#akun-inisial').textContent = inisial(user.email);
  $('#akun-email').textContent = user.email;
  $$('[data-isi="email-pengguna"]').forEach(el => { el.textContent = user.email; });
  return user;
}

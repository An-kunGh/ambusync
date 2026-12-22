/* =============================================================
   Grafik SVG sederhana tanpa library: garis, batang, dan hero.
   ============================================================= */
import { esc, num, kosong } from './core.js';

/* data: [{ label, nilai }] */
export function grafikGaris(data, { judul = 'Grafik jumlah tap', interaktif = false } = {}) {
  if (!data.length) return kosong();
  const W = 600, H = 225, L = 43, R = 12, T = 15, B = 31;
  const puncak = Math.max(4, Math.ceil(Math.max(...data.map(d => d.nilai), 0) / 4) * 4);
  const x = i => L + (W - L - R) * i / Math.max(1, data.length - 1);
  const y = v => H - B - v / puncak * (H - T - B);
  const titik = data.map((d, i) => `${x(i)},${y(d.nilai)}`).join(' ');
  const langkahLabel = Math.ceil(data.length / 8);
  const id = 'area-' + Math.random().toString(36).slice(2, 8);
  return `<svg class="chart ${interaktif ? 'interaktif' : ''}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(judul)}">
    <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#4b8aff" stop-opacity=".27"/><stop offset="1" stop-color="#4b8aff" stop-opacity=".03"/></linearGradient></defs>
    ${Array.from({ length: 5 }, (_, i) => {
      const v = puncak * i / 4;
      return `<line class="grid-line" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 9}" y="${y(v) + 3}" text-anchor="end">${num(v)}</text>`;
    }).join('')}
    <polygon points="${L},${H - B} ${titik} ${x(data.length - 1)},${H - B}" fill="url(#${id})"/>
    <polyline points="${titik}" stroke="#2465f5" stroke-width="2.5" fill="none" stroke-linejoin="round"/>
    ${data.map((d, i) => {
      const cx = x(i), cy = y(d.nilai);
      const label = i === data.length - 1 || (i % langkahLabel === 0 && data.length - 1 - i >= langkahLabel)
        ? `<text x="${cx}" y="${H - 8}" text-anchor="${i === 0 ? 'start' : i === data.length - 1 ? 'end' : 'middle'}">${esc(d.label)}</text>` : '';
      if (!interaktif) {
        return `<circle cx="${cx}" cy="${cy}" r="3.5" fill="#fff" stroke="#2465f5" stroke-width="2"><title>${esc(d.label)}: ${num(d.nilai)} tap</title></circle>${label}`;
      }
      return `<g class="titik-klik" data-idx="${i}" role="button" tabindex="0" aria-label="Detail ${esc(d.label)}: ${num(d.nilai)} tap">
        <title>${esc(d.label)}: ${num(d.nilai)} tap (klik untuk detail)</title>
        <circle class="titik-hit" cx="${cx}" cy="${cy}" r="14" fill="transparent"/>
        <circle class="titik-dot" cx="${cx}" cy="${cy}" r="4.2" fill="#fff" stroke="#2465f5" stroke-width="2.2"/>
      </g>${label}`;
    }).join('')}
  </svg>`;
}

/* data: [{ label, nilai }] */
export function grafikBatang(data, { batas = 8, warna = '', interaktif = false } = {}) {
  if (!data.length) return kosong();
  const maks = Math.max(1, ...data.map(d => d.nilai));
  return `<div class="bar-list">${data.slice(0, batas).map((d, i) => {
    const attr = interaktif ? `data-idx="${i}" role="button" tabindex="0" title="Klik untuk detail ${esc(d.label)}"` : '';
    return `<div class="bar-item ${interaktif ? 'klik' : ''}" ${attr}>
      <span class="bar-name" title="${esc(d.label)}">${esc(d.label)}</span>
      <div class="bar-track"><div class="bar-fill ${warna}" style="width:${d.nilai / maks * 100}%"></div></div>
      <strong>${num(d.nilai)}</strong></div>`;
  }).join('')}</div>`;
}

export function hero(judul, deskripsi, aksi = '') {
  return `<section class="hero"><div class="hero-content"><h2>${esc(judul)}</h2><p>${esc(deskripsi)}</p>${aksi}</div>
  <svg class="hero-art" viewBox="0 0 450 160" preserveAspectRatio="xMaxYMax meet" aria-hidden="true">
    <g fill="#a8cfff" opacity=".24"><path d="M0 150V72h25v78m9 0V44h42v106m12 0V92h32v58m12 0V29h36v121m11 0V61h47v89m9 0V79h28v71m9 0V35h42v115m10 0V66h42v84m8 0V92h38v58m13 0V50h29v100"/></g>
    <path d="M0 143Q120 125 245 139T450 125V160H0" fill="#123fa8" opacity=".38"/>
    <g transform="translate(205 38)"><path d="M107 14h109l15 10H98z" fill="#123e99"/><path d="M110 25v80m110-80v80M120 35h90v50h-90z" stroke="#c5ddff" stroke-width="4" fill="#92bdff" fill-opacity=".24"/><path d="M135 84h65v7h-65m8 0v14m47-14v14" stroke="#163f9b" stroke-width="4"/></g>
    <g transform="translate(90 66)"><path d="M13 4h170q18 0 23 20l8 39q1 13-16 13H14Q2 76 2 64V19Q2 4 13 4" fill="#fff"/><path d="M12 13h157v32H12z" fill="#194eaa"/><path d="M175 13h9q11 2 14 16l5 16h-28z" fill="#194eaa"/><path d="M52 13v32m42-32v32m44-32v32" stroke="#e0ecff" stroke-width="3"/><path d="M2 52h212v14H2z" fill="#2c79fb"/><path d="M14 76h184" stroke="#d8e4ff" stroke-width="5"/><circle cx="42" cy="75" r="13" fill="#182d5a"/><circle cx="42" cy="75" r="6" fill="#b9d2ff"/><circle cx="171" cy="75" r="13" fill="#182d5a"/><circle cx="171" cy="75" r="6" fill="#b9d2ff"/><path d="M204 50h8v6h-8" fill="#ffd77a"/><text x="103" y="63" font-size="10" fill="white" font-weight="bold" text-anchor="middle">amBUSync</text></g>
  </svg></section>`;
}

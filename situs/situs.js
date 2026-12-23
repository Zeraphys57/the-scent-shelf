import { BUSUR, saatTiba } from './kabut.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const akar = document.documentElement;
akar.classList.add('js');
const tenang = matchMedia('(prefers-reduced-motion: reduce)');
const batas = (x, a, b) => Math.min(Math.max(x, a), b);

/* ---------- isi dari toko.js ---------- */
const { nama, whatsapp, harga } = window.TOKO;
document.title = `${nama}: turn it first, then choose`;
for (const el of $$('[data-toko]')) el.textContent = nama;
for (const el of $$('[data-harga]')) el.textContent = harga[el.dataset.harga];
for (const el of $$('[data-pesan]')) {
  const produk = el.dataset.pesan;
  const pesan = produk ? `Hi ${nama}, I’d like to order ${produk}. Is it in stock?` : `Hi ${nama}, I have a question about your perfumes.`;
  el.href = `https://wa.me/${whatsapp}?text=${encodeURIComponent(pesan)}`;
  el.target = '_blank';
  el.rel = 'noopener';
}

/* ---------- panggung ---------- */
const panggung = $('.panggung'), layar = $('.layar');
const dunia = $$('.dunia').map((el) => ({
  el, slug: el.dataset.slug, foto: $('.dunia__foto', el), teks: $('.dunia__teks', el), pegangan: $('.putar', el),
  // Tulisannya berganti per kelompok: merek, nama, aroma, pesanan, ajakan memutar.
  tulisan: [...$$('.judul > span', el), $('.dunia__info', el), $('.dunia__pesan', el), $('.sisi', el)].map((e) => ({ el: e, kotak: null })), sudut: 0, laju: 0, tuju: 0, gulir: 0, luncur: null, tampak: 0,
}));
const tegak = matchMedia('(max-aspect-ratio: 4/5)');
let botol = null, letakBotol = null, format = '', W = 0, H = 0, bingkai = 0, dipegang = null, terakhir = 0, sibuk = -1e4;

const minta = () => { bingkai ||= requestAnimationFrame(gambar); };

/* ---------- pergantian dunia ---------- */
// Guliran hanya menentukan tujuannya. Pergantiannya sendiri mengejar tujuan itu dengan lajunya sendiri, jadi roda tetikus yang
// melompat 100 piksel sama mulusnya dengan jari, dan berhenti di tengah selalu diselesaikan ke salah satu dunia.
// dasar: dunia yang tampil. atas: dunia yang datang, atau -1. maju: 0 hanya dasar, 1 hanya atas.
let dasar = -1, atas = -1, maju = 0, lajuMaju = 0, jangkar = null, luar = false, sejakGanti = 0, pakaiKabut = false;
let waktuTulisan = [], tengahBotol = 0.5;
// kabut: kanvas WebGL dari botol.js. tirai: gambar terakhirnya, yang menutup sebentar selagi halaman melukis dunia barunya.
let kabut = null, waktuTirai = 0;
const tirai = document.createElement('canvas'), xTirai = tirai.getContext('2d');
tirai.className = 'tirai nyala';
layar.prepend(tirai);
// Lapisan tembus pandang yang pertama membuat kartu grafis menyusun shader 30 ms: sekarang, selagi memuat, bukan saat tulisannya
// memudar di tengah pergantian. Isinya nyaris bening.
xTirai.fillStyle = 'rgb(0 0 0 / 0.004)';
xTirai.fillRect(0, 0, 300, 150);
waktuTirai = setTimeout(() => tirai.classList.remove('nyala'), 300);

// Di mana guliran berada: 0..4, dengan jeda di tiap dunia.
function letak() {
  const langkah = (panggung.offsetHeight - layar.offsetHeight) / (dunia.length - 1);
  const t = batas((scrollY - panggung.offsetTop) / langkah, 0, dunia.length - 1), i = Math.min(Math.floor(t), dunia.length - 2);
  return i + batas((t - i - 0.225) / 0.55, 0, 1);
}
// Sama, tetapi berhenti di tengah berarti pergi ke dunia yang terdekat. Sesudah itu guliran dihitung
// dari tempat berhentinya (jangkar), supaya gerakan berikutnya tidak membuatnya melompat balik.
function tujuan(kini) {
  const g = letak();
  let m = g;
  if (jangkar) {
    const { dari, ke } = jangkar, arah = Math.sign(dari - ke), ujung = ke + arah;
    if ((g - ke) * arah <= 0 || (g - ujung) * arah >= 0) jangkar = null;
    else m = (g - dari) * arah <= 0 ? ke : ke + arah * (g - dari) / (ujung - dari);
  }
  if (m % 1 && kini - sibuk > 200) {
    jangkar = { dari: g, ke: batas(Math.round(m), Math.floor(g), Math.ceil(g)) };
    m = jangkar.ke;
  }
  return m;
}
const utama = () => dunia[atas >= 0 && maju > tengahBotol ? atas : dasar];

function mulaiGanti(ke, kini) {
  atas = ke; maju = lajuMaju = 0; sejakGanti = kini; pakaiKabut = false;
  akar.classList.add('sudah-buka'); // animasi pembuka judulnya jangan terulang
  tirai.width = 0;
  if (Math.abs(ke - dasar) > 1) botol?.lihat(ke, dasar);
  const arah = Math.sign(ke - dasar);
  for (const [i, dari] of [[dasar, -arah], [ke, arah]]) dunia[i].ikut = !tenang.matches && !!botol?.kabutBisa() && botol.busurSiap(i, dari);
  hitungWaktu();
  susunDunia();
}
function selesaiGanti(ke) {
  const datang = ke === atas;
  tirai.width = 0;
  if (datang && pakaiKabut) {
    botol.gambar(ke, dunia[ke].tampak - dunia[ke].gulir, 0, false, terakhir, 0.016, true); // sudut diamnya, bukan sudut bingkai sebelumnya
    botol.kabut(ke, 1, terakhir / 1000, pusat, xTirai);
    tirai.classList.add('nyala');
    clearTimeout(waktuTirai);
    waktuTirai = setTimeout(() => tirai.classList.remove('nyala'), 90);
  }
  kabut?.classList.remove('nyala');
  dasar = ke; atas = -1; maju = lajuMaju = 0;
  if (dipegang && dipegang.d !== dunia[ke]) { dipegang.d.laju = 0; dipegang = null; layar.classList.remove('pegang'); } // yang dipegang sudah pergi
  for (const d of dunia) d.gulir = 0;
  botol?.lihat(ke);
  susunDunia();
}
function susunDunia() {
  dunia.forEach((d, i) => {
    d.tampil = i === dasar || i === atas;
    d.el.classList.toggle('tampil', d.tampil);
    d.el.classList.toggle('datang', i === atas);
    d.foto.style.opacity = '';
    if (i === atas) d.foto.style.visibility = 'hidden'; else d.foto.style.visibility = '';
  });
  layar.classList.toggle('ganti', atas >= 0);
  tulis();
}
// Pegas teredam kritis: mulai dan berhenti tanpa sentakan, dan tidak pernah kelewatan.
function kejar(ke, dt) {
  const kuat = jangkar ? 7 : 13, selisih = maju - ke, c = lajuMaju + kuat * selisih, sisa = Math.exp(-kuat * dt), awal = maju, paling = 1.5 * dt;
  maju = ke + (selisih + c * dt) * sisa;
  lajuMaju = (lajuMaju - kuat * c * dt) * sisa;
  if (Math.abs(maju - awal) > paling) { lajuMaju = Math.sign(maju - awal) * 1.5; maju = awal + lajuMaju * dt; }
  maju = batas(maju, 0, 1);
}

// Tulisan lama pergi sebelum kabut mencapainya, dan tulisan baru datang sesudah kabutnya lewat dan botol barunya terlihat.
// Keduanya tidak pernah tampil bersama, jadi tombolnya selalu milik botol yang ada di layar.
const titikSemprot = () => { const d = dunia[dasar], k = letakBotol?.[d.slug][format]; return k ? [0.5, ((k.putar ? k.putar.kotak[1] : k.tinggi * 0.25) + k.tinggi * 0.055) * d.skala / H - d.geserY / H] : [0.5, 0.3]; };
let pusat = [0.5, 0.3];
function hitungWaktu() {
  pusat = titikSemprot();
  const tiba = (x, y) => (!tenang.matches && botol?.kabutBisa() ? saatTiba([x / W, y / H], pusat, W / H) : 0.5);
  tengahBotol = tiba(W * 0.5, (pusat[1] * H + (tegak.matches ? 0.6 : 0.8) * H) / 2);
  waktuTulisan = dunia[dasar].tulisan.map((_, i) => {
    const k = [dunia[dasar].tulisan[i].kotak, dunia[atas].tulisan[i].kotak], dekat = Math.min(...k.map((r) => tiba(batas(W / 2, r.kiri, r.kanan), batas(pusat[1] * H, r.atas, r.bawah))));
    const pusatnya = Math.max(...k.map((r) => tiba((r.kiri + r.kanan) / 2, (r.atas + r.bawah) / 2)));
    return { pergi: batas(Math.min(dekat, tengahBotol), 0.16, 0.5), datang: batas(Math.max(pusatnya, tengahBotol + 0.06), 0.5, 0.8) };
  });
  if (tegak.matches) { // di HP semua yang di bawah botol berganti bersama: barisnya bisa berbeda tinggi antar parfum
    const bawah = waktuTulisan.slice(1), sama = { pergi: Math.min(...bawah.map((x) => x.pergi)), datang: Math.min(Math.max(...bawah.map((x) => x.datang)), 0.74) };
    waktuTulisan = [waktuTulisan[0], ...bawah.map(() => sama)];
  }
}
const lembut = (x, a, b) => { const t = batas((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function tulis() {
  for (const [i, d] of dunia.entries()) d.tulisan.forEach(({ el }, n) => {
    if (atas < 0 || !d.tampil) return void el.removeAttribute('style');
    const { pergi, datang } = waktuTulisan[n], ada = i === dasar ? 1 - lembut(maju, pergi - 0.15, pergi) : lembut(maju, datang, datang + 0.18);
    // Terdorong menjauhi semprotannya, lalu yang baru menyusul dari arah botol.
    const jauh = tenang.matches ? 0 : (i === dasar ? 1 - ada : ada - 1) * (tegak.matches ? 10 : 26), sumbu = tegak.matches ? [0, n ? 1 : -1] : n === 0 || n === 2 ? [-1, 0] : n === 4 ? [0, 1] : [1, 0];
    el.style.setProperty('--ada', ada.toFixed(3));
    // Di piksel layar yang utuh: di pecahannya kartu grafis butuh shader lain lagi.
    const utuh = (x) => `${Math.round(x * jauh * devicePixelRatio) / devicePixelRatio}px`;
    el.style.translate = `${utuh(sumbu[0])} ${utuh(sumbu[1])}`;
    el.style.visibility = ada < 0.01 ? 'hidden' : '';
    el.style.pointerEvents = ada < 0.6 ? 'none' : '';
  });
}

function gambar(kini) {
  bingkai = 0;
  if (!W) return; // belum diukur; ukur() memanggil ini lagi
  if (scrollY >= panggung.offsetTop + panggung.offsetHeight) { luar = true; return; } // panggungnya sudah lewat
  const jeda = (kini - terakhir) / 1000, dt = jeda > 0.1 ? 0.016 : Math.min(jeda, 0.05);
  terakhir = kini;
  const m = tujuan(kini);
  // Baru dibuka, atau datang dari luar panggung lewat tautan: langsung dunia yang diminta, tanpa pergantian.
  if (dasar < 0 || ((luar || (atas < 0 && document.readyState !== 'complete')) && Math.abs(m - dasar) >= 1)) { atas = -1; selesaiGanti(Math.round(m)); }
  luar = false;
  if (atas < 0 && Math.abs(m - dasar) > 1e-3) mulaiGanti(Math.abs(m - dasar) <= 1 ? dasar + Math.sign(m - dasar) : Math.round(m), kini);
  if (atas >= 0) {
    // Kabut menunggu fotonya sebentar; kalau tetap belum ada, dunianya dipudarkan biasa.
    const bisa = !tenang.matches && !!botol?.kabutBisa(), siap = bisa && botol.kabutSiap(atas);
    if (siap && maju === 0) pakaiKabut = true;
    const jauh = Math.abs(atas - dasar) > 1, ke = jauh ? +(Math.abs(m - atas) < Math.abs(m - dasar)) : batas((m - dasar) / (atas - dasar), 0, 1);
    kejar(bisa && !pakaiKabut && kini - sejakGanti < 500 ? 0 : ke, dt);
    if (pakaiKabut && !siap) { pakaiKabut = false; selesaiGanti(maju > tengahBotol ? atas : dasar); } // WebGL dicabut, atau layarnya berubah ukuran
    else if (ke === 1 && maju > 0.9985) selesaiGanti(atas);
    else if (ke === 0 && maju < 0.0015 && (kini - sejakGanti > 60)) selesaiGanti(dasar);
    else tulis();
  }
  const arah = Math.sign(atas - dasar), berganti = atas >= 0;
  if (berganti && !pakaiKabut) { dunia[atas].foto.style.visibility = ''; dunia[atas].foto.style.opacity = lembut(maju, 0.1, 0.9).toFixed(3); }
  if (!botol) { if (berganti || m % 1) minta(); return; }

  let lagi = berganti || !!(m % 1);
  dunia.forEach((d, i) => {
    const ditahan = dipegang?.d === d;
    if (ditahan && kini - dipegang.t > 60) d.laju = 0; // jarinya diam
    // Makin pelan jarinya makin dihaluskan, supaya langkah satu piksel tidak terlihat. Tertinggalnya tidak pernah lebih dari 1 derajat.
    if (ditahan) d.sudut = tenang.matches ? d.tuju : d.tuju + (d.sudut - d.tuju) * Math.exp(-(30 + Math.abs(d.laju)) * dt);
    else if (d.luncur) putarkan(d, dt);
    if (!d.siap && botol.bisaDiputar(i)) { d.siap = true; d.el.classList.add('siap'); }
    const buka = i === 0 ? pembuka(d, kini) : 0;
    // Selama kabutnya lewat, botol lama dan botol baru berputar searah dengan laju yang sama.
    const lama = d.tampak;
    d.gulir = berganti && pakaiKabut && d.ikut && d.tampil ? arah * BUSUR * (i === dasar ? maju : maju - 1) : 0;
    d.tampak = d.sudut + buka + d.gulir;
    if (!d.tampil) return;
    // Saat tidak ada yang bergerak, botolnya berhenti tepat di satu gambar.
    const n = botol.langkah(i), henti = Math.round(d.tampak / n) * n;
    let diam = !berganti && !ditahan && !d.luncur && !(i === 0 && mulaiPembuka && !pembukaSelesai) && kini - sibuk > 120;
    if (diam && Math.abs(henti - d.tampak) > 1e-4) { luncur(d, 0); diam = !d.luncur; }
    if (diam) d.tampak = henti;
    const laju = ditahan ? d.laju : dt ? (d.tampak - lama) / dt : 0;
    if (botol.gambar(i, d.tampak, Math.abs(laju) > 2000 ? 0 : laju, diam, kini, dt || 0.016, i === atas && pakaiKabut) || !diam) lagi = true;
    if (d === utama() && d.siap) keterangan(d, d.luncur?.tombol ? d.tampak + d.luncur.ke - d.sudut : d.tampak);
  });
  if (berganti && pakaiKabut) { botol.kabut(atas, maju, kini / 1000, pusat); kabut.classList.add('nyala'); }
  if (lagi) minta();
}

// Sudut berhentinya sudah ditentukan sejak dilepas: kelipatan 3 derajat terdekat dari perkiraan lajunya. Kurvanya mulai dengan
// laju saat itu dan berakhir tanpa laju maupun percepatan, jadi botolnya tidak ditarik di akhir.
function luncur(d, laju, tombol = 0) {
  const n = botol.langkah(dunia.indexOf(d)), lain = d.tampak - d.sudut; // bagian dari guliran
  let ke = tombol ? (d.luncur?.ke ?? d.sudut) + tombol : Math.round((d.tampak + laju / 3.2) / n) * n - lain;
  // Dengan laju awal ini, kurvanya paling lama 4 x jarak / laju. Lebih lama dari itu botolnya kelewatan lalu mundur.
  if (!tombol && Math.abs(laju) > 2 && 4 * (ke - d.sudut) / laju < 0.35) ke += Math.sign(laju) * n;
  // Tombol bisa memajukan sudut berhentinya atau membalik arahnya: lajunya diturunkan sampai cukup berhenti dalam 0,15 detik.
  if (tombol) { const paling = 4 * (ke - d.sudut) / 0.15; laju = paling * laju > 0 ? Math.sign(laju) * Math.min(Math.abs(laju), Math.abs(paling)) : 0; }
  d.laju = laju;
  const cukup = Math.abs(4 * (ke - d.sudut) / laju), lama = Math.abs(laju) > 2 ? Math.min(cukup, tombol ? 0.45 : 1.6) : 0.45;
  d.luncur = laju || Math.abs(ke - d.sudut) > 1e-4 ? { dari: d.sudut, ke, laju, lama, t: 0, tombol } : null;
  if (tenang.matches && d.luncur) putarkan(d, lama);
}
function putarkan(d, dt) {
  const l = d.luncur, u = Math.min((l.t += dt) / l.lama, 1), jarak = l.ke - l.dari, k = l.laju * l.lama - 3 * jarak, sisa = (1 - u) ** 3;
  d.sudut = l.ke + sisa * (k * u - jarak);
  d.laju = (sisa * k - 3 * (1 - u) ** 2 * (k * u - jarak)) / l.lama;
  if (u === 1) { d.luncur = null; d.laju = 0; }
}

// Botol pertama berputar satu kali penuh, supaya terlihat bahwa ia bisa diputar. Dilewati kalau gambarnya lama datang atau
// orangnya sudah mulai sendiri, dan berhenti begitu dipegang.
let mulaiPembuka = 0, sudutPembuka = 0, pembukaSelesai = tenang.matches;
function pembuka(d, kini) {
  if (pembukaSelesai || (!mulaiPembuka && !botol.lengkap(0))) return 0;
  if (mulaiPembuka ? !botol.halus(0) : (kini > 8000 || scrollY > 0 || d.sudut)) { pembukaSelesai = true; return 0; }
  mulaiPembuka ||= kini;
  const x = Math.min((kini - mulaiPembuka) / 3000, 1), sudut = 180 * (1 - Math.cos(Math.PI * x));
  sudutPembuka = d.tampil ? sudut : 0; // digulir pergi: botolnya menunggu menghadap depan
  if (x < 1 && d.tampil) return sudut;
  akhiriPembuka();
  return 0;
}
// Dipanggil sebelum botolnya dipegang atau diputar dengan tombol: sudut terakhirnya menjadi milik botolnya.
function akhiriPembuka() {
  if (!pembukaSelesai) dunia[0].sudut += sudutPembuka;
  pembukaSelesai = true;
}

function keterangan(d, sudut) {
  const s = Math.abs(((sudut % 360) + 540) % 360 - 180);
  d.pegangan.setAttribute('aria-valuenow', ((Math.round(sudut) % 360) + 360) % 360);
  d.pegangan.setAttribute('aria-valuetext', s < 50 ? 'Front' : s < 130 ? 'Side' : 'Back');
}

function ukur() {
  W = layar.clientWidth; H = layar.clientHeight;
  if (!W || !H) return;
  if (format !== (format = tegak.matches ? 'tegak' : 'lebar')) for (const d of dunia) { d.siap = d.ikut = false; d.el.classList.remove('siap'); } // gambarnya dimuat ulang
  layar.classList.add('ukur');
  const puncak = layar.getBoundingClientRect().top;
  for (const b of dunia.flatMap((d) => d.tulisan)) {
    const k = b.el.getBoundingClientRect();
    b.kotak = { kiri: k.left, kanan: k.right, atas: k.top - puncak, bawah: k.bottom - puncak };
  }
  // Di layar tegak, alas botol berdiri tepat di atas blok teks bawah.
  const alas = tegak.matches ? (Math.min(...dunia.map((d) => $('.sisi', d.el).getBoundingClientRect().top)) - puncak - 14) / H : 0.8;
  layar.classList.remove('ukur');
  if (letakBotol) {
    // Foto menutup layar seperti object-fit: cover; potongan botolnya ditaruh dengan hitungan yang sama.
    const geserX = [], geserY = [], skala = [];
    for (const [i, d] of dunia.entries()) {
      const k = letakBotol[d.slug][format], s = Math.max(W / k.lebar, H / k.tinggi), lebih = k.tinggi * s - H;
      const y = batas(k.alas * k.tinggi * s - alas * H, 0, Math.max(lebih, 0));
      d.skala = s; d.geserY = y;
      skala[i] = s; geserX[i] = (k.lebar * s - W) / 2; geserY[i] = y;
      d.foto.style.setProperty('--potong', lebih < 1 ? '50%' : `${(y / lebih) * 100}%`);
    }
    botol?.ukur(format, Math.min(devicePixelRatio, 3), geserX, geserY, skala, W, H);
  }
  if (atas >= 0) hitungWaktu();
  minta();
}

function pasangPutar() {
  layar.addEventListener('pointerdown', (e) => {
    const d = utama();
    if (!e.isPrimary || e.button || e.target.closest('a') || !d.siap) return;
    dipegang = { d, id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, geser: e.pointerType === 'mouse' };
    akhiriPembuka();
    tirai.width = 0; // yang masih memudar jangan membayangi putarannya
    Object.assign(d, { laju: 0, tuju: d.sudut, luncur: null });
    layar.setPointerCapture(e.pointerId);
    layar.classList.add('pegang');
  });
  layar.addEventListener('pointermove', (e) => {
    if (dipegang?.id !== e.pointerId) return;
    if (!dipegang.geser) { // jari yang sedang menggulir jangan ikut memutar botol
      const x = Math.abs(e.clientX - dipegang.x);
      if (x < 6 || x < Math.abs(e.clientY - dipegang.y)) return;
      Object.assign(dipegang, { geser: true, x: e.clientX, t: e.timeStamp });
    }
    const dx = e.clientX - dipegang.x, dt = Math.max(e.timeStamp - dipegang.t, 1);
    if (!dx) return;
    // Satu usapan selebar layar HP memutar botol sedikit lebih dari setengah putaran.
    const beda = dx * batas(220 / W, 0.28, 0.6);
    dipegang.d.tuju += beda;
    dipegang.d.laju = dipegang.d.laju * 0.6 + (beda / dt) * 1000 * 0.4;
    dipegang.x = e.clientX; dipegang.t = e.timeStamp;
    botol.diputar(dunia.indexOf(dipegang.d));
    akar.classList.add('sudah-diputar');
    minta();
  });
  const lepas = (e) => {
    if (dipegang?.id !== e.pointerId) return;
    const { d, t } = dipegang;
    dipegang = null;
    if (d.tampil) luncur(d, e.type === 'pointercancel' || e.timeStamp - t > 90 || tenang.matches ? 0 : d.laju);
    layar.classList.remove('pegang');
    minta();
  };
  layar.addEventListener('pointerup', lepas);
  layar.addEventListener('pointercancel', lepas);
  layar.addEventListener('lostpointercapture', lepas);

  for (const [i, d] of dunia.entries()) {
    if (!botol.ada(i)) continue;
    const p = d.pegangan;
    p.tabIndex = 0;
    p.setAttribute('role', 'slider');
    p.setAttribute('aria-label', `Turn the ${p.dataset.nama} bottle`);
    p.setAttribute('aria-valuemin', 0);
    p.setAttribute('aria-valuemax', 359);
    p.setAttribute('aria-valuenow', 0);
    p.setAttribute('aria-valuetext', 'Front');
    p.addEventListener('keydown', (e) => {
      const arah = { ArrowLeft: -15, ArrowRight: 15 }[e.key];
      if (!arah || !d.siap || d !== utama()) return;
      e.preventDefault();
      tirai.width = 0;
      akhiriPembuka();
      luncur(d, d.laju, arah);
      botol.diputar(i);
      akar.classList.add('sudah-diputar');
      minta();
    });
  }
}

async function mulaiPutar() {
  if (!window.createImageBitmap) return;
  const [{ buatPutar }, k] = await Promise.all([import('./botol.js'), fetch('aset/putar/letak.json').then((r) => r.json())]);
  letakBotol = k;
  botol = buatPutar(dunia, k, minta);
  if (dasar >= 0) botol.lihat(dasar);
  kabut = botol.kanvas;
  kabut.className = 'kabut';
  tirai.before(kabut);
  pasangPutar();
  akar.classList.add('bisa-putar');
  ukur();
}

addEventListener('scroll', () => {
  sibuk = performance.now();
  minta();
}, { passive: true });
new ResizeObserver(ukur).observe(layar);
addEventListener('load', () => { for (const d of dunia) $('img', d.foto).loading = 'eager'; }); // foto dunia lain siap sebelum digulir
minta();
mulaiPutar().catch((e) => { botol = null; console.error('Botol tidak bisa diputar, foto tetap tampil:', e); });

/* ---------- masuknya isi tiap bagian ---------- */
const masuk = new IntersectionObserver((es) => {
  for (const e of es) if (e.isIntersecting) { e.target.classList.add('masuk'); masuk.unobserve(e.target); }
}, { rootMargin: '0px 0px -8% 0px' });
for (const el of $$('[data-muncul]')) masuk.observe(el);

/* ---------- koleksi: film mengikuti parfum yang sedang dibaca ---------- */
const film = Object.fromEntries($$('.koleksi__film video').map((v) => [v.dataset.slug, v]));
// Di layar lebar film bertumpuk di satu kolom yang diam; di layar kecil tiap film duduk di atas teksnya.
const kecil = matchMedia('(max-width: 48rem)');
const susunFilm = () => { for (const el of $$('.parfum')) (kecil.matches ? el : $('.koleksi__film')).prepend(film[el.dataset.slug]); };
kecil.addEventListener('change', () => { susunFilm(); setel(); });
susunFilm();
let aktif = film.aventus, terlihat = false;
const setel = () => { for (const v of Object.values(film)) v === aktif && terlihat && !tenang.matches ? v.play().catch(() => {}) : v.pause(); };
const pengamat = new IntersectionObserver(() => {
  const lewat = $$('.parfum').filter((el) => el.getBoundingClientRect().top < innerHeight * 0.46);
  aktif = film[(lewat.pop() ?? $('.parfum')).dataset.slug];
  for (const v of Object.values(film)) v.classList.toggle('nyala', v === aktif);
  setel();
}, { rootMargin: '-45% 0px -54% 0px' });
for (const el of $$('.parfum')) pengamat.observe(el);
// Di parfum terakhir, koleksinya sudah menyentuh tepi bawah layar: menyiapkan film saat itu menahan kartu grafis 25 ms di tengah kabutnya.
new IntersectionObserver((es) => { terlihat = es[es.length - 1].isIntersecting; setel(); }, { rootMargin: '0px 0px -10% 0px' }).observe($('.koleksi'));
document.addEventListener('visibilitychange', () => { if (!document.hidden) setel(); }); // sepulang dari WhatsApp, HP membiarkan film berhenti

removeEventListener('error', tanpaSkrip); // sudah berjalan sampai akhir: kesalahan kecil sesudah ini tidak mematikan tata letaknya

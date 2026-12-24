// Botol dari render Blender: satu gambar tiap 3 atau 1,5 derajat, sudah lengkap dengan bayangan dan pantulannya, ditempel
// tepat di atas foto dunianya. Di antara dua sudut pikselnya digeser oleh alir.js. Kalau itu tidak bisa (tanpa WebGL2, atau
// gambarnya belum terurai), yang tampil adalah sudut terdekat, tidak pernah dua sudut dibaurkan: tulisannya jadi dobel.
// Di sudut tempat botolnya berhenti dipakai gambar tajam.
// Sudut gambar gerak ditulis dalam sepersepuluh derajat: 15 = 1,5 derajat.
import { buatPelukis } from './alir.js';
import { BUSUR } from './kabut.js';

const TEPI = 0.04; // lebar tepi yang memudar ke foto, bagian dari sisi pendek; sama dengan di alat/siapkan-putar.py
const UNDUH = 6; // unduhan sekaligus
const URAI = Math.min(navigator.hardwareConcurrency || 4, 8); // penguraian sekaligus
const HEMAT = !!navigator.connection?.saveData;
const HP = matchMedia('(pointer: coarse)'); // juga saat HP-nya direbahkan dan memakai format lebar

// Mengecilkan gambar di halaman sendiri menyendatkannya 17 ms, di HP lambat 100 ms. Di worker tidak terasa.
let pekerja = null;
const kecilkan = (berkas, opsi) => new Promise((ok, gagal) => {
  pekerja ??= new Worker(URL.createObjectURL(new Blob(['onmessage = ({ data: [b, o, p] }) => createImageBitmap(b, o).then((g) => p.postMessage(g, [g]), () => p.postMessage(null))'])));
  const { port1, port2 } = new MessageChannel();
  const batal = () => { port1.close(); gagal(); };
  port1.onmessage = ({ data }) => { pekerja.removeEventListener('error', batal); if (!data) return batal(); port1.close(); ok(data); };
  pekerja.addEventListener('error', batal, { once: true });
  pekerja.postMessage([berkas, opsi, port2], [port2]);
}).catch(() => createImageBitmap(berkas));

// dunia: [{ slug, foto }]. minta: pesan satu gambar layar lagi.
export function buatPutar(dunia, letak, minta) {
  const terurai = new Map(), diurai = new Set(); // berkas -> gambar terurai, yang paling lama tidak dipakai di depan; dan yang sedang diurai
  let format = '', aktif = 0, jalan = 0, tunda = 0, memori = 0, unggahan = 0, zaman = 0, susunan = null, tetap = -1; // tetap: dunia yang ditinggalkan, saat melompat jauh

  const semua = dunia.map((asal) => {
    const { slug, foto } = asal;
    const kanvas = document.createElement('canvas');
    kanvas.className = 'dunia__botol';
    foto.append(kanvas);
    return { asal, slug, kanvas, tepi: document.createElement('canvas'), x: kanvas.getContext('2d'), ada: new Map(), sisa: new Set(), kini: 0, diputar: false, tajam: null, gagal: 0, alir: null, alirDiminta: false, latar: null, latarDiminta: false, pilih: null };
  });
  const kanvasGL = document.createElement('canvas');
  let pelukis = buatPelukis(kanvasGL);
  // Kartu grafis bisa mencabut WebGL kapan saja, terutama di HP. Selama itu dipakai sudut terdekat.
  kanvasGL.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lupakan(); pelukis = null; minta(); });
  kanvasGL.addEventListener('webglcontextrestored', () => { lupakan(); pelukis = buatPelukis(kanvasGL); isi(); minta(); });
  function lupakan() {
    for (const x of terurai.values()) x.buang();
    terurai.clear(); diurai.clear(); memori = 0; zaman++; // yang masih diurai tidak boleh masuk lagi
    for (const d of semua) { lepasAlir(d); lepasTajam(d); lepasLatar(d); d.terakhir = ''; d.pilih = null; }
  }
  const lepasAlir = (d) => { if (d.alir) pelukis?.buang(d.alir); d.alir = null; d.alirDiminta = false; };
  const lepasLatar = (d) => { d.latar?.bitmap?.close(); if (d.latar?.t) pelukis?.buang(d.latar.t); d.latar = null; d.latarDiminta = false; };
  const lepasTajam = (d) => { d.tajam?.g?.buang(); d.tajam = null; };
  // Gambar terurai. Dengan WebGL ia diunggah sekali jadi tekstur, dan baru saat akan dipakai: satu unggahan makan sekitar
  // 2 ms, jadi beberapa sekaligus dalam satu bingkai sudah tersendat.
  function masuk(b) {
    const p = pelukis, x = { ukuran: b.width * b.height * 4, g: p ? null : b, buang: () => (b ? b.close() : p.buang(x.g)) };
    x.siap = () => { if (p && b) { x.g = p.unggah(b); b.close(); b = null; unggahan++; } return x.g; };
    return x;
  }
  // HP bisa membuang isi kanvas saat halamannya di latar belakang, misalnya selagi WhatsApp terbuka: susun lagi dari awal.
  document.addEventListener('visibilitychange', () => { if (!document.hidden && susunan) { semua.forEach(kosongkan); api.ukur(...susunan); minta(); } });
  function kosongkan(d) { d.kanvas.width = d.tepi.width = 0; d.terakhir = ''; d.kanvas.style.visibility = 'hidden'; lepasAlir(d); lepasLatar(d); d.pilih = null; }
  const sembunyikan = (d) => { d.kanvas.style.visibility = 'hidden'; d.terakhir = ''; d.pilih = null; }; // sampai sudut barunya terurai, yang tampil fotonya
  const info = (d) => letak[d.slug][format]?.putar;
  const alamat = (d, mutu, sudut) => new URL(`./aset/putar/${d.slug}-${format}-${mutu}-${sudut}.webp`, import.meta.url).href;
  const ambil = async (url) => { const r = await fetch(url); if (!r.ok) throw new Error(`${r.status} ${url}`); return r.blob(); };
  // Mengambil dan mengurai bisa gagal sebentar: jaringan putus, atau memori HP sedang penuh.
  const ulangi = (kerja, sisa, jeda) => kerja().catch((e) => { if (!sisa) throw e; return new Promise((ok) => setTimeout(ok, jeda)).then(() => ulangi(kerja, sisa - 1, jeda * 2)); });

  // Urutan muat: depan, tiap 24 derajat, tiap 6, tiap 3, lalu sudut antaranya. Di tiap tingkat mulai dari yang terdekat dengan
  // sudut botol sekarang. Sudut antara baru dimuat setelah botolnya diputar. Di HP satu gambar per 6 derajat
  // sudah cukup untuk dilihat, dan 3 derajat cukup untuk jari; dengan penghemat data, tiap 24 derajat sampai diputar.
  const tingkat = (s) => (s === 0 ? 0 : s % 240 === 0 ? 1 : s % 60 === 0 ? 2 : s % 30 === 0 ? 3 : 4);
  const perlu = (d) => (HEMAT ? (d.diputar ? 3 : 1) : format === 'tegak' || HP.matches ? (d.diputar ? 3 : 2) : d.diputar ? 4 : 3);
  const jauh = (a, b) => { const x = Math.abs(a - b) % 3600; return Math.min(x, 3600 - x); };
  // Selama dunia berganti botolnya berputar BUSUR derajat, sampai ke sudut diamnya. dari: 1 datang dari sudut di bawahnya, -1 dari atasnya.
  const rapat = () => (format === 'tegak' || HP.matches ? 2 : 3);
  const awalBusur = (d, dari) => d.asal.sudut - dari * BUSUR;
  const diBusur = (d, dari, s) => { const x = ((((s / 10 - awalBusur(d, dari)) * dari) % 360) + 360) % 360; return x <= BUSUR + 6 || x >= 354; };
  function berikut() {
    // Tetangganya: dulu sudut-sudut yang dilewatinya saat datang, lalu dunia berikutnya sampai bisa diputar.
    for (const [d, sampai, dari] of [[semua[aktif], perlu(semua[aktif])], ...(HEMAT ? [] : [[semua[aktif + 1], rapat(), 1], [semua[aktif - 1], rapat(), -1], [semua[aktif + 1], 1]])]) {
      let pilih = null, nilai = Infinity;
      for (const s of d?.sisa ?? []) { const t = tingkat(s), v = t * 3600 + jauh(s, d.kini); if (t <= sampai && v < nilai && (!dari || diBusur(d, dari, s))) { pilih = s; nilai = v; } }
      if (pilih !== null) { d.sisa.delete(pilih); return [d, pilih]; }
    }
    return null;
  }
  function mintaAlir(d) { // setelah botolnya bisa diputar, sebelum sudut-sudut yang lebih rapat
    if (!pelukis || d.alirDiminta || !info(d)?.alir || (d === semua[aktif] && !punya(d, 1)) || (HEMAT && !d.diputar)) return;
    d.alirDiminta = true;
    const f = format, z = zaman;
    // Isinya angka, bukan warna: tidak boleh disesuaikan ke layar.
    ulangi(() => ambil(new URL(`./aset/putar/${d.slug}-${f}-alir.webp`, import.meta.url).href).then((b) => createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })), 4, 300)
      .then((b) => { if (z === zaman && d.alirDiminta && !d.alir) { d.alir = pelukis.unggah(b); minta(); } b.close(); }, () => { if (z === zaman) d.alirDiminta = false; });
  }
  // Foto dunia yang akan datang, untuk digambar di dalam kabut. Diurai seukuran layarnya; diunggah nanti, saat halaman diam.
  function mintaLatar(i) {
    const d = semua[i], k = d && letak[d.slug][format];
    if (!d || !pelukis || d.latarDiminta || !k || !susunan) return;
    d.latarDiminta = true;
    const z = zaman, lebar = Math.min(Math.ceil(k.lebar * susunan[4][i] * kabutSkala()), k.lebar), kecil = lebar < k.lebar * 0.9;
    const urut = (b) => (kecil ? kecilkan(b, { resizeWidth: lebar, resizeHeight: Math.round(lebar * k.tinggi / k.lebar), resizeQuality: 'high' }) : createImageBitmap(b));
    ulangi(() => ambil(new URL(`./aset/poster/${d.slug}-${format}.webp`, import.meta.url).href).then(urut), 4, 300)
      .then((b) => { if (z !== zaman || !d.latarDiminta || d.latar) return b.close(); d.latar = { bitmap: b, lebar: b.width, ukuran: b.width * b.height * 16 / 3, t: null }; minta(); }, () => { if (z === zaman) d.latarDiminta = false; });
  }
  const latar = (d) => { const l = d.latar; if (l?.bitmap) { l.t = pelukis.unggah(l.bitmap, true); l.bitmap.close(); l.bitmap = null; } return l; };
  // Kabutnya lembut, jadi di layar yang sangat rapat ia digambar lebih kecil dari layarnya.
  const kabutSkala = () => { const [, dpr, , , , W, H] = susunan; return Math.min(dpr, HP.matches ? 2 : 3, Math.sqrt((HP.matches ? 1.4e6 : 3.7e6) / (W * H))); };

  // Selagi halaman diam: semua yang dibutuhkan supaya pergantian berikutnya mulai tanpa menunggu.
  function siagakan() {
    if (HEMAT || !pelukis || !susunan || !api.lengkap(aktif)) return;
    const kabut = pelukis.kabutSiap();
    if (!kabut) { if (kabut === false) setTimeout(minta, 60); return; }
    lepasLatar(semua[aktif]); // dunia ini sudah tampil sebagai foto biasa
    for (const dari of [1, -1]) {
      const d = semua[aktif + dari];
      if (!d) continue;
      if (info(d)) { mintaAlir(d); for (let k = 0; k < 3; k++) { const s = terdekat(d, awalBusur(d, dari) + dari * k * info(d).gerak); if (s !== null) urai(d, s); } }
      mintaLatar(aktif + dari);
      if (d.latar?.bitmap) { latar(d); minta(); return; } // satu unggahan per bingkai
    }
  }
  const terdekat = (d, sudut) => { let p = null, n = 60; for (const s of d.ada.keys()) { const j = jauh(s, ((sudut * 10) % 3600 + 3600) % 3600); if (j <= n) { n = j; p = s; } } return p; };

  function isi() {
    const f = format;
    mintaAlir(semua[aktif]);
    while (jalan < UNDUH && performance.now() >= tunda) {
      const [d, s] = berikut() ?? [];
      if (!d) return;
      jalan++;
      ambil(alamat(d, 'gerak', String(s).padStart(4, '0')))
        .then((b) => { if (f === format) d.ada.set(s, b); }, () => { // jaringan HP sering putus: semua menunggu, makin lama makin jarang mencoba
          if (f !== format || d.gagal++ > 60) return;
          d.sisa.add(s);
          const jeda = Math.min(500 * 2 ** Math.floor(d.gagal / UNDUH), 10000);
          tunda = performance.now() + jeda;
          setTimeout(isi, jeda + 20);
        })
        .finally(() => { jalan--; isi(); minta(); });
    }
  }
  const punya = (d, sampai) => { const n = info(d)?.gerak * 10; if (!n) return false; for (let s = 0; s < 3600; s += n) if (tingkat(s) <= sampai && !d.ada.has(s)) return false; return true; };

  const kunci = (d, s) => `${d.slug} ${format} ${s}`;
  function urai(d, s) {
    const z = zaman, k = kunci(d, s), g = terurai.get(k), berkas = d.ada.get(s);
    if (g) { terurai.delete(k); terurai.set(k, g); return; }
    if (!berkas || diurai.has(k) || diurai.size >= URAI) return;
    diurai.add(k);
    ulangi(() => createImageBitmap(berkas), 4, 100).then((b) => {
      if (z !== zaman) return b.close();
      const x = masuk(b);
      terurai.set(k, x);
      memori += x.ukuran;
      // Sekitar 28 gambar Aventus di laptop dan 18 di HP: cukup untuk sudut-sudut berikutnya di dua dunia sekaligus.
      // Foto untuk kabut ikut dihitung.
      const batas = (format === 'tegak' || HP.matches ? 64e6 : 128e6) - semua.reduce((n, d) => n + (d.latar?.ukuran ?? 0), 0);
      for (const [lama, y] of terurai) { if (memori <= batas || y === x) break; memori -= y.ukuran; y.buang(); terurai.delete(lama); }
    }, () => { // berkasnya mungkin rusak: ambil lagi, tapi tidak selamanya
      if (z !== zaman) return;
      d.ada.delete(s);
      if (d.gagal++ <= 60) { d.sisa.add(s); isi(); }
    }).finally(() => { if (z === zaman) diurai.delete(k); minta(); });
  }

  function lukis(d, a, b, z) { // a, lalu b menimpa sebesar z, lalu tepinya dipudarkan
    const { x, kanvas: { width: w, height: h } } = d;
    x.globalCompositeOperation = 'source-over';
    x.globalAlpha = 1;
    a(x, w, h);
    if (b) { x.globalAlpha = z; b(x, w, h); x.globalAlpha = 1; }
    x.globalCompositeOperation = 'destination-in';
    x.drawImage(d.tepi, 0, 0);
  }

  // Gambar tajam untuk satu sudut, dalam derajat.
  function mintaTajam(d, s) {
    if (d.tajam?.sudut === s) return;
    lepasTajam(d);
    const t = d.tajam = { sudut: s, g: null, sejak: 0 };
    const siap = (b) => { if (d.tajam === t) { t.g = masuk(b); minta(); } else b.close(); };
    const url = alamat(d, 'tajam', String(s).padStart(3, '0'));
    ulangi(() => ambil(url).then((b) => createImageBitmap(b)), 4, 300).then(siap, () => {}); // tetap gagal: gambar geraknya yang tampil
  }

  const api = {
    ada: (i) => Object.values(letak[semua[i].slug]).some((f) => f.putar),
    bisaDiputar: (i) => punya(semua[i], 1),
    halus: (i) => punya(semua[i], 2),
    lengkap: (i) => punya(semua[i], Math.max(perlu(semua[i]), 2)),
    langkah: (i) => info(semua[i])?.langkah ?? 3,
    diputar(i) { if (!semua[i].diputar) { semua[i].diputar = true; isi(); } },

    ukur(f, dpr, geserX, geserY, skala, W, H) {
      if (susunan && (susunan[5] !== W || susunan[6] !== H || susunan[1] !== dpr)) semua.forEach(lepasLatar); // ukurannya mengikuti layar
      susunan = [f, dpr, geserX, geserY, skala, W, H];
      if (pelukis) pelukis.besarkan(...api.kabutUkuran()); // sekarang, bukan di awal pergantian
      if (f !== format) {
        format = f; tunda = 0;
        lupakan();
        for (const d of semua) {
          d.ada.clear(); d.gagal = 0;
          d.sisa.clear();
          for (let s = 0; info(d) && s < 3600; s += info(d).gerak * 10) d.sisa.add(s);
          kosongkan(d);
        }
      }
      semua.forEach((d, i) => {
        // Kanvas selayar HP makan sekitar 10 MB: hanya dunia yang dilihat dan tetangganya yang punya.
        if (!info(d) || (Math.abs(i - aktif) > 1 && i !== tetap)) return kosongkan(d);
        const [x, y, lebar, tinggi] = info(d).kotak, s = skala[i], l = letak[d.slug][format];
        // Tepi kanvas di piksel utuh; di pecahan piksel, kartu grafis harus menyusun shader tambahan di tengah gerakan.
        const [kiri, atas, kanan, bawah] = [x * s - geserX[i], y * s - geserY[i], (x + lebar) * s - geserX[i], (y + tinggi) * s - geserY[i]].map(Math.round);
        Object.assign(d.kanvas.style, { left: `${kiri}px`, top: `${atas}px`, width: `${kanan - kiri}px`, height: `${bawah - atas}px` });
        const kw = Math.round(Math.min(lebar * s * dpr, lebar)), kh = Math.round(Math.min(tinggi * s * dpr, tinggi));
        if (d.kanvas.width === kw && d.kanvas.height === kh) return;
        d.kanvas.width = d.tepi.width = kw; d.kanvas.height = d.tepi.height = kh;
        d.terakhir = '';
        // Topeng tepi: buram di dalam, memudar di empat sisi, kecuali sisi yang menempel di pinggir foto.
        const t = d.tepi.getContext('2d'), n = Math.min(kw, kh) * TEPI;
        t.fillRect(0, 0, kw, kh);
        t.globalCompositeOperation = 'destination-in';
        const pudar = (a, b, c, e, luar, dalam) => { const g = t.createLinearGradient(a, b, c, e); g.addColorStop(0, luar ? '#000' : '#0000'); g.addColorStop(dalam, '#000'); g.addColorStop(1, '#000'); t.fillStyle = g; t.fillRect(0, 0, kw, kh); };
        pudar(0, 0, kw, 0, x === 0, n / kw); pudar(kw, 0, 0, 0, x + lebar === l.lebar, n / kw);
        pudar(0, 0, 0, kh, y === 0, n / kh); pudar(0, kh, 0, 0, y + tinggi === l.tinggi, n / kh);
      });
      isi();
    },

    sembunyikan: (i) => sembunyikan(semua[i]),

    // Dunia yang sedang dilihat dimuat lebih dulu; yang lain berhenti sampai dilihat.
    lihat(i, dari = -1) {
      if (aktif === i && tetap === dari) return;
      aktif = i; tetap = dari;
      // Yang ditinggalkan berhenti di tengah putarannya: saat kembali, sampai sudut depannya terurai, yang tampil fotonya.
      semua.forEach((d, j) => { if (j !== i) lepasTajam(d); if (j !== i && j !== dari) sembunyikan(d); });
      if (susunan) api.ukur(...susunan);
      if (dari < 0 && !HEMAT) { mintaLatar(i + 1); mintaLatar(i - 1); } // kalau gulirannya langsung lanjut
    },

    // Sudut-sudut yang dilewati saat datang sudah cukup rapat untuk berputar, dan foto serta shadernya siap untuk kabut.
    busurSiap(i, dari) { const d = semua[i], n = info(d)?.gerak * 10; if (!n) return false; for (let s = 0; s < 3600; s += n) if (tingkat(s) <= 2 && diBusur(d, dari, s) && !d.ada.has(s)) return false; return true; },
    kabutBisa: () => !!pelukis && !HEMAT && pelukis.kabutSiap() !== null,
    kabutSiap(i) {
      if (!pelukis?.kabutSiap()) return false;
      mintaLatar(i);
      const l = semua[i].latar;
      if (l && !l.t) { latar(semua[i]); return false; } // diunggah di bingkainya sendiri
      return !!l;
    },
    kabutUkuran() { const s = kabutSkala(); return [Math.round(susunan[5] * s), Math.round(susunan[6] * s)]; },
    // Kanvas WebGL-nya sendiri yang tampil selama kabut: menyalin selayar penuh ke kanvas lain di tiap gambar terlalu berat di
    // sebagian peramban. Isinya hanya sah di bingkai yang sama, jadi botol lain harus sudah dilukis sebelum ini.
    kanvas: kanvasGL,
    // Dunia i di dalam kabut. Botolnya memakai sudut yang terakhir dipilih gambar(). salin: kanvas 2D yang menerima salinannya.
    kabut(i, maju, waktu, pusat, salin) {
      const d = semua[i], l = latar(d), k = letak[d.slug][format], [, , geserX, geserY, skala, W, H] = susunan, s = skala[i], [w, h] = api.kabutUkuran();
      const potong = [geserX[i] / (k.lebar * s), geserY[i] / (k.tinggi * s), W / (k.lebar * s), H / (k.tinggi * s)];
      let bidang = [0, 0, 1, 1], pudar = [0, 0, 0, 0], botol = null;
      if (info(d) && d.pilih) {
        const [bx, by, bw, bh] = info(d).kotak, n = Math.min(bw, bh) * TEPI, { a, b, z, campur, langkah } = d.pilih, g = (s) => (s === null ? null : terurai.get(kunci(d, s))?.siap());
        bidang = [(bx * s - geserX[i]) / W, (by * s - geserY[i]) / H, (bw * s) / W, (bh * s) / H];
        pudar = [bx > 0 ? n / bw : 0, bx + bw < k.lebar ? n / bw : 0, by > 0 ? n / bh : 0, by + bh < k.tinggi ? n / bh : 0];
        const A = g(a), B = g(b);
        if ((A || a === null) && (B || b === null) && (A || B)) botol = [A, B, z, campur, d.alir, langkah, info(d)];
      }
      pelukis.kabut(l.t, botol, { layar: [w, h], pusat, potong, bidang, pudar, maju, waktu, rinci: Math.max(Math.log2(l.lebar * potong[2] / w), 0) });
      Object.assign(kanvasGL.style, { width: `${kanvasGL.width / w * 100}%`, height: `${kanvasGL.height / h * 100}%` }); // yang dipakai hanya pojok kiri atasnya
      if (!salin) return;
      salin.canvas.width = w; salin.canvas.height = h;
      salin.drawImage(kanvasGL, 0, 0, w, h, 0, 0, w, h);
    },

    // sudut: derajat. laju: derajat per detik, untuk mengurai gambar berikutnya lebih dulu. diam: botolnya sudah berhenti.
    // dt: lama satu gambar layar. Mengembalikan true selama gambar tajamnya masih muncul perlahan.
    // hanyaPilih: tidak dilukis ke kanvasnya sendiri, tetapi oleh kabut().
    gambar(i, sudut, laju, diam, kini, dt, hanyaPilih) {
      const d = semua[i], n = info(d)?.gerak;
      if (diam) siagakan();
      if (!n || !d.ada.size || !d.tepi.width) return false;
      const banyak = 360 / n, di = (k) => Math.round((((k % banyak) + banyak) % banyak) * n * 10);
      d.kini = di(Math.round(sudut / n));
      // Langkah terdekat dari sebuah sudut yang gambarnya memenuhi syarat, atau null.
      const cari = (sudut, ok) => {
        const pos = sudut / n, k0 = Math.round(pos), sisi = pos < k0 ? -1 : 1;
        for (let k = 0; k <= banyak / 2; k++) { if (ok(di(k0 + sisi * k))) return k0 + sisi * k; if (ok(di(k0 - sisi * k))) return k0 - sisi * k; }
        return null;
      };
      const ada = (s) => d.ada.has(s), siapkan = (sudut) => urai(d, di(cari(sudut, ada))), awal = unggahan;

      const pos = sudut / n, k0 = Math.floor(pos + 1e-4), arah = laju < 0 ? -1 : 1;
      // Berapa langkah terlewati dalam satu bingkai. Lebih dari satu: cukup tiap dua langkah, supaya penguraiannya terkejar.
      const lewat = diam ? 0 : Math.abs(laju) * dt / n, lompat = lewat > 1 ? 2 : 1;
      // Dua gambar yang mengapit sudut ini, paling jauh dua langkah: di HP sudut antaranya bisa belum dimuat.
      const apit = (ok) => { const a = [k0, k0 - 1].find((k) => ok(di(k))), b = [k0 + 1, k0 + 2].find((k) => ok(di(k))); return a !== undefined && b !== undefined && b - a <= 2 ? [a, b] : null; };
      const antara = pelukis && d.alir && pos - k0 > 1e-4;

      // Diurai lebih dulu: yang tampil sekarang, lalu yang akan dilewati dalam 0,12 detik. Di putaran cepat yang sekarang sudah
      // terlambat, jadi mulai dari yang tampil 25 ms lagi. Paling banyak separuh memori, supaya tidak saling membuang.
      if (lewat <= 1) { if (antara) for (const k of apit(ada) ?? []) urai(d, di(k)); siapkan(sudut); }
      const mulai = lewat > 1 ? Math.round((pos + laju * 0.025 / n) / lompat) * lompat : Math.round(pos);
      const jumlah = Math.min(3 + Math.ceil(lewat * 0.12 / dt / lompat), 12), nanti = Array.from({ length: jumlah }, (_, k) => mulai + arah * (k + (lewat <= 1)) * lompat);
      for (const k of nanti) siapkan(k * n);
      if (diam) for (let k = 1; k <= 3; k++) siapkan((mulai - k) * n);

      const siap = (s) => terurai.has(kunci(d, s));
      let a = cari(sudut, siap), b = a, z = 0, campur = 0;
      if (a === null || (!d.terakhir && Math.abs(a - pos) * n > 15)) return false; // yang terurai masih sisa sudut lamanya: fotonya tetap tampil
      const dua = antara && lewat <= lompat && apit(siap), sendiri = antara && !dua && Math.abs(a - pos) <= 2;
      if (dua) { [a, b] = dua; z = campur = (pos - a) / (b - a); }
      else if (sendiri) { // baru satu yang siap, atau putarannya cepat: gambar itu saja yang digeser ke sudut ini
        campur = a > pos ? 1 : 0;
        if (campur) a = b - Math.ceil(b - pos); else b = a + Math.ceil(pos - a);
        z = (pos - a) / (b - a);
      }
      // Gambar yang sudah mendahului ditahan sebentar, supaya botolnya tidak bergetar maju mundur.
      else if (!diam && d.terakhir && (a - d.pos) * arah < 0 && Math.abs(d.pos - pos) <= 5) return false;
      d.pos = a + z * (b - a);
      const petak = (k) => di(k) / n / 10;
      if (hanyaPilih) {
        d.pilih = { a: campur < 1 ? di(a) : null, b: campur > 0 ? di(b) : null, z, campur, langkah: [petak(a), b - a > 1 ? petak(a + 1) : -1] };
        d.terakhir = 'kabut';
        if (unggahan === awal) nanti.map((k) => terurai.get(kunci(d, di(k)))).find((x) => x && !x.g)?.siap();
        return true;
      }

      let g = 0;
      if (diam) {
        mintaTajam(d, Math.round(di(sudut / n) / 10));
        // Kalau gambar gerak di sudut ini belum ada, gambar tajamnya langsung tampil: memudarkannya akan terlihat dobel.
        if (d.tajam.g) { d.tajam.sejak ||= kini; g = di(a) === d.tajam.sudut * 10 ? Math.min((kini - d.tajam.sejak) / 180, 1) : 1; }
      } else if (d.tajam) { d.tajam.sejak = 0; }

      const tanda = `${a} ${b} ${z.toFixed(3)} ${campur.toFixed(3)} ${g.toFixed(2)}`;
      if (tanda !== d.terakhir) {
        d.terakhir = tanda;
        const ambilA = (k) => terurai.get(kunci(d, di(k)));
        const gambarkan = (A, B, z, campur, langkah) => (x, w, h) => {
          if (!pelukis) return x.drawImage(A.siap(), 0, 0, w, h);
          pelukis.gambar(w, h, A?.siap(), B?.siap(), z, campur, d.alir, langkah, info(d));
          x.drawImage(kanvasGL, 0, 0, w, h, 0, 0, w, h);
        };
        const gerak = gambarkan(campur < 1 ? ambilA(a) : null, campur > 0 ? ambilA(b) : null, z, campur, [petak(a), b - a > 1 ? petak(a + 1) : -1]), tajam = g > 0 && gambarkan(d.tajam.g, null, 0);
        if (g >= 1) lukis(d, tajam);
        else if (g > 0) lukis(d, gerak, tajam, g);
        else lukis(d, gerak);
        d.kanvas.style.visibility = '';
      }
      if (pelukis && !diam && unggahan === awal) nanti.map((k) => terurai.get(kunci(d, di(k)))).find((x) => x && !x.g)?.siap();
      return diam && !!d.tajam?.g && g < 1;
    },
  };
  return api;
}

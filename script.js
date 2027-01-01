/* SISTEM EZRELIEF, SK Taman Bukit Maluri
   Bahagian 1: Enjin agihan. Bahagian 2: Aplikasi. Bahagian 3: Data pusat dan log masuk. Bahagian 4: Slip dan laporan.
   Fail ini umum. Jangan masukkan nama guru, jadual, pautan pelayan atau kod akses di sini. */

/* Pautan lama di GitHub Pages: log masuk ID tidak wujud di sana, jadi beralih ke laman rasmi.
   Peranti lama yang masih ada perubahan belum dihantar dibiarkan menghantarnya dahulu. */
const LAMAN_RASMI = 'https://guru-relief-sktbm.pages.dev/';
if (location.hostname === 'ahmadzuhairimoe.github.io') {
  let baki = 0;
  try {
    baki = Object.keys(JSON.parse(localStorage.getItem('relief_sktbm_v1')).awan.tertunda || {}).length;
  } catch (e) {}
  if (!baki) location.replace(LAMAN_RASMI + location.hash);
}

'use strict';
/* ENJIN AGIHAN: fungsi tulen, tiada kaitan dengan paparan. Masa dalam minit (7.35 = 455). */
const Enjin = (() => {
  const HARI = ['AHAD', 'ISNIN', 'SELASA', 'RABU', 'KHAMIS', 'JUMAAT', 'SABTU'];
  const hari = (t) => HARI[new Date(t + 'T00:00:00').getDay()];
  const siri = (t) => Math.round(Date.UTC(+t.slice(0, 4), +t.slice(5, 7) - 1, +t.slice(8, 10)) / 864e5) + 25569;
  const masa = (m) => Math.floor(m / 60) + '.' + String(m % 60).padStart(2, '0');
  /* beban: ditetapkan hanya pada giliran jadual anjal */
  const waktu = (s) => s.beban ?? Math.round(((s.tamat - s.mula) / 30) * 100) / 100;
  const tindih = (a, b) => a.mula < b.tamat && a.tamat > b.mula;
  const sama = (a, b) => a.mula === b.mula && a.tamat === b.tamat && a.kelas === b.kelas && a.subj === b.subj;
  const id = (s) => s.kod + '-' + s.mula;
  const set = (k) => {
    const m = /^(\d)\s+(.+)$/.exec(k);
    return m ? m[2].split('+').map((x) => m[1] + ' ' + x.trim().toUpperCase()) : [k.toUpperCase()];
  };
  const kongsiKelas = (a, b) => {
    const y = set(b);
    return set(a).some((x) => y.includes(x));
  };
  /* dua masa yang bersambung terus (tiada rehat di antaranya) dalam kelas yang sama */
  const berturut = (a, b) => (a.tamat === b.mula || b.tamat === a.mula) && kongsiKelas(a.kelas, b.kelas);
  /* pecahkan sesi panjang kepada masa 30 minit; asal = masa mula sesi penuh */
  function pecahSesi(s) {
    const o = [],
      m = /^P(\d+)–P(\d+)$/.exec(s.period || '');
    for (let a = s.mula; a < s.tamat; a += 30) o.push({ ...s, asal: s.mula, mula: a, tamat: Math.min(a + 30, s.tamat) });
    if (m && +m[2] - +m[1] + 1 === o.length) o.forEach((x, i) => (x.period = 'P' + (+m[1] + i)));
    return o;
  }
  /* absen: [{kod,sesi:null (sepanjang hari) | [mula,...]}]; tetap: {idTugasan:{kod|'X',manual}} dikekalkan jika masih sah */
  function jana({ data, tarikh, absen, sejarah = {}, tetap = {}, had = 3, pasangan = ['AM', 'PIQ'], pecah = false, sekat = [] }) {
    const h = hari(tarikh),
      ab = new Map(absen.map((a) => [a.kod, a.sesi]));
    const hariIni = data.sesi.filter((s) => s.hari === h).flatMap((s) => (pecah ? pecahSesi(s) : [{ ...s, asal: s.mula }]));
    const ganti = (s) => ab.has(s.kod) && (ab.get(s.kod) === null || ab.get(s.kod).includes(s.asal));
    const urut = new Map(data.guru.map((g, i) => [g.kod, i]));
    const T = hariIni
      .filter(ganti)
      .sort((a, b) => a.mula - b.mula || urut.get(a.kod) - urut.get(b.kod))
      .map((s) => ({ ...s, id: id(s), relief: null, status: 'BELUM', nota: '', manual: false }));
    T.forEach((t, i) => {
      if (!pasangan.includes(t.subj)) return;
      const r = hariIni.filter((o) => o.kod !== t.kod && sama(o, t) && !ganti(o));
      if (r.length) {
        t.status = 'TIDAK';
        t.nota = 'Pasangan hadir: ' + r.map((o) => data.guru[urut.get(o.kod)].nama).join(' / ');
      } else if (T.slice(0, i).some((o) => sama(o, t))) {
        t.status = 'TIDAK';
        t.nota = 'Satu relief untuk kelas ini';
      }
    });
    const adaJadual = new Set(data.sesi.map((s) => s.kod));
    // khas: guru tanpa jadual (contohnya pemulihan). Tidak ditanda = tidak diagihkan automatik, tetapi boleh dipilih secara manual
    const layak = data.guru.filter((g) => g.aktif && g.terima && (adaJadual.has(g.kod) || g.khas) && !ab.has(g.kod)).map((g) => g.kod);
    const simpanan = new Set(data.guru.filter((g) => g.aktif && g.khas && !g.terima && !ab.has(g.kod)).map((g) => g.kod));
    const kosong = (k, t) => !hariIni.some((s) => s.kod === k && tindih(s, t)) && !sekat.some((s) => s.kod === k && tindih(s, t)); // sekat: guru hadir tetapi tidak boleh diganggu
    const bebas = (k, t) => !T.some((o) => o !== t && o.relief === k && (tindih(o, t) || (pecah && berturut(o, t))));
    T.forEach((t) => {
      t.calon = layak.filter((k) => kosong(k, t));
    });
    for (const m of [true, false])
      T.forEach((t) => {
        // pindaan manual dahulu, kemudian agihan terdahulu
        const x = tetap[t.id];
        if (!x || !!x.manual !== m || t.relief) return;
        if (x.kod === 'X') {
          t.status = 'TIDAK';
          t.nota = 'Tidak perlu relief';
          t.manual = true;
        } else if ((t.status !== 'TIDAK' || m) && (t.calon.includes(x.kod) || (m && simpanan.has(x.kod) && kosong(x.kod, t))) && bebas(x.kod, t)) {
          t.relief = x.kod;
          t.status = 'ADA';
          t.nota = '';
          t.manual = m;
        }
      });
    const beban = (k) => T.filter((t) => t.relief === k).reduce((a, t) => a + waktu(t), 0);
    const minit = Object.fromEntries(
      layak.map((k) => [k, hariIni.filter((s) => s.kod === k).reduce((a, s) => a + s.tamat - s.mula, 0)]),
    );
    const n = siri(tarikh),
      b2 = (x) => Math.round(x * 100) / 100;
    T.filter((t) => t.status === 'BELUM')
      .map((t, i) => [t.calon.length, T.indexOf(t), t])
      .sort((a, b) => a[0] - b[0] || a[1] - b[1])
      .forEach(([, , t]) => {
        let pilih = null;
        for (const k of t.calon) {
          if (T.filter((o) => o.relief === k).length >= had || !bebas(k, t)) continue;
          const w = b2(beban(k)),
            s = [b2((sejarah[k] || 0) + w), w, minit[k], ((urut.get(k) + 1) * 7 + n) % 60];
          if (!pilih) {
            pilih = [s, k];
            continue;
          }
          for (let i = 0; i < 4; i++) {
            if (s[i] < pilih[0][i]) {
              pilih = [s, k];
              break;
            }
            if (s[i] > pilih[0][i]) break;
          }
        }
        if (pilih) {
          t.relief = pilih[1];
          t.status = 'ADA';
        }
      });
    return T;
  }
  /* guru yang boleh dipilih secara manual bagi satu tugasan, beban paling rendah dahulu */
  function pilihan(T, t, sejarah = {}, pecah = false) {
    const b = (k) => (sejarah[k] || 0) + T.filter((o) => o.relief === k && o !== t).reduce((a, o) => a + waktu(o), 0);
    return t.calon
      .filter((k) => !T.some((o) => o !== t && o.relief === k && (tindih(o, t) || (pecah && berturut(o, t)))))
      .map((k) => ({ kod: k, beban: Math.round(b(k) * 100) / 100 }))
      .sort((a, c) => a.beban - c.beban);
  }
  /* baca workbook jadual (sheet Jadual Guru + Jadual Kelas) */
  function import_(XLSX, wb) {
    const G = wb.Sheets['Jadual Guru'],
      K = wb.Sheets['Jadual Kelas'];
    if (!G || !K) throw new Error('Fail mesti mempunyai sheet "Jadual Guru" dan "Jadual Kelas".');
    const m = (t) => {
      const p = t.trim().split('.');
      const v = +p[0] * 60 + +p[1];
      if (!Number.isFinite(v)) throw new Error('Masa tidak dapat dibaca: ' + t);
      return v;
    };
    const baris = (s) => XLSX.utils.sheet_to_json(s, { header: 1, raw: false, defval: null });
    const hariSah = HARI.slice(1, 6),
      loceng = {};
    let kls = null,
      lajur = [];
    for (const r of baris(K)) {
      const a = r[0];
      if (!a) continue;
      if (a === 'Hari') {
        lajur = r.map((v, i) => (i && v ? { i, r: v.split('–').map(m) } : null)).filter(Boolean);
        loceng[kls] = { lajur, rehat: new Set() };
        continue;
      }
      if (hariSah.includes(a)) {
        r.forEach((v, i) => {
          if (v && String(v).startsWith('REHAT') && loceng[kls]) loceng[kls].rehat.add(i);
        });
        continue;
      }
      if (/Guru kelas/.test(a) || /^Pra/i.test(a)) kls = a.split(/\s{2,}/)[0].toUpperCase();
    }
    const period = (k, a, z) => {
      if (!/^\d/.test(k)) return 'PRA';
      const p = k.split(/\s*\+\s*/)[0].toUpperCase(),
        l = loceng[p];
      if (!l) return '–';
      const b = l.lajur.filter((x) => !l.rehat.has(x.i)).map((x) => x.r),
        n = b.map((x, i) => (x[0] >= a && x[1] <= z ? i + 1 : 0)).filter(Boolean);
      return n.length ? (n.length > 1 ? `P${n[0]}–P${n[n.length - 1]}` : `P${n[0]}`) : '–';
    };
    const guru = [],
      sesi = [];
    let kod = null;
    for (const r of baris(G)) {
      const a = r[0];
      if (!a) continue;
      const g = /^(\S+)\s{2,}(.+?)\s{2,}\([\d.]+ waktu\)/.exec(a);
      if (g) {
        kod = g[1];
        if (guru.some((x) => x.kod === kod)) throw new Error('Kod guru berulang: ' + kod);
        guru.push({ kod, nama: g[2].trim(), terima: true, aktif: true });
        continue;
      }
      if (!hariSah.includes(a) || !kod) continue;
      r.slice(1).forEach((v) => {
        if (!v) return;
        const [x, t] = String(v).split(/\r?\n/);
        if (!t) throw new Error(`Sel tidak dapat dibaca (${kod}, ${a}): ${v}`);
        const [s, k] = x.trim().split(/\s{2,}/),
          [b, z] = t.split('–').map(m);
        if (!k || !(z > b)) throw new Error(`Sel tidak dapat dibaca (${kod}, ${a}): ${v}`);
        sesi.push({ kod, hari: a, mula: b, tamat: z, kelas: k, subj: s, period: period(k, b, z) });
      });
    }
    if (!guru.length || !sesi.length) throw new Error('Tiada jadual guru ditemui.');
    for (const s of sesi)
      if (sesi.some((o) => o !== s && o.kod === s.kod && o.hari === s.hari && tindih(o, s)))
        throw new Error(`Jadual ${s.kod} bertindih pada ${s.hari} ${masa(s.mula)}.`);
    return { guru, sesi };
  }
  return { berturut, jana, pilihan, import: import_, hari, siri, masa, waktu, id, pecahSesi, set };
})();

const $ = (s) => document.querySelector(s),
  esc = (s) =>
    String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const KUNCI = 'relief_sktbm_v1';
const KOSONG = { versi: 'kosong', sumber: 'Belum dimuatkan', guru: [], sesi: [] };
const baru = () => ({
  versi: 1,
  tetapan: { sekolah: 'SK TAMAN BUKIT MALURI', had: 3, mula: '2027-01-01', pasangan: ['AM', 'PIQ'], pecah: true, sebabPDF: true },
  data: structuredClone(KOSONG),
  rekod: {},
  cuti: {},
  kecuali: {},
  sandaran: null,
});
/* Lengkapkan medan yang tiada dalam data tersimpan atau sandaran lama */
function lengkap(x) {
  x.tetapan.pecah ??= true;
  x.cuti ??= {};
  x.kecuali ??= {};
  x.awan ??= awanKosong();
  x.awan.peranti ||= namaPeranti();
  return x;
}
const awanKosong = (url = '', kunci = '', peranti = '') => ({ url, kunci, versi: 0, item: {}, tertunda: {}, peranti });
/* Pustaka PDF dan Excel dimuatkan hanya apabila diperlukan. Cap sha384 memastikan fail tidak diubah. */
const PUSTAKA = {
  pdf: [
    ['jspdf@4.2.1/dist/jspdf.umd.min.js', 'sha384-qovJwSBbRDPP5cEjCp8S0UP66wrvnjaa60XMOGzTNanrThcrGfXfnZkvgY8N1KT3'],
    [
      'jspdf-autotable@5.0.9/dist/jspdf.plugin.autotable.min.js',
      'sha384-A77YsHWitrPuAj8E0AuB033EXzymUxIajnWKPzrrzqFoYYSCEpFennDUjMG2R1L3',
    ],
  ],
  excel: [['xlsx@0.18.5/dist/xlsx.mini.min.js', 'sha384-6fBkVFQw1YKyYpZpKf7bguegzeJqso45fTePEWGNuVaGy70fxEhICA/yswrPjW4+']],
};
const dimuat = {};
const skrip = (url, cap) =>
  new Promise((ok, gagal) => {
    const e = document.createElement('script');
    e.src = url;
    e.integrity = cap;
    e.crossOrigin = 'anonymous';
    e.onload = ok;
    e.onerror = () => {
      e.remove();
      gagal(new Error('Pustaka tidak dapat dimuatkan. Semak sambungan internet.'));
    };
    document.head.append(e);
  });
function pustaka(n) {
  return (dimuat[n] ||= (async () => {
    for (const [p, c] of PUSTAKA[n])
      await skrip('https://cdn.jsdelivr.net/npm/' + p, c).catch(() => skrip('https://unpkg.com/' + p, c));
  })().catch((e) => {
    delete dimuat[n];
    throw e;
  }));
}
function logoData() {
  try {
    const l = $('#logo'),
      c = document.createElement('canvas');
    c.width = l.naturalWidth;
    c.height = l.naturalHeight;
    c.getContext('2d').drawImage(l, 0, 0);
    return c.toDataURL('image/png');
  } catch (e) {
    return null;
  }
}
function namaPeranti() {
  const u = navigator.userAgent;
  return (
    (/iPhone|iPad/.test(u)
      ? 'iPhone/iPad'
      : /Android/.test(u)
        ? 'Android'
        : /Mac/.test(u)
          ? 'Mac'
          : /Windows/.test(u)
            ? 'Windows'
            : 'Komputer') +
    '-' +
    Math.random().toString(36).slice(2, 5).toUpperCase()
  );
}
let S = lengkap(baru()),
  simpanOK = true;
try {
  const x = JSON.parse(localStorage.getItem(KUNCI) || 'null');
  if (x && x.versi === 1) S = lengkap(x);
} catch (e) {
  simpanOK = false;
}
function simpan() {
  if (!S.awan.kunci) return true;
  try {
    localStorage.setItem(KUNCI, JSON.stringify(S));
    simpanOK = true;
  } catch (e) {
    simpanOK = false;
  }
  $('#amaranSimpan').hidden = simpanOK;
  return simpanOK;
}
const hariIni = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const tk = (t) => t.split('-').reverse().join('/');
const tp = (t) =>
  +t.slice(8) +
  ' ' +
  ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'][
    +t.slice(5, 7) - 1
  ] +
  ' ' +
  t.slice(0, 4);
const nama = (k) => (S.data.guru.find((g) => g.kod === k) || { nama: k }).nama;
const cutiAktif = (t) => Object.values(S.cuti).filter((c) => c.mula <= t && t <= c.tamat && !(c.tanpa || []).includes(t));
const sekatAktif = (t) =>
  Object.values(S.kecuali).filter((x) => (x.jenis === 'tarikh' ? x.nilai === t : x.nilai === Enjin.hari(t)));
const idBaru = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
let P = { tarikh: hariIni(), absen: [], T: null, tetap: {}, disimpan: false, pecah: false };
function sejarah(t) {
  const o = {};
  for (const [d, r] of Object.entries(S.rekod))
    if (d >= S.tetapan.mula && d < t) for (const x of r.tugasan) if (x.relief) o[x.relief] = (o[x.relief] || 0) + Enjin.waktu(x);
  return o;
}
function toast(m, salah) {
  const e = $('#toast');
  e.textContent = m;
  e.className = 'tunjuk' + (salah ? ' salah' : '');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => (e.className = ''), 4500);
}
const sesiGuru = (k) => S.data.sesi.filter((s) => s.kod === k && s.hari === Enjin.hari(P.tarikh)).sort((a, b) => a.mula - b.mula);
const lbl = (s) => `${Enjin.masa(s.mula)}–${Enjin.masa(s.tamat)}`;

function muatTarikh(t) {
  const r = S.rekod[t];
  P = { tarikh: t, absen: r ? structuredClone(r.absen) : [], T: null, tetap: {}, disimpan: false, pecah: false };
  if (r) {
    r.tugasan.forEach((x) => {
      if (x.relief) P.tetap[x.id] = { kod: x.relief, manual: x.manual };
      else if (x.manual) P.tetap[x.id] = { kod: 'X', manual: true };
    });
    if (r.anjal) {
      P.anjal = structuredClone(r.anjal);
      P.anjal.dari = 0;
      P.T = structuredClone(r.tugasan);
      P.pecah = true;
      Anjal.calon(opsyenAnjal(), P.anjal.fasa, P.T);
      P.disimpan = true;
    } else {
      kira(!!r.pecah, true);
      const c = (L) => L.map((x) => JSON.stringify([x.id, x.tamat, x.relief || null])).sort().join(); // susunan baris tidak penting
      P.disimpan = c(P.T) === c(r.tugasan);
    }
  }
  const ada = new Set(P.absen.map((a) => a.kod)),
    L = cutiAktif(t).filter((c) => !ada.has(c.kod));
  if (L.length) {
    L.forEach((c) => P.absen.push({ kod: c.kod, sebab: c.sebab, sesi: null }));
    ubah();
  }
  P.asal = tandaKerja();
  papar();
}
/* ===== KERJA BELUM DISIMPAN: kekal dalam peranti ini jika halaman dimuat semula ===== */
const DRAF = 'relief_sktbm_draf';
const tandaKerja = () => JSON.stringify([P.absen, P.T && P.T.map((t) => [t.id, t.relief, t.status]), P.anjal?.lulus]);
const capRekod = (t) => S.rekod[t]?.pada || '';
function buangDraf() {
  try {
    localStorage.removeItem(DRAF);
  } catch (e) {}
}
function simpanDraf() {
  if (!S.awan.kunci || P.disimpan || P.asal === undefined || tandaKerja() === P.asal) return buangDraf();
  try {
    localStorage.setItem(DRAF, JSON.stringify({ versi: VERSI, rekod: capRekod(P.tarikh), P }));
  } catch (e) {}
}
function pulihDraf() {
  let d;
  try {
    d = JSON.parse(localStorage.getItem(DRAF));
  } catch (e) {}
  if (!d) return false;
  const kod = new Set(S.data.guru.map((g) => g.kod));
  // abaikan draf lama, versi lain, atau jika rekod tarikh itu sudah berubah
  if (!S.awan.kunci || d.versi !== VERSI || d.P.tarikh < hariIni() || d.rekod !== capRekod(d.P.tarikh) || !d.P.absen.every((a) => kod.has(a.kod))) {
    buangDraf();
    return false;
  }
  muatTarikh(d.P.tarikh);
  P = { ...d.P, asal: P.asal };
  papar();
  return true;
}
/* ===== MOD JADUAL ANJAL: hanya jika dibenarkan di Tetapan, dan untuk tarikh yang diluluskan sahaja ===== */
function opsyenAnjal(dari = 0) {
  const t = S.tetapan,
    r = S.rekod[P.tarikh],
    giliran = {};
  for (const [d, x] of Object.entries(S.rekod))
    if (x.anjal && d < P.tarikh) for (const y of Object.keys(x.anjal.pecahan)) giliran[y] = (giliran[y] || 0) + 1;
  return {
    data: S.data,
    tarikh: P.tarikh,
    absen: P.absen,
    sejarah: sejarah(P.tarikh),
    tetap: P.tetap,
    had: t.had,
    pasangan: t.pasangan,
    pecah: t.pecah,
    sekat: sekatAktif(P.tarikh),
    jam: (t.hadJam || 4) * 60,
    terus: (t.hadTerus || 2) * 60,
    tutup4: P.anjal?.tutup4,
    khas: P.anjal ? !!P.anjal.khas : !!P.khas, // guru tanpa jadual dikira pada tarikh ini sahaja
    giliran,
    dari: r ? dari : 0,
    lama: r && dari ? { fasa: r.anjal?.fasa || [{ dari: 0, beku: [] }], pecahan: r.anjal?.pecahan || {}, tugasan: r.tugasan } : null,
  };
}
/* pulangkan true jika agihan sudah lengkap di sini; jika tidak, relief biasa diteruskan dan cadangan disimpan */
function kiraAnjal() {
  P.cadang = null;
  if (P.anjal) {
    // tahun yang sudah diluluskan kekal beku; sistem hanya menambah jika masih tidak mencukupi
    const r = Anjal.cadang({ ...opsyenAnjal(P.anjal.dari), mulaBeku: P.anjal.lulusBeku });
    P.T = r.T;
    P.pecah = true;
    P.anjal = r.fasa.some((f) => f.beku.length) ? { ...P.anjal, fasa: r.fasa, pecahan: r.pecahan, lulusBeku: r.beku, tutup4: r.tutup4 } : null;
    return true;
  }
  if (!S.tetapan.anjal) return false;
  const r = Anjal.cadang({ ...opsyenAnjal(), tetap: manualSahaja() });
  if (r.beku.length) {
    P.cadang = { beku: r.beku, penuh: r.penuh, pecahan: r.pecahan, belum: r.belum, tutup4: r.tutup4 };
    return false;
  }
  const k = Anjal.susun(opsyenAnjal(), []); // kekalkan agihan terdahulu yang masih sah
  P.T = k.belum ? r.T : k.T;
  // tanpa pembekuan, tugasan guru tanpa jadual ditanda manual supaya kekal apabila rekod dibuka semula
  if (P.khas) {
    const K = new Set(guruKhas());
    P.T.forEach((t) => K.has(t.relief) && (t.manual = true));
  }
  P.pecah = true;
  return true;
}
const manualSahaja = () => Object.fromEntries(Object.entries(P.tetap).filter(([, v]) => v.manual));
/* guru tanpa jadual yang tidak ditanda Terima relief dan hadir pada tarikh ini */
const guruKhas = () => S.data.guru.filter((g) => g.khas && g.aktif && !g.terima && !P.absen.some((a) => a.kod === g.kod)).map((g) => g.kod);
const bekuKini = () => (P.anjal ? P.anjal.fasa[P.anjal.fasa.length - 1].beku : []);
const teksBeku = (L) => (L.length === Anjal.senaraiTahun(S.data).length ? 'semua tahun' : 'Tahun ' + L.join(', ').replace(/, (\d)$/, ' dan $1'));
const senaraiPecah = (pecahan, L) =>
  L.map((y) => `<li><b>Tahun ${esc(y)}:</b> ${esc(pecahan[y].asal)} dipecahkan ke ${pecahan[y].ke.map(esc).join(pecahan[y].ke.length > 2 ? ', ' : ' dan ')}</li>`).join('');
const amaranPadat = (pecahan, L) => {
  const y = L.find((y) => pecahan[y].asal.includes(' dan '));
  return y ? `<p class="merah"><b>Tahun ${esc(y)} menutup 2 kelas.</b> Murid sekelas hampir dua kali ganda. Gunakan dewan atau letakkan dua guru bagi setiap kumpulan.</p>` : '';
};
const minitMasa = (v) => (v ? +v.slice(0, 2) * 60 + +v.slice(3) : 0);
const masaInput = (m) => (m ? String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0') : '');
const asalTugas = (x) => (x.anjal ? 'Jadual anjal' : nama(x.kod));
/* tugasan bersambung dalam kelas yang sama digabungkan untuk paparan */
function gabungSlot(L) {
  const o = [];
  [...L]
    .sort((a, b) => a.mula - b.mula)
    .forEach((t) => {
      const p = o.find((x) => x.tamat === t.mula && x.kelas === t.kelas && x.subj === t.subj && x.kod === t.kod && (x.relief || '') === (t.relief || ''));
      if (p) p.tamat = t.tamat;
      else o.push({ ...t });
    });
  return o;
}
function paparAnjal() {
  const e = $('#anjalKotak'),
    A = P.anjal,
    C = P.cadang;
  e.className = A ? 'aktif' : C ? 'cadangan' : '';
  if (A) {
    const b = bekuKini(),
      n = P.T.filter((t) => t.status === 'BELUM').length;
    e.innerHTML = `<h4>Jadual anjal: ${esc(teksBeku(b))} dibekukan</h4>
      ${n ? `<p class="merah"><b>Guru tidak mencukupi.</b> ${n} slot tidak dapat diisi tanpa melepasi had mengajar. GB perlu memutuskan tindakan seterusnya.</p>` : ''}
      <ul>${senaraiPecah(A.pecahan, b)}</ul>${amaranPadat(A.pecahan, b)}
      <p class="nota">Kebenaran: ${esc(A.lulus.oleh)}, ${esc(A.lulus.nama)}, ${esc(tk(A.lulus.pada.slice(0, 10)))}${A.lulus.sebab ? '. ' + esc(A.lulus.sebab) : ''}</p>${A.khas ? `<p class="nota">Guru tanpa jadual disertakan: ${guruKhas().map((k) => esc(nama(k))).join(', ')}</p>` : ''}
      <div class="aksi">${S.rekod[P.tarikh] ? `<label>Susun semula mulai pukul<input type="time" id="aDari" value="${masaInput(A.dari)}"></label>` : ''}<button type="button" class="teks" data-anjal="batal">Kembali kepada relief biasa</button></div>`;
  } else if (C)
    e.innerHTML = `<h4>Guru tidak mencukupi untuk relief biasa</h4>
      <p>Relief biasa meninggalkan ${C.kosong} slot kosong dan ${C.lebih} guru melebihi had mengajar. Cadangan: bekukan <b>${esc(teksBeku(C.beku))}</b> pada hari ini.</p>
      ${C.belum ? `<p class="merah"><b>Amaran:</b> ${C.belum} slot masih kosong walaupun jadual anjal digunakan. GB perlu memutuskan tindakan seterusnya.</p>` : ''}
      <ul>${senaraiPecah(C.pecahan, C.beku)}</ul>${amaranPadat(C.pecahan, C.beku)}
      ${guruKhas().length ? `<label class="suis"><input type="checkbox" id="aKhas" ${P.khas ? 'checked' : ''}><span><b>Sertakan guru tanpa jadual</b>${guruKhas().map((k) => esc(nama(k))).join(', ')} dikira pada tarikh ini sahaja. Pastikan kelas beliau ditangguhkan.</span></label>` : ''}
      <div class="borang"><label>Kebenaran diberi oleh<select id="aOleh"><option value="">Pilih</option><option>Guru Besar</option><option>PK Pentadbiran</option><option>PK HEM</option><option>PK Kokurikulum</option></select></label>
      <label>Nama<input id="aNama" maxlength="80"></label><label>Catatan (pilihan)<input id="aSebab" maxlength="120"></label>${S.rekod[P.tarikh] ? '<label>Mula pada pukul (kosongkan jika sepanjang hari)<input type="time" id="aMula"></label>' : ''}</div>
      <p id="aRalat" class="merah" role="alert"></p>
      <button type="button" class="utama" data-anjal="aktif">Aktifkan jadual anjal</button>`;
  else e.innerHTML = '';
}
function kira(pecah = S.tetapan.pecah, muat) {
  P.cadang = null;
  if (!muat && kiraAnjal()) {
    ingat();
    P.disimpan = false;
    return;
  }
  P.pecah = pecah;
  P.T = Enjin.jana({
    data: S.data,
    tarikh: P.tarikh,
    absen: P.absen,
    sejarah: sejarah(P.tarikh),
    tetap: P.tetap,
    had: S.tetapan.had,
    pasangan: S.tetapan.pasangan,
    pecah,
    sekat: sekatAktif(P.tarikh),
  });
  if (P.cadang) {
    const o = opsyenAnjal(),
      H = Object.values(Anjal.semakHad(o, [{ dari: 0, beku: [] }], P.T));
    P.cadang.kosong = P.T.filter((t) => t.status === 'BELUM').length;
    P.cadang.lebih = H.filter((x) => x.minit > o.jam || x.terus > o.terus).length;
  }
  ingat();
  P.disimpan = false;
}
function ingat() {
  const o = {};
  P.T.forEach((t) => {
    if (t.relief) o[t.id] = { kod: t.relief, manual: t.manual };
    else if (t.manual) o[t.id] = { kod: 'X', manual: true };
  });
  P.tetap = { ...P.tetap, ...o };
}

const kapital = (h) => h[0] + h.slice(1).toLowerCase();
function papar() {
  $('#tarikh').value = P.tarikh;
  const h = Enjin.hari(P.tarikh),
    cuti = h === 'AHAD' || h === 'SABTU';
  $('#hari').textContent = kapital(h);
  $('#tarikhPenuh').textContent = tp(P.tarikh);
  $('#cuti').hidden = !cuti;
  $('#cari').disabled = cuti;
  $('#senarai').innerHTML = P.absen
    .map((a, i) => {
      const L = sesiGuru(a.kod);
      return `<li><div class="atas"><b>${esc(nama(a.kod))}</b><button type="button" class="teks" data-buang="${i}" aria-label="Buang ${esc(nama(a.kod))}">Buang</button></div>
    <div class="butir"><label>Sebab<select data-sebab="${i}">${[...new Set([...SEBAB, namaSebab(a.sebab)])].map((x) => `<option ${x === namaSebab(a.sebab) ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></label><label>Hingga<input type="date" data-hingga="${i}" min="${P.tarikh}" value="${(cutiAktif(P.tarikh).find((c) => c.kod === a.kod) || { tamat: P.tarikh }).tamat}"></label></div>
    ${L.length ? `<div class="cipan" role="group" aria-label="Kelas yang ditinggalkan">${L.map((s) => `<button type="button" class="cip" data-cip="${i}" data-m="${s.mula}" aria-pressed="${!a.sesi || a.sesi.includes(s.mula)}"><b>${lbl(s)}</b><span>${esc(s.kelas)} ${esc(s.subj)}</span></button>`).join('')}</div>` : '<p class="nota">Tiada kelas pada hari ini.</p>'}</li>`;
    })
    .join('');
  $('#arahan').hidden = !P.absen.length;
  $('#jana').disabled = !P.absen.length || cuti;
  cariTutup();
  paparSekat();
  paparHasil();
}
/* Senarai sebab: [nama, warna latar, warna teks]. Digunakan di skrin dan PDF. Tambah atau ubah di sini sahaja. */
const SEBAB_WARNA = [
  ['MESYUARAT/TAKLIMAT', '#dfe2fb', '#1f2390'], // biru
  ['BENGKEL/KURSUS', '#c4ecec', '#0b4a50'], // biru kehijauan
  ['AKTIVITI SEKOLAH', '#ffdcb8', '#743300'], // jingga
  ['TUGAS RASMI (LUAR)', '#fbd3e8', '#7d1553'], // merah jambu
  ['CUTI SAKIT (MC)', '#fff0a0', '#5c4a00'], // kuning
  ['CRK', '#d3f0da', '#0d5a28'], // hijau
  ['TEMUJANJI HOSPITAL/TIMESLIP', '#fbcdc6', '#861b10'], // merah
  ['LAIN-LAIN', '#e0e2ea', '#434860'], // kelabu
];
const SEBAB = SEBAB_WARNA.map((x) => x[0]);
/* Nama lama dalam rekod terdahulu dipaparkan dengan nama baharu */
const SEBAB_LAMA = {
  MC: 'CUTI SAKIT (MC)',
  Berkursus: 'BENGKEL/KURSUS',
  Mesyuarat: 'MESYUARAT/TAKLIMAT',
  'Tugas rasmi': 'TUGAS RASMI (LUAR)',
  'Lain-lain': 'LAIN-LAIN',
};
const namaSebab = (s) => SEBAB_LAMA[s] || s || '';
/* Ruang selepas garis miring supaya teks boleh dibalut dalam lajur PDF */
const sebabPDF = (s) => s.replace(/\//g, '/ ');
/* carian nama guru */
let cariL = [],
  cariI = -1;
function cariTutup() {
  $('#cadangan').hidden = true;
  $('#cari').setAttribute('aria-expanded', 'false');
  $('#cari').removeAttribute('aria-activedescendant');
  cariI = -1;
}
function cariPapar() {
  const q = $('#cari').value.trim().toUpperCase().split(/\s+/).filter(Boolean),
    ada = new Set(P.absen.map((a) => a.kod));
  cariL = S.data.guru
    .filter((g) => g.aktif && !ada.has(g.kod) && q.every((x) => (g.nama + ' ' + g.kod).toUpperCase().includes(x)))
    .sort((a, b) => a.nama.localeCompare(b.nama));
  if (cariI >= cariL.length) cariI = cariL.length - 1;
  $('#cadangan').innerHTML = cariL.length
    ? cariL
        .map(
          (g, i) =>
            `<li role="option" id="op${i}" data-kod="${esc(g.kod)}" aria-selected="${i === cariI}">${esc(g.nama)}<small>${sesiGuru(g.kod).length} sesi</small></li>`,
        )
        .join('')
    : '<li class="tiada">Tiada nama yang sepadan.</li>';
  $('#cadangan').hidden = false;
  $('#cari').setAttribute('aria-expanded', 'true');
  if (cariI >= 0) {
    $('#cari').setAttribute('aria-activedescendant', 'op' + cariI);
    $('#op' + cariI).scrollIntoView({ block: 'nearest' });
  } else $('#cari').removeAttribute('aria-activedescendant');
}
function tambah(kod) {
  P.absen.push({ kod, sebab: 'CUTI SAKIT (MC)', sesi: null });
  ubah();
  $('#cari').value = '';
  papar();
  $('#cari').focus({ preventScroll: true });
}
function ubah() {
  P.berubah = !!P.T || P.berubah;
  P.T = null;
  P.disimpan = false;
}
function paparHasil() {
  simpanDraf();
  const T = P.T;
  $('#hasil').hidden = !T;
  $('#kosong').hidden = !!T;
  if (!T) {
    $('#kosongTajuk').textContent = P.berubah ? 'Senarai guru sudah berubah' : 'Jadual relief akan dipaparkan di sini';
    $('#kosongTeks').textContent = P.berubah
      ? 'Tekan Jana relief untuk mengemas kini jadual. Agihan yang masih sah dikekalkan.'
      : P.absen.length
        ? 'Semak kelas yang ditinggalkan, kemudian tekan Jana relief.'
        : 'Cari dan pilih guru yang tidak hadir untuk bermula.';
    return;
  }
  P.berubah = false;
  paparAnjal();
  const oA = P.anjal && opsyenAnjal(),
    lebihHad = P.anjal ? Anjal.penyemak(oA, P.anjal.fasa, T) : () => false;
  const perlu = T.filter((t) => t.status !== 'TIDAK'),
    belum = T.filter((t) => t.status === 'BELUM').length,
    H = sejarah(P.tarikh),
    orang = new Set(T.map((t) => t.relief).filter(Boolean)).size;
  $('#status').textContent = P.disimpan ? 'Disimpan' : 'Belum disimpan';
  $('#status').className = 'lencana ' + (P.disimpan ? 'hijau' : 'kuning');
  $('#ringkas').innerHTML = !perlu.length
    ? 'Tiada relief diperlukan.'
    : `${orang} guru relief bertugas.`;
  $('#kad').innerHTML = [
    ['kadKuning', P.absen.length, 'Guru tidak hadir'],
    ['kadBiru', perlu.length, 'Tugasan relief'],
    belum ? ['kadAmaran', belum, 'Belum diagihkan'] : ['kadHijau', perlu.length, 'Semua diagihkan'],
  ]
    .map(([k, n, t]) => `<div class="${k}"><b>${n}</b><span>${t}</span></div>`)
    .join('');
  $('#peraturan').textContent = P.anjal
    ? `Guru digilirkan dalam had ${S.tetapan.hadJam || 4} jam sehari dan ${S.tetapan.hadTerus || 2} jam tanpa henti.`
    : P.pecah
    ? 'Satu masa satu guru: tiada guru mendapat dua masa berturut-turut dalam kelas yang sama.'
    : 'Seorang guru mengambil keseluruhan sesi yang berterusan.';
  const K = new Map();
  T.forEach((t, i) => {
    const k = lbl(t);
    K.has(k) || K.set(k, []);
    K.get(k).push([t, i]);
  });
  $('#jadual').innerHTML = T.length
    ? '<div class="kepalaJadual" aria-hidden="true"><span>Masa</span><div><span>Kelas</span><span>Guru tidak hadir</span><span>Guru relief</span></div></div>' +
      [...K]
        .map(
          ([k, L]) =>
            `<section class="masa"><h3>${k}<small>${esc([...new Set(L.map(([t]) => t.period))].join(', '))}</small></h3><div>${L.map(
              ([t, i]) => {
                const pl = Enjin.pilihan(T, t, H, P.pecah && !P.anjal),
                  sp = guruSimpanan(t);
                return `<div class="tugas ${t.status}"><div class="kelas"><b>${esc(t.kelas)}</b><span>${t.anjal ? 'Kelas gabungan' : esc(t.subj)}</span></div><div class="asal">${t.anjal ? '<span class="sb sbAnjal">JADUAL ANJAL</span>' : `<span>${esc(nama(t.kod))}</span>${labelSebab(sebabGuru(P.absen, t.kod))}`}</div><div class="relief"><select data-i="${i}" aria-label="Guru relief ${k} ${esc(t.kelas)}">${t.status === 'BELUM' ? `<option value="" selected>Belum diagihkan${pl.length ? '' : sp.length ? ' (guru tanpa jadual boleh dipilih)' : ' (tiada guru kosong)'}</option>` : ''}<option value="X" ${t.status === 'TIDAK' ? 'selected' : ''}>${esc(t.status === 'TIDAK' ? t.nota : 'Tidak perlu relief')}</option>${pl.map((p) => `<option value="${esc(p.kod)}" ${p.kod === t.relief ? 'selected' : ''}>${esc(nama(p.kod))} (${p.beban})${lebihHad(p.kod, t) ? ', melebihi had' : ''}</option>`).join('')}${sp.length ? `<optgroup label="Jika diperlukan (semak jadual beliau)">${sp.map((k) => `<option value="${esc(k)}" ${k === t.relief ? 'selected' : ''}>${esc(nama(k))} (${bebanGuru(k, H)})</option>`).join('')}</optgroup>` : ''}</select>${t.manual ? '<small>Dipilih secara manual</small>' : ''}</div></div>`;
              },
            ).join('')}</div></section>`,
        )
        .join('')
    : '<p class="nota">Guru yang dipilih tiada kelas pada waktu tersebut.</p>';
}
/* guru tanpa jadual yang tidak ditanda: ditawarkan untuk pilihan manual sahaja */
function guruSimpanan(t) {
  const tiada = new Set(P.absen.map((a) => a.kod)),
    tindih = (a) => a.mula < t.tamat && a.tamat > t.mula,
    sekat = sekatAktif(P.tarikh);
  return S.data.guru
    .filter((g) => g.khas && g.aktif && !g.terima && !tiada.has(g.kod) && !t.calon?.includes(g.kod))
    .map((g) => g.kod)
    .filter(
      (k) =>
        !sekat.some((s) => s.kod === k && tindih(s)) &&
        !P.T.some((o) => o !== t && o.relief === k && (tindih(o) || (P.pecah && !P.anjal && Enjin.berturut(o, t)))),
    );
}
const bebanGuru = (k, H) =>
  Math.round(((H[k] || 0) + P.T.filter((t) => t.relief === k).reduce((n, t) => n + Enjin.waktu(t), 0)) * 100) / 100;
function rekodkan() {
  S.rekod[P.tarikh] = {
    pecah: P.pecah,
    absen: structuredClone(P.absen),
    tugasan: P.T.map(({ calon, ...t }) => t),
    ...(P.anjal ? { anjal: (({ dari, ...a }) => structuredClone(a))(P.anjal) } : {}),
    pada: new Date().toISOString(),
  };
  P.disimpan = true;
  P.asal = tandaKerja();
  buangDraf();
  return tanda('R|' + P.tarikh);
}
/* nama ringkas untuk grid: bahagian sebelum BIN/BINTI/A/L/A/P */
const namaRingkas = (k) => nama(k).split(/\s+(?:BIN|BINTI|BT\.?|B\.|A\/L|A\/P)\s+/i)[0];
function pdfAnjal(d, t, R, y) {
  const A = R.anjal,
    beku = [...new Set(A.fasa.flatMap((f) => f.beku))].sort(),
    w = d.internal.pageSize.getWidth(),
    pecah = beku.map((x) => `${A.pecahan[x].asal} ke ${A.pecahan[x].ke.join(', ')}`).join(';  ');
  const tx = d.setFont('helvetica', 'normal').setFontSize(9).splitTextToSize(`Kelas dipecahkan: ${pecah}.   Kebenaran: ${A.lulus.oleh}, ${A.lulus.nama}.`, w - 38);
  d.text(tx, 14, y);
  y += tx.length * 4;
  for (const x of beku) {
    const T = R.tugasan.filter((s) => s.anjal && Anjal.tahun(s.kelas) === x),
      M = [...new Map(T.map((s) => [s.mula, s])).values()].sort((a, b) => a.mula - b.mula),
      lb = (w - 28 - 22) / M.length;
    d.autoTable({
      startY: y,
      margin: { left: 14, right: 14, bottom: 14 },
      head: [['Tahun ' + x, ...M.map(lbl)]],
      body: A.pecahan[x].ke.map((k) => {
        const b = [k];
        for (let i = 0; i < M.length; ) {
          const g = (T.find((s) => s.kelas === k && s.mula === M[i].mula) || {}).relief;
          let n = 1;
          while (g && i + n < M.length && M[i + n].mula === M[i + n - 1].tamat && (T.find((s) => s.kelas === k && s.mula === M[i + n].mula) || {}).relief === g) n++;
          b.push({ content: g ? namaRingkas(g) : 'BELUM DIAGIHKAN', colSpan: n, styles: g ? {} : { textColor: [170, 20, 20], fontStyle: 'bold' } });
          i += n;
        }
        return b;
      }),
      theme: 'grid',
      styles: { font: 'helvetica', fontSize: 7, cellPadding: 1.1, halign: 'center', valign: 'middle', lineColor: [150, 158, 175], lineWidth: 0.15, textColor: 20 },
      headStyles: { fillColor: [38, 42, 140], textColor: 255, fontSize: 7 },
      columnStyles: { 0: { cellWidth: 22, fontStyle: 'bold' }, ...Object.fromEntries(M.map((_, i) => [i + 1, { cellWidth: lb }])) },
      pageBreak: 'avoid',
    });
    y = d.lastAutoTable.finalY + 2.5;
  }
  return y + 3;
}
function buatPDF(t, R) {
  const { jsPDF } = window.jspdf,
    d = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' }),
    w = d.internal.pageSize.getWidth(),
    L = R.tugasan.filter((x) => !x.anjal),
    sb = S.tetapan.sebabPDF !== false,
    ir = sb ? 7 : 6,
    lebar = sb ? [10, 18, 25, 36, 21, 51, 30, 55, 23] : [10, 18, 25, 38, 23, 58, 65, 32],
    LH = 23,
    LW = (LH * $('#logo').naturalWidth) / $('#logo').naturalHeight;
  d.setProperties({ title: 'Jadual Guru Relief ' + tk(t) });
  const lg = logoData();
  if (lg) d.addImage(lg, 'PNG', 14, 7, LW, LH);
  d.setTextColor(27, 31, 75);
  d.setFont('helvetica', 'bold')
    .setFontSize(16)
    .text(S.tetapan.sekolah, w / 2, 14, { align: 'center' });
  d.setTextColor(0)
    .setFontSize(13)
    .text(R.anjal ? 'JADUAL ANJAL DAN GURU RELIEF' : 'JADUAL GURU RELIEF', w / 2, 21, { align: 'center' });
  d.setFontSize(11).text(`Tarikh: ${tk(t)}     Hari: ${Enjin.hari(t)}`, w / 2, 27.5, { align: 'center' });
  const tx = d
    .setFont('helvetica', 'normal')
    .setFontSize(9)
    .splitTextToSize('Guru tidak hadir: ' + R.absen.map((a) => nama(a.kod)).join(', '), w - 28);
  d.text(tx, 14, 36);
  let y0 = 36 + tx.length * 4;
  if (R.anjal) y0 = pdfAnjal(d, t, R, y0);
  if (L.length || !R.anjal) d.autoTable({
    startY: y0,
    margin: { left: 14, right: 14, bottom: 16 },
    head: [['Bil', 'Period', 'Masa', 'Kelas', 'Subjek', 'Guru asal', ...(sb ? ['Sebab'] : []), 'Guru relief', 'Tandatangan']],
    body: L.map((x, i) => [
      i + 1,
      x.period,
      lbl(x),
      x.kelas,
      x.subj,
      nama(x.kod),
      ...(sb ? [sebabPDF(sebabGuru(R.absen, x.kod))] : []),
      x.relief ? nama(x.relief) : x.status === 'BELUM' ? 'BELUM DIAGIHKAN' : x.nota,
      '',
    ]),
    styles: {
      font: 'helvetica',
      fontSize: 9,
      cellPadding: 1.9,
      lineColor: [170, 178, 190],
      lineWidth: 0.15,
      valign: 'middle',
      textColor: 20,
    },
    headStyles: { fillColor: [38, 42, 140], textColor: 255, halign: 'center' },
    rowPageBreak: 'avoid',
    columnStyles: Object.fromEntries(
      lebar.map((w, i) => [
        i,
        {
          cellWidth: w,
          halign: [0, 1, 2, 4].includes(i) || (sb && i === 6) ? 'center' : 'left',
          fontStyle: i === ir ? 'bold' : 'normal',
          ...(sb && i === 6 ? { fontSize: 8 } : {}),
        },
      ]),
    ),
    didParseCell: (c) => {
      if (sb && c.section === 'body' && c.column.index === 6)
        [c.cell.styles.fillColor, c.cell.styles.textColor] = warnaSebab(sebabGuru(R.absen, L[c.row.index].kod));
      if (c.section === 'body' && c.column.index === ir) {
        const x = L[c.row.index];
        if (x.status === 'BELUM') c.cell.styles.textColor = [170, 20, 20];
        if (x.status === 'TIDAK') {
          c.cell.styles.fontStyle = 'normal';
          c.cell.styles.textColor = [90, 98, 110];
        }
      }
    },
  });
  const h = d.internal.pageSize.getHeight();
  let y = d.lastAutoTable.finalY + 15;
  if (y > h - 16) {
    d.addPage();
    y = 30;
  }
  d.setFontSize(9).setTextColor(0).setFont('helvetica', 'normal');
  d.text('Disediakan oleh: ______________________________', 14, y);
  d.text('Disahkan oleh: ______________________________', w - 14, y, { align: 'right' });
  const n = d.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    d.setPage(i);
    d.setFontSize(8)
      .setTextColor(110)
      .text(`Halaman ${i} / ${n}`, w / 2, h - 7, { align: 'center' });
  }
  return d;
}
const warnaSebab = (s) => (SEBAB_WARNA.find((x) => x[0] === s) || SEBAB_WARNA[SEBAB_WARNA.length - 1]).slice(1);
const labelSebab = (s) => {
  const [latar, teks] = warnaSebab(s);
  return `<span class="sb" style="background:${latar};color:${teks}">${esc(s)}</span>`;
};
const sebabGuru = (L, k) => namaSebab((L.find((a) => a.kod === k) || {}).sebab);
const failPDF = (t) => `JADUAL_RELIEF_${t}.pdf`;
function teks() {
  if (P.anjal) return teksAnjal();
  const L = P.T.filter((t) => t.status !== 'TIDAK');
  return (
    `*JADUAL GURU RELIEF*\n${tk(P.tarikh)} (${Enjin.hari(P.tarikh)})\n` +
    L.map(
      (t) => `\n• ${lbl(t)} | ${t.kelas} | ${t.subj}\n  ${nama(t.kod)} ➜ *${t.relief ? nama(t.relief) : 'BELUM DIAGIHKAN'}*`,
    ).join('') +
    '\n\nMohon guru mengambil maklum. Terima kasih.'
  );
}
async function salin(s) {
  try {
    await navigator.clipboard.writeText(s);
  } catch (e) {
    const a = document.createElement('textarea');
    a.value = s;
    document.body.append(a);
    a.select();
    const ok = document.execCommand('copy');
    a.remove();
    if (!ok) return toast('Pelayar menghalang salinan.', 1);
  }
  toast('Teks disalin. Tampal di WhatsApp atau Telegram.');
}
function turun(nm, isi) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([isi], { type: 'application/json' }));
  a.download = nm;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

function paparRekod() {
  const K = Object.keys(S.rekod).sort().reverse();
  $('#rekodSenarai').innerHTML = K.length
    ? K.map((t) => {
        const r = S.rekod[t],
          b = r.tugasan.filter((x) => x.status === 'BELUM').length;
        return `<tr><td data-l="Tarikh"><b>${tp(t)}</b> ${kapital(Enjin.hari(t))}${r.anjal ? ' <span class="sb sbAnjal">ANJAL</span>' : ''}</td><td data-l="Tidak hadir">${r.absen.length}</td><td data-l="Relief">${r.tugasan.filter((x) => x.relief).length}${b ? ` <span class="merah">(${b} belum)</span>` : ''}</td><td class="btns"><button data-buka="${t}">Buka</button><button data-pdf="${t}">PDF</button><button data-padam="${t}" class="lembut">Padam</button></td></tr>`;
      }).join('')
    : '<tr><td colspan="4">Belum ada rekod.</td></tr>';
  const o = {};
  for (const [d, r] of Object.entries(S.rekod))
    if (d >= S.tetapan.mula)
      for (const x of r.tugasan)
        if (x.relief && Enjin.waktu(x)) {
          const e = (o[x.relief] ||= { n: 0, w: 0 });
          e.n++;
          e.w += Enjin.waktu(x);
        }
  const L = S.data.guru
      .filter((g) => g.aktif || o[g.kod])
      .map((g) => ({ nama: g.nama, terima: g.terima, ...(o[g.kod] || { n: 0, w: 0 }) }))
      .sort((a, b) => b.w - a.w || a.nama.localeCompare(b.nama)),
    mx = Math.max(1, ...L.map((x) => x.w)),
    layak = L.filter((x) => x.terima),
    purata = layak.reduce((n, x) => n + x.w, 0) / (layak.length || 1),
    aras = (w) => (w > purata + 3 ? 'tinggi' : w > purata + 1 ? 'sederhana' : 'rendah');
  $('#bebanNota').textContent = `Purata ${purata.toFixed(1)} waktu. Kuning: melebihi purata lebih daripada 1 waktu. Merah: lebih daripada 3 waktu.`;
  $('#statistik').innerHTML = L.map(
    (x) =>
      `<tr><td data-l="Guru">${esc(x.nama)}${x.terima ? '' : ' <small>(dikecualikan)</small>'}</td><td data-l="Tugasan">${x.n}</td><td data-l="Waktu"><div class="bar ${aras(x.w)}"><i style="width:${(x.w / mx) * 100}%"></i><b>${Math.round(x.w * 100) / 100}</b></div></td></tr>`,
  ).join('');
}
function paparTetapan() {
  const t = S.tetapan;
  $('#awanSheet').hidden = !S.tetapan.sheet;
  $('#awanSheet').href = S.tetapan.sheet || '#';
  $('#tSheet').value = S.tetapan.sheet || '';
  $('#awanPeranti').textContent = S.awan.peranti;
  $('#tSekolah').value = t.sekolah;
  $('#tHad').value = t.had;
  $('#tMula').value = t.mula;
  $('#tPasangan').value = t.pasangan.join(', ');
  $('#tPecah').checked = t.pecah;
  $('#tSebab').checked = t.sebabPDF !== false;
  $('#tAnjal').checked = !!t.anjal;
  $('#anjalHad').hidden = !t.anjal;
  $('#tJam').value = t.hadJam || 4;
  $('#tTerus').value = t.hadTerus || 2;
  $('#sumber').textContent = `${S.data.sumber}: ${S.data.guru.length} guru, ${S.data.sesi.length} sesi mengajar`;
  $('#tarikhSandaran').textContent = S.sandaran ? 'Sandaran terakhir: ' + tk(S.sandaran) : 'Belum pernah dibuat sandaran.';
  $('#guruSenarai').innerHTML = S.data.guru
    .map(
      (g, i) =>
        `<tr${g.khas && !g.aktif ? ' hidden' : ''}><td data-l="Kod">${esc(g.kod)}${g.khas ? `<small>Tanpa jadual</small><button type="button" class="teks" data-buangguru="${i}" aria-label="Buang ${esc(g.nama)}">Buang</button>` : ''}</td><td data-l="Nama"><input data-nama="${i}" value="${esc(g.nama)}" aria-label="Nama ${esc(g.kod)}"></td><td data-l="Terima relief"><input type="checkbox" data-terima="${i}" ${g.terima ? 'checked' : ''} aria-label="Terima relief ${esc(g.nama)}"></td></tr>`,
    )
    .join('');
}
function paparSekolah() {
  $('#sekolah').textContent = S.tetapan.sekolah;
}
function tab(n) {
  document.querySelectorAll('nav button').forEach((b) => b.setAttribute('aria-current', b.dataset.tab === n));
  document.querySelectorAll('main>section').forEach((s) => (s.hidden = s.id !== n));
  if (n === 'rekod') paparRekod();
  if (n === 'tetapan') paparTetapan();
  if (n === 'laporan') paparLaporan();
  scrollTo(0, 0);
}

/* hari sebelum / selepas, melangkau hujung minggu */
function langkah(n) {
  let d = new Date(P.tarikh + 'T00:00:00');
  do d.setDate(d.getDate() + n);
  while (d.getDay() % 6 === 0);
  $('#tarikh').value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  $('#tarikh').onchange({ target: $('#tarikh') });
}
$('#semalam').onclick = () => langkah(-1);
$('#esok').onclick = () => langkah(1);
document.querySelector('nav').onclick = (e) => {
  const b = e.target.closest('button');
  if (b) {
    if (b.dataset.tab === 'utama') papar();
    tab(b.dataset.tab);
  }
};
$('#tarikh').onchange = (e) => {
  const t = e.target.value;
  if (!t || (P.T && !P.disimpan && !confirm('Jadual ini belum disimpan. Tukar tarikh juga?')))
    return void (e.target.value = P.tarikh);
  muatTarikh(t);
};
$('#cari').onfocus = cariPapar;
$('#cari').onclick = cariPapar;
$('#cari').oninput = () => {
  cariI = $('#cari').value.trim() ? 0 : -1;
  cariPapar();
};
$('#cari').onkeydown = (e) => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    if ($('#cadangan').hidden) cariPapar();
    cariI = Math.max(0, Math.min(cariL.length - 1, cariI + (e.key === 'ArrowDown' ? 1 : -1)));
    cariPapar();
  } else if (e.key === 'Enter' && !$('#cadangan').hidden && cariL[cariI]) {
    e.preventDefault();
    tambah(cariL[cariI].kod);
  } else if (e.key === 'Escape' || e.key === 'Tab') cariTutup();
};
$('#cadangan').onmousedown = (e) => e.preventDefault();
$('#cadangan').onclick = (e) => {
  const l = e.target.closest('[data-kod]');
  if (l) {
    tambah(l.dataset.kod);
    $('#cari').blur();
  }
};
document.addEventListener('click', (e) => {
  if (!e.target.closest('.carian')) cariTutup();
});
$('#senarai').onclick = (e) => {
  const b = e.target.closest('[data-buang]'),
    c = e.target.closest('[data-cip]');
  if (b) {
    const a = P.absen[+b.dataset.buang],
      c = cutiAktif(P.tarikh).find((c) => c.kod === a.kod);
    if (c) {
      if (
        c.mula !== c.tamat &&
        confirm(
          `${nama(a.kod)} ditanda tidak hadir ${tk(c.mula)} hingga ${tk(c.tamat)}.\n\nOK: buang untuk semua hari.\nCancel: buang untuk hari ini sahaja.`,
        )
      )
        delete S.cuti[c.id];
      else (c.tanpa ||= []).push(P.tarikh);
      tanda('C|' + c.id);
    }
    P.absen.splice(P.absen.indexOf(a), 1);
    ubah();
    papar();
  }
  if (c) {
    const a = P.absen[+c.dataset.cip],
      m = +c.dataset.m,
      L = sesiGuru(a.kod).map((s) => s.mula),
      p = a.sesi || L,
      n = p.includes(m) ? p.filter((x) => x !== m) : [...p, m].sort((x, y) => x - y);
    if (!n.length) return toast('Sekurang-kurangnya satu kelas perlu dipilih. Tekan Buang jika guru ini hadir.', 1);
    a.sesi = n.length === L.length ? null : n;
    ubah();
    papar();
    document.querySelector(`[data-cip="${c.dataset.cip}"][data-m="${m}"]`)?.focus();
  }
};
$('#senarai').onchange = (e) => {
  const i = e.target.dataset.sebab,
    h = e.target.dataset.hingga;
  if (i !== undefined) {
    const a = P.absen[+i],
      c = cutiAktif(P.tarikh).find((c) => c.kod === a.kod);
    a.sebab = e.target.value;
    if (c) {
      c.sebab = a.sebab;
      tanda('C|' + c.id);
    }
    P.disimpan = false;
    if (P.T) paparHasil();
    else simpanDraf();
  }
  if (h !== undefined) {
    const a = P.absen[+h],
      t = e.target.value,
      c = cutiAktif(P.tarikh).find((c) => c.kod === a.kod);
    if (!t || t < P.tarikh) {
      papar();
      return toast('Tarikh akhir mesti sama atau selepas ' + tk(P.tarikh) + '.', 1);
    }
    if (c) {
      if (c.mula === t) delete S.cuti[c.id];
      else c.tamat = t;
      tanda('C|' + c.id);
    } else if (t > P.tarikh) {
      const id = idBaru();
      S.cuti[id] = { id, kod: a.kod, sebab: a.sebab, mula: P.tarikh, tamat: t };
      tanda('C|' + id);
    }
    papar();
    if (t > P.tarikh) toast(nama(a.kod) + ' akan tersenarai sendiri setiap hari hingga ' + tk(t) + '.');
  }
};
$('#tambahSekat').onclick = () => {
  const m = (x) => {
      const [h, n] = x.split(':');
      return +h * 60 + +n;
    },
    kod = $('#sGuru').value,
    a = $('#sMula').value,
    z = $('#sTamat').value;
  if (!kod || !a || !z || m(z) <= m(a)) return toast(!kod ? 'Pilih guru dahulu.' : 'Masa tamat mesti selepas masa mula.', 1);
  const id = idBaru(),
    j = $('#sUlang').value;
  S.kecuali[id] = {
    id,
    kod,
    jenis: j,
    nilai: j === 'tarikh' ? P.tarikh : Enjin.hari(P.tarikh),
    mula: m(a),
    tamat: m(z),
    nota: $('#sNota').value.trim(),
  };
  tanda('X|' + id);
  $('#sNota').value = '';
  if (P.T) ubah();
  papar();
};
$('#sekatSenarai').onclick = (e) => {
  const b = e.target.closest('[data-sekat]');
  if (b) {
    delete S.kecuali[b.dataset.sekat];
    tanda('X|' + b.dataset.sekat);
    if (P.T) ubah();
    papar();
  }
};
$('#jana').onclick = async () => {
  // semak data pusat dahulu, kecuali baru disegerakkan; jangan tahan pengguna lebih 3 saat
  if (S.awan.url && !(awanMasa && Date.now() - awanMasa < 45000)) {
    const b = $('#jana'),
      t = P.tarikh;
    b.disabled = true;
    b.textContent = 'Menyemak data pusat';
    await Promise.race([segerak(), new Promise((r) => setTimeout(r, 3000))]);
    b.textContent = 'Jana relief';
    b.disabled = !P.absen.length;
    if (P.tarikh !== t || !P.absen.length) return;
  }
  kira();
  paparHasil();
  if (P.cadang || P.anjal || matchMedia('(max-width:900px)').matches)
    $('#hasil').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
};
$('#semula').onclick = () => {
  if (!confirm('Buang semua pilihan manual dan jana agihan dari awal?')) return;
  P.tetap = {};
  kira();
  paparHasil();
};
$('#jadual').onchange = (e) => {
  const s = e.target.closest('select');
  if (!s || !s.value) return;
  const t = P.T[+s.dataset.i];
  P.tetap[t.id] = { kod: s.value, manual: true };
  t.manual = true;
  if (s.value === 'X') {
    t.relief = null;
    t.status = 'TIDAK';
    t.nota = 'Tidak perlu relief';
  } else {
    t.relief = s.value;
    t.status = 'ADA';
    t.nota = '';
  }
  if (P.anjal) Anjal.kiraBeban(opsyenAnjal(), P.anjal.fasa, P.T);
  P.disimpan = false;
  paparHasil();
};
$('#anjalKotak').onclick = (e) => {
  const a = e.target.dataset.anjal;
  if (a === 'aktif') {
    const oleh = $('#aOleh').value,
      n = $('#aNama').value.trim();
    if (!oleh || !n) return ($('#aRalat').textContent = 'Pilih pemberi kebenaran dan isi namanya.');
    const dari = minitMasa($('#aMula')?.value);
    P.tetap = manualSahaja();
    P.anjal = { lulusBeku: dari ? [] : P.cadang.beku, tutup4: dari ? 1 : P.cadang.tutup4, khas: !!P.khas, lulus: { oleh, nama: n, sebab: $('#aSebab').value.trim(), pada: new Date().toISOString() }, dari };
    kira();
    paparHasil();
    toast('Jadual anjal disusun. Semak, kemudian simpan.');
  }
  if (a === 'batal' && confirm('Batalkan jadual anjal untuk tarikh ini dan kembali kepada relief biasa?')) {
    P.anjal = null;
    P.tetap = Object.fromEntries(Object.entries(P.tetap).filter(([k]) => !k.startsWith('ANJAL-')));
    kira();
    paparHasil();
  }
};
$('#anjalKotak').onchange = (e) => {
  if (e.target.id === 'aKhas') {
    P.khas = e.target.checked;
    kira();
    paparHasil();
    if (!P.cadang) toast('Relief biasa sudah mencukupi dengan guru tanpa jadual. Jadual anjal tidak diperlukan.');
    return;
  }
  if (e.target.id !== 'aDari' || !P.anjal) return;
  P.anjal.dari = minitMasa(e.target.value);
  kira();
  paparHasil();
  if (P.anjal?.dari) toast('Slot sebelum ' + Enjin.masa(P.anjal.dari) + ' dikekalkan seperti dalam rekod.');
};
$('#pdf').onclick = async () => {
  if (!P.T.length) return toast('Tiada tugasan untuk dicetak.', 1);
  const n = P.T.filter((t) => t.status === 'BELUM').length;
  if (n && !confirm(n + ' tugasan belum diagihkan. Teruskan?')) return;
  const ok = rekodkan(),
    t = P.tarikh;
  paparHasil();
  try {
    await pustaka('pdf');
    buatPDF(t, S.rekod[t]).save(failPDF(t));
    toast(ok ? 'Rekod disimpan dan PDF dimuat turun.' : 'PDF dimuat turun, tetapi rekod tidak dapat disimpan.', !ok);
  } catch (e) {
    toast('Rekod disimpan, tetapi PDF gagal. ' + e.message, 1);
  }
};
$('#wa').onclick = () => salin(teks());
$('#slip').onclick = paparSlip;
$('#slipTutup').onclick = () => $('#slipKotak').close();
$('#slipSenarai').onclick = (e) => {
  const b = e.target.closest('[data-slip]');
  if (b) salin(teksSlip(b.dataset.slip));
};
$('#rekodSenarai').onclick = async (e) => {
  const d = e.target.dataset;
  if (d.buka) {
    muatTarikh(d.buka);
    tab('utama');
  }
  if (d.pdf)
    try {
      await pustaka('pdf');
      buatPDF(d.pdf, S.rekod[d.pdf]).save(failPDF(d.pdf));
    } catch (x) {
      toast(x.message, 1);
    }
  if (d.padam && confirm('Padam rekod ' + tk(d.padam) + '? Beban guru akan dikira semula.')) {
    delete S.rekod[d.padam];
    tanda('R|' + d.padam);
    if (P.tarikh === d.padam) muatTarikh(P.tarikh);
    paparRekod();
  }
};
$('#tAnjal').onchange = (e) => ($('#anjalHad').hidden = !e.target.checked);
$('#simpanTetapan').onclick = () => {
  const h = +$('#tHad').value,
    sh = $('#tSheet').value.trim();
  if (sh && !/^https:\/\/docs\.google\.com\//.test(sh))
    return toast('Pautan Google Sheet mesti bermula dengan https://docs.google.com/.', 1);
  if (!(h >= 1 && h <= 10) || !$('#tMula').value || !$('#tSekolah').value.trim()) return toast('Semak semula nilai tetapan.', 1);
  const jam = +$('#tJam').value,
    terus = +$('#tTerus').value;
  if (!(jam >= 2 && jam <= 6) || !(terus >= 1 && terus <= 4)) return toast('Had mengajar mesti 2 hingga 6 jam sehari, dan 1 hingga 4 jam tanpa henti.', 1);
  S.tetapan = {
    sekolah: $('#tSekolah').value.trim(),
    had: h,
    mula: $('#tMula').value,
    pasangan: $('#tPasangan')
      .value.split(',')
      .map((x) => x.trim().toUpperCase())
      .filter(Boolean),
    pecah: $('#tPecah').checked,
    sebabPDF: $('#tSebab').checked,
    ...($('#tAnjal').checked || S.tetapan.hadJam ? { anjal: $('#tAnjal').checked, hadJam: jam, hadTerus: terus } : {}),
    sheet: sh,
  };
  const ok = tanda('TETAPAN');
  if (P.T) ubah();
  paparSekolah();
  paparTetapan();
  toast(ok ? 'Tetapan disimpan.' : 'Tetapan tidak dapat disimpan.', !ok);
};
$('#guruSenarai').onchange = (e) => {
  const d = e.target.dataset;
  if (d.nama !== undefined) {
    const v = e.target.value.trim();
    if (!v) {
      e.target.value = S.data.guru[+d.nama].nama;
      return;
    }
    S.data.guru[+d.nama].nama = v;
  }
  if (d.terima !== undefined) S.data.guru[+d.terima].terima = e.target.checked;
  if (P.T) ubah();
  tanda('JADUAL');
};
$('#gTambah').onclick = () => {
  const n = $('#gNama').value.trim().toUpperCase().replace(/\s+/g, ' '),
    k = $('#gKod').value.trim().toUpperCase(),
    ada = S.data.guru.find((g) => g.kod === k);
  if (!n || !/^[A-Z0-9]{2,6}$/.test(k)) return toast('Isi nama dan kod 2 hingga 6 huruf atau nombor.', 1);
  if (ada && !(ada.khas && !ada.aktif)) return toast(`Kod ${k} sudah digunakan oleh ${ada.nama}.`, 1);
  if (ada) Object.assign(ada, { nama: n, terima: false, aktif: true });
  else S.data.guru.push({ kod: k, nama: n, terima: false, aktif: true, khas: true });
  $('#gNama').value = $('#gKod').value = '';
  if (P.T) ubah();
  tanda('JADUAL');
  papar();
  paparTetapan();
  toast(n + ' ditambah.');
};
$('#guruSenarai').onclick = (e) => {
  const i = e.target.dataset.buangguru;
  if (i === undefined) return;
  const g = S.data.guru[+i];
  if (!confirm(`Buang ${g.nama} daripada senarai? Rekod relief terdahulu dikekalkan.`)) return;
  g.aktif = false;
  if (P.T) ubah();
  tanda('JADUAL');
  papar();
  paparTetapan();
};
$('#sandar').onclick = () => {
  S.sandaran = hariIni();
  simpan();
  turun(`SANDARAN_RELIEF_${hariIni()}.json`, JSON.stringify({ ...S, awan: undefined }));
  paparTetapan();
};
$('#pulih').onchange = async (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try {
    const x = JSON.parse((await f.text()).replace(/"NAJ(?=["-])/g, '"MNH'));
    /* kod guru yang bertukar pada Dis 2026 */ if (
      x.versi !== 1 ||
      !x.rekod ||
      !x.data?.guru?.length ||
      !x.data?.sesi?.length ||
      !x.tetapan
    )
      throw 0;
    if (
      !confirm(
        `${S.awan.url ? 'Gabungkan sandaran ini ke dalam data pusat' : 'Ganti semua data semasa dengan sandaran ini'} (${Object.keys(x.rekod).length} rekod)?`,
      )
    )
      return;
    const w = S.awan,
      L = S;
    x.awan = w;
    S = lengkap(x);
    if (w.url) {
      for (const f of ['rekod', 'cuti', 'kecuali']) S[f] = { ...L[f], ...S[f] };
      kunciSemua().forEach((k) => (w.tertunda[k] = 1));
    }
    simpan();
    segerak();
    paparSekolah();
    muatTarikh(P.tarikh);
    paparTetapan();
    toast('Sandaran dipulihkan.');
  } catch (_) {
    toast('Fail ini bukan sandaran yang sah.', 1);
  }
};
/* Bandingkan jadual semasa dengan jadual baharu. Tiada apa-apa diubah di sini. */
function semakJadual(lama, baharu) {
  const aktif = lama.guru.filter((g) => g.aktif && !g.khas),
    L = new Map(lama.guru.map((g) => [g.kod, g])),
    B = new Map(baharu.guru.map((g) => [g.kod, g])),
    waktu = (d, k) => d.sesi.filter((s) => s.kod === k).reduce((n, s) => n + (s.tamat - s.mula) / 30, 0),
    cap = (d, k) => d.sesi.filter((s) => s.kod === k).map((s) => [s.hari, s.mula, s.tamat, s.kelas, s.subj].join()).sort().join('|'),
    keluar = aktif.filter((g) => !B.has(g.kod)),
    masuk = baharu.guru.filter((g) => !L.has(g.kod) || !L.get(g.kod).aktif),
    kod = masuk.flatMap((b) => keluar.filter((k) => k.nama === b.nama).map((k) => `${b.nama}: ${k.kod} menjadi ${b.kod}`)),
    nama2 = baharu.guru.filter((g) => L.has(g.kod) && L.get(g.kod).aktif && L.get(g.kod).nama !== g.nama).map((g) => `${g.kod}: ${L.get(g.kod).nama} menjadi ${g.nama}`),
    ubah = baharu.guru
      .filter((g) => L.has(g.kod) && !masuk.includes(g) && cap(lama, g.kod) !== cap(baharu, g.kod))
      .map((g) => {
        const [x, y] = [waktu(lama, g.kod), waktu(baharu, g.kod)];
        return `${g.nama}: ${x === y ? 'susunan, kelas atau subjek berubah' : `${x} kepada ${y} waktu`}`;
      }),
    tiadaWaktu = baharu.guru.filter((g) => !waktu(baharu, g.kod)).map((g) => g.nama);
  // kelas tanpa guru: kelas lain dalam tahun yang sama ada guru pada waktu itu
  const kelas = (d) => [...new Set(d.sesi.flatMap((s) => Enjin.set(s.kelas)))].filter((k) => /^\d/.test(k)).sort(),
    K = kelas(baharu),
    hilang = kelas(lama).filter((k) => !K.includes(k)),
    kosong = [];
  for (const h of ['ISNIN', 'SELASA', 'RABU', 'KHAMIS', 'JUMAAT']) {
    const P = baharu.sesi.filter((s) => s.hari === h).flatMap(Enjin.pecahSesi);
    for (const k of K) {
      const ada = P.filter((s) => Enjin.set(s.kelas).includes(k)),
        slot = [...new Map(P.filter((s) => s.kelas[0] === k[0] && /^\d/.test(s.kelas)).map((s) => [s.mula + '-' + s.tamat, s])).values()].sort((a, b) => a.mula - b.mula),
        G = [];
      for (const s of slot)
        if (!ada.some((a) => a.mula < s.tamat && a.tamat > s.mula)) {
          const p = G[G.length - 1];
          if (p && s.mula <= p.tamat) p.tamat = Math.max(p.tamat, s.tamat);
          else G.push({ mula: s.mula, tamat: s.tamat });
        }
      G.forEach((g) => kosong.push(`${k}, ${kapital(h)} ${lbl(g)}`));
    }
  }
  return { masuk: masuk.map((g) => `${g.nama} (${g.kod})`), keluar: keluar.map((g) => `${g.nama} (${g.kod})`), kod, nama: nama2, ubah, tiadaWaktu, hilang, kosong };
}
let jadualBaharu = null;
function paparSemakan() {
  const e = $('#semakImport');
  e.hidden = !jadualBaharu;
  if (!jadualBaharu) return (e.innerHTML = '');
  const { d, fail, r } = jadualBaharu,
    senarai = (t, L, amaran, nota) =>
      L.length
        ? `<details ${amaran || L.length <= 6 ? 'open' : ''}><summary class="${amaran ? 'merah' : ''}">${t}: ${L.length}</summary><ul>${L.slice(0, 60).map((x) => `<li>${esc(x)}</li>`).join('')}${L.length > 60 ? `<li>dan ${L.length - 60} lagi</li>` : ''}</ul>${nota ? `<p class="nota">${nota}</p>` : ''}</details>`
        : '',
    isi =
      senarai('Kelas tanpa guru', r.kosong, 1, 'Kelas lain dalam tahun yang sama ada guru pada waktu ini. Semak jadual dalam Excel.') +
      senarai('Kelas yang hilang', r.hilang, 1) +
      senarai('Kod bertukar bagi nama yang sama', r.kod, 1, 'Jika orang yang sama, kekalkan kod lama dalam Excel supaya beban relief beliau tidak bermula semula.') +
      senarai('Guru keluar', r.keluar, 1, 'Jika guru masih bertugas, nama beliau tertinggal dalam Excel.') +
      senarai('Guru masuk', r.masuk, 0, 'Guru baharu terus menerima relief. Buang tanda di senarai Guru jika perlu.') +
      senarai('Nama berubah bagi kod yang sama', r.nama, 1, 'Jika orang berbeza, gunakan kod baharu supaya beban relief tidak diwarisi.') +
      senarai('Guru tanpa waktu mengajar', r.tiadaWaktu, 1) +
      senarai('Waktu mengajar berubah', r.ubah, 0);
  e.innerHTML = `<h4>Semak sebelum ganti jadual</h4><p>${esc(fail)}: ${d.guru.length} guru, ${d.sesi.length} sesi. Jadual semasa: ${S.data.guru.filter((g) => g.aktif && !g.khas).length} guru, ${S.data.sesi.length} sesi.</p>
    ${isi || '<p class="ok">Tiada perbezaan dengan jadual semasa.</p>'}
    <p class="nota">Jadual belum diganti. Buat sandaran dahulu jika perlu.</p>
    <div class="aksi"><button type="button" class="utama" id="importYa">Ganti jadual</button><button type="button" id="importTidak">Batal</button></div>`;
}
$('#import').onchange = async (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try {
    await pustaka('excel');
    const d = Enjin.import(XLSX, XLSX.read(await f.arrayBuffer()));
    jadualBaharu = { d, fail: f.name, r: semakJadual(S.data, d) };
    paparSemakan();
    $('#semakImport').scrollIntoView({ block: 'start' });
  } catch (x) {
    jadualBaharu = null;
    paparSemakan();
    toast('Jadual tidak dimuatkan. ' + (x.message || ''), 1);
  }
};
$('#semakImport').onclick = (e) => {
  if (e.target.id === 'importTidak') {
    jadualBaharu = null;
    paparSemakan();
    toast('Dibatalkan. Jadual semasa dikekalkan.');
  }
  if (e.target.id !== 'importYa' || !jadualBaharu) return;
  const { d, fail } = jadualBaharu,
    lama = new Map(S.data.guru.map((g) => [g.kod, g])),
    baruK = new Set(d.guru.map((g) => g.kod));
  d.guru.forEach((g) => {
    const l = lama.get(g.kod);
    if (l) g.terima = l.terima;
  });
  const pernah = new Set(
    Object.values(S.rekod).flatMap((r) => [...r.absen.map((a) => a.kod), ...r.tugasan.flatMap((t) => [t.kod, t.relief])]),
  );
  S.data = {
    versi: 'import',
    sumber: fail,
    guru: [
      ...d.guru,
      // guru tanpa jadual dikekalkan kerana mereka memang tiada dalam fail Excel
      ...S.data.guru.filter((g) => !baruK.has(g.kod) && (g.khas || pernah.has(g.kod))).map((g) => (g.khas ? g : { ...g, aktif: false })),
    ],
    sesi: d.sesi,
  };
  jadualBaharu = null;
  tanda('JADUAL');
  muatTarikh(P.tarikh);
  paparSemakan();
  paparTetapan();
  toast('Jadual waktu baharu dimuatkan.');
};
$('#amaranSimpan').hidden = simpanOK;

/* ===== DATA PUSAT (Google Sheets melalui Apps Script) =====
   Setiap perkara ada kunci: TETAPAN, JADUAL, R|tarikh, C|cuti, X|kekecualian. Setiap kunci ada nombor versi di pelayan.
   Simpanan ditolak jika peranti lain sudah menukar kunci itu, jadi tiada data ditimpa secara senyap. */
const nilaiKunci = (k) =>
  k === 'TETAPAN' ? S.tetapan : k === 'JADUAL' ? S.data : ({ R: S.rekod, C: S.cuti, X: S.kecuali }[k[0]][k.slice(2)] ?? null);
const kunciSemua = () => [
  'TETAPAN',
  'JADUAL',
  ...Object.keys(S.rekod).map((x) => 'R|' + x),
  ...Object.keys(S.cuti).map((x) => 'C|' + x),
  ...Object.keys(S.kecuali).map((x) => 'X|' + x),
];
function guna(k, v) {
  if (k === 'TETAPAN') {
    if (v) S.tetapan = v;
  } else if (k === 'JADUAL') {
    if (v) S.data = v;
  } else {
    const o = { R: S.rekod, C: S.cuti, X: S.kecuali }[k[0]];
    if (v === null) delete o[k.slice(2)];
    else o[k.slice(2)] = v;
  }
}
function tanda(k) {
  if (S.awan.url) S.awan.tertunda[k] = 1;
  const ok = simpan();
  if (S.awan.url) segerak();
  return ok;
}
async function panggil(o, url = S.awan.url) {
  const h = new AbortController(),
    t = setTimeout(() => h.abort(), 40000);
  try {
    const r = await fetch(url, {
        method: 'POST',
        redirect: 'follow',
        signal: h.signal,
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ kunci: S.awan.kunci, peranti: S.awan.peranti, ...o }),
      }),
      x = await r.text();
    let j;
    try {
      j = JSON.parse(x);
    } catch (e) {
      throw new Error('Pelayan tidak membalas dengan betul. Semak tetapan Who has access: Anyone.');
    }
    if (j.sesi === false) paparMasuk(j.ralat, true);
    if (!j.ok) throw new Error(j.ralat);
    return j;
  } finally {
    clearTimeout(t);
  }
}
function paparanSheet(k) {
  const r = k[0] === 'R' && S.rekod[k.slice(2)];
  if (!r) return undefined;
  const t = k.slice(2),
    h = kapital(Enjin.hari(t));
  return {
    th: r.absen.map((a) => [
      h,
      a.kod,
      nama(a.kod),
      namaSebab(a.sebab),
      a.sesi
        ? a.sesi
            .map((m) => {
              const s = S.data.sesi.find((s) => s.kod === a.kod && s.hari === Enjin.hari(t) && s.mula === m);
              return s ? lbl(s) : Enjin.masa(m);
            })
            .join(', ')
        : 'Sepanjang hari',
    ]),
    tr: r.tugasan.map((x) => [
      h,
      x.period,
      lbl(x),
      x.kelas,
      x.subj,
      asalTugas(x),
      x.relief ? nama(x.relief) : '',
      x.relief ? 'Diagihkan' : x.status === 'BELUM' ? 'Belum diagihkan' : 'Tidak perlu',
      x.relief ? Enjin.waktu(x) : 0,
      x.manual ? x.nota || 'Pilihan manual' : x.nota || '',
    ]),
  };
}
function namaKunci(k) {
  return k === 'TETAPAN'
    ? 'Tetapan'
    : k === 'JADUAL'
      ? 'Jadual waktu'
      : k[0] === 'R'
        ? 'Rekod ' + tp(k.slice(2))
        : k[0] === 'C'
          ? 'Tempoh tidak hadir'
          : 'Kekecualian masa';
}
let jalan = null,
  lagi = false,
  awanRalat = '',
  awanMasa = null;
function segerak() {
  if (!S.awan.url) return Promise.resolve();
  if (jalan) {
    lagi = true;
    return jalan;
  }
  jalan = (async () => {
    paparAwan('Menyegerak');
    try {
      do {
        lagi = false;
        await pusingan();
      } while (lagi);
      awanRalat = '';
      awanMasa = new Date();
    } catch (e) {
      awanRalat = e.name === 'AbortError' || e instanceof TypeError ? 'Tiada sambungan ke Google Sheet' : e.message;
    }
    jalan = null;
    paparAwan();
  })();
  return jalan;
}
async function pusingan() {
  const w = S.awan,
    pertama = w.versi === 0,
    r = await panggil({ tindakan: 'baca', sejak: w.versi });
  if (S.awan !== w) return;
  const berubah = new Set(),
    js = (x) => JSON.stringify(x);
  const terima = (k, versi, v) => {
    w.item[k] = versi;
    delete w.tertunda[k];
    if (js(nilaiKunci(k)) !== js(v)) {
      guna(k, v);
      berubah.add(k);
    }
  };
  const bertembung = (it) => {
    const a = nilaiKunci(it.k);
    if (js(a) === js(it.nilai) || (pertama && (it.k === 'TETAPAN' || it.k === 'JADUAL'))) return terima(it.k, it.versi, it.nilai);
    if (
      confirm(
        `${namaKunci(it.k)} sudah ${it.nilai === null ? 'dipadam' : 'diubah'} oleh peranti lain${it.peranti ? ' (' + it.peranti + ')' : ''}.\n\nOK: guna versi daripada Google Sheet.\nCancel: gantikan dengan versi peranti ini.`,
      )
    )
      terima(it.k, it.versi, it.nilai);
    else {
      w.item[it.k] = it.versi;
      w.tertunda[it.k] = 1;
    }
  };
  const diPelayan = new Set(r.item.map((x) => x.k));
  for (const it of r.item) {
    if (w.item[it.k] === it.versi) continue;
    if (w.tertunda[it.k] || (pertama && nilaiKunci(it.k) !== null)) bertembung(it);
    else terima(it.k, it.versi, it.nilai);
  }
  if (pertama)
    kunciSemua().forEach((k) => {
      if (!diPelayan.has(k)) w.tertunda[k] = 1;
    });
  w.versi = r.versi;
  simpan();
  if (berubah.size) segarkan(berubah);
  for (const k of Object.keys(w.tertunda)) {
    const v = nilaiKunci(k),
      t = js(v),
      x = await panggil({ tindakan: 'simpan', k, nilai: v, asas: w.item[k] || 0, paparan: paparanSheet(k) });
    if (S.awan !== w) return;
    if (x.konflik) {
      berubah.clear();
      bertembung({ ...x.semasa, k });
      if (w.tertunda[k]) lagi = true;
      if (berubah.size) segarkan(berubah);
    } else {
      w.item[k] = x.versi;
      if (js(nilaiKunci(k)) === t) delete w.tertunda[k];
      else lagi = true;
    }
    simpan();
    paparAwan('Menyegerak');
  }
}
/* kemas kini paparan selepas data peranti lain diterima, tanpa membuang kerja yang belum disimpan */
function segarkan(K) {
  const kini = K.has('R|' + P.tarikh) || [...K].some((k) => k[0] !== 'R'),
    kotor = !P.disimpan && P.absen.length && (P.T || P.berubah || !S.rekod[P.tarikh]);
  if (kini) {
    if (!kotor) muatTarikh(P.tarikh);
    else {
      const ada = new Set(P.absen.map((a) => a.kod)),
        L = cutiAktif(P.tarikh).filter((c) => !ada.has(c.kod));
      if (L.length) {
        L.forEach((c) => P.absen.push({ kod: c.kod, sebab: c.sebab, sesi: null }));
        ubah();
        papar();
      }
    }
  }
  if (!$('#rekod').hidden) paparRekod();
  if (!$('#laporan').hidden) paparLaporan();
  if (!$('#tetapan').hidden && !$('#tetapan').contains(document.activeElement)) paparTetapan();
  paparSekolah();
  toast('Data dikemas kini daripada Google Sheet.');
}
function paparAwan(s) {
  const w = S.awan,
    n = Object.keys(w.tertunda).length,
    e = $('#awan');
  e.className = !w.url ? 'mati' : awanRalat && !s ? 'ralat' : n || s ? 'sibuk' : 'baik';
  e.textContent = s
    ? s
    : awanRalat
      ? `${n ? n + ' perubahan belum dihantar' : 'Luar talian'}`
      : awanMasa
        ? 'Disegerakkan ' + Enjin.masa(awanMasa.getHours() * 60 + awanMasa.getMinutes())
        : 'Menunggu';
  e.title = awanRalat;
  $('#awanNota').textContent = awanRalat
    ? awanRalat + '. Data selamat dalam peranti ini dan akan dihantar semula secara automatik.'
    : 'Disambung. Semua peranti yang diaktifkan berkongsi data yang sama.';
}
$('#awan').onclick = () => segerak();

/* ===== LOG MASUK PERANTI =====
   Laman ini tidak mengandungi data, kata laluan atau kunci. Cara biasa: ID dan kata laluan disemak oleh /api,
   dan sesi disimpan dalam kuki HttpOnly. Cara sandaran: pautan pengaktifan, atau pautan pelayan dan kod akses. Bahagian selepas # dalam pautan tidak dihantar kepada hos laman. */
const API = '/api'; // functions/api.js: menyemak ID dan kata laluan di Cloudflare
const PELAYAN = /^https:\/\/script\.google\.com\/(a\/)?macros\/.+\/exec$/;
const kodPautan = (o) => btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
function bacaPautan(s) {
  const m = /#aktif=([\w-]+)/.exec(s);
  if (!m) return null;
  try {
    const o = JSON.parse(atob(m[1].replace(/-/g, '+').replace(/_/g, '/')));
    return PELAYAN.test(o.u) && o.k ? o : null;
  } catch (e) {
    return null;
  }
}
const pautanAktif = () => location.href.split('#')[0] + '#aktif=' + kodPautan({ u: S.awan.url, k: S.awan.kunci });
/* `tamat`: sesi habis. Data dalam peranti dikekalkan sementara menunggu log masuk semula. */
function paparMasuk(m, tamat) {
  document.body.classList.toggle('terkunci', !S.awan.kunci || !!tamat);
  $('#awanSalin').hidden = $('#awanSalinNota').hidden = S.awan.url === API;
  $('#masukRalat').textContent = m || '';
}
async function aktifkan(u, k, log) {
  const b = $('#masukButang'),
    sambung = u === API && S.awan.url === API;
  b.disabled = true;
  b.textContent = 'Menyemak';
  $('#masukRalat').textContent = '';
  const lama = S;
  try {
    if (log) await panggil({ tindakan: 'masuk', ...log }, API);
    if (sambung) {
      paparMasuk();
      $('#masukLaluan').value = '';
      segerak();
      b.disabled = false;
      b.textContent = 'Log masuk';
      return;
    }
    S = lengkap(baru());
    S.awan = awanKosong(u, k, namaPeranti());
    await panggil({ tindakan: 'baca', sejak: 1e15 });
    simpan();
    await segerak();
    if (awanRalat) throw new Error(awanRalat);
    $('#masukLaluan').value = $('#masukKod').value = '';
    paparMasuk();
    paparSekolah();
    muatTarikh(hariIni());
    tab('utama');
    paparAwan();
  } catch (e) {
    S = lama;
    if (S.awan.kunci) simpan();
    else localStorage.removeItem(KUNCI);
    paparMasuk(
      e instanceof TypeError || e.name === 'AbortError'
        ? 'Pelayan tidak dapat dicapai. Semak sambungan internet.'
        : e.message,
      sambung,
    );
  }
  b.disabled = false;
  b.textContent = 'Log masuk';
}
$('#masukBorang').onsubmit = (e) => {
  e.preventDefault();
  if ($('#masukTerus').hidden) {
    const id = $('#masukId').value.trim(),
      laluan = $('#masukLaluan').value;
    if (!id || !laluan) return paparMasuk('Isi ID dan kata laluan.', true);
    return aktifkan(API, 'sesi', { id, laluan });
  }
  const u = $('#masukUrl').value.trim(),
    k = $('#masukKod').value.trim(),
    o = bacaPautan(u);
  if (o) return aktifkan(o.u, o.k);
  if (!PELAYAN.test(u)) return paparMasuk('Pautan mesti pautan pengaktifan, atau pautan pelayan yang berakhir dengan /exec.');
  if (!k) return paparMasuk('Isi kod akses.');
  aktifkan(u, k);
};
$('#masukTukar').onclick = () => {
  const t = $('#masukTerus').hidden;
  $('#masukTerus').hidden = !t;
  $('#masukBiasa').hidden = t;
  $('#masukTukar').textContent = t ? 'Guna ID dan kata laluan' : 'Guna kod akses';
  $('#masukRalat').textContent = '';
};
$('#awanSalin').onclick = async () => {
  await salin(pautanAktif());
  toast('Pautan pengaktifan disalin. Hantar secara peribadi kepada pentadbir relief sahaja.');
};
$('#awanKeluar').onclick = () => {
  const n = Object.keys(S.awan.tertunda).length;
  if (
    !confirm(
      (n ? n + ' perubahan belum dihantar dan akan hilang.\n\n' : '') +
        'Log keluar dan padam semua data relief daripada peranti ini? Data di Google Sheet tidak terjejas.',
    )
  )
    return;
  if (S.awan.url === API) panggil({ tindakan: 'keluar' }).catch(() => {});
  localStorage.removeItem(KUNCI);
  buangDraf();
  S = lengkap(baru());
  P = { tarikh: hariIni(), absen: [], T: null, tetap: {}, disimpan: false, pecah: false };
  papar();
  $('#masukKod').value = '';
  paparMasuk();
};
setInterval(() => {
  if (!document.hidden) segerak();
}, 30000);
addEventListener('online', segerak);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) segerak();
});
addEventListener('beforeunload', (e) => {
  // perubahan tertunda sudah disimpan dalam peranti dan dihantar selepas dimuat semula; amaran hanya jika simpanan gagal
  if (!simpanOK && S.awan.url && Object.keys(S.awan.tertunda).length) e.preventDefault();
});

/* ===== KEKECUALIAN MASA ===== */
function paparSekat() {
  const L = sekatAktif(P.tarikh).sort((a, b) => a.mula - b.mula),
    g = $('#sGuru'),
    v = g.value;
  g.innerHTML =
    '<option value="">Pilih guru</option>' +
    S.data.guru
      .filter((x) => x.aktif)
      .sort((a, b) => a.nama.localeCompare(b.nama))
      .map((x) => `<option value="${esc(x.kod)}">${esc(x.nama)}</option>`)
      .join('');
  g.value = v;
  $('#sUlang').options[1].textContent = 'Setiap ' + kapital(Enjin.hari(P.tarikh));
  $('#sekatBil').textContent = L.length ? ` (${L.length})` : '';
  $('#sekatSenarai').innerHTML = L.map(
    (x) =>
      `<li><span><b>${esc(nama(x.kod))}</b><br>${lbl(x)}${x.nota ? ', ' + esc(x.nota) : ''}${x.jenis === 'hari' ? ' (setiap ' + kapital(x.nilai) + ')' : ''}</span><button type="button" class="teks" data-sekat="${esc(x.id)}">Buang</button></li>`,
  ).join('');
}

/* ===== SLIP SETIAP GURU ===== */
const slipGuru = () => {
  const m = new Map();
  P.T.forEach((t) => {
    if (t.relief) m.set(t.relief, [...(m.get(t.relief) || []), t]);
  });
  if (P.anjal) Anjal.batal(opsyenAnjal(), P.anjal.fasa).forEach((s) => m.has(s.kod) || m.set(s.kod, []));
  return m;
};
/* satu hari penuh seorang guru: kelas biasa yang masih berjalan, giliran anjal dan relief */
const hariGuru = (k, L) =>
  gabungSlot([...L, ...Anjal.biasa(opsyenAnjal(), P.anjal.fasa).filter((s) => s.kod === k)]).map((t) => ({
    ...t,
    jenis: t.anjal ? 'Kelas gabungan' : t.relief ? 'Relief ' + t.subj + ', ganti ' + nama(t.kod) : 'Kelas biasa ' + t.subj,
  }));
function teksAnjal() {
  const b = bekuKini();
  return (
    `*JADUAL ANJAL*\n${tk(P.tarikh)} (${Enjin.hari(P.tarikh)})\n\nDibekukan: ${teksBeku(b)}` +
    b.map((y) => `\n• ${P.anjal.pecahan[y].asal} dipecahkan ke ${P.anjal.pecahan[y].ke.join(', ')}`).join('') +
    b
      .flatMap((y) => P.anjal.pecahan[y].ke)
      .map(
        (k) =>
          `\n\n*${k}*` +
          gabungSlot(P.T.filter((t) => t.anjal && t.kelas === k))
            .map((t) => `\n${lbl(t)}  ${t.relief ? nama(t.relief) : 'BELUM DIAGIHKAN'}`)
            .join(''),
      )
      .join('') +
    '\n\n*RELIEF TAHUN LAIN*' +
    (gabungSlot(P.T.filter((t) => !t.anjal && t.status !== 'TIDAK'))
      .map((t) => `\n• ${lbl(t)} | ${t.kelas} | ${t.subj} ➜ ${t.relief ? nama(t.relief) : 'BELUM DIAGIHKAN'}`)
      .join('') || '\nTiada') +
    '\n\nMohon guru mengambil maklum. Terima kasih.'
  );
}
function teksSlip(k) {
  if (P.anjal) {
    const L = hariGuru(k, slipGuru().get(k));
    return (
      `*JADUAL ANJAL: JADUAL ANDA HARI INI*\n${tp(P.tarikh)} (${kapital(Enjin.hari(P.tarikh))})\n\n${nama(k)}\n` +
      (L.length ? L.map((t) => `\n• ${lbl(t)} | ${t.kelas}\n  ${t.jenis}`).join('') : '\nKelas biasa anda dibatalkan. Tiada tugasan hari ini.') +
      `\n\nJadual biasa ${teksBeku(bekuKini())} dibekukan. Ikut slip ini sahaja. Terima kasih.`
    );
  }
  return (
    `*NOTIS TUGASAN GURU RELIEF*\n${tp(P.tarikh)} (${kapital(Enjin.hari(P.tarikh))})\n\n${nama(k)}\n` +
    slipGuru()
      .get(k)
      .map((t) => `\n• ${lbl(t)} | ${t.kelas} | ${t.subj}\n  Ganti: ${nama(t.kod)}`)
      .join('') +
    '\n\nMohon guru mengambil maklum dan melaksanakan tugasan yang ditetapkan. Terima kasih.'
  );
}
function paparSlip() {
  const M = slipGuru();
  if (!M.size) return toast('Tiada guru relief untuk tarikh ini.', 1);
  $('#slipNota').textContent = P.disimpan ? '' : 'Jadual belum disimpan. Simpan dahulu sebelum menghantar slip.';
  $('#slipSenarai').innerHTML = [...M]
    .sort((a, b) => nama(a[0]).localeCompare(nama(b[0])))
    .map(
      ([k, L]) =>
        `<li><div><b>${esc(nama(k))}</b><span>${(P.anjal ? hariGuru(k, L) : L).map((t) => lbl(t) + ' ' + esc(t.kelas)).join(', ') || 'Tiada tugasan'}</span></div><div class="btns"><button type="button" data-slip="${esc(k)}">Salin</button><a class="btn" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(teksSlip(k))}">WhatsApp</a></div></li>`,
    )
    .join('');
  $('#slipKotak').showModal();
}

/* ===== LAPORAN BULANAN ===== */
const BULAN = [
  'Januari',
  'Februari',
  'Mac',
  'April',
  'Mei',
  'Jun',
  'Julai',
  'Ogos',
  'September',
  'Oktober',
  'November',
  'Disember',
];
function dataLaporan(b) {
  const G = new Map(),
    sb = new Set(),
    g = (k) => G.get(k) || G.set(k, { kod: k, sebab: {}, hari: 0, n: 0, w: 0 }).get(k);
  let hari = 0,
    tugas = 0,
    anjal = 0,
    belum = 0;
  for (const [t, r] of Object.entries(S.rekod))
    if (t.startsWith(b)) {
      hari++;
      if (r.anjal) anjal++;
      r.absen.forEach((a) => {
        const x = g(a.kod),
          s = namaSebab(a.sebab);
        x.sebab[s] = (x.sebab[s] || 0) + 1;
        x.hari++;
        sb.add(s);
      });
      r.tugasan.forEach((x) => {
        if (x.relief) {
          const y = g(x.relief);
          if (Enjin.waktu(x)) (y.n++, tugas++);
          y.w += Enjin.waktu(x);
        } else if (x.status === 'BELUM') belum++;
      });
    }
  const kol = [...SEBAB.filter((x) => sb.has(x)), ...[...sb].filter((x) => !SEBAB.includes(x))],
    w = (x) => Math.round(x * 100) / 100;
  return {
    hari,
    tugas,
    anjal,
    belum,
    kepala: ['Guru', ...kol, 'Jumlah hari tidak hadir', 'Tugasan relief', 'Waktu relief'],
    baris: [...G.values()]
      .sort((a, b) => nama(a.kod).localeCompare(nama(b.kod)))
      .map((x) => [nama(x.kod), ...kol.map((s) => x.sebab[s] || 0), x.hari, x.n, w(x.w)]),
  };
}
const tajukBulan = (b) => BULAN[+b.slice(5) - 1] + ' ' + b.slice(0, 4);
function paparLaporan() {
  const L = [...new Set([...Object.keys(S.rekod).map((t) => t.slice(0, 7)), hariIni().slice(0, 7)])].sort().reverse(),
    p = $('#bulan'),
    v = L.includes(p.value) ? p.value : (Object.keys(S.rekod).sort().pop() || hariIni()).slice(0, 7);
  p.innerHTML = L.map((b) => `<option value="${b}">${tajukBulan(b)}</option>`).join('');
  p.value = v;
  const D = dataLaporan(v);
  $('#laporanRingkas').textContent = D.hari
    ? `${D.hari} hari direkodkan, ${D.tugas} tugasan relief diagihkan, ${D.belum} belum diagihkan.${D.anjal ? ` ${D.anjal} hari jadual anjal.` : ''}`
    : 'Belum ada rekod untuk bulan ini.';
  $('#laporanPDF').disabled = $('#laporanExcel').disabled = !D.hari;
  $('#laporanJadual').innerHTML = D.hari
    ? `<thead><tr>${D.kepala.map((x, i) => `<th class="${i ? 'no' : ''}">${esc(x).replace(/\//g, '/<wbr>')}</th>`).join('')}</tr></thead><tbody>${D.baris.map((b) => `<tr>${b.map((x, i) => `<td class="${i ? 'no' : ''}" data-l="${esc(D.kepala[i])}">${i && !x ? '<span class="sifar">0</span>' : esc(x)}</td>`).join('')}</tr>`).join('')}</tbody>`
    : '';
}
$('#bulan').onchange = paparLaporan;
$('#laporanPDF').onclick = async () => {
  try {
    await pustaka('pdf');
  } catch (x) {
    return toast(x.message, 1);
  }
  const b = $('#bulan').value,
    D = dataLaporan(b),
    d = new window.jspdf.jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' }),
    w = d.internal.pageSize.getWidth(),
    l = $('#logo'),
    lg = logoData();
  if (lg) d.addImage(lg, 'PNG', 14, 7, (23 * l.naturalWidth) / l.naturalHeight, 23);
  d.setTextColor(27, 31, 75)
    .setFont('helvetica', 'bold')
    .setFontSize(16)
    .text(S.tetapan.sekolah, w / 2, 14, { align: 'center' });
  d.setTextColor(0)
    .setFontSize(13)
    .text('LAPORAN BULANAN GURU RELIEF', w / 2, 21, { align: 'center' });
  d.setFontSize(11).text(tajukBulan(b), w / 2, 27.5, { align: 'center' });
  d.setFont('helvetica', 'normal').setFontSize(9).text($('#laporanRingkas').textContent, 14, 36);
  d.autoTable({
    startY: 40,
    margin: { left: 14, right: 14, bottom: 14 },
    head: [D.kepala.map(sebabPDF)],
    body: D.baris,
    styles: {
      font: 'helvetica',
      fontSize: 9,
      cellPadding: 1.7,
      lineColor: [170, 178, 190],
      lineWidth: 0.15,
      textColor: 20,
      halign: 'center',
      valign: 'middle',
    },
    headStyles: { fillColor: [38, 42, 140], textColor: 255, fontSize: 7, cellPadding: 1 },
    columnStyles: { 0: { halign: 'left', cellWidth: 70 } },
  });
  const n = d.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    d.setPage(i);
    d.setFontSize(8)
      .setTextColor(110)
      .text(`Halaman ${i} / ${n}`, w / 2, d.internal.pageSize.getHeight() - 7, { align: 'center' });
  }
  d.save(`LAPORAN_RELIEF_${b}.pdf`);
};
$('#laporanExcel').onclick = async () => {
  try {
    await pustaka('excel');
  } catch (x) {
    return toast(x.message, 1);
  }
  const b = $('#bulan').value,
    D = dataLaporan(b),
    s = XLSX.utils.aoa_to_sheet([
      [S.tetapan.sekolah],
      ['Laporan bulanan guru relief, ' + tajukBulan(b)],
      [],
      D.kepala,
      ...D.baris,
    ]);
  s['!cols'] = D.kepala.map((x, i) => ({ wch: i ? Math.max(10, x.length + 2) : 46 }));
  const r = [];
  Object.keys(S.rekod)
    .filter((t) => t.startsWith(b))
    .sort()
    .forEach((t) =>
      S.rekod[t].tugasan.forEach((x) =>
        r.push([
          tk(t),
          kapital(Enjin.hari(t)),
          x.period,
          lbl(x),
          x.kelas,
          x.subj,
          asalTugas(x),
          x.relief ? nama(x.relief) : x.status === 'BELUM' ? 'Belum diagihkan' : x.nota,
        ]),
      ),
    );
  const q = XLSX.utils.aoa_to_sheet([['Tarikh', 'Hari', 'Period', 'Masa', 'Kelas', 'Subjek', 'Guru asal', 'Guru relief'], ...r]);
  q['!cols'] = [12, 10, 9, 14, 26, 12, 44, 44].map((wch) => ({ wch }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, s, 'Laporan');
  XLSX.utils.book_append_sheet(wb, q, 'Tugasan');
  XLSX.writeFile(wb, `LAPORAN_RELIEF_${b}.xlsx`);
};

paparSekolah();
const dipulih = pulihDraf();
if (!dipulih) muatTarikh(P.tarikh);
tab('utama');
if (dipulih) toast('Kerja yang belum disimpan dipulihkan. Tekan Simpan jika sudah betul.');
$('#versi').textContent = 'v' + VERSI;
$('#tahunKini').textContent = new Date().getFullYear();
paparAwan();
{
  const o = bacaPautan(location.hash);
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  paparMasuk();
  if (o && !(S.awan.url === o.u && S.awan.kunci === o.k)) aktifkan(o.u, o.k);
  else segerak();
}

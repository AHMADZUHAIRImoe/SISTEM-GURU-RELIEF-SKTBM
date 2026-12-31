/* ENJIN JADUAL ANJAL: fungsi tulen, tiada kaitan dengan paparan. Digunakan hanya apabila mod anjal dibenarkan.
   Apabila satu tahun dibekukan, satu kelas dipecahkan ke kelas lain dalam tahun itu dan guru digilirkan sehingga balik.
   fasa: [{dari, beku:[tahun]}] mengikut masa, supaya jadual boleh disusun semula pada tengah hari tanpa mengubah slot yang sudah berlalu. */
const Anjal = (() => {
  const HAD_BEKU = 4; // lebih daripada ini, semua tahun selain tahun akhir dibekukan serentak
  const tahun = (k) => (/^(\d)\s/.exec(k) || [])[1] || '';
  const tindih = (a, b) => a.mula < b.tamat && a.tamat > b.mula;
  const terima = (o, g) => g.terima || (o.khas && g.khas); // o.khas: guru tanpa jadual disertakan pada tarikh ini
  const minit = (L) => L.reduce((n, s) => n + s.tamat - s.mula, 0);
  const bekuPada = (fasa, m) => (fasa.filter((f) => f.dari <= m).pop() || { beku: [] }).beku;
  const dibekukan = (fasa, s) => bekuPada(fasa, s.mula).includes(tahun(s.kelas));

  /* tempoh bertugas tanpa henti yang mengandungi x; jurang 10 minit atau kurang tidak dikira rehat */
  function tempoh(L, x) {
    let a = x.mula,
      z = x.tamat,
      ubah = true;
    while (ubah) {
      ubah = false;
      for (const s of L) {
        if (s.tamat <= a && a - s.tamat <= 10) ((a = s.mula), (ubah = true));
        if (s.mula >= z && s.mula - z <= 10) ((z = s.tamat), (ubah = true));
      }
    }
    return z - a;
  }
  function hariItu(o) {
    const h = Enjin.hari(o.tarikh),
      ab = new Map(o.absen.map((a) => [a.kod, a.sesi])),
      semua = o.data.sesi.filter((s) => s.hari === h).flatMap(Enjin.pecahSesi),
      tiada = (s) => ab.has(s.kod) && (ab.get(s.kod) === null || ab.get(s.kod).includes(s.asal));
    return { ab, semua, hadir: semua.filter((s) => !tiada(s)) };
  }
  /* kelas biasa yang masih berjalan, dan kelas biasa yang dibatalkan kerana tahun itu dibekukan */
  const biasa = (o, fasa) => hariItu(o).hadir.filter((s) => !dibekukan(fasa, s));
  const batal = (o, fasa) => hariItu(o).hadir.filter((s) => dibekukan(fasa, s));

  const senaraiTahun = (data) => [...new Set(data.sesi.map((s) => tahun(s.kelas)).filter(Boolean))].sort();
  const kelasTahun = (data, y) =>
    [...new Set(data.sesi.filter((s) => tahun(s.kelas) === y).flatMap((s) => Enjin.set(s.kelas)))].sort();
  /* kelas yang dipecah digilirkan mengikut bilangan kali tahun itu pernah dibekukan */
  function pecahKelas(data, y, n = 0, tutup4 = 1) {
    const K = kelasTahun(data, y);
    if (K.length < 2) return { asal: '', ke: K };
    // satu kelas ditutup; tahun yang ada 4 kelas menutup 2 kelas hanya sebagai langkah terakhir
    const m = K.length >= 4 ? tutup4 : 1,
      tutup = Array.from({ length: m }, (_, i) => K[(K.length - m + n * m + i) % K.length]).sort();
    return { asal: tutup.join(' dan '), ke: K.filter((k) => !tutup.includes(k)) };
  }
  /* waktu loceng satu tahun pada hari itu */
  function loceng(semua, y) {
    const o = [];
    semua
      .filter((s) => tahun(s.kelas) === y)
      .sort((a, b) => a.mula - b.mula || b.tamat - a.tamat)
      .forEach((s) => {
        if (!o.length || s.mula >= o[o.length - 1].tamat) o.push({ mula: s.mula, tamat: s.tamat, period: s.period });
      });
    return o;
  }

  /* o: {data, tarikh, absen, sejarah, tetap, pasangan, sekat, pecah, jam, terus, giliran, dari, lama:{fasa, pecahan, tugasan}} */
  function susunSekali(o, beku, cara) {
    const jam = o.jam || 240,
      terus = o.terus || 120,
      dari = o.dari || 0,
      lama = dari && o.lama ? o.lama : { fasa: [], pecahan: {}, tugasan: [] },
      fasa = [...lama.fasa.filter((f) => f.dari < dari), { dari, beku }],
      { ab, semua } = hariItu(o),
      ada = new Set(o.data.sesi.map((s) => s.kod)),
      layak = o.data.guru.filter((g) => g.aktif && terima(o, g) && (ada.has(g.kod) || g.khas) && !ab.has(g.kod)).map((g) => g.kod),
      simpanan = o.data.guru.filter((g) => g.aktif && g.khas && !terima(o, g) && !ab.has(g.kod)).map((g) => g.kod),
      sekat = o.sekat || [],
      sj = o.sejarah || {},
      pecahan = {};
    // slot yang sudah berlalu dikekalkan sebagaimana adanya
    const T = lama.tugasan.filter((t) => t.mula < dari).map((t) => ({ ...t, kunci: true, calon: t.relief ? [t.relief] : [] }));
    const kumpul = []; // setiap unit: [tugasan] yang diberi kepada seorang guru
    Enjin.jana({ ...o, sejarah: {}, tetap: {}, pecah: true, had: 0 })
      .filter((t) => t.mula >= dari && !dibekukan(fasa, t))
      .forEach((t) => {
        T.push(t);
        if (t.status === 'BELUM') kumpul.push([t]);
      });
    for (const y of beku) {
      const p = (pecahan[y] = (lama.pecahan || {})[y] || pecahKelas(o.data, y, (o.giliran || {})[y] || 0, o.tutup4)),
        L = loceng(semua, y).filter((s) => s.mula >= dari);
      for (const k of p.ke) {
        const slot = L.map((s) => ({
          ...s,
          id: `ANJAL-${k}-${s.mula}`,
          kod: '',
          hari: Enjin.hari(o.tarikh),
          kelas: k,
          subj: 'ANJAL',
          asal: s.mula,
          relief: null,
          status: 'BELUM',
          nota: '',
          manual: false,
          anjal: true,
        }));
        T.push(...slot);
        for (let i = 0; i < slot.length; i++) {
          const b = slot[i + 1];
          if (b && b.mula === slot[i].tamat && b.tamat - slot[i].mula <= 60) kumpul.push([slot[i], slot[++i]]);
          else kumpul.push([slot[i]]);
        }
      }
    }
    for (const f of lama.fasa) for (const y of f.beku) if (lama.pecahan[y]) pecahan[y] ||= lama.pecahan[y];

    const R = biasa(o, fasa),
      kerja = new Map([...layak, ...simpanan].map((k) => [k, R.filter((s) => s.kod === k)])),
      biasaAjar = new Map(layak.map((k) => [k, new Set(o.data.sesi.filter((s) => s.kod === k).map((s) => tahun(s.kelas)))]));
    T.forEach((t) => t.relief && kerja.has(t.relief) && kerja.get(t.relief).push(t));
    const kosong = (k, t) => !R.some((s) => s.kod === k && tindih(s, t)) && !sekat.some((s) => s.kod === k && tindih(s, t));
    T.forEach((t) => t.kunci || (t.calon = layak.filter((k) => kosong(k, t))));
    const boleh = (k, U) => {
      const J = kerja.get(k);
      if (!U.every((t) => t.calon.includes(k) && !J.some((s) => tindih(s, t)))) return false;
      if (minit(J) + minit(U) > jam) return false;
      const x = { mula: U[0].mula, tamat: U[U.length - 1].tamat };
      if (tempoh(J, x) > terus) return false;
      // peraturan "satu masa satu guru" kekal bagi relief biasa
      return !(o.pecah && !U[0].anjal && J.some((s) => s.relief && !s.anjal && Enjin.berturut(s, U[0])));
    };
    const letak = (k, U) => {
      U.forEach((t) => ((t.relief = k), (t.status = 'ADA')));
      kerja.get(k).push(...U);
    };
    const angkat = (U) => {
      const J = kerja.get(U[0].relief);
      U.forEach((t) => (J.splice(J.indexOf(t), 1), (t.relief = null), (t.status = 'BELUM')));
    };
    const markah = (k, U) => {
      const J = kerja.get(k),
        t = U[0];
      const n = J.filter((s) => s.relief && !s.anjal).length;
      return (
        minit(J) +
        (cara.ulang ? ((k.charCodeAt(0) * 7 + k.charCodeAt(k.length - 1) * 13 + t.mula * cara.ulang + t.kelas.charCodeAt(2) * 5) % 50) : 0) +
        tempoh(J, { mula: t.mula, tamat: U[U.length - 1].tamat }) * 0.3 +
        minit(J.filter((s) => s.relief)) * 0.5 +
        (!t.anjal && n >= (o.had || 3) ? 200 : 0) + // had tugasan relief hanya dilepasi jika tiada pilihan lain
        (sj[k] || 0) * 6 +
        (t.anjal && !biasaAjar.get(k).has(tahun(t.kelas)) ? 25 : 0) +
        (J.some((s) => s.anjal && s.kelas === t.kelas && (s.tamat === t.mula || s.mula === U[U.length - 1].tamat)) ? 45 : 0)
      );
    };
    const terbaik = (U, kecuali) => {
      let p = null;
      for (const k of U[0].calon) {
        if (k === kecuali || !boleh(k, U)) continue;
        const m = markah(k, U);
        if (!p || m < p[0]) p = [m, k];
      }
      return p && p[1];
    };
    // pilihan manual dahulu
    for (const t of T) {
      const x = (o.tetap || {})[t.id];
      if (!x || !x.manual || t.kunci) continue;
      if (x.kod === 'X') ((t.status = 'TIDAK'), (t.nota = 'Tidak perlu relief'), (t.manual = true));
      else if ((t.calon.includes(x.kod) || (simpanan.includes(x.kod) && kosong(x.kod, t))) && !kerja.get(x.kod).some((s) => tindih(s, t))) (letak(x.kod, [t]), (t.manual = true));
    }
    let U = kumpul.flatMap((u) => (u.some((t) => t.manual) ? u.filter((t) => !t.manual).map((t) => [t]) : [u]));
    const tugas = [];
    const agih = (L) => {
      const gagal = [];
      L.map((u) => [u[0].calon.filter((k) => boleh(k, u)).length, u])
        .sort((a, b) =>
          cara.masa
            ? a[1][0].mula - b[1][0].mula || a[0] - b[0]
            : a[0] - b[0] || a[1][0].mula - b[1][0].mula,
        )
        .forEach(([, u]) => {
          const k = terbaik(u);
          if (k) (letak(k, u), tugas.push(u));
          else gagal.push(u);
        });
      return gagal;
    };
    // agihan terdahulu yang masih sah dikekalkan
    if (cara.kekal)
      U = U.filter((u) => {
        const x = (o.tetap || {})[u[0].id];
        if (!x || x.kod === 'X' || !u.every((t) => ((o.tetap || {})[t.id] || {}).kod === x.kod) || !kerja.has(x.kod) || !boleh(x.kod, u)) return true;
        letak(x.kod, u);
        tugas.push(u);
        return false;
      });
    // pusingan satu jam dahulu, kemudian 30 minit bagi yang tidak dapat diisi
    if (!cara.pendek) U = agih(U);
    U = agih(U.flatMap((u) => u.map((t) => [t])));
    // tukar ganti: alihkan satu tugasan guru lain untuk memberi ruang
    for (const u of U) {
      cari: for (const k of u[0].calon) {
        for (const v of tugas.filter((v) => v[0].relief === k && !v.some((t) => t.manual))) {
          angkat(v);
          if (boleh(k, u)) {
            letak(k, u);
            const g = terbaik(v, k);
            if (g) {
              letak(g, v);
              tugas.push(u);
              break cari;
            }
            angkat(u);
          }
          letak(k, v);
        }
      }
    }
    kemas(T, dari);
    T.sort((a, b) => a.mula - b.mula || (a.anjal ? 1 : 0) - (b.anjal ? 1 : 0) || a.kelas.localeCompare(b.kelas));
    T.forEach((t) => delete t.kunci);
    kiraBeban(o, fasa, T);
    return { T, fasa, pecahan, belum: T.filter((t) => t.status === 'BELUM').length };
  }
  /* tukar guru antara dua kelas pada masa yang sama supaya giliran berlangsung sejam. Masa bertugas guru tidak berubah. */
  function kemas(T, dari) {
    const A = T.filter((t) => t.anjal && t.relief && t.mula >= dari),
      K = {};
    A.forEach((t) => (K[t.kelas] ||= []).push(t));
    for (const L of Object.values(K)) L.sort((a, b) => a.mula - b.mula);
    const skor = (L) => {
      let n = 0,
        i = 0;
      while (i < L.length) {
        let j = i;
        while (j + 1 < L.length && L[j + 1].mula === L[j].tamat && L[j + 1].relief === L[i].relief) j++;
        const m = L[j].tamat - L[i].mula;
        n += m > 60 ? 0 : m === 60 ? 3 : 0;
        i = j + 1;
      }
      return n;
    };
    for (let p = 0, ubah = true; p < 12 && ubah; p++) {
      ubah = false;
      for (const a of A)
        for (const b of A) {
          if (a.kelas >= b.kelas || a.mula !== b.mula || a.tamat !== b.tamat || a.manual || b.manual || a.relief === b.relief) continue;
          if (!a.calon.includes(b.relief) || !b.calon.includes(a.relief)) continue;
          const s = skor(K[a.kelas]) + skor(K[b.kelas]);
          [a.relief, b.relief] = [b.relief, a.relief];
          if (skor(K[a.kelas]) + skor(K[b.kelas]) > s) ubah = true;
          else [a.relief, b.relief] = [b.relief, a.relief];
        }
    }
  }
  /* cuba beberapa susunan dan ambil yang paling sedikit slot kosong */
  const CARA = [{ kekal: 1 }, { kekal: 1, masa: 1 }, {}, { masa: 1 }, { masa: 1, ulang: 3 }, { ulang: 7 }, { masa: 1, pendek: 1 }, { masa: 1, pendek: 1, ulang: 11 }, { pendek: 1 }, { masa: 1, ulang: 17 }];
  function susun(o, beku) {
    let p = null;
    for (const c of CARA) {
      const r = susunSekali(o, beku, c);
      if (!p || r.belum < p.belum) p = r;
      if (!p.belum) break;
    }
    return p;
  }
  /* giliran anjal menggantikan kelas biasa guru itu; hanya masa yang melebihi jadual asal dikira sebagai relief */
  function kiraBeban(o, fasa, T) {
    const B = batal(o, fasa);
    for (const k of new Set(T.filter((t) => t.anjal && t.relief).map((t) => t.relief))) {
      const L = T.filter((t) => t.anjal && t.relief === k).sort((a, b) => b.mula - a.mula);
      let lebih = Math.max(0, minit(L) - minit(B.filter((s) => s.kod === k))) / 30;
      for (const t of L) {
        t.beban = Math.min((t.tamat - t.mula) / 30, Math.round(lebih * 100) / 100);
        lebih -= t.beban;
      }
    }
    T.forEach((t) => t.anjal && !t.relief && (t.beban = 0));
  }
  /* beku berperingkat: tahun yang paling banyak kelas tanpa guru dahulu, tahun akhir (Tahun 6) paling lewat.
     Jika semua tahun sudah dibekukan dan masih tidak cukup, tahun yang ada 4 kelas menutup 2 kelas. */
  function cadang(o) {
    const r = peringkat({ ...o, tutup4: o.tutup4 || 1 });
    if (!r.belum || o.tutup4 === 2 || !r.penuh) return r;
    const s = peringkat({ ...o, tutup4: 2, mulaBeku: r.beku });
    return s.belum < r.belum ? s : r;
  }
  function peringkat(o) {
    const Y = senaraiTahun(o.data).filter((y) => kelasTahun(o.data, y).length > 1);
    // tahun yang sudah dibekukan pada awal hari kekal beku sehingga balik
    let beku = [...new Set([...(o.dari && o.lama ? bekuPada(o.lama.fasa, o.dari - 1) : []), ...(o.mulaBeku || [])])].sort(),
      r = susun(o, beku);
    while (r.belum && beku.length < Y.length) {
      const c = Object.fromEntries(Y.map((y) => [y, 0]));
      for (const t of r.T) if (!t.anjal && c[tahun(t.kelas)] !== undefined) c[tahun(t.kelas)] += t.status === 'BELUM' ? 100 : 1;
      const awal = Y.slice(0, -1),
        baki = awal.filter((y) => !beku.includes(y)).sort((a, b) => c[b] - c[a]);
      beku = !baki.length ? Y : beku.length < HAD_BEKU ? [...beku, baki[0]].sort() : [...new Set([...beku, ...awal])].sort();
      r = susun(o, beku);
    }
    return { ...r, beku, penuh: beku.length === Y.length, tutup4: o.tutup4 };
  }
  /* minit bertugas dan tempoh berterusan paling panjang bagi setiap guru yang menerima tugasan */
  function semakHad(o, fasa, T) {
    const R = biasa(o, fasa),
      H = {};
    for (const k of new Set(T.map((t) => t.relief).filter(Boolean))) {
      const J = [...R.filter((s) => s.kod === k), ...T.filter((t) => t.relief === k)];
      H[k] = { minit: minit(J), terus: Math.max(...J.map((s) => tempoh(J.filter((x) => x !== s), s))) };
    }
    return H;
  }
  /* calon bagi jadual yang dimuatkan daripada rekod, untuk pertukaran manual */
  function calon(o, fasa, T) {
    const R = biasa(o, fasa),
      ab = new Set(o.absen.map((a) => a.kod)),
      sekat = o.sekat || [],
      L = o.data.guru.filter((g) => g.aktif && terima(o, g) && !ab.has(g.kod)).map((g) => g.kod);
    T.forEach((t) => {
      t.calon = L.filter((k) => ![...R, ...sekat].some((s) => s.kod === k && tindih(s, t)));
      if (t.relief && !t.calon.includes(t.relief)) t.calon.push(t.relief);
    });
  }
  /* semak sama ada memberi tugasan t kepada guru k akan melepasi had */
  function penyemak(o, fasa, T) {
    const R = biasa(o, fasa);
    return (k, t) => {
      const J = [...R.filter((s) => s.kod === k), ...T.filter((x) => x.relief === k && x !== t)];
      return minit(J) + t.tamat - t.mula > (o.jam || 240) || tempoh(J, t) > (o.terus || 120);
    };
  }
  return { penyemak, susun, cadang, semakHad, kiraBeban, calon, biasa, batal, bekuPada, tahun, senaraiTahun };
})();
if (typeof module !== 'undefined') module.exports = Anjal;

/* PENGAWAL RALAT: dimuatkan paling awal. Jika sistem gagal, tunjukkan ralat dan lokasinya, bukan halaman yang tidak bertindak balas. */
const VERSI = '1.2.1'; // naik sendiri selepas setiap perubahan pada main (.github/workflows/versi.yml)
(() => {
  const papar = (mesej, lokasi) => {
    if (document.getElementById('ralatSistem')) return;
    const e = document.createElement('div'),
      p = document.createElement('p'),
      butang = (teks, f) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = teks;
        b.onclick = f;
        return b;
      };
    e.id = 'ralatSistem';
    e.setAttribute('role', 'alert');
    p.textContent = `Ralat sistem (v${VERSI}): ${mesej}${lokasi ? ' [' + lokasi + ']' : ''}. Rekod yang sudah disimpan tidak terjejas.`;
    e.append(
      p,
      butang('Muat semula', () => location.reload()),
      butang('Buang kerja belum disimpan, muat semula', () => {
        try {
          localStorage.removeItem('relief_sktbm_draf');
        } catch (x) {}
        location.reload();
      }),
    );
    (document.body || document.documentElement).prepend(e);
  };
  addEventListener(
    'error',
    (e) => {
      const t = e.target;
      if (t && t.tagName === 'SCRIPT') {
        if (t.src.startsWith(location.origin)) papar('Fail tidak dapat dimuatkan. Semak sambungan internet', t.src.split('/').pop());
      } else if (e.message && e.filename) papar(e.message, `${e.filename.split('/').pop()}:${e.lineno}`);
    },
    true,
  );
  addEventListener('unhandledrejection', (e) => {
    const r = e.reason;
    if (r instanceof Error && r.name !== 'AbortError') papar(r.message, ((r.stack || '').match(/[\w.-]+\.js:\d+/) || [''])[0]);
  });
})();

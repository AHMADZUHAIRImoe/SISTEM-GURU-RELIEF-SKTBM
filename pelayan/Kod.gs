/**
 * SISTEM GURU RELIEF - PELAYAN DATA PUSAT
 * Dipasang di dalam Google Sheet REKOD GURU RELIEF SKTBM (Extensions > Apps Script).
 * Sheet DATA SISTEM ialah sumber sebenar. Sheet TIDAK HADIR dan TUGASAN RELIEF ialah paparan
 * yang ditulis semula daripadanya, jadi suntingan tangan pada paparan tidak mengubah sistem.
 * @OnlyCurrentDoc
 */
var KUNCI = 'GANTI_DENGAN_KOD_RAWAK_SENDIRI';
var HAD_SEL = 45000; // satu sel Google Sheets menampung 50,000 aksara
var TAJUK = {
  'DATA SISTEM': ['Kunci', 'Versi', 'Dikemas kini', 'Peranti', 'Data 1', 'Data 2', 'Data 3', 'Data 4'],
  'TIDAK HADIR': ['Tarikh', 'Hari', 'Kod', 'Guru', 'Sebab', 'Waktu tidak hadir'],
  'TUGASAN RELIEF': ['Tarikh', 'Hari', 'Period', 'Masa', 'Kelas', 'Subjek', 'Guru asal', 'Guru relief', 'Status', 'Waktu', 'Nota'],
  'LOG': ['Masa', 'Peranti', 'Tindakan', 'Kunci']
};

function doGet() {
  return ContentService.createTextOutput('Pelayan Sistem Guru Relief aktif. Buka fail HTML untuk menggunakan sistem.');
}

function doPost(e) {
  var hasil;
  try {
    var p = JSON.parse(e.postData.contents);
    if (p.kunci !== KUNCI) hasil = { ok: false, ralat: 'Kunci akses tidak sah.' };
    else if (p.tindakan === 'baca') hasil = baca_(Number(p.sejak) || 0);
    else if (p.tindakan === 'simpan') hasil = simpan_(p);
    else hasil = { ok: false, ralat: 'Tindakan tidak dikenali.' };
  } catch (x) {
    hasil = { ok: false, ralat: String(x && x.message || x) };
  }
  return ContentService.createTextOutput(JSON.stringify(hasil)).setMimeType(ContentService.MimeType.JSON);
}

function helaian_(nama) {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), h = ss.getSheetByName(nama);
  if (!h) {
    h = ss.insertSheet(nama, ss.getSheets().length);
    h.getRange(1, 1, 1, TAJUK[nama].length).setValues([TAJUK[nama]]).setFontWeight('bold');
    h.setFrozenRows(1);
  }
  return h;
}

/** Tambah baris jika sheet sudah penuh */
function muat_(h, baris) { var m = h.getMaxRows(); if (baris > m) h.insertRowsAfter(m, baris - m + 200); }

/** Semua baris DATA SISTEM: [kunci, versi, masa, peranti, data...] */
function data_(h) {
  var n = h.getLastRow() - 1;
  return n > 0 ? h.getRange(2, 1, n, TAJUK['DATA SISTEM'].length).getValues() : [];
}
function nilai_(b) { var s = b.slice(4).map(function (x) { return String(x).slice(1); }).join(''); return s ? JSON.parse(s) : null; }
function versiAkhir_(D) { return D.reduce(function (m, b) { return Math.max(m, Number(b[1]) || 0); }, 0); }

/** Pulangkan hanya perkara yang berubah selepas versi `sejak` */
function baca_(sejak) {
  var kunciTulis = LockService.getScriptLock(); kunciTulis.waitLock(20000);
  try {
    var D = data_(helaian_('DATA SISTEM'));
    return {
      ok: true, versi: versiAkhir_(D),
      item: D.filter(function (b) { return Number(b[1]) > sejak; }).map(function (b) { return butir_(b); })
    };
  } finally { kunciTulis.releaseLock(); }
}
function butir_(b) {
  var v = nilai_(b), m = b[2] instanceof Date ? b[2].getTime() : 0;
  if (v) delete v.paparan;
  return { k: b[0], versi: Number(b[1]), masa: m, peranti: b[3], nilai: v };
}

/** Simpan satu perkara. Ditolak jika peranti lain telah mengubahnya selepas versi `asas`. */
function simpan_(p) {
  if (!/^(TETAPAN|JADUAL|R\|\d{4}-\d{2}-\d{2}|[CX]\|[\w-]{1,40})$/.test(p.k)) return { ok: false, ralat: 'Kunci data tidak sah.' };
  var teks = '';
  if (p.nilai !== null) { if (p.paparan) p.nilai.paparan = p.paparan; teks = JSON.stringify(p.nilai); }
  if (teks.length > HAD_SEL * 4) return { ok: false, ralat: 'Data terlalu besar.' };
  var kunciTulis = LockService.getScriptLock(); kunciTulis.waitLock(20000);
  try {
    var h = helaian_('DATA SISTEM'), D = data_(h), i = -1;
    for (var j = 0; j < D.length; j++) if (D[j][0] === p.k) { i = j; break; }
    var semasa = i < 0 ? 0 : Number(D[i][1]);
    if (semasa !== Number(p.asas || 0)) return { ok: true, konflik: true, semasa: i < 0 ? { k: p.k, versi: 0, nilai: null } : butir_(D[i]) };
    var versi = versiAkhir_(D) + 1, baris = [p.k, versi, new Date(), selamat_(String(p.peranti || '').slice(0, 40))];
    for (var c = 0; c < 4; c++) { var t = teks.substr(c * HAD_SEL, HAD_SEL); baris.push(t ? '~' + t : ''); } // ~ menghalang Sheets mentafsir aksara pertama
    muat_(h, D.length + 2);
    h.getRange(i < 0 ? D.length + 2 : i + 2, 1, 1, baris.length).setValues([baris]);
    helaian_('LOG').appendRow([new Date(), baris[3], p.nilai === null ? 'Padam' : i < 0 ? 'Tambah' : 'Kemas kini', p.k]);
    var amaran = '';
    if (p.k.charAt(0) === 'R') try { tulisPaparan_(p.k.slice(2), p.nilai); } catch (x) { amaran = String(x); }
    SpreadsheetApp.flush();
    return { ok: true, versi: versi, amaran: amaran };
  } finally { kunciTulis.releaseLock(); }
}

/** Elakkan teks yang bermula dengan = + - @ dibaca sebagai formula */
function selamat_(v) { return typeof v === 'string' && /^[=+\-@]/.test(v) ? "'" + v : v; }

function tulisPaparan_(tarikh, nilai) {
  var p = nilai && nilai.paparan || { th: [], tr: [] };
  gantiTarikh_('TIDAK HADIR', tarikh, p.th); gantiTarikh_('TUGASAN RELIEF', tarikh, p.tr);
}
/** Ganti semua baris satu tarikh; tarikh terbaharu di atas */
function gantiTarikh_(nama, tarikh, baru) {
  var h = helaian_(nama), lebar = TAJUK[nama].length, tz = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone(), n = h.getLastRow() - 1;
  var lama = n > 0 ? h.getRange(2, 1, n, lebar).getValues() : [];
  var kod = function (d) { return d instanceof Date ? Utilities.formatDate(d, tz, 'yyyy-MM-dd') : String(d); };
  var B = lama.filter(function (b) { return b[0] !== '' && kod(b[0]) !== tarikh; });
  var hari = Utilities.parseDate(tarikh, tz, 'yyyy-MM-dd');
  B = B.concat(baru.map(function (b) { return [hari].concat(b.slice(0, lebar - 1).map(selamat_)); }));
  var L = B.map(function (b, i) { return [kod(b[0]), i, b]; });
  L.sort(function (a, b) { return a[0] < b[0] ? 1 : a[0] > b[0] ? -1 : a[1] - b[1]; });
  muat_(h, L.length + 1);
  if (L.length) h.getRange(2, 1, L.length, lebar).setValues(L.map(function (x) { return x[2]; }));
  if (n > L.length) h.getRange(2 + L.length, 1, n - L.length, lebar).clearContent();
}

/** Menu dalam Google Sheet untuk membina semula paparan daripada DATA SISTEM */
function onOpen() { SpreadsheetApp.getUi().createMenu('Relief').addItem('Bina semula paparan', 'binaSemula').addToUi(); }
function binaSemula() {
  ['TIDAK HADIR', 'TUGASAN RELIEF'].forEach(function (nama) {
    var h = helaian_(nama), n = h.getLastRow() - 1;
    if (n > 0) h.getRange(2, 1, n, TAJUK[nama].length).clearContent();
  });
  data_(helaian_('DATA SISTEM')).forEach(function (b) { if (String(b[0]).charAt(0) === 'R') tulisPaparan_(b[0].slice(2), nilai_(b)); });
}

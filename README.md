# Sistem EZRelief

Sistem agihan guru relief SK Taman Bukit Maluri. Laman statik (HTML, CSS, JavaScript) dengan data pusat di Google Sheet melalui Apps Script.

## Fail

| Fail | Kegunaan |
|---|---|
| `index.html` | Struktur halaman dan panduan pengguna |
| `style.css` | Warna (senarai di bahagian atas fail), susun atur dan paparan telefon |
| `kawal.js` | Nombor versi, dan paparan ralat dengan lokasinya jika sistem gagal |
| `anjal.js` | Enjin jadual anjal: had kebajikan, beku tahun dan giliran guru |
| `script.js` | Enjin agihan, aplikasi, segerak data, log masuk, slip dan laporan |
| `functions/api.js` | Log masuk ID dan kata laluan, dan laluan ke Google Sheet (Cloudflare Pages Functions) |
| `logo.png` | Lencana sekolah (paparan dan PDF) |
| `pelayan/Kod.gs` | Salinan kod Apps Script tanpa kunci sebenar. Bukan sebahagian daripada laman. |

## Peraturan keselamatan

Repositori ini umum. **Jangan** muat naik:

- nama guru, jadual waktu atau fail Excel
- pautan pelayan Apps Script (`/exec`), pautan pengaktifan atau kod akses
- fail sandaran `SANDARAN_RELIEF_*.json`
- versi lama satu fail `SISTEM_GURU_RELIEF.html`, kerana ia mengandungi semua perkara di atas

Semua data dimuatkan daripada Google Sheet hanya selepas peranti diaktifkan.

## Laman dan penerbitan

Alamat: https://guru-relief-sktbm.pages.dev

Pautan lama `ahmadzuhairimoe.github.io/SISTEM-GURU-RELIEF-SKTBM` beralih sendiri ke alamat ini. Log masuk ID tidak berfungsi di GitHub Pages.

Laman dihoskan di Cloudflare Pages (projek `guru-relief-sktbm`) dan bersambung dengan repositori ini. Setiap perubahan pada cabang `main` diterbitkan secara automatik.

Tetapan jika perlu disambung semula: Framework None, Build command kosong, Output directory `/`, cabang `main`.

## Log masuk

Pengguna log masuk dengan ID dan kata laluan. Nilai sebenar disimpan di Cloudflare sahaja: Workers & Pages > `guru-relief-sktbm` > Settings > Variables and Secrets (Production).

| Nama | Nilai |
|---|---|
| `LOGIN_ID` | ID pengguna |
| `LOGIN_KATALALUAN` | Kata laluan, sekurang-kurangnya 10 aksara |
| `RELIEF_URL` | Pautan Apps Script yang berakhir dengan `/exec` |
| `RELIEF_KUNCI` | Nilai `KUNCI` dalam Apps Script |

Pilih jenis **Secret**. Perubahan berkuat kuasa selepas laman diterbitkan semula (Deployments > Retry deployment). Ikatan KV `CUBAAN` mengira cubaan gagal: 10 kali gagal, sekatan 15 minit.

**Bertukar penyelia, kata laluan terdedah atau peranti hilang:** tukar `LOGIN_KATALALUAN`, kemudian terbitkan semula. Semua peranti yang log masuk dengan ID perlu log masuk semula.

Cara sandaran: "Guna kod akses" di halaman log masuk, dengan pautan `/exec` dan `KUNCI`.

## Kemas kini

- **Jadual waktu berubah:** muat naik Excel di Tetapan. Tiada perubahan kod.
- **Kod laman berubah:** ganti fail di GitHub, kemudian tekan Ctrl+F5 pada peranti.
- **Kod akses terdedah:** tukar `KUNCI` dalam Apps Script, kemudian Deploy > Manage deployments > Edit > New version. Tukar juga `RELIEF_KUNCI` di Cloudflare dan terbitkan semula.
- **Pustaka PDF dan Excel** dimuatkan dari jsDelivr atau unpkg dengan semakan sha384. Jika versi ditukar, cap sha384 dalam `script.js` mesti ditukar juga.

## Pertukaran guru

Buat dalam laman (Tetapan), bukan dalam Google Sheet. Peranti hanya membaca baris DATA SISTEM yang nombor versinya meningkat, jadi suntingan terus tidak dibaca.

| Keadaan | Tindakan |
|---|---|
| Jadual baharu siap | Muat naik Excel, semak senarai perbezaan, tekan Ganti jadual |
| Guru keluar, jadual belum siap | Tandakan tidak hadir, tetapkan Hingga |
| Guru baharu mengambil alih jadual | Kod baharu dalam Excel |
| Guru tanpa jadual (pemulihan) | Tetapan > Guru > Tambah guru tanpa jadual |

## Versi

**v1.1 (31 Disember 2026).** Tambah Mod Jadual Anjal, dimatikan pada asalnya (Tetapan > Benarkan Mod Jadual Anjal). Urutan: relief dalam had 4 jam sehari dan 2 jam tanpa henti; beku Tahun 1 hingga 5 berperingkat; beku Tahun 6; Tahun 1 menutup 2 kelas sebagai langkah terakhir. Kebenaran GB atau PK dicatat.

**v1.2.1 (2 Januari 2027).** Footer Unit ICT dan nombor versi yang naik sendiri.

**v1.2 (1 Januari 2027).** Guru tanpa jadual boleh disertakan dalam jadual anjal pada tarikh tertentu. Semakan sebelum ganti jadual: guru masuk dan keluar, kod bertukar, perubahan waktu, kelas tanpa guru. Label Belum disimpan tidak lagi muncul pada rekod yang sudah disimpan.

**v1.1.3 (1 Januari 2027).** Disimpan pada cawangan `versi-1.1.3`. Guru tanpa jadual (contohnya pemulihan) boleh ditambah di Tetapan > Guru. Tidak ditanda: tidak diagihkan automatik, tetapi boleh dipilih secara manual. Kekal apabila jadual Excel baharu dimuat naik.

**v1.1.2 (1 Januari 2027).** Warna berbeza bagi setiap sebab, di skrin dan PDF. Sebab dalam PDF hanya pada lajur Sebab.

**v1.1.1 (1 Januari 2027).** Disimpan pada cawangan `versi-1.1.1`. Kerja yang belum disimpan kekal selepas halaman dimuat semula. Tiada lagi dialog pelayar semasa segerak. Jana relief tidak menunggu pelayan jika data baru disegerakkan. Ralat dipaparkan dengan lokasinya.

**v1.0 (31 Disember 2026).** Versi stabil pertama: agihan relief automatik, data pusat Google Sheet, log masuk ID dan kata laluan, PDF, slip guru, laporan bulanan, 8 sebab tidak hadir dan tema jalur biru.

Untuk kembali kepada kod versi ini: cawangan `versi-1.0` di GitHub (jangan ubah cawangan itu). Cawangan ini menyimpan kod sahaja. Data berada di Google Sheet, jadi buat sandaran di Tetapan > Sandaran data.

### Undur dari v1.1 ke v1.0

Cloudflare > Workers & Pages > `guru-relief-sktbm` > Deployments > pilih terbitan `1a9ad10` > Rollback to this deployment. Kemudian kembalikan kod cawangan `main` supaya terbitan seterusnya tidak membawa v1.1 semula. Rekod tidak hilang, tetapi v1.0 tidak memahami hari anjal: jangan simpan semula tarikh itu, dan beban guru pada hari itu dikira lebih tinggi.

## Versi pada footer

- Tahun berubah sendiri setiap Januari.
- Nombor versi (`VERSI` dalam `kawal.js`) naik sendiri apabila fail laman di cabang `main` berubah. Perubahan README tidak dikira.
- Untuk versi besar, tukar `VERSI` sendiri. Semak tab **Actions** di GitHub jika versi tidak naik.

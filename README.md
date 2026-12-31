# Sistem Guru Relief

Sistem agihan guru relief SK Taman Bukit Maluri. Laman statik (HTML, CSS, JavaScript) dengan data pusat di Google Sheet melalui Apps Script.

## Fail

| Fail | Kegunaan |
|---|---|
| `index.html` | Struktur halaman dan panduan pengguna |
| `style.css` | Warna, susun atur dan paparan telefon |
| `script.js` | Enjin agihan, aplikasi, segerak data, log masuk, slip dan laporan |
| `logo.png` | Lencana sekolah (paparan dan PDF) |
| `pelayan/Kod.gs` | Salinan kod Apps Script tanpa kunci sebenar. Bukan sebahagian daripada laman. |

## Peraturan keselamatan

Repositori ini umum. **Jangan** muat naik:

- nama guru, jadual waktu atau fail Excel
- pautan pelayan Apps Script (`/exec`), pautan pengaktifan atau kod akses
- fail sandaran `SANDARAN_RELIEF_*.json`
- versi lama satu fail `SISTEM_GURU_RELIEF.html`, kerana ia mengandungi semua perkara di atas

Semua data dimuatkan daripada Google Sheet hanya selepas peranti diaktifkan.

## Terbitkan dengan GitHub Pages

1. Muat naik semua fail ke cawangan `main`.
2. Settings > Pages > Source: Deploy from a branch > `main` dan `/ (root)` > Save.
3. Tunggu 1 hingga 2 minit, kemudian buka alamat yang dipaparkan.

Cloudflare Pages: sambungkan repositori ini, biarkan Build command kosong, Output directory `/`.

## Aktifkan peranti

- **Peranti pertama:** masukkan pautan pelayan (`/exec`) dan kod akses (nilai `KUNCI` dalam Apps Script).
- **Peranti seterusnya:** Tetapan > Salin pautan pengaktifan, kemudian buka pautan itu pada peranti baharu.

## Kemas kini

- **Jadual waktu berubah:** muat naik Excel di Tetapan. Tiada perubahan kod.
- **Kod laman berubah:** ganti fail di GitHub, kemudian tekan Ctrl+F5 pada peranti.
- **Kod akses terdedah:** tukar `KUNCI` dalam Apps Script, kemudian Deploy > Manage deployments > Edit > New version. Aktifkan semula semua peranti.
- **Pustaka PDF dan Excel** dimuatkan dari jsDelivr atau unpkg dengan semakan sha384. Jika versi ditukar, cap sha384 dalam `script.js` mesti ditukar juga.

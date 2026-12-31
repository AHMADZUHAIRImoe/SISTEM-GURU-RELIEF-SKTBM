/**
 * SISTEM GURU RELIEF - PINTU MASUK (Cloudflare Pages Functions, alamat /api)
 * Menyemak ID dan kata laluan, kemudian memajukan permintaan ke Apps Script.
 * Semua nilai rahsia disimpan di Cloudflare: Settings > Variables and Secrets. JANGAN tulis nilainya di sini.
 *   LOGIN_ID          ID pengguna
 *   LOGIN_KATALALUAN  kata laluan, sekurang-kurangnya 10 aksara
 *   RELIEF_URL        pautan Apps Script yang berakhir dengan /exec
 *   RELIEF_KUNCI      nilai KUNCI dalam Apps Script
 * Ikatan KV: CUBAAN (kiraan cubaan log masuk yang gagal)
 * Menukar ID, kata laluan atau kunci akan menamatkan sesi semua peranti selepas penerbitan semula.
 */
const KUKI = '__Host-relief';
const HARI_SESI = 90;
const HAD_CUBAAN = 10;
const TEMPOH_SEKAT = 900; // saat
const enk = new TextEncoder();

const jawab = (status, isi, kuki) =>
  new Response(JSON.stringify(isi), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...(kuki ? { 'Set-Cookie': kuki } : {}) },
  });
const buatKuki = (nilai, umur) => `${KUKI}=${nilai}; Path=/; Max-Age=${umur}; HttpOnly; Secure; SameSite=Strict`;
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');

async function hmac(env, teks) {
  const rahsia = JSON.stringify([env.RELIEF_KUNCI, env.LOGIN_ID, env.LOGIN_KATALALUAN]);
  const k = await crypto.subtle.importKey('raw', enk.encode(rahsia), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, enk.encode(teks)));
}
/* Bandingkan cap HMAC, bukan teks asal, supaya masa semakan tidak membocorkan kata laluan */
async function sama(env, a, b) {
  const [x, y] = await Promise.all([hmac(env, 'banding|' + a), hmac(env, 'banding|' + b)]);
  let beza = 0;
  for (let i = 0; i < x.length; i++) beza |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return beza === 0;
}
async function sesiSah(env, request) {
  const m = new RegExp(`(?:^|;\\s*)${KUKI}=(\\d+)\\.([0-9a-f]{64})`).exec(request.headers.get('Cookie') || '');
  return !!m && Number(m[1]) > Date.now() && (await sama(env, m[2], await hmac(env, 'sesi|' + m[1])));
}

async function masuk(env, request, p) {
  const alamat = 'gagal:' + (request.headers.get('CF-Connecting-IP') || '-');
  const gagal = Number(await env.CUBAAN.get(alamat)) || 0;
  if (gagal >= HAD_CUBAAN) return jawab(429, { ok: false, ralat: 'Terlalu banyak cubaan. Cuba semula selepas 15 minit.' });
  const idOK = await sama(env, String(p.id || '').trim().toLowerCase(), env.LOGIN_ID.trim().toLowerCase());
  const klOK = await sama(env, String(p.laluan || ''), env.LOGIN_KATALALUAN);
  if (!idOK || !klOK) {
    await env.CUBAAN.put(alamat, String(gagal + 1), { expirationTtl: TEMPOH_SEKAT });
    return jawab(401, { ok: false, ralat: 'ID atau kata laluan tidak betul.' });
  }
  const tamat = Date.now() + HARI_SESI * 864e5;
  return jawab(200, { ok: true }, buatKuki(`${tamat}.${await hmac(env, 'sesi|' + tamat)}`, HARI_SESI * 86400));
}

export async function onRequestPost({ request, env }) {
  try {
    if (request.headers.get('Origin') !== new URL(request.url).origin) return jawab(403, { ok: false, ralat: 'Permintaan tidak dibenarkan.' });
    if (!env.LOGIN_ID || !env.LOGIN_KATALALUAN || !env.RELIEF_URL || !env.RELIEF_KUNCI || !env.CUBAAN)
      return jawab(503, { ok: false, ralat: 'Log masuk ID belum ditetapkan di Cloudflare.' });
    if (env.LOGIN_KATALALUAN.length < 10) return jawab(503, { ok: false, ralat: 'Kata laluan di Cloudflare mesti sekurang-kurangnya 10 aksara.' });
    let p;
    try {
      p = JSON.parse(await request.text());
    } catch (e) {
      return jawab(400, { ok: false, ralat: 'Permintaan tidak sah.' });
    }
    if (p.tindakan === 'masuk') return await masuk(env, request, p);
    if (p.tindakan === 'keluar') return jawab(200, { ok: true }, buatKuki('', 0));
    if (!(await sesiSah(env, request))) return jawab(401, { ok: false, sesi: false, ralat: 'Sesi tamat. Log masuk semula.' });
    if (p.tindakan !== 'baca' && p.tindakan !== 'simpan') return jawab(400, { ok: false, ralat: 'Tindakan tidak dikenali.' });
    const r = await fetch(env.RELIEF_URL.trim(), {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ ...p, kunci: env.RELIEF_KUNCI.trim() }),
    });
    const teks = await r.text();
    try {
      return jawab(200, JSON.parse(teks));
    } catch (e) {
      return jawab(502, { ok: false, ralat: 'Google Sheet tidak membalas dengan betul. Semak RELIEF_URL di Cloudflare.' });
    }
  } catch (e) {
    return jawab(502, { ok: false, ralat: 'Google Sheet tidak dapat dicapai. Cuba sebentar lagi.' });
  }
}

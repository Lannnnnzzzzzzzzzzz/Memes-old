# Memes - ur harness favorite

Fork NextChat (MIT) dengan tambahan:

1. **Import /models otomatis** — daftar model diambil dari endpoint
   OpenAI-compatible yang dikonfigurasi, cache 5 menit, gagal = fallback
   daftar bawaan. Tidak perlu edit `CUSTOM_MODELS` manual.
2. **Search web serverless** — toggle 🔍 Search di toolbar chat. Hasil
   Exa/Tavily disuntikkan sebagai konteks + sumber. Tanpa key, fitur
   nonaktif rapi (toast pemberitahuan).
3. **Baca URL** — link di pesan diambil isinya server-side (maks 3 URL,
   200 KB, 8000 karakter), guard SSRF: hanya http/https publik, IP
   privat/localhost dan redirect ke privat diblokir.
4. **Preset "Memes Bebas"** — mask bawaan bahasa Indonesia, system prompt
   bebas, model mengikuti `DEFAULT_MODEL`/model global.
5. **Tes koneksi endpoint** — tombol di Pengaturan → OpenAI.
6. **Multi-endpoint** — simpan beberapa endpoint (nama, baseUrl, apiKey),
   ganti dari dropdown. Tersimpan lokal di browser saja.
7. **Riwayat sinkron WebDAV** — bawaan NextChat: Pengaturan → Sinkronisasi
   → WebDAV, isi endpoint/username/password WebDAV kamu (mis. Nextcloud,
   InfiniCloud, atau server WebDAV sendiri), lalu Sinkronkan. Tidak ada
   backend baru.
8. **Branding Memes + default bahasa Indonesia.**

MCP sengaja TIDAK dinyalakan.

## Deploy ke Vercel

1. Push repo ini ke GitHub kamu, import di Vercel (framework Next.js,
   terdeteksi otomatis).
2. Isi Environment Variables:

   | Env | Wajib | Keterangan |
   |---|---|---|
   | `BASE_URL` | ya | Endpoint OpenAI-compatible **tanpa** `/v1`, mis. `https://9vercel-three.vercel.app` |
   | `OPENAI_API_KEY` | ya | API key endpoint tersebut |
   | `CODE` | ya | Password halaman, biar orang lain tidak ikut memakai |
   | `DEFAULT_MODEL` | tidak | Model default, mis. `Anuan` |
   | `CUSTOM_MODELS` | tidak | Opsional sekarang, model diimpor otomatis. Format lama tetap jalan, mis. `-all,+Anuan@OpenAI` |
   | `SEARCH_API_KEY` | tidak | Key Exa atau Tavily untuk fitur search |
   | `SEARCH_PROVIDER` | tidak | `exa` (default) atau `tavily` |

3. Deploy. Buka URL-nya, masukkan `CODE`, chat.

Catatan: `BASE_URL` tanpa `/v1` karena NextChat menambahkan
`/v1/chat/completions` dan `/v1/models` sendiri.

## Lokal

```bash
yarn install
yarn dev
```

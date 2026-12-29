This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

---

## Modul Jadwal Dokter — catatan operasional

Spesifikasi lengkapnya ada di [`docs/SPEC-modul-jadwal-dokter.md`](docs/SPEC-modul-jadwal-dokter.md).

### Menambah akun

Di **Pengaturan → Pengguna**, dua langkah:

1. **Tambah anggota unit** — nama lengkap beserta gelar, jabatan, email,
   dan peran. Pilih **Staf**, bukan Admin: Admin melihat seluruh menu unit.
2. Di baris orang itu, isi **kata sandi awal** (minimal 8 karakter).
   Akun loginnya langsung jadi dan emailnya dianggap terverifikasi.
   Mintalah yang bersangkutan menggantinya setelah masuk pertama kali.

Emailnya **tidak harus kotak surat sungguhan**. Supabase menyimpan
identitas sebagai email, jadi kolomnya wajib diisi, tetapi akun dibuat
dengan `email_confirm: true` sehingga tidak ada surel verifikasi yang
dikirim ke mana pun, dan dashboard ini memang tidak punya jalur "lupa kata
sandi lewat email". Untuk akun yang melekat pada meja, bukan pada orang —
staf pendaftaran, misalnya — pakai alamat internal seperti
`pendaftaran@rspur.local`. Yang bersangkutan mengetiknya apa adanya di
kolom Email halaman masuk.

Konsekuensinya: kata sandi yang terlupa hanya bisa disetel ulang oleh
Koordinator, dan alamat `.local` tidak akan pernah bisa menerima
pemulihan lewat surel seandainya kelak ditambahkan. Untuk akun yang
dipakai satu orang bertahun-tahun, email kantor sungguhan lebih aman.

Lalu centang izinnya. Untuk **Wadir Yanmed** dan **staf pendaftaran**
cukup dua: *Jadwal Dokter — melihat* dan *Jadwal Dokter — centang HFIS*.

Orang yang izinnya hanya urusan jadwal otomatis dianggap **bukan anggota
unit**: menunya menyusut jadi Jadwal Dokter saja, ia tidak muncul sebagai
peserta Obrolan maupun pilihan penerima tugas, dan tidak bisa membaca
obrolan internal, buku nomor surat, atau jenis dokumen. Aturan ini hidup
di dua tempat yang harus tetap sejalan: `cumaJadwal()` di
`src/lib/akses.ts` dan fungsi `cuma_jadwal()` di migrasi 60.

### Mengganti tautan jadwal publik

Perawat poli membuka jadwal lewat `/jadwal/lihat/<token>` tanpa login.
Tautannya ada di halaman **Jadwal Dokter**, di bagian *Tautan jadwal untuk
perawat poli* (hanya terlihat oleh yang berizin mencatat).

Tombol **Ganti tautan** membuat token baru. **Tautan lama mati seketika**,
termasuk yang sudah tersebar di grup WhatsApp — jadi sesudah menggantinya,
tautan barunya harus dibagikan ulang. Tokennya disimpan di tabel `jd_token`
yang sengaja tidak punya kebijakan baca sama sekali; satu-satunya jalan
masuk adalah tiga fungsi di migrasi 61.

### Menjalankan migrasi dan seed

Berkas SQL ada di `supabase/sql/`, dijalankan berurutan lewat SQL Editor
Supabase. Yang berkaitan dengan modul ini:

| Berkas | Isi | Boleh diulang |
|---|---|---|
| `58_jadwal_dokter.sql` | tabel, pemicu, fungsi, RLS | ya |
| `59_jadwal_dokter_seed.sql` | data awal poli, dokter, sesi | **tidak** — sekali jalan |
| `60_batasi_orang_luar.sql` | memisahkan orang luar unit | ya |
| `61_token_jadwal_publik.sql` | token halaman publik | ya (token tidak ikut berubah) |

Catatan saat menempel: alamat `/sql/new` di Supabase **tidak** membuka tab
kosong, melainkan memulihkan tab terakhir — sering kali migrasi tersimpan.
Pakai tombol *Create a new query* → *Create a new snippet*, dan pastikan
editornya kosong sebelum menempel.

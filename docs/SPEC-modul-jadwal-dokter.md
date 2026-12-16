# Spesifikasi Modul Jadwal Dokter — Dashboard Manajemen Bisnis RSPUR

Versi 1.0 · 16 Desember 2026 · Penyusun: M. Rezki Fitrah, S.E (Digital Marketing, Manajemen Bisnis)

> **Instruksi untuk Claude Code:** modul ini ditambahkan ke **dashboard Manajemen Bisnis yang sudah ada**. Sebelum menulis kode:
> 1. Pelajari dulu struktur proyek: framework, sistem login/peran yang sudah ada, pola komponen UI, dan cara koneksi ke Supabase.
> 2. Ikuti konvensi yang sudah ada (penamaan, styling, layout menu). Jangan mengubah atau merusak modul Manbis lain.
> 3. Semua tabel modul ini memakai prefix `jd_` agar terpisah dari tabel Manbis lain.
> 4. Kerjakan bertahap sesuai bagian **12. Urutan Pengerjaan**, dan tunjukkan hasil tiap tahap sebelum lanjut.

---

## 1. Latar Belakang & Tujuan

Saat ini jadwal dokter dikelola di Excel ("Jadwal Dokter Poli.xlsx" di Google Drive). Akibatnya:
- Info perubahan datang mendadak dari perawat poli lewat grup WhatsApp koordinasi, sehingga mudah tercecer.
- Jadwal di website rspur.co.id dan di petugas pendaftaran sering berbeda.
- Satu perubahan harus diperbarui manual di banyak tempat: HFIS/Mobile JKN, website, dan video jadwal di TV.
- Menambah dokter di Excel terasa sulit.

**Tujuan modul:**
1. Satu sumber data jadwal dokter yang resmi.
2. Pencatatan perubahan yang cepat, termasuk dari HP, dengan tanggal berlaku otomatis.
3. Jejak yang jelas: siapa mencatat, info dari siapa, dan sudah diperbarui di mana saja.
4. Jadwal yang bisa dilihat per tanggal, dengan perubahan sudah diperhitungkan.
5. Rekap bulanan otomatis.

**Sumber kebenaran:** jadwal ditentukan oleh **poli**. Website mengikuti data di modul ini.

---

## 2. Peran & Hak Akses

| Peran (kode) | Siapa | Cara masuk | Hak di modul Jadwal Dokter | Akses modul Manbis lain |
|---|---|---|---|---|
| `kepala_manbis` | Kepala / Koordinator Manajemen Bisnis | Login | Lihat semua, riwayat, rekap, ekspor | **Ya** (seperti sekarang) |
| `digital_marketing` | Digital Marketing | Login | Semua hak edit (cadangan pengisi), centang **Website** & **Video TV**, kelola akun modul | **Ya** |
| `wadir_yanmed` | Wadir Pelayanan Medis | Login | **Lihat + edit** jadwal & perubahan, riwayat, rekap, ekspor, kirim konfirmasi WA | **Tidak** |
| `pendaftaran` | Staf pendaftaran (pengisi utama) | Login | **Lihat + edit** jadwal & perubahan, centang **HFIS**, kirim konfirmasi WA, ekspor | **Tidak** |
| (publik) | Perawat poli / unit lain | Link khusus tanpa login | Hanya **lihat** jadwal per tanggal, tanpa catatan internal | **Tidak** |

**Aturan wajib:**
- Akun `wadir_yanmed` dan `pendaftaran` setelah login **langsung diarahkan** ke halaman Jadwal Dokter. Menu Manbis lain **tidak tampil**.
- Batasan akses **wajib diterapkan di database (Supabase RLS)**, bukan hanya dengan menyembunyikan menu. Akun `pendaftaran` dan `wadir_yanmed` hanya boleh membaca/menulis tabel `jd_*`, dan tidak boleh membaca tabel Manbis lain (termasuk data pasien).
- Jika proyek sudah punya tabel profil/peran (misalnya `profiles.role`), **gunakan yang sudah ada** dan tambahkan nilai peran baru. Jangan membuat sistem peran kedua.
- Semua akun memakai **email kantor**.

---

## 3. Alur Kerja

1. **Perawat poli** mengabarkan perubahan di grup WhatsApp koordinasi (anggota: perawat poli, staf pendaftaran, Digital Marketing) dengan format:
   ```
   📋 PERUBAHAN JADWAL DOKTER
   Dokter   :
   Poli     :
   Jenis    : Sementara / Tetap / Dokter Baru / Resign
   Tanggal  : (mulai – selesai)
   Jadwal   : (hari & jam baru, atau "Tutup")
   Pengganti: (kalau ada)
   ```
2. **Staf pendaftaran** (atau Wadir Yanmed) mencatatnya di modul, lalu memperbarui HFIS/Mobile JKN dan mencentang **HFIS ✓**.
3. Modul membuat **teks konfirmasi**. Tombol **"Kirim ke WhatsApp"** membuka WhatsApp dengan teks terisi, lalu staf memilih grup dan mengirim.
4. **Digital Marketing** memperbarui website (dan video TV bila perlu), lalu mencentang **Website ✓** / **Video TV ✓**.
5. Surat resmi dari poli diarsipkan oleh sekretaris, **tidak diunggah** ke modul.

Tidak ada langkah persetujuan (approval). Perubahan langsung berlaku sesuai tanggalnya.

---

## 4. Struktur Data (Supabase / PostgreSQL)

Zona waktu: **Asia/Jakarta** untuk semua perhitungan tanggal "hari ini".

```sql
create extension if not exists pgcrypto;

-- Poliklinik
create table jd_poli (
  id uuid primary key default gen_random_uuid(),
  nama text not null unique,
  urutan int not null default 0,          -- urutan tampil
  aktif boolean not null default true,
  created_at timestamptz default now()
);

-- Dokter
create table jd_dokter (
  id uuid primary key default gen_random_uuid(),
  nama text not null unique,              -- nama + gelar lengkap, sesuai website rspur.co.id
  tercantum_di_website boolean default false,
  tanggal_mulai_praktik date,             -- untuk label "Dokter Baru" (30 hari)
  tanggal_nonaktif date,                  -- diisi saat resign (hari terakhir praktik)
  aktif boolean not null default true,    -- false setelah lewat tanggal_nonaktif (lihat 5.4)
  catatan text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Jadwal tetap: 1 baris = 1 sesi praktik mingguan
-- Satu dokter bisa praktik di lebih dari satu poli.
create table jd_sesi (
  id uuid primary key default gen_random_uuid(),
  dokter_id uuid not null references jd_dokter(id),
  poli_id uuid not null references jd_poli(id),
  hari smallint not null check (hari between 1 and 7),   -- 1=Senin ... 7=Minggu
  jam_mulai time not null,
  jam_selesai time not null check (jam_selesai > jam_mulai),
  jenis text not null default 'reguler' check (jenis in ('reguler','eksekutif')),
  operasi boolean not null default false, -- penanda slot jadwal operasi (OK)
  berlaku_mulai date not null,
  berlaku_sampai date,                    -- null = masih berlaku
  created_at timestamptz default now()
);

-- Catatan perubahan jadwal
create table jd_perubahan (
  id uuid primary key default gen_random_uuid(),
  jenis text not null check (jenis in ('sementara','tetap','dokter_baru','resign')),
  aksi text check (aksi in ('tutup','ganti_jam','pengganti')),  -- khusus jenis 'sementara'
  dokter_id uuid not null references jd_dokter(id),
  mode_tanggal text not null default 'rentang' check (mode_tanggal in ('rentang','daftar')),
  tanggal_mulai date,                     -- mode 'rentang' & jenis tetap/dokter_baru/resign
  tanggal_selesai date,                   -- null = sampai pemberitahuan berikutnya
  tanggal_list date[],                    -- mode 'daftar' (tanggal acak)
  semua_sesi boolean not null default true,
  sesi_ids uuid[],                        -- jika hanya sesi tertentu
  jam_mulai_baru time,                    -- aksi 'ganti_jam'
  jam_selesai_baru time,
  pengganti_dokter_id uuid references jd_dokter(id),  -- aksi 'pengganti'
  sumber_info text,                       -- mis. "Ns. Ani (perawat Poli Anak) via grup WA"
  sumber_tanggal date default current_date,
  catatan text,
  perlu_video boolean not null default false,  -- default true utk tetap/dokter_baru/resign
  status text not null default 'aktif' check (status in ('aktif','dibatalkan')),
  alasan_batal text,
  created_by uuid,                        -- user id
  created_at timestamptz default now(),
  updated_by uuid,
  updated_at timestamptz default now(),
  check (mode_tanggal = 'daftar' or tanggal_mulai is not null),
  check (tanggal_selesai is null or tanggal_mulai is null or tanggal_selesai >= tanggal_mulai)
);

-- Checklist pembaruan per perubahan
create table jd_checklist (
  id uuid primary key default gen_random_uuid(),
  perubahan_id uuid not null references jd_perubahan(id) on delete cascade,
  target text not null check (target in ('hfis','website','video')),
  selesai boolean not null default false,
  selesai_oleh uuid,
  selesai_at timestamptz,
  unique (perubahan_id, target)
);

-- Riwayat (audit) semua perubahan data modul
create table jd_audit (
  id bigint generated always as identity primary key,
  tabel text not null,
  record_id uuid,
  aksi text not null,                     -- insert / update / delete / batal
  data_lama jsonb,
  data_baru jsonb,
  oleh uuid,
  oleh_peran text,
  waktu timestamptz default now()
);

-- Arsip jadwal akhir bulan (snapshot untuk rekap)
create table jd_arsip_bulanan (
  id uuid primary key default gen_random_uuid(),
  bulan date not null unique,             -- tanggal 1 bulan tsb
  snapshot jsonb not null,                -- jadwal tetap yang berlaku pada akhir bulan
  dibuat_at timestamptz default now()
);
```

**Trigger yang dibutuhkan:**
- Trigger audit pada `jd_dokter`, `jd_sesi`, `jd_perubahan`, `jd_checklist` → menulis ke `jd_audit`.
- Saat `jd_perubahan` dibuat → otomatis buat 3 baris `jd_checklist` (hfis, website, video). Baris `video` hanya relevan jika `perlu_video = true`.
- Trigger `updated_at`.

---

## 5. Aturan Bisnis

### 5.1 Jenis perubahan & efeknya
| Jenis | Yang terjadi saat disimpan |
|---|---|
| **Sementara** | Hanya mencatat di `jd_perubahan`. Jadwal tetap tidak diubah. Berlaku pada tanggal yang dipilih (rentang atau daftar tanggal), untuk semua sesi atau sesi tertentu. Aksi: **tutup**, **ganti jam**, atau **digantikan dokter lain**. `tanggal_selesai` boleh kosong (= "off sementara" sampai ada kabar). |
| **Tetap** | Sesi lama yang diganti diberi `berlaku_sampai = tanggal_mulai - 1`, lalu sesi baru dibuat dengan `berlaku_mulai = tanggal_mulai`. Jadwal lama tetap tampil sampai tanggal itu. `perlu_video = true` secara default. |
| **Dokter baru** | Membuat `jd_dokter` (atau mengaktifkan yang nonaktif) dengan `tanggal_mulai_praktik`, plus sesi-sesinya dengan `berlaku_mulai`. Label **"Baru"** tampil otomatis selama 30 hari sejak tanggal mulai. `perlu_video = true`. |
| **Resign** | Mengisi `jd_dokter.tanggal_nonaktif` (hari terakhir praktik) dan `berlaku_sampai` di semua sesinya. Dokter tetap tampil sampai tanggal itu, lalu otomatis hilang dari jadwal, form, dan dropdown. **Data tidak dihapus**: pindah ke daftar "Dokter Nonaktif" dan bisa diaktifkan kembali. `perlu_video = true`. |

### 5.2 Edit & batal
- Perubahan bisa **diedit** dan **dibatalkan** (`status = 'dibatalkan'` + alasan). Data tidak dihapus permanen.
- Membatalkan perubahan jenis tetap/dokter baru/resign harus mengembalikan efeknya di `jd_sesi` / `jd_dokter`.
- Setelah edit/batal, tampilkan teks konfirmasi pembatalan/perubahan untuk dikirim ke grup.

### 5.3 Validasi
- Tanggal selesai tidak boleh sebelum tanggal mulai.
- Jam selesai harus setelah jam mulai.
- Peringatkan bila sesi seorang dokter **bertabrakan jam** di hari yang sama (termasuk di poli berbeda).
- Peringatkan bila ada **perubahan ganda** untuk dokter + tanggal + sesi yang sama.
- Dokter pengganti tidak boleh sama dengan dokter asal.

### 5.4 Status dokter
Hanya **Aktif / Nonaktif**. Label turunan (dihitung, tidak disimpan):
- **Baru**: `today <= tanggal_mulai_praktik + 30 hari`
- **Off sementara**: ada perubahan sementara aktif yang mencakup hari ini dengan aksi `tutup` dan `tanggal_selesai` kosong
- **Nonaktif**: `tanggal_nonaktif < today` (set `aktif = false` via cron harian atau dihitung saat query)

---

## 6. Perhitungan "Jadwal pada Tanggal X" (inti modul)

Buat sebagai **fungsi SQL / RPC** `jd_jadwal_pada(tgl date)` agar dipakai halaman internal, halaman publik, ekspor, dan nantinya Sehatbot/website.

```
hari = ISODOW(tgl)  -- 1=Senin..7=Minggu
1. Ambil semua jd_sesi dengan hari = hari
   dan berlaku_mulai <= tgl dan (berlaku_sampai is null or berlaku_sampai >= tgl)
   dan dokternya aktif pada tgl (tanggal_nonaktif is null or tanggal_nonaktif >= tgl).
2. Untuk tiap sesi, cari jd_perubahan jenis 'sementara', status 'aktif', untuk dokter tsb, yang mencakup tgl:
   - mode 'rentang': tanggal_mulai <= tgl dan (tanggal_selesai is null or tanggal_selesai >= tgl)
   - mode 'daftar' : tgl = any(tanggal_list)
   - dan (semua_sesi = true or sesi.id = any(sesi_ids))
3. Terapkan aksi:
   - tutup      → status_sesi = 'TUTUP' (tetap tampil dengan label Tutup + keterangan)
   - ganti_jam  → jam diganti jam_mulai_baru / jam_selesai_baru, label 'Ganti jam'
   - pengganti  → tampil "dr. X digantikan dr. Y"
4. Kembalikan: poli (urutan), dokter, jam, jenis (reguler/eksekutif), operasi,
   status_sesi (normal/tutup/ganti_jam/pengganti), keterangan, label dokter (Baru).
```

Versi publik `jd_jadwal_publik(tgl)` (SECURITY DEFINER) hanya mengembalikan kolom aman: poli, nama dokter, jam, jenis, status_sesi. **Tanpa** sumber info, nama perawat, checklist, atau riwayat.

---

## 7. Halaman

### 7.1 Jadwal per Tanggal (halaman utama modul)
- Default **hari ini**. Navigasi ◀ ▶, pilih tanggal, tombol "Hari ini" / "Besok".
- Dikelompokkan per poli (sesuai `urutan`), dan bisa difilter per poli atau dicari nama dokter.
- Badge: **Tutup** (merah), **Ganti jam** (kuning), **Pengganti** (biru), **Eksekutif**, **OK**, **Baru**.
- Tab tambahan: **Jadwal Mingguan** (tabel Senin–Minggu per dokter, seperti Excel lama).

### 7.2 Catat Perubahan (form, wajib nyaman di HP)
Langkah: pilih dokter (cari) → jenis → (sementara: aksi, rentang/daftar tanggal, semua/sesi tertentu, jam baru/pengganti) → sumber info (nama perawat poli + tanggal, default hari ini) → catatan → centang "perlu masuk video TV" → **Simpan**.
Setelah simpan, tampilkan **pratinjau teks konfirmasi** + tombol **Salin** dan **Kirim ke WhatsApp**.

### 7.3 Daftar Perubahan
- Filter: status (aktif/dibatalkan), jenis, poli, rentang tanggal, "Berlaku / Akan datang / Selesai" (dihitung dari tanggal).
- Kolom checklist **HFIS / Website / Video**, yang bisa dicentang langsung sesuai peran (HFIS: pendaftaran, Wadir, DM; Website & Video: DM).
- Kotak ringkasan sesuai peran yang login:
  - Pendaftaran: "**X** perubahan belum diperbarui di HFIS"
  - Digital Marketing: "**X** belum di website · **Y** belum di video"

### 7.4 Data Dokter
- Daftar dokter aktif dan tab **Dokter Nonaktif**.
- Form tambah/edit dokter: nama + gelar, tercantum di website, tanggal mulai praktik, dan sesi-sesinya (poli, hari, jam, jenis, OK). Bisa menambah banyak sesi sekaligus (mis. centang beberapa hari dengan jam sama).
- Tombol "Tandai Resign" (membuka form perubahan jenis resign).

### 7.5 Rekap Bulanan (`kepala_manbis`, `digital_marketing`, `wadir_yanmed`)
Pilih bulan → tampil & unduh **PDF / Excel**:
- Jumlah perubahan per jenis & per aksi
- Per poli & per dokter: jumlah perubahan, jumlah **sesi tutup**
- Dokter masuk (baru) & keluar (resign) bulan itu
- Kepatuhan pembaruan: % HFIS / Website / Video yang sudah dicentang, dan rata-rata jeda (jam) dari dicatat sampai dicentang
- Lampiran: jadwal tetap akhir bulan (dari `jd_arsip_bulanan`, dibuat otomatis tiap tanggal 1 untuk bulan sebelumnya)

### 7.6 Riwayat (`digital_marketing`, `kepala_manbis`, `wadir_yanmed`)
Tabel `jd_audit` yang mudah dibaca: waktu, siapa (nama + peran), apa yang diubah.

### 7.7 Halaman Publik (perawat poli)
- URL tanpa login dengan token rahasia, mis. `/jadwal/lihat/<token>` (token disimpan di env/setting, bisa diganti).
- Hanya jadwal per tanggal (pakai `jd_jadwal_publik`). Desain ringan untuk HP, `noindex`.

### 7.8 Ekspor
- **Excel**: jadwal mingguan per poli + daftar perubahan aktif.
- **Untuk video TV**: jadwal tetap per poli, format rapi siap disalin ke template video (nama dokter, hari, jam; satu poli per blok).
- **Cadangan mingguan otomatis** (cron): ekspor Excel ke storage/email Digital Marketing.

---

## 8. Teks Konfirmasi WhatsApp

Template (dibuat otomatis dari data):
```
✅ Sudah dicatat di dashboard
{nama_dokter} – {poli}
{ringkasan}            ← mis. "Tutup 22 Des 2026 – 3 Jan 2027" / "Mulai 5 Jan 2027: Selasa 09.00 - 12.00" / "Resign, praktik terakhir 31 Des 2026"
HFIS: {✓ / menunggu} | Website: menunggu
Dicatat oleh: {nama} ({peran})
```
Pembatalan:
```
❌ Perubahan DIBATALKAN
{nama_dokter} – {poli}
{ringkasan perubahan yang dibatalkan}
Alasan: {alasan_batal}
```
Tombol **Kirim ke WhatsApp** = buka `https://wa.me/?text=<teks di-URL-encode>` (pengguna memilih grup sendiri). **Tidak** memakai API WhatsApp di Tahap 1.
Format tanggal Indonesia: `22 Des 2026`. Format jam: `08.00 - 12.00`.

---

## 9. Kebutuhan Non-Fungsional
- Bahasa Indonesia di seluruh antarmuka.
- Responsif & nyaman di HP (terutama form Catat Perubahan dan halaman publik).
- Zona waktu Asia/Jakarta.
- RLS aktif di semua tabel `jd_*`; tabel Manbis lain tidak terbaca oleh peran `pendaftaran` / `wadir_yanmed`.
- Halaman publik tidak membocorkan kolom internal.
- Dokumentasi singkat di README repo: cara menambah akun, mengganti token publik, menjalankan seed.

---

## 10. Data Awal (Seed)

File `seed_jadwal_dokter.sql` berisi data dari Excel yang sudah dirapikan (25 poli, 86 dokter, 348 sesi, 3 perubahan sementara aktif).

**Sebelum go-live:**
1. Jadwal di seed **dicocokkan dulu** dengan website rspur.co.id, lalu selisihnya dikonfirmasi ke poli lewat grup WA koordinasi.
2. Cek konflik dr. Nurjannah (lihat catatan di akhir file seed).
3. Tetapkan **tanggal mulai pakai**. Sejak tanggal itu, Excel tidak diperbarui lagi.

---

## 11. Di Luar Cakupan Tahap 1 (rencana berikutnya)
- **Tahap 2:** Sehatbot (Mekari Qontak) mengambil jadwal dari `jd_jadwal_publik`; halaman jadwal publik untuk website/QR lobi; kirim konfirmasi otomatis ke grup via WhatsApp Groups API (butuh Official Business Account, grup baru maks. 8 anggota); draft konten IG story "Info Dokter Cuti".
- **Tahap 3:** Pengingat masa berlaku SIP & status kredensial BPJS; analitik layanan (jam praktik per poli, layanan kosong di Sabtu/malam, poli dengan 1 dokter); profil dokter lengkap (foto, layanan unggulan).

---

## 12. Urutan Pengerjaan (untuk Claude Code)
1. **Analisis proyek** yang ada: framework, auth & peran, struktur menu. Laporkan rencana integrasi sebelum mengubah apa pun.
2. **Database:** buat tabel, trigger, fungsi `jd_jadwal_pada` & `jd_jadwal_publik`, dan RLS per peran. Jalankan seed.
3. **Peran & akses:** tambahkan peran `wadir_yanmed` & `pendaftaran`, redirect setelah login, dan sembunyikan menu Manbis lain. **Uji dengan akun tiap peran.**
4. **Halaman Jadwal per Tanggal** + Jadwal Mingguan.
5. **Data Dokter** (tambah/edit/nonaktif).
6. **Catat Perubahan** + teks konfirmasi + tombol WhatsApp.
7. **Daftar Perubahan** + checklist per peran.
8. **Halaman publik** perawat poli.
9. **Ekspor** (Excel, untuk video) + cadangan mingguan.
10. **Rekap bulanan** + arsip otomatis + Riwayat.
11. Uji coba bersama staf pendaftaran, lalu tetapkan tanggal go-live.

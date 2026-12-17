-- ============================================================
-- 60. Memisahkan orang luar unit dari data internal Manbis
--
-- Wadir Yanmed dan staf pendaftaran akan diberi akun supaya bisa
-- membuka Jadwal Dokter. Mereka bukan anggota Manbis, jadi tidak
-- boleh ikut membaca obrolan unit maupun buku nomor surat.
--
-- Menyembunyikan menunya saja tidak cukup: menu hanya mengatur apa
-- yang terlihat di layar, sedangkan datanya tetap terjangkau lewat
-- API dengan akun yang sama. Yang mengunci data adalah RLS, dan
-- itulah yang diperbaiki di sini.
--
-- Aman dijalankan berulang.
-- ============================================================


-- ------------------------------------------------------------
-- (1) Siapa yang hitungannya orang luar
--
-- Definisinya sengaja dibalik: bukan "siapa anggota unit", tetapi
-- "siapa yang HANYA mengurus jadwal". Bedanya penting. Ada anggota
-- Manbis yang belum diberi izin modul apa pun -- kalau aturannya
-- "harus punya izin non-jadwal", orang itu ikut tertendang dari
-- obrolan unitnya sendiri. Dengan definisi ini, yang tersaring
-- hanya orang yang memang punya izin jadwal dan tidak punya yang
-- lain.
--
-- Admin tidak pernah terhitung orang luar.
-- ------------------------------------------------------------

create or replace function cuma_jadwal(p_id bigint default null)
returns boolean
language sql
stable
security definer
set search_path = public
as $cuma$
    select exists (
        select 1
          from pengguna p
         where p.id = coalesce(p_id, id_saya())
           and p.peran <> 'Admin'
           and exists (
                select 1 from akses_modul a
                 where a.pengguna_id = p.id
                   and (a.modul = 'jadwal' or left(a.modul, 7) = 'jadwal_')
               )
           and not exists (
                select 1 from akses_modul a
                 where a.pengguna_id = p.id
                   and a.modul <> 'jadwal'
                   and left(a.modul, 7) <> 'jadwal_'
               )
    );
$cuma$;

grant execute on function cuma_jadwal(bigint) to authenticated;


-- ------------------------------------------------------------
-- (2) Daftar anggota unit, tanpa orang luar
--
-- Dipakai halaman Obrolan dan Tugas supaya Wadir dan staf
-- pendaftaran tidak muncul sebagai peserta obrolan atau sebagai
-- pilihan penerima tugas. Halaman Pengaturan > Pengguna tetap
-- membaca tabel aslinya, sebab Koordinator justru harus melihat
-- mereka untuk mengatur izinnya.
--
-- security_invoker: tampilan ini tunduk pada RLS tabel pengguna
-- sebagaimana si pembaca, bukan sebagaimana pemiliknya. Tanpa itu
-- sebuah view diam-diam menjadi pintu belakang yang melewati RLS.
--
-- select * memang ikut membawa kolom yang ditambahkan kelak hanya
-- setelah berkas ini dijalankan ulang. Itu disengaja: menyebut
-- kolom satu per satu di sini berarti setiap kolom baru harus
-- diingat di dua tempat, dan yang terlupa menghilang begitu saja
-- dari layar tanpa galat.
-- ------------------------------------------------------------

drop view if exists pengguna_unit;
create view pengguna_unit
with (security_invoker = true)
as select * from pengguna p where not cuma_jadwal(p.id);

grant select on pengguna_unit to authenticated;


-- ------------------------------------------------------------
-- (3) Obrolan internal
--
-- Baca dan tulis sama-sama ditutup. Orang luar yang bisa membaca
-- saja sudah salah; yang bisa ikut menulis membuat anggota unit
-- mengira ruang itu masih milik mereka sendiri.
-- ------------------------------------------------------------

drop policy if exists obrolan_baca on obrolan;
create policy obrolan_baca on obrolan
    for select to authenticated
    using (id_saya() is not null and not cuma_jadwal());

drop policy if exists obrolan_tulis on obrolan;
create policy obrolan_tulis on obrolan
    for insert to authenticated
    with check (pengguna_id = id_saya() and not cuma_jadwal());


-- ------------------------------------------------------------
-- (4) Buku nomor surat dan jenis dokumen
--
-- Nomor surat memuat perihal dan tujuan surat keluar unit. Tidak
-- rahasia bagi anggota Manbis, tetapi tidak ada alasan pula bagi
-- staf pendaftaran untuk membacanya.
--
-- Syaratnya "bukan orang luar", bukan "punya izin penomoran":
-- penomoran memang tidak punya izin tersendiri, dan dashboard
-- Humas membaca kedua tabel ini dengan akun-akunnya sendiri. Akun
-- Humas punya izin non-jadwal, jadi tetap lolos.
-- ------------------------------------------------------------

drop policy if exists nomor_baca on nomor;
create policy nomor_baca on nomor
    for select to authenticated using (not cuma_jadwal());

drop policy if exists riwayat_baca on riwayat_nomor;
create policy riwayat_baca on riwayat_nomor
    for select to authenticated using (not cuma_jadwal());

drop policy if exists jenis_baca on jenis_dokumen;
create policy jenis_baca on jenis_dokumen
    for select to authenticated using (not cuma_jadwal());


-- ------------------------------------------------------------
-- (5) Yang sengaja DIBIARKAN terbuka
--
--   pengaturan_sistem -- dibaca di setiap halaman untuk kop surat
--                        dan nama rumah sakit. Menutupnya membuat
--                        halaman jadwal ikut mati.
--   pengguna          -- dipakai menampilkan nama pencatat di
--                        banyak tempat, termasuk di halaman jadwal
--                        yang memang boleh mereka buka.
--   dokter, layanan, kop_surat, hari_kesehatan, isu_ramai,
--   sumber_rujukan    -- data rujukan rumah sakit, bukan rahasia.
--
-- Ini keputusan sadar, bukan kelupaan: mengencangkan semuanya
-- menukar risiko kecil dengan risiko besar, yaitu halaman yang
-- mati di tangan orang yang sedang melayani pasien.
-- ------------------------------------------------------------


-- ============================================================
-- CEK
-- ============================================================
select 'cuma_jadwal per pengguna' as pemeriksaan, p.nama, p.peran,
       coalesce(string_agg(a.modul, ', ' order by a.modul), '(tidak ada)') as izin,
       cuma_jadwal(p.id) as orang_luar
  from pengguna p
  left join akses_modul a on a.pengguna_id = p.id
 group by p.id, p.nama, p.peran
 order by p.id;

select 'jumlah di pengguna_unit' as pemeriksaan,
       (select count(*) from pengguna)      as semua,
       (select count(*) from pengguna_unit) as anggota_unit;

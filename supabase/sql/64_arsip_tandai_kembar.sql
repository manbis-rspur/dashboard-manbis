-- ------------------------------------------------------------
-- Menandai baris arsip yang kejadiannya sudah ada di register.
--
-- Rekapan Excel 2026 dan tabel komplain ternyata beririsan: dua
-- kejadian tercatat di dua tempat sekaligus. Kalau keduanya
-- dijumlahkan, September dan Oktober menggelembung dan total 2026
-- terbaca 62 padahal sebenarnya 60.
--
-- Barisnya tidak dihapus. Berkas Excel asalnya memang berisi baris
-- itu, dan arsip harus tetap jujur terhadap sumbernya. Yang dilakukan
-- hanya menunjuk ke kode komplain yang sepadan, supaya halaman bisa
-- memilih menghitungnya sekali -- lewat register, yang catatannya
-- lebih lengkap karena punya nama pelapor dan status penanganan.
--
-- Pasangannya ditentukan dengan membandingkan isi uraian:
--   Okt #11 <-> KMP-20261001-0002  teksnya persis sama
--   Sep #32 <-> KMP-20260911-0001  sama-sama soal pendaftaran
--                                  Prime Care online yang lambat
-- ------------------------------------------------------------

alter table komplain_arsip
    add column if not exists duplikat_kode text;

comment on column komplain_arsip.duplikat_kode is
    'Kode komplain di tabel komplain yang mencatat kejadian yang sama. Kalau terisi, baris ini jangan ikut dihitung.';

update komplain_arsip set duplikat_kode = 'KMP-20261001-0002'
 where tahun = 2026 and urutan = 11;

update komplain_arsip set duplikat_kode = 'KMP-20260911-0001'
 where tahun = 2026 and urutan = 32;


-- Pemeriksaan: harus 2 baris bertanda, dan tiap kodenya harus
-- benar-benar ada di tabel komplain -- bukan kode karangan.
select a.urutan,
       a.bulan,
       a.duplikat_kode,
       case when k.kode is null then 'KODE TIDAK ADA' else 'cocok' end as periksa,
       left(a.uraian, 40) as uraian
  from komplain_arsip a
  left join komplain k on k.kode = a.duplikat_kode
 where a.duplikat_kode is not null
 order by a.bulan;

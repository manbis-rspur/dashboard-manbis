-- ------------------------------------------------------------
-- Tanggal surat mengikuti waktu Aceh, bukan UTC.
--
-- current_date di Supabase dihitung dalam UTC. Aceh UTC+7, jadi
-- antara pukul 00.00 dan 07.00 WIB current_date masih menunjuk
-- tanggal kemarin.
--
-- Akibatnya paling mahal tepat di pergantian tahun: nomor yang
-- diambil pada 1 Januari pagi-pagi sekali akan bertahun 2026,
-- melanjutkan deret tahun lalu, bukan memulai 001 untuk 2027.
-- Sebab tahun pada nomor diturunkan dari tanggal_surat, dan
-- hitungan urutan dikunci pada (jenis, tahun). Nomor yang telanjur
-- keluar tidak bisa dihapus, hanya dibatalkan.
--
-- Pembuat kode komplain di 07_komplain.sql sudah memakai
-- 'Asia/Jakarta' sejak awal. Ini menyamakan modul penomoran
-- dengannya.
--
-- Dua tempat harus diperbaiki, bukan satu: nilai bawaan kolom
-- (dipakai saat kolomnya tidak dikirim sama sekali) dan cadangan
-- di dalam isi_nomor() (dipakai kalau tanggal_surat null).
-- ------------------------------------------------------------

alter table nomor
    alter column tanggal_surat
    set default (now() at time zone 'Asia/Jakarta')::date;


create or replace function isi_nomor()
returns trigger
language plpgsql
security definer
set search_path = public
as $isi$
begin
    new.tahun := coalesce(
        new.tahun,
        extract(
            year from coalesce(
                new.tanggal_surat,
                (now() at time zone 'Asia/Jakarta')::date
            )
        )::integer
    );

    if new.urutan is null then
        new.urutan := ambil_urutan(new.jenis_id, new.tahun);
    end if;

    if new.nomor_lengkap is null or btrim(new.nomor_lengkap) = '' then
        new.nomor_lengkap := susun_nomor(new.jenis_id, new.tahun, new.urutan);
    end if;

    return new;
end
$isi$;


-- Pemeriksaan: keduanya harus menyebut Asia/Jakarta.
select 'bawaan tanggal_surat' as bagian,
       pg_get_expr(d.adbin, d.adrelid) as isi
  from pg_attrdef d
  join pg_attribute a on a.attrelid = d.adrelid and a.attnum = d.adnum
 where d.adrelid = 'nomor'::regclass and a.attname = 'tanggal_surat'
union all
select 'cadangan isi_nomor',
       case when pg_get_functiondef('isi_nomor'::regproc) like '%Asia/Jakarta%'
            then 'ada' else 'TIDAK ADA' end;

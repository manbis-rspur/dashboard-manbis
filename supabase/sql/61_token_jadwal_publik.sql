-- ============================================================
-- 61. Token halaman jadwal publik
--
-- Perawat poli membuka jadwal lewat tautan rahasia tanpa login,
-- mis. /jadwal/lihat/<token>. Tokennya disimpan di sini supaya
-- bisa diganti sewaktu-waktu tanpa menayangkan ulang aplikasi --
-- kalau ditaruh di variabel lingkungan Vercel, mengganti tautan
-- yang bocor berarti menunggu build selesai.
--
-- Tabelnya sengaja terpisah dari pengaturan_sistem, yang dibaca
-- hampir setiap halaman. Satu kali saja ada yang menulis
-- select * di sana, tokennya ikut terkirim ke peramban.
--
-- Aman dijalankan berulang.
-- ============================================================

create table if not exists jd_token (
    id          smallint primary key default 1,
    token       text        not null,
    diubah_pada timestamptz not null default now(),
    diubah_oleh bigint references pengguna(id),
    constraint jd_token_satu_baris check (id = 1)
);

alter table jd_token enable row level security;

-- Tidak ada satu pun kebijakan di tabel ini: dengan RLS menyala dan
-- tanpa kebijakan, tak seorang pun bisa membacanya lewat API, Admin
-- sekalipun. Satu-satunya jalan masuk adalah ketiga fungsi di
-- bawah, yang masing-masing punya syaratnya sendiri.

insert into jd_token (id, token)
values (1, replace(gen_random_uuid()::text, '-', ''))
on conflict (id) do nothing;


-- ------------------------------------------------------------
-- Mencocokkan token (dipanggil halaman publik, tanpa login)
--
-- Mengembalikan benar/salah saja, tidak pernah tokennya. Jadi
-- pengunjung yang menebak-nebak tidak pernah memegang apa pun
-- selain jawaban ya atau tidak.
-- ------------------------------------------------------------

create or replace function jd_token_cocok(p_token text)
returns boolean
language sql
stable
security definer
set search_path = public
as $cocok$
    select exists (
        select 1 from jd_token
         where id = 1
           and token = p_token
           and length(p_token) >= 16
    );
$cocok$;

-- Hak execute harus dicabut dua kali.
--
-- PostgreSQL memberikannya kepada PUBLIC untuk setiap fungsi baru,
-- dan Supabase menambahkan pemberian tersendiri kepada peran anon
-- lewat default privileges -- mencabut dari PUBLIC saja tidak
-- menyentuh yang kedua. Tanpa keduanya dicabut, daftar grant di
-- berkas ini tidak membatasi apa pun, dan keamanan ketiga fungsi
-- bertumpu seluruhnya pada pemeriksaan di dalam badannya. Itu
-- cukup hari ini, tetapi satu suntingan yang kelak menghapus
-- pemeriksaan itu akan membuka pintunya tanpa ada yang menyadari.
revoke execute on function jd_token_cocok(text) from public;
grant  execute on function jd_token_cocok(text) to anon, authenticated;


-- ------------------------------------------------------------
-- Membaca token (untuk menampilkan tautannya di dashboard)
-- ------------------------------------------------------------

create or replace function jd_token_baca()
returns text
language sql
stable
security definer
set search_path = public
as $baca$
    select case when boleh_akses('jadwal_ubah')
                then (select token from jd_token where id = 1)
           end;
$baca$;

revoke execute on function jd_token_baca() from public, anon;
grant  execute on function jd_token_baca() to authenticated;


-- ------------------------------------------------------------
-- Mengganti token
--
-- Dipakai kalau tautannya terlanjur tersebar ke luar. Begitu
-- diganti, tautan lama mati seketika -- itu memang maksudnya, dan
-- perawat poli harus diberi tautan barunya.
-- ------------------------------------------------------------

create or replace function jd_token_ganti()
returns text
language plpgsql
volatile
security definer
set search_path = public
as $ganti$
declare
    baru text;
begin
    if not boleh_akses('jadwal_ubah') then
        raise exception 'Tidak berhak mengganti token jadwal publik';
    end if;

    baru := replace(gen_random_uuid()::text, '-', '');
    update jd_token
       set token = baru, diubah_pada = now(), diubah_oleh = id_saya()
     where id = 1;

    return baru;
end;
$ganti$;

revoke execute on function jd_token_ganti() from public, anon;
grant  execute on function jd_token_ganti() to authenticated;


-- ============================================================
-- CEK
-- ============================================================
select 'panjang token' as pemeriksaan, length(token) as nilai from jd_token;

select 'cocok dengan token asli' as pemeriksaan,
       jd_token_cocok((select token from jd_token)) as hasil;

select 'tolak token ngawur' as pemeriksaan,
       jd_token_cocok('salah-sekali-token-ini-tidak-ada') as hasil;

select 'tolak token kosong' as pemeriksaan,
       jd_token_cocok('') as hasil;

-- Siapa saja yang boleh menjalankan ketiga fungsi ini.
select 'hak execute' as pemeriksaan, p.proname as fungsi, p.proacl::text as hak
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public'
   and p.proname in ('jd_token_cocok','jd_token_baca','jd_token_ganti')
 order by p.proname;

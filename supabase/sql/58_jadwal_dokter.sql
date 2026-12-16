-- ============================================================
-- 58. MODUL JADWAL DOKTER
--
-- Jadwal poli selama ini hidup di satu berkas Excel di Google
-- Drive. Akibatnya jadwal di website, di HFIS/Mobile JKN, dan di
-- meja pendaftaran sering berbeda -- bukan karena ada yang lalai,
-- melainkan karena satu perubahan harus disalin ke banyak tempat
-- dan tidak ada satu pun tempat yang bisa disebut benar.
--
-- Modul ini menjadikan database tempat yang benar itu.
--
-- TIGA PENYESUAIAN DARI SPESIFIKASI, dan alasannya:
--
-- (A) Kunci utama bigserial, bukan uuid. Seluruh tabel lain di
--     dashboard ini memakai bigserial, dan berkas seed-nya
--     mencari baris lewat nama -- tidak ada satu uuid pun
--     tertulis di sana -- jadi penyeragaman ini tidak memaksa
--     seed disunting sama sekali.
--
-- (B) created_by/updated_by/oleh menunjuk pengguna(id) bigint,
--     bukan auth uid. Begitulah komplain mencatat dicatat_oleh,
--     dan hanya dengan itu halaman Riwayat bisa menampilkan NAMA
--     orangnya tanpa memanggil auth.users.
--
-- (C) Tidak ada peran baru. Dashboard ini sudah punya
--     akses_modul(pengguna_id, modul) yang dijaga boleh_akses();
--     menambah sistem peran kedua berarti ada dua tempat yang
--     bisa saling bertentangan soal siapa boleh apa. Empat
--     kemampuan yang diminta spesifikasi dipecah jadi empat izin
--     modul yang bisa digabung:
--
--       jadwal       lihat jadwal, perubahan, riwayat, rekap
--       jadwal_ubah  catat/ubah/batalkan jadwal & perubahan
--       jadwal_hfis  centang HFIS
--       jadwal_web   centang Website & Video TV
--
--     Staf pendaftaran : jadwal + jadwal_ubah + jadwal_hfis
--     Wadir Yanmed     : jadwal + jadwal_ubah + jadwal_hfis
--     Digital Marketing: keempatnya
--     Kepala Manbis    : jadwal saja
--
--     Admin menembus semuanya, seperti pada modul lain -- itu
--     jalan pemulihan kalau izinnya terlanjur keliru.
--
-- Jalankan di Supabase -> SQL Editor -> Run.
-- Aman dijalankan berulang kali.
-- ============================================================


-- ------------------------------------------------------------
-- (1) Poliklinik.
-- ------------------------------------------------------------
create table if not exists jd_poli (
    id         bigserial primary key,
    nama       text    not null unique,
    urutan     integer not null default 0,
    aktif      boolean not null default true,
    dibuat_pada timestamptz not null default now(),

    constraint jd_poli_nama_ada check (btrim(nama) <> '')
);

create index if not exists idx_jd_poli on jd_poli(urutan, nama);


-- ------------------------------------------------------------
-- (2) Dokter.
--
-- Dokter yang berhenti TIDAK dihapus. Jadwal lamanya masih jadi
-- keterangan sah untuk tanggal-tanggal sebelum ia berhenti, dan
-- menghapusnya berarti rekap bulan lalu ikut berubah isinya --
-- laporan yang sudah dikirim jadi tidak bisa dibuktikan lagi.
-- Yang dipakai adalah tanggal_nonaktif: hari terakhir ia praktik.
-- ------------------------------------------------------------
create table if not exists jd_dokter (
    id                    bigserial primary key,
    nama                  text    not null unique,
    tercantum_di_website  boolean not null default false,
    tanggal_mulai_praktik date,
    tanggal_nonaktif      date,
    aktif                 boolean not null default true,
    catatan               text,
    dibuat_pada           timestamptz not null default now(),
    diubah_pada           timestamptz not null default now(),

    constraint jd_dokter_nama_ada check (btrim(nama) <> '')
);

create index if not exists idx_jd_dokter on jd_dokter(aktif, nama);


-- ------------------------------------------------------------
-- (3) Jadwal tetap. Satu baris = satu sesi praktik mingguan.
--
-- hari: 1 = Senin ... 7 = Minggu (ISO, sama dengan isodow).
--
-- Satu dokter boleh praktik di lebih dari satu poli, dan boleh
-- dua sesi dalam satu hari (pagi dan sore).
--
-- Perubahan jadwal TETAP tidak menimpa baris lama: baris lama
-- diberi berlaku_sampai, baris baru diberi berlaku_mulai. Dengan
-- begitu "jadwal pada tanggal X" tetap bisa dijawab benar untuk
-- tanggal mana pun, termasuk yang sudah lewat.
-- ------------------------------------------------------------
create table if not exists jd_sesi (
    id             bigserial primary key,
    dokter_id      bigint   not null references jd_dokter(id) on delete cascade,
    poli_id        bigint   not null references jd_poli(id),
    hari           smallint not null,
    jam_mulai      time     not null,
    jam_selesai    time     not null,
    jenis          text     not null default 'reguler',
    operasi        boolean  not null default false,
    berlaku_mulai  date     not null,
    berlaku_sampai date,
    dibuat_pada    timestamptz not null default now(),

    constraint jd_sesi_hari  check (hari between 1 and 7),
    constraint jd_sesi_jam   check (jam_selesai > jam_mulai),
    constraint jd_sesi_jenis check (jenis in ('reguler','eksekutif')),
    constraint jd_sesi_masa  check (berlaku_sampai is null or berlaku_sampai >= berlaku_mulai)
);

create index if not exists idx_jd_sesi_hari   on jd_sesi(hari, berlaku_mulai, berlaku_sampai);
create index if not exists idx_jd_sesi_dokter on jd_sesi(dokter_id);
create index if not exists idx_jd_sesi_poli   on jd_sesi(poli_id);


-- ------------------------------------------------------------
-- (4) Catatan perubahan.
--
-- Perubahan SEMENTARA tidak menyentuh jd_sesi sama sekali -- ia
-- hanya ditumpangkan saat jadwal dihitung. Itu sengaja: cuti tiga
-- hari tidak boleh meninggalkan bekas permanen pada jadwal tetap,
-- dan kalau kabarnya ternyata keliru, membatalkannya cukup
-- mengubah satu baris.
--
-- tanggal_selesai boleh kosong, artinya "sampai ada kabar
-- berikutnya" -- bentuk yang paling sering datang dari poli.
-- ------------------------------------------------------------
create table if not exists jd_perubahan (
    id                  bigserial primary key,
    jenis               text    not null,
    aksi                text,
    dokter_id           bigint  not null references jd_dokter(id),
    mode_tanggal        text    not null default 'rentang',
    tanggal_mulai       date,
    tanggal_selesai     date,
    tanggal_list        date[],
    semua_sesi          boolean not null default true,
    sesi_ids            bigint[],
    jam_mulai_baru      time,
    jam_selesai_baru    time,
    pengganti_dokter_id bigint  references jd_dokter(id),
    sumber_info         text,
    sumber_tanggal      date    default current_date,
    catatan             text,
    perlu_video         boolean not null default false,
    status              text    not null default 'aktif',
    alasan_batal        text,
    created_by          bigint  references pengguna(id),
    created_at          timestamptz not null default now(),
    updated_by          bigint  references pengguna(id),
    updated_at          timestamptz not null default now(),

    constraint jd_perubahan_jenis  check (jenis in ('sementara','tetap','dokter_baru','resign')),
    constraint jd_perubahan_aksi   check (aksi is null or aksi in ('tutup','ganti_jam','pengganti')),
    constraint jd_perubahan_mode   check (mode_tanggal in ('rentang','daftar')),
    constraint jd_perubahan_status check (status in ('aktif','dibatalkan')),
    constraint jd_perubahan_tgl    check (mode_tanggal = 'daftar' or tanggal_mulai is not null),
    constraint jd_perubahan_urut   check (tanggal_selesai is null
                                          or tanggal_mulai is null
                                          or tanggal_selesai >= tanggal_mulai),
    -- Dokter tidak bisa digantikan oleh dirinya sendiri.
    constraint jd_perubahan_pengganti check (pengganti_dokter_id is null
                                             or pengganti_dokter_id <> dokter_id)
);

create index if not exists idx_jd_perubahan_dokter on jd_perubahan(dokter_id, status);
create index if not exists idx_jd_perubahan_tgl    on jd_perubahan(status, jenis, tanggal_mulai, tanggal_selesai);


-- ------------------------------------------------------------
-- (5) Daftar pembaruan per perubahan.
--
-- Tiga tempat yang harus ikut diperbarui di luar dashboard ini:
-- HFIS/Mobile JKN, website, dan video jadwal di TV. Dicatat
-- sebagai centang supaya yang belum dikerjakan terlihat sebagai
-- daftar, bukan sebagai ingatan seseorang.
-- ------------------------------------------------------------
create table if not exists jd_checklist (
    id           bigserial primary key,
    perubahan_id bigint  not null references jd_perubahan(id) on delete cascade,
    target       text    not null,
    selesai      boolean not null default false,
    selesai_oleh bigint  references pengguna(id),
    selesai_at   timestamptz,

    constraint jd_checklist_target check (target in ('hfis','website','video')),
    constraint jd_checklist_unik   unique (perubahan_id, target)
);

create index if not exists idx_jd_checklist on jd_checklist(target, selesai);


-- ------------------------------------------------------------
-- (6) Riwayat seluruh perubahan data modul.
--
-- Perannya ikut disimpan apa adanya, bukan dibaca ulang saat
-- ditampilkan. Orang bisa berpindah peran atau dinonaktifkan, dan
-- riwayat harus tetap berbunyi "dicatat oleh staf pendaftaran"
-- seperti keadaan saat itu.
-- ------------------------------------------------------------
create table if not exists jd_audit (
    id         bigint generated always as identity primary key,
    tabel      text   not null,
    record_id  bigint,
    aksi       text   not null,
    data_lama  jsonb,
    data_baru  jsonb,
    oleh       bigint references pengguna(id),
    oleh_nama  text,
    oleh_peran text,
    waktu      timestamptz not null default now()
);

create index if not exists idx_jd_audit on jd_audit(waktu desc);


-- ------------------------------------------------------------
-- (7) Arsip jadwal akhir bulan.
--
-- Lampiran rekap bulanan. Dibuat saat rekap bulan yang sudah
-- lewat pertama kali dibuka, bukan oleh cron: Vercel membatasi
-- jumlah cron, dan dua jatah yang ada sudah terpakai pengingat
-- pagi dan sore. Hasilnya sama, dan tidak ada yang bisa gagal
-- diam-diam di tengah malam tanpa ada yang tahu.
-- ------------------------------------------------------------
create table if not exists jd_arsip_bulanan (
    id         bigserial primary key,
    bulan      date  not null unique,
    snapshot   jsonb not null,
    dibuat_at  timestamptz not null default now()
);


-- ------------------------------------------------------------
-- (8) Trigger: penanda waktu, riwayat, dan daftar pembaruan.
-- ------------------------------------------------------------

create or replace function jd_sentuh()
returns trigger
language plpgsql
as $$
begin
    if TG_TABLE_NAME = 'jd_dokter' then
        new.diubah_pada := now();
    else
        new.updated_at := now();
        new.updated_by := coalesce(new.updated_by, id_saya());
    end if;
    return new;
end;
$$;

drop trigger if exists trg_jd_dokter_sentuh on jd_dokter;
create trigger trg_jd_dokter_sentuh before update on jd_dokter
    for each row execute function jd_sentuh();

drop trigger if exists trg_jd_perubahan_sentuh on jd_perubahan;
create trigger trg_jd_perubahan_sentuh before update on jd_perubahan
    for each row execute function jd_sentuh();


/*
 * Menulis riwayat.
 *
 * security definer karena jd_audit sengaja tidak punya kebijakan
 * tulis untuk siapa pun: riwayat yang bisa ditulis tangan bukan
 * riwayat. Hanya trigger ini yang mengisinya.
 */
create or replace function jd_catat_audit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
    v_id    bigint := id_saya();
    v_nama  text;
    v_peran text;
begin
    select nama, peran into v_nama, v_peran from pengguna where id = v_id;

    insert into jd_audit (tabel, record_id, aksi, data_lama, data_baru,
                          oleh, oleh_nama, oleh_peran)
    values (
        TG_TABLE_NAME,
        case when TG_OP = 'DELETE' then (to_jsonb(old)->>'id')::bigint
             else (to_jsonb(new)->>'id')::bigint end,
        lower(TG_OP),
        case when TG_OP in ('UPDATE','DELETE') then to_jsonb(old) end,
        case when TG_OP in ('INSERT','UPDATE') then to_jsonb(new) end,
        v_id, v_nama, v_peran
    );

    return case when TG_OP = 'DELETE' then old else new end;
end;
$$;

drop trigger if exists trg_jd_dokter_audit on jd_dokter;
create trigger trg_jd_dokter_audit after insert or update or delete on jd_dokter
    for each row execute function jd_catat_audit();

drop trigger if exists trg_jd_sesi_audit on jd_sesi;
create trigger trg_jd_sesi_audit after insert or update or delete on jd_sesi
    for each row execute function jd_catat_audit();

drop trigger if exists trg_jd_perubahan_audit on jd_perubahan;
create trigger trg_jd_perubahan_audit after insert or update or delete on jd_perubahan
    for each row execute function jd_catat_audit();

drop trigger if exists trg_jd_checklist_audit on jd_checklist;
create trigger trg_jd_checklist_audit after insert or update or delete on jd_checklist
    for each row execute function jd_catat_audit();


/*
 * Setiap perubahan langsung punya tiga barisan pembaruan.
 *
 * Dibuat di database, bukan di aplikasi, supaya perubahan yang
 * masuk lewat jalan lain -- seed, perbaikan manual di SQL Editor --
 * tetap muncul di daftar "belum diperbarui di HFIS". Daftar
 * pekerjaan yang bisa bolong tergantung pintu masuknya bukan
 * daftar pekerjaan.
 */
create or replace function jd_buat_checklist()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
    insert into jd_checklist (perubahan_id, target)
    values (new.id, 'hfis'), (new.id, 'website'), (new.id, 'video')
    on conflict (perubahan_id, target) do nothing;
    return new;
end;
$$;

drop trigger if exists trg_jd_perubahan_checklist on jd_perubahan;
create trigger trg_jd_perubahan_checklist after insert on jd_perubahan
    for each row execute function jd_buat_checklist();


-- ------------------------------------------------------------
-- (9) Jadwal pada satu tanggal -- inti modul.
--
-- Satu fungsi dipakai halaman dalam, halaman publik, ekspor, dan
-- nanti Sehatbot. Kalau perhitungannya ditulis ulang di tiap
-- tempat, perbedaan di antaranya cuma soal waktu -- dan itu
-- persis penyakit yang modul ini dibuat untuk menyembuhkan.
--
-- Dokter dianggap berhenti bila tanggal_nonaktif sudah lewat,
-- DIHITUNG di sini, bukan lewat cron harian. Jadwal kemarin pun
-- jadi tetap benar kalau dibuka hari ini.
--
-- Bila ada lebih dari satu perubahan sementara yang mencakup
-- tanggal dan sesi yang sama, yang dipakai adalah yang dicatat
-- paling akhir -- kabar terbaru dari poli menimpa yang lama.
-- ------------------------------------------------------------
create or replace function jd_jadwal_pada(p_tgl date)
returns table (
    poli_id       bigint,
    poli          text,
    poli_urutan   integer,
    sesi_id       bigint,
    dokter_id     bigint,
    dokter        text,
    jam_mulai     time,
    jam_selesai   time,
    jenis         text,
    operasi       boolean,
    status_sesi   text,
    pengganti     text,
    keterangan    text,
    dokter_baru   boolean,
    perubahan_id  bigint
)
language sql
stable
set search_path = public
as $$
    select
        p.id,
        p.nama,
        p.urutan,
        s.id,
        d.id,
        d.nama,
        coalesce(u.jam_mulai_baru,   s.jam_mulai),
        coalesce(u.jam_selesai_baru, s.jam_selesai),
        s.jenis,
        s.operasi,
        coalesce(u.aksi, 'normal'),
        g.nama,
        u.catatan,
        d.tanggal_mulai_praktik is not null
            and p_tgl >= d.tanggal_mulai_praktik
            and p_tgl <= d.tanggal_mulai_praktik + 30,
        u.id
      from jd_sesi s
      join jd_dokter d on d.id = s.dokter_id
      join jd_poli   p on p.id = s.poli_id
      left join lateral (
            select x.*
              from jd_perubahan x
             where x.jenis  = 'sementara'
               and x.status = 'aktif'
               and x.dokter_id = s.dokter_id
               and (x.semua_sesi or s.id = any(x.sesi_ids))
               and (
                     (x.mode_tanggal = 'rentang'
                      and x.tanggal_mulai <= p_tgl
                      and (x.tanggal_selesai is null or x.tanggal_selesai >= p_tgl))
                  or (x.mode_tanggal = 'daftar' and p_tgl = any(x.tanggal_list))
                   )
             order by x.created_at desc, x.id desc
             limit 1
           ) u on true
      left join jd_dokter g on g.id = u.pengganti_dokter_id
     where s.hari = extract(isodow from p_tgl)::smallint
       and s.berlaku_mulai <= p_tgl
       and (s.berlaku_sampai is null or s.berlaku_sampai >= p_tgl)
       and p.aktif
       and d.aktif
       and (d.tanggal_nonaktif is null or d.tanggal_nonaktif >= p_tgl)
     order by p.urutan, p.nama,
              coalesce(u.jam_mulai_baru, s.jam_mulai), d.nama;
$$;

grant execute on function jd_jadwal_pada(date) to authenticated;


/*
 * Versi untuk perawat poli, dibuka tanpa login.
 *
 * Kolomnya dipangkas dengan sengaja. sumber_info memuat NAMA
 * PERAWAT yang mengabarkan perubahan, dan catatan internal bisa
 * memuat alasan seorang dokter tidak praktik. Dua-duanya urusan
 * dalam, bukan urusan orang yang cuma ingin tahu siapa praktik
 * hari ini.
 *
 * security definer karena pengunjungnya belum masuk dan RLS akan
 * menutup semuanya. Haknya berhenti di fungsi ini: ia tidak
 * membuka satu pun tabel bagi anon.
 */
create or replace function jd_jadwal_publik(p_tgl date)
returns table (
    poli        text,
    poli_urutan integer,
    dokter      text,
    jam_mulai   time,
    jam_selesai time,
    jenis       text,
    operasi     boolean,
    status_sesi text,
    pengganti   text
)
language sql
stable
security definer
set search_path = public
as $$
    select poli, poli_urutan, dokter, jam_mulai, jam_selesai,
           jenis, operasi, status_sesi, pengganti
      from jd_jadwal_pada(p_tgl);
$$;

grant execute on function jd_jadwal_publik(date) to anon, authenticated;


-- ------------------------------------------------------------
-- (10) Siapa boleh apa.
--
-- Dijaga di database, bukan dengan menyembunyikan menu. Kunci
-- anon ada di dalam bundle JavaScript yang dikirim ke peramban,
-- jadi menu yang disembunyikan hanya menyulitkan orang yang tidak
-- berniat apa-apa.
-- ------------------------------------------------------------

alter table jd_poli          enable row level security;
alter table jd_dokter        enable row level security;
alter table jd_sesi          enable row level security;
alter table jd_perubahan     enable row level security;
alter table jd_checklist     enable row level security;
alter table jd_audit         enable row level security;
alter table jd_arsip_bulanan enable row level security;


-- Poli, dokter, sesi: dibaca pemegang 'jadwal', diubah pemegang
-- 'jadwal_ubah'.
drop policy if exists jd_poli_baca on jd_poli;
create policy jd_poli_baca on jd_poli
    for select to authenticated using (boleh_akses('jadwal'));

drop policy if exists jd_poli_ubah on jd_poli;
create policy jd_poli_ubah on jd_poli
    for all to authenticated
    using (boleh_akses('jadwal_ubah')) with check (boleh_akses('jadwal_ubah'));

drop policy if exists jd_dokter_baca on jd_dokter;
create policy jd_dokter_baca on jd_dokter
    for select to authenticated using (boleh_akses('jadwal'));

drop policy if exists jd_dokter_ubah on jd_dokter;
create policy jd_dokter_ubah on jd_dokter
    for all to authenticated
    using (boleh_akses('jadwal_ubah')) with check (boleh_akses('jadwal_ubah'));

drop policy if exists jd_sesi_baca on jd_sesi;
create policy jd_sesi_baca on jd_sesi
    for select to authenticated using (boleh_akses('jadwal'));

drop policy if exists jd_sesi_ubah on jd_sesi;
create policy jd_sesi_ubah on jd_sesi
    for all to authenticated
    using (boleh_akses('jadwal_ubah')) with check (boleh_akses('jadwal_ubah'));


-- Perubahan: dicatat atas nama sendiri, tidak atas nama orang
-- lain. Tidak ada penghapusan -- yang keliru dibatalkan, dan
-- pembatalannya ikut tercatat di riwayat.
drop policy if exists jd_perubahan_baca on jd_perubahan;
create policy jd_perubahan_baca on jd_perubahan
    for select to authenticated using (boleh_akses('jadwal'));

drop policy if exists jd_perubahan_catat on jd_perubahan;
create policy jd_perubahan_catat on jd_perubahan
    for insert to authenticated
    with check (boleh_akses('jadwal_ubah') and created_by = id_saya());

drop policy if exists jd_perubahan_ubah on jd_perubahan;
create policy jd_perubahan_ubah on jd_perubahan
    for update to authenticated
    using (boleh_akses('jadwal_ubah'))
    with check (boleh_akses('jadwal_ubah'));


-- Centang: HFIS milik pendaftaran, Website dan Video milik
-- Digital Marketing. Dipisah karena mencentang berarti "saya
-- sudah mengerjakannya di sana" -- dan hanya yang memegang akses
-- ke tempat itu yang bisa mengatakannya dengan jujur.
drop policy if exists jd_checklist_baca on jd_checklist;
create policy jd_checklist_baca on jd_checklist
    for select to authenticated using (boleh_akses('jadwal'));

drop policy if exists jd_checklist_centang on jd_checklist;
create policy jd_checklist_centang on jd_checklist
    for update to authenticated
    using (
        (target = 'hfis' and boleh_akses('jadwal_hfis'))
     or (target in ('website','video') and boleh_akses('jadwal_web'))
    )
    with check (
        (
            (target = 'hfis' and boleh_akses('jadwal_hfis'))
         or (target in ('website','video') and boleh_akses('jadwal_web'))
        )
        -- Dicentang atas nama sendiri, atau dilepas lagi.
        and (selesai = false or selesai_oleh = id_saya())
    );


-- Riwayat: boleh dibaca, tidak boleh ditulis tangan oleh siapa
-- pun. Satu-satunya yang mengisinya adalah trigger jd_catat_audit.
drop policy if exists jd_audit_baca on jd_audit;
create policy jd_audit_baca on jd_audit
    for select to authenticated using (boleh_akses('jadwal'));


-- Arsip bulanan: boleh dibuat, tidak boleh diubah atau dihapus.
-- Ia lampiran laporan yang sudah dikirim; kalau isinya masih bisa
-- berubah belakangan, ia tidak membuktikan apa pun.
drop policy if exists jd_arsip_baca on jd_arsip_bulanan;
create policy jd_arsip_baca on jd_arsip_bulanan
    for select to authenticated using (boleh_akses('jadwal'));

drop policy if exists jd_arsip_buat on jd_arsip_bulanan;
create policy jd_arsip_buat on jd_arsip_bulanan
    for insert to authenticated with check (boleh_akses('jadwal'));

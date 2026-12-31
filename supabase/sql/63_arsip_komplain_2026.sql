-- ============================================================
-- 63. ARSIP KOMPLAIN 2026
--
-- Rekapan komplain Januari–Oktober 2026 yang selama ini hidup di
-- dua berkas Excel: Analisis_Komplain_RSPUR_2026.xlsx dan
-- Jenis Komplain 2026..xlsx. Isi keduanya identik -- 51 komplain
-- yang sama.
--
-- Mengapa tabel sendiri, bukan dimasukkan ke tabel komplain:
--
--   Tabel komplain mewajibkan nama pelapor, nomor HP pelapor, nama
--   pasien, dan waktu pelaporan yang persis. Data ini tidak punya
--   satu pun dari itu -- yang tercatat cuma bulannya. Memasukkannya
--   ke sana berarti mengarang identitas dan tanggal untuk 51 catatan
--   keselamatan pasien, lalu mencampurnya dengan komplain sungguhan
--   yang dicatat petugas dengan benar. Kode komplain pun berbentuk
--   KMP-YYYYMMDD-NNNN, yang menjanjikan tanggal pasti yang tidak ada.
--
--   Lagipula bentuk datanya memang bukan berkas kasus per pasien,
--   melainkan rekapan agregat dari KESSAN dan survei kepuasan.
--   Tabel ini jujur terhadap bentuk itu: tidak ada kolom identitas
--   sama sekali, jadi tidak ada yang bisa dikarang.
--
-- Kategori, unit terkait, ruangan dan kelas rawat disimpulkan dari
-- isi uraian, bukan kolom yang diisi petugas saat kejadian. Itu
-- sebabnya ada kolom catatan.
--
-- Agustus memang tidak punya satu pun baris pada data sumber.
-- Belum jelas apakah nihil komplain atau datanya belum masuk.
--
-- Jalankan di Supabase -> SQL Editor -> Run
-- Aman dijalankan berulang kali.
-- ============================================================


create table if not exists komplain_arsip (
    id        bigserial primary key,
    tahun     integer not null,
    urutan    integer not null,
    bulan     integer not null,
    kategori  text    not null,
    unit      text,
    ruangan   text,
    kelas     text,
    sumber    text,
    uraian    text    not null,
    catatan   text,

    constraint komplain_arsip_bulan_check check (bulan between 1 and 12),
    constraint komplain_arsip_unik unique (tahun, urutan)
);

comment on table komplain_arsip is
    'Rekapan komplain tahun-tahun lampau yang tidak punya identitas pelapor. Bukan pengganti tabel komplain.';

create index if not exists idx_komplain_arsip on komplain_arsip(tahun, bulan);


-- ------------------------------------------------------------
-- Siapa boleh melihat.
--
-- Syaratnya sama dengan tabel komplain: boleh_akses('komplain').
-- Uraiannya memang tidak menyebut nama, tapi tetap keluhan pasien
-- tentang pelayanan -- bukan bacaan untuk seisi unit.
--
-- Hanya baca. Arsip tidak diubah dari layar; kalau berkas sumbernya
-- diperbaiki, migrasi ini dijalankan ulang.
-- ------------------------------------------------------------
alter table komplain_arsip enable row level security;

drop policy if exists komplain_arsip_baca on komplain_arsip;
create policy komplain_arsip_baca on komplain_arsip
    for select to authenticated using (boleh_akses('komplain'));


-- ------------------------------------------------------------
-- Isi arsip 2026. Dijalankan ulang akan memperbarui, bukan
-- menggandakan -- kuncinya (tahun, urutan).
-- ------------------------------------------------------------
insert into komplain_arsip
    (tahun, urutan, bulan, kategori, unit, ruangan, kelas, sumber, uraian, catatan)
values
    (2026, 1, 1, 'Fasilitas, Sarana & Kebersihan', 'Sarana & Prasarana', 'Rawat Inap Kelas 1 – Kamar Azizah 2', 'Kelas 1', 'Survey Kepuasan Pasien', 'Kamar azizah 2 bocor dan menganggu sekali di depan pintu kamar mandi dan kamar masuk juga bocor pertama masuk sudah di perbaiki tapi pas pasien sudah di kamar kasian pasien anak', null),
    (2026, 21, 1, 'Pelayanan & Komunikasi Dokter', 'Pelayanan Medis (Dokter)', 'Poliklinik', null, 'Survey Kepuasan Pasien', 'Dokter dirasakan kurang kompeten karena tidak melakukan pemeriksaan fisik maupun penjelasan yang memadai mengenai kondisi pasien. Konsultasi hanya berlangsung singkat, langsung diberi resep obat dan rujukan radiologi tanpa evaluasi klinis yang jelas. Selain itu, selama konsultasi terdapat pasien lain di dalam ruangan sehingga tidak ada privasi. Hal ini membuat pasien merasa tidak nyaman dan tidak aman dalam menyampaikan keluhan kesehatan.', null),
    (2026, 38, 1, 'Tindakan Perawat, Lab & Keselamatan Pasien', 'Keperawatan', 'ICU', 'ICU', 'WA (form komplain)', 'Perawat ICU menolak merawat pasien', 'Kemungkinan kasus yang sama dengan no. 8'),
    (2026, 45, 1, 'Privasi & Ketertiban Lingkungan', 'Rawat Jalan', 'Poli Obgyn', null, 'KESSAN', 'Pintu tidak ditutup pada saat dokter melakukan pemeriksaan pada pasien (Poli Obgyn)', null),
    (2026, 46, 1, 'Privasi & Ketertiban Lingkungan', 'Rawat Inap', 'Ruang Rawat Inap', 'Rawat Inap – kelas tidak disebutkan', 'KESSAN', 'Jam besuk pasien dibatasi agar tidak menganggu pasien lain yang sedang istirahat', null),
    (2026, 48, 1, 'Etika & Integritas Karyawan', 'SDM / Kepegawaian', 'Tidak disebutkan', null, 'WA (form komplain)', 'Pemalsuan surat dan tanda tanggan dokter oleh karyawan RSPUR', null),
    (2026, 49, 1, 'Etika & Integritas Karyawan', 'SDM / Kepegawaian', 'Tidak disebutkan', null, 'Form komplain', 'pemalsiuan tanda tangan dr qanita oleh karyawan rspur', null),
    (2026, 51, 1, 'Keluhan Pelayanan Secara Umum', 'Lintas Unit', 'Tidak disebutkan', null, 'Survey Kepuasan Pasien', 'sangat kecewa dengan pelayanan di rs pertamedika, mulai dari perawat, staf, hinggan dokternya , prosedur SOP kesehatan tidak dijnalankan dengan baik,', 'Kemungkinan kasus yang sama dengan no. 2'),
    (2026, 2, 2, 'Fasilitas, Sarana & Kebersihan', 'Rawat Inap', 'Ruang Rawat Inap', 'Rawat Inap – kelas tidak disebutkan', 'KESSAN', 'Tirai dirawat inap kotor', null),
    (2026, 12, 2, 'Waktu Tunggu & Ketepatan Jadwal Dokter/Poli', 'Rawat Jalan', 'Poliklinik', null, 'KESSAN', 'Menunggu dokter masuk (poli)', null),
    (2026, 13, 2, 'Waktu Tunggu & Ketepatan Jadwal Dokter/Poli', 'Pelayanan Medis (Dokter)', 'Rawat Inap & Poliklinik', 'Rawat Inap – kelas tidak disebutkan', 'Survey Kepuasan Pasien', 'tolong pelayanan dokter yg cepat dan ramah dan untk rawat inap dokter yg disiplin dan cepat jadwal visit dokter jgn GK jelas waktunya', null),
    (2026, 22, 2, 'Pelayanan & Komunikasi Dokter', 'Pelayanan Medis (Dokter)', 'Poli Obgyn', null, 'KESSAN', 'Dokter dengan track record kasus pidana dan tidak kompeten (Obgyn)', null),
    (2026, 23, 2, 'Pelayanan & Komunikasi Dokter', 'Pelayanan Medis (Dokter)', 'Tidak disebutkan', null, 'KESSAN', 'Dokter tidak menjelaskan jenis obat dan fungsi obat tersebut', null),
    (2026, 34, 2, 'Pelayanan Farmasi (Antrian Obat)', 'Farmasi', 'Farmasi', null, 'KESSAN', 'Pengambilan obat lambat dan tidak teratur', null),
    (2026, 14, 3, 'Waktu Tunggu & Ketepatan Jadwal Dokter/Poli', 'Rawat Jalan', 'Poliklinik', null, 'Survey Kepuasan Pasien', 'Jadwal Kontrol ulang harusnya jam 14.00 tetapi sekarang sudah jam 15.30 belum juga datang dokternya. Pasien yg sudah menunggupun sudah ramai. Tolong d tingkat kan pelayanannya dok. Kasian orang tua dan orang sakit yg menunggu. Tolong ya pak di tingkatkan pelayanannya', 'Juga menyebut kursi ruang tunggu kurang'),
    (2026, 28, 3, 'Administrasi, Pendaftaran, BPJS & Biaya', 'Pendaftaran / Admisi', 'Rawat Inap Kelas 3 (seharusnya Kelas 1)', 'Kelas 3 (seharusnya Kelas 1)', 'Email & WA (form komplain)', 'Pasien yang seharusnya BPJS kelas 1 didaftarkan ke kelas 3', null),
    (2026, 39, 3, 'Tindakan Perawat, Lab & Keselamatan Pasien', 'Keperawatan', 'Ruang Rawat Inap', 'Rawat Inap – kelas tidak disebutkan', 'WA (form komplain)', 'Makanisme pemberian obat yang tidak sesuai dengan jadwal sehingga pasien menerima dosis yang lebih dari seharusnya (Ranap)', null),
    (2026, 3, 4, 'Fasilitas, Sarana & Kebersihan', 'Sarana & Prasarana', 'Kamar Mandi', null, 'KESSAN', 'Kamar mandi dipasang exhaust fan untuk untuk sirkulasi udara', null),
    (2026, 29, 4, 'Administrasi, Pendaftaran, BPJS & Biaya', 'Kasir / Keuangan', 'Rawat Inap (naik kelas)', 'Naik kelas – kelas tidak disebutkan', 'Survey Kepuasan Pasien', 'Kenapa klu naik kelas biaya selalu beda2,padahal penyakit ya biasa aja,,biaya yang diambil tolong sesuai dengan diagnosa penyakit ya,,jangan dilebih lebihkan,saya udah 2 x dapatin harga tidak sesuai', null),
    (2026, 35, 4, 'Pelayanan Farmasi (Antrian Obat)', 'Farmasi', 'Farmasi & Ruang Tunggu', null, 'KESSAN', 'Kursi ruang tunggu kurang, pengambilan obat difarmasi lama (2-3) jam sedangkan dilayar sudah selesai', null),
    (2026, 4, 5, 'Fasilitas, Sarana & Kebersihan', 'Sarana & Prasarana', 'Ruang Rawat Inap', 'Rawat Inap – kelas tidak disebutkan', 'Survey Kepuasan Pasien', 'Di ruangan pendingin ruangan bocor, air agak kuning todak jernih dan tv tidak ada sinyal. Saran saya segera di perbaiki sistem rumah sakit', null),
    (2026, 15, 5, 'Waktu Tunggu & Ketepatan Jadwal Dokter/Poli', 'Rawat Jalan', 'Poli Gigi', null, 'KESSAN', 'Antrian poli gigi dibatasi harus menunggu sampai 2 minggu baru dapat', null),
    (2026, 42, 5, 'Sikap & Komunikasi Petugas Non-Medis', 'Pendaftaran / Admisi', 'Loket Pendaftaran', null, 'KESSAN', 'Petugas Admistrasi (pendaftaran) ukanya jutek', null),
    (2026, 5, 6, 'Fasilitas, Sarana & Kebersihan', 'Sarana & Prasarana', 'Tidak disebutkan', null, 'Survey Kepuasan Pasien', 'overall cukup baik, walaupun ada bbrp fasilitas RS yg kurang berfungsi maksimal', null),
    (2026, 6, 6, 'Fasilitas, Sarana & Kebersihan', 'Sarana & Prasarana', 'Ruang Rawat Inap', 'Rawat Inap – kelas tidak disebutkan', 'Survey Kepuasan Pasien', 'Tv sudah seharian saya laporkan tapi tidak diperbaiki,tolong diperbaiki segera karna yg jaga pasien suntuk mohon pelayananya', null),
    (2026, 7, 6, 'Fasilitas, Sarana & Kebersihan', 'Sarana & Prasarana', 'Kamar Mandi Rawat Inap', 'Rawat Inap – kelas tidak disebutkan', 'Survey Kepuasan Pasien', 'Udah lumayan tapi kurangnya kamar mandi agak sedikit berbau mohon di perbaiki kekuranganya', null),
    (2026, 8, 6, 'Fasilitas, Sarana & Kebersihan', 'Sarana & Prasarana', 'Rawat Inap Kelas 1 – Kamar Azizah 6', 'Kelas 1', 'Survey Kepuasan Pasien', 'wastafel kamar azizah 6 tersumbat', null),
    (2026, 16, 6, 'Waktu Tunggu & Ketepatan Jadwal Dokter/Poli', 'Rawat Jalan', 'Poliklinik', null, 'KESSAN', 'Dokter masuk tidak tepat waktu sehingga terjadi penumpukan pasien', null),
    (2026, 24, 6, 'Pelayanan & Komunikasi Dokter', 'Pelayanan Medis (Dokter)', 'Tidak disebutkan', null, 'KESSAN', 'Dokter sibuk main HP dan dokter menggunakan detak jantung Cuma sentuhan saja bukan mengecek denyutnya didada dan pundak', null),
    (2026, 30, 6, 'Administrasi, Pendaftaran, BPJS & Biaya', 'Pendaftaran / Admisi', 'Rawat Inap Kelas 3 (seharusnya Kelas 1)', 'Kelas 3 (seharusnya Kelas 1)', 'Email', 'Pasien yang seharusnya BPJS kelas 1 didaftarkan ke kelas 3 tanpa sepengetahuan pasien', null),
    (2026, 50, 6, 'Menu Makanan (Gizi)', 'Instalasi Gizi', 'Rawat Inap', 'Rawat Inap – kelas tidak disebutkan', 'KESSAN', 'Saran untuk menu agar lebih bervariasilagi', null),
    (2026, 9, 7, 'Fasilitas, Sarana & Kebersihan', 'Sarana & Prasarana', 'Lorong Ruang Tunggu', null, 'KESSAN', 'Lorong tempat pasien menunggu terlalu sempit', null),
    (2026, 10, 7, 'Fasilitas, Sarana & Kebersihan', 'Sarana & Prasarana', 'Area Poliklinik (toilet)', null, 'KESSAN', 'Tambah lagi fasilitas Toilet untuk pasien poli', null),
    (2026, 17, 7, 'Waktu Tunggu & Ketepatan Jadwal Dokter/Poli', 'IGD', 'IGD', null, 'BPJS', 'Lambatnya pelayanan di IGD', null),
    (2026, 18, 7, 'Waktu Tunggu & Ketepatan Jadwal Dokter/Poli', 'Rawat Jalan', 'Poliklinik', null, 'KESSAN', 'Pelayanan poli tidak tepat waktu pasien sudang menunggu sampai 2 jam tapi belum juga dimulai', null),
    (2026, 19, 7, 'Waktu Tunggu & Ketepatan Jadwal Dokter/Poli', 'Rawat Jalan', 'Poli Gigi', null, 'KESSAN', 'Perawatan gigi pakai BPJS bertele-tele memakan waktu', 'Antrian/waktu layanan poli gigi BPJS'),
    (2026, 31, 7, 'Administrasi, Pendaftaran, BPJS & Biaya', 'MCU', 'MCU', null, 'WA (form komplain)', 'Pasien MCU harus datang berulang kali ke RS karena ada pemeriksaan yang ketinggalan', null),
    (2026, 36, 7, 'Pelayanan Farmasi (Antrian Obat)', 'Farmasi', 'Farmasi', null, 'KESSAN', 'Mohon ditingkatkan pelayanan di farmasi agar pasien tidak lama menunggu', null),
    (2026, 37, 7, 'Pelayanan Farmasi (Antrian Obat)', 'Farmasi', 'Farmasi', null, 'KESSAN', 'Atrian saat menunggu obat sangat lama', null),
    (2026, 40, 7, 'Tindakan Perawat, Lab & Keselamatan Pasien', 'Laboratorium', 'Ruang Rawat Inap', 'Rawat Inap – kelas tidak disebutkan', 'Survey Kepuasan Pasien', 'Petugas Lab tidak mengambil darah kepada pasien terapi pasien sudah puasa dari malam sampek jam set 8 belum mengambil darah, saat perawat ruangan melapor tetapi menyalahkan perawat ruangan dengan alasan tidak melapor saat pagi hari sedangkan perawat sudah melapor malam, dan petugas lap tidak mengambil darah dengan alasan menunggu petugas pagi, kemudian darah diambil sama petugas perawat ruangan', 'Juga menyebut pasien bolak-balik untuk mengambil obat'),
    (2026, 43, 7, 'Sikap & Komunikasi Petugas Non-Medis', 'Pendaftaran / Admisi', 'Pendaftaran (via telepon)', null, 'Telpon', 'Petugas pendaftaran menjawab ketus dan jutek', null),
    (2026, 44, 7, 'Sikap & Komunikasi Petugas Non-Medis', 'Lintas Unit', 'Chat WhatsApp (petugas tidak disebutkan)', null, 'WA (form komplain)', 'Pasien merasa terganggu dengan petugas RS yang mengechat dengan hanya P, Profile dan nama yang tidak jelas', null),
    (2026, 47, 7, 'Privasi & Ketertiban Lingkungan', 'Rawat Inap', 'Ruang Rawat Inap', 'Rawat Inap – kelas tidak disebutkan', 'KESSAN', 'Kebisingan pengunjung pada malan hari mengganggu pasien lain', null),
    (2026, 25, 9, 'Pelayanan & Komunikasi Dokter', 'Radiologi', 'Radiologi (USG)', null, 'Form komplain', 'hasil pemeriksaan usg yang diterima dengan hasil yang dijelaskan dokter saat konsultasi berbeda, sehingga menimbulkan kebingungan terkait hasil pemeriksaan', null),
    (2026, 26, 9, 'Pelayanan & Komunikasi Dokter', 'Pelayanan Medis (Dokter)', 'Tidak disebutkan', null, 'Form komplain', 'meminta ronsen tulang belakang dokter dan perawat tidak mau', null),
    (2026, 32, 9, 'Administrasi, Pendaftaran, BPJS & Biaya', 'Prime Care', 'Prime Care (pendaftaran online)', null, 'Form komplain', 'pendaftaran layanan prime care online slow respon, pelayanan lambat (pasien pulang bolak balik untuk mendapatkan obat/tidak langsung dapat)', null),
    (2026, 41, 9, 'Tindakan Perawat, Lab & Keselamatan Pasien', 'Keperawatan', 'Tidak disebutkan', null, 'Form komplain', 'operawatnya tidak bisa memasangkan infus dan di oper keperawat lain sampai pasien merintis kesakitan', null),
    (2026, 11, 10, 'Fasilitas, Sarana & Kebersihan', 'Sarana & Prasarana', 'Tidak disebutkan', null, 'Form komplain', 'fasilitas perlu perhatian lebih', null),
    (2026, 20, 10, 'Waktu Tunggu & Ketepatan Jadwal Dokter/Poli', 'Rawat Jalan', 'Poli Gigi', null, 'Form komplain', 'pasien menunggu jadwal terlalu lama/waktu terbuang tidak mendapatkan informasi yang jelas dimana pasien bolak balik di pagi dan siang untuk berobat ke poli gigi', null),
    (2026, 27, 10, 'Pelayanan & Komunikasi Dokter', 'Pelayanan Medis (Dokter)', 'Rawat Inap', 'Rawat Inap – kelas tidak disebutkan', 'WA', 'pasien belum sembuh sudah disuruh pulang, sorenya langsung demam lagi', null),
    (2026, 33, 10, 'Administrasi, Pendaftaran, BPJS & Biaya', 'Prime Care', 'Poli Prime Care', null, 'Form komplain', 'pasien mengeluhkan ketidaksesuaian informasi terkait pendaftaran dan konfirmasi jadwal dokter di poli prime care sehingga menimbulkan kebingungan saat proses pendaftaran', null)
on conflict (tahun, urutan) do update set
    bulan    = excluded.bulan,
    kategori = excluded.kategori,
    unit     = excluded.unit,
    ruangan  = excluded.ruangan,
    kelas    = excluded.kelas,
    sumber   = excluded.sumber,
    uraian   = excluded.uraian,
    catatan  = excluded.catatan;


-- Pemeriksaan: harus 51 baris, 9 bulan, tanpa Agustus.
select 'jumlah baris' as hal, count(*)::text as nilai from komplain_arsip where tahun = 2026
union all
select 'bulan terisi', count(distinct bulan)::text from komplain_arsip where tahun = 2026
union all
select 'baris Agustus', count(*)::text from komplain_arsip where tahun = 2026 and bulan = 8;

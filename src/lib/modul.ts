/**
 * Modul yang izinnya bisa diatur Koordinator lewat halaman Pengguna.
 *
 * Dikumpulkan di satu tempat karena dipakai dua pihak yang harus
 * sepakat: halaman Pengguna yang menampilkan tombolnya, dan aksi
 * yang menyimpannya. Dulu hanya ada satu modul dan namanya ditulis
 * langsung di kedua tempat; dengan lima, cara itu menjadi cara
 * untuk salah ketik tanpa ketahuan -- izin bernama "jadwal_ubh"
 * tersimpan rapi di database dan tidak pernah berlaku.
 *
 * Yang TIDAK ada di sini -- 'humas', 'publikasi', 'tugas_unit' --
 * memang tidak pernah diatur lewat halaman ini, dan dibiarkan
 * begitu. Menambahkannya sekarang berarti mengubah modul lain di
 * tengah pekerjaan ini.
 */

export type Modul = {
  kode: string;
  nama: string;
  keterangan: string;
};

export const MODUL: Modul[] = [
  {
    kode: "komplain",
    nama: "Komplain Pasien",
    keterangan: "Mencatat dan menindaklanjuti komplain. Memuat data pasien.",
  },
  {
    kode: "jadwal",
    nama: "Jadwal Dokter — melihat",
    keterangan:
      "Membuka jadwal per tanggal, daftar perubahan, riwayat, dan rekap bulanan.",
  },
  {
    kode: "jadwal_ubah",
    nama: "Jadwal Dokter — mencatat",
    keterangan:
      "Menambah dokter, mengubah jadwal tetap, serta mencatat dan membatalkan perubahan.",
  },
  {
    kode: "jadwal_hfis",
    nama: "Jadwal Dokter — centang HFIS",
    keterangan:
      "Menyatakan perubahan sudah diperbarui di HFIS/Mobile JKN. Untuk staf pendaftaran.",
  },
  {
    kode: "jadwal_web",
    nama: "Jadwal Dokter — centang Website & Video",
    keterangan:
      "Menyatakan perubahan sudah masuk website dan video TV. Untuk Digital Marketing.",
  },
];

export const KODE_MODUL: string[] = MODUL.map((m) => m.kode);

/**
 * Benar bila modul ini urusan Jadwal Dokter.
 *
 * Dipakai menentukan siapa yang "hanya mengurus jadwal" -- lihat
 * cumaJadwal() di akses.ts. Sengaja memeriksa bentuk namanya, bukan
 * mencocokkan ke daftar tetap, supaya izin jadwal yang ditambahkan
 * kelak ikut terhitung tanpa ada yang perlu ingat memperbaruinya di
 * sini. Yang terlupa di tempat ini akibatnya bukan galat, melainkan
 * seorang staf pendaftaran yang tiba-tiba melihat seluruh menu unit.
 */
export function urusanJadwal(kode: string): boolean {
  return kode === "jadwal" || kode.startsWith("jadwal_");
}

/**
 * Hal-hal kecil yang dipakai bersama seluruh halaman Jadwal Dokter.
 *
 * Dikumpulkan di sini supaya penyebutan tanggal dan jam sama persis
 * di mana pun -- jadwal harian, tabel mingguan, teks WhatsApp, dan
 * nanti rekap bulanan. Jadwal yang menyebut "08.00" di satu tempat
 * dan "08:00" di tempat lain membuat orang bertanya-tanya apakah
 * keduanya hal yang sama.
 */

export const HARI = [
  "Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu",
];

/** Senin..Minggu, urutan ISO -- hari 1 sampai 7 seperti di jd_sesi. */
export const HARI_ISO = [
  "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu",
];

export const BULAN = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

/**
 * Tanggal diolah sebagai teks "2026-12-16" dan dihitung di UTC.
 *
 * Bukan dengan Date biasa: peladen Vercel berjalan di UTC sementara
 * rumah sakitnya di WIB, dan new Date("2026-12-16") lalu ditambah
 * sehari bisa meleset melewati batas tengah malam. Tanggal di sini
 * tidak punya jam, jadi tidak pantas diwakili sesuatu yang punya.
 */
export function geserTanggal(iso: string, hari: number): string {
  const [t, b, h] = iso.split("-").map(Number);
  const d = new Date(Date.UTC(t, b - 1, h));
  d.setUTCDate(d.getUTCDate() + hari);
  return d.toISOString().slice(0, 10);
}

/** "Rabu, 16 Desember 2026" */
export function sebutTanggal(iso: string): string {
  const [t, b, h] = iso.split("-").map(Number);
  const d = new Date(Date.UTC(t, b - 1, h));
  return `${HARI[d.getUTCDay()]}, ${h} ${BULAN[b - 1]} ${t}`;
}

/** Benar kalau teksnya betul-betul tanggal "2026-12-16". */
export function tanggalMasukAkal(iso: string | undefined): iso is string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const [t, b, h] = iso.split("-").map(Number);
  const d = new Date(Date.UTC(t, b - 1, h));
  return (
    d.getUTCFullYear() === t && d.getUTCMonth() === b - 1 && d.getUTCDate() === h
  );
}

/** "08:00:00" -> "08.00" */
export function jam(t: string): string {
  return t.slice(0, 5).replace(":", ".");
}

/** Satu baris jadwal pada satu tanggal, sebagaimana jd_jadwal_pada. */
export type BarisJadwal = {
  poli_id: number;
  poli: string;
  poli_urutan: number;
  sesi_id: number;
  dokter_id: number;
  dokter: string;
  jam_mulai: string;
  jam_selesai: string;
  jenis: string;
  operasi: boolean;
  status_sesi: string;
  pengganti: string | null;
  keterangan: string | null;
  dokter_baru: boolean;
  perubahan_id: number | null;
};

/** Mengelompokkan baris yang sudah urut menjadi blok per poli. */
export function perPoli<T extends { poli: string }>(
  baris: T[],
): { poli: string; isi: T[] }[] {
  const kelompok: { poli: string; isi: T[] }[] = [];
  for (const b of baris) {
    const akhir = kelompok[kelompok.length - 1];
    if (akhir && akhir.poli === b.poli) akhir.isi.push(b);
    else kelompok.push({ poli: b.poli, isi: [b] });
  }
  return kelompok;
}

/** Bulan singkat untuk teks WhatsApp: "22 Des 2026". */
export const BULAN_PENDEK = [
  "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
  "Jul", "Agu", "Sep", "Okt", "Nov", "Des",
];

/** "2026-12-22" -> "22 Des 2026" */
export function tanggalPendek(iso: string): string {
  const [t, b, h] = iso.split("-").map(Number);
  return `${h} ${BULAN_PENDEK[b - 1]} ${t}`;
}

/**
 * Merangkum nomor hari jadi tulisan pendek: "Senin–Jumat",
 * "Senin, Rabu", "Senin, Rabu–Sabtu".
 *
 * Deretan tiga hari atau lebih dipendekkan dengan tanda pisah.
 * Dua hari berurutan ditulis utuh — "Senin–Selasa" tidak lebih
 * pendek dari "Senin, Selasa", hanya lebih sulit dibaca sekilas.
 */
export function ringkasHari(hari: number[]): string {
  const urut = [...new Set(hari)].sort((a, b) => a - b);
  if (urut.length === 0) return "";

  const bagian: string[] = [];
  let awal = 0;
  for (let i = 1; i <= urut.length; i++) {
    if (i < urut.length && urut[i] === urut[i - 1] + 1) continue;
    const panjang = i - awal;
    if (panjang >= 3) {
      bagian.push(`${HARI_ISO[urut[awal] - 1]}–${HARI_ISO[urut[i - 1] - 1]}`);
    } else {
      for (let k = awal; k < i; k++) bagian.push(HARI_ISO[urut[k] - 1]);
    }
    awal = i;
  }
  return bagian.join(", ");
}

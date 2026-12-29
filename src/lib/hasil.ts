/**
 * Nilai awal untuk formulir yang memakai useActionState.
 *
 * Ditaruh di berkas tersendiri, bukan di sebelah aksinya, karena
 * berkas bertanda "use server" hanya boleh mengekspor fungsi.
 * Mengekspor objek dari sana membuat halaman gagal dimuat — dan
 * gagalnya baru terasa saat halamannya dibuka, bukan saat dibangun.
 */

export type Hasil = { pesan: string | null; berhasil: string | null };
export const hasilAwal: Hasil = { pesan: null, berhasil: null };

export type HasilKomplain = { pesan: string | null; kode: string | null };
export const komplainAwal: HasilKomplain = { pesan: null, kode: null };

export type Balasan = { ok: boolean; pesan: string };

/**
 * Hasil penambahan tugas, berikut id barisnya.
 *
 * Idnya dibutuhkan supaya lampiran bisa langsung menempel pada tugas
 * yang baru saja dibuat, tanpa orangnya harus membuka barisnya lagi.
 */
export type HasilTugas = { pesan: string | null; berhasil: string | null; id: number | null };
export const tugasAwal: HasilTugas = { pesan: null, berhasil: null, id: null };

/**
 * Hasil pencatatan perubahan jadwal, berikut id barisnya.
 *
 * Idnya dipakai membuka pratinjau teks konfirmasinya begitu
 * tersimpan, tanpa orangnya perlu mencari sendiri barisnya.
 */
export type HasilCatat = { pesan: string | null; id: number | null };
export const catatAwal: HasilCatat = { pesan: null, id: null };

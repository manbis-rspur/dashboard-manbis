"use client";

import { useRouter } from "next/navigation";

/**
 * Saringan Daftar Perubahan.
 *
 * Seluruh pilihannya ditaruh di URL, bukan di state komponen,
 * supaya tampilan yang sedang dilihat bisa disalin dan dikirim ke
 * rekan apa adanya -- "yang ini belum masuk website" jauh lebih
 * jelas sebagai tautan daripada sebagai perintah menyusun ulang
 * saringan sendiri.
 */
export function SaringanPerubahan({
  status,
  jenis,
  fase,
  poli,
  daftarPoli,
}: {
  status: string;
  jenis: string;
  fase: string;
  poli: string;
  daftarPoli: { id: number; nama: string }[];
}) {
  const router = useRouter();

  function ubah(kunci: string, nilai: string) {
    const p = new URLSearchParams(window.location.search);
    if (nilai) p.set(kunci, nilai);
    else p.delete(kunci);
    router.push(`/jadwal/perubahan${p.size ? `?${p}` : ""}`);
  }

  const gaya =
    "rounded border border-garis bg-permukaan px-2.5 py-1.5 text-sm outline-none focus:border-hijau";
  const adaSaringan = status !== "aktif" || jenis || fase || poli;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <select value={status} onChange={(e) => ubah("status", e.target.value)} className={gaya}>
        <option value="aktif">Aktif</option>
        <option value="dibatalkan">Dibatalkan</option>
        <option value="semua">Semua status</option>
      </select>

      <select value={fase} onChange={(e) => ubah("fase", e.target.value)} className={gaya}>
        <option value="">Kapan saja</option>
        <option value="berlaku">Sedang berlaku</option>
        <option value="akan">Akan datang</option>
        <option value="selesai">Sudah selesai</option>
      </select>

      <select value={jenis} onChange={(e) => ubah("jenis", e.target.value)} className={gaya}>
        <option value="">Semua jenis</option>
        <option value="sementara">Sementara</option>
        <option value="tetap">Tetap</option>
        <option value="dokter_baru">Dokter baru</option>
        <option value="resign">Resign</option>
      </select>

      <select value={poli} onChange={(e) => ubah("poli", e.target.value)} className={gaya}>
        <option value="">Semua poli</option>
        {daftarPoli.map((p) => (
          <option key={p.id} value={p.id}>
            {p.nama}
          </option>
        ))}
      </select>

      {adaSaringan && (
        <button
          type="button"
          onClick={() => router.push("/jadwal/perubahan")}
          className="text-sm text-tinta-3 underline underline-offset-4 hover:text-tinta"
        >
          Hapus saringan
        </button>
      )}
    </div>
  );
}

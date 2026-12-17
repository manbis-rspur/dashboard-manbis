"use client";

import { useRouter } from "next/navigation";

const TABEL = [
  ["", "Semua data"],
  ["jd_perubahan", "Perubahan"],
  ["jd_checklist", "Centang pembaruan"],
  ["jd_sesi", "Sesi jadwal"],
  ["jd_dokter", "Data dokter"],
];

const AKSI = [
  ["", "Semua tindakan"],
  ["insert", "Ditambah"],
  ["update", "Diubah"],
  ["delete", "Dihapus"],
];

export function SaringanRiwayat({ tabel, aksi }: { tabel: string; aksi: string }) {
  const router = useRouter();

  // Menyaring selalu kembali ke halaman satu. Tetap di halaman
  // tujuh setelah daftarnya menyusut jadi dua halaman hanya
  // menampilkan layar kosong.
  const pergi = (t: string, a: string) => {
    const u = new URLSearchParams();
    if (t) u.set("tabel", t);
    if (a) u.set("aksi", a);
    const s = u.toString();
    router.push(`/jadwal/riwayat${s ? `?${s}` : ""}`);
  };

  const kelas = "rounded-lg border border-garis bg-permukaan px-3 py-1.5 text-sm";

  return (
    <div className="flex flex-wrap gap-2">
      <select value={tabel} onChange={(e) => pergi(e.target.value, aksi)} className={kelas}>
        {TABEL.map(([n, l]) => <option key={n} value={n}>{l}</option>)}
      </select>
      <select value={aksi} onChange={(e) => pergi(tabel, e.target.value)} className={kelas}>
        {AKSI.map(([n, l]) => <option key={n} value={n}>{l}</option>)}
      </select>
    </div>
  );
}

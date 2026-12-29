import Link from "next/link";

/**
 * Tab antarhalaman modul Jadwal Dokter.
 *
 * Dipakai bersama oleh halaman jadwal dan halaman data dokter
 * supaya barisnya tidak bergeser sedikit pun saat berpindah --
 * tab yang melompat satu piksel membuat orang ragu apakah mereka
 * masih di tempat yang sama.
 */
export function TabModul({
  aktif,
  hrefHarian = "/jadwal",
  hrefMingguan = "/jadwal?tab=mingguan",
}: {
  aktif: "harian" | "mingguan" | "perubahan" | "dokter" | "ekspor" | "rekap" | "riwayat";
  hrefHarian?: string;
  hrefMingguan?: string;
}) {
  const butir = [
    { kunci: "harian", label: "Per Tanggal", href: hrefHarian },
    { kunci: "mingguan", label: "Jadwal Mingguan", href: hrefMingguan },
    { kunci: "perubahan", label: "Daftar Perubahan", href: "/jadwal/perubahan" },
    { kunci: "dokter", label: "Data Dokter", href: "/jadwal/dokter" },
    { kunci: "ekspor", label: "Ekspor", href: "/jadwal/ekspor" },
    { kunci: "rekap", label: "Rekap Bulanan", href: "/jadwal/rekap" },
    { kunci: "riwayat", label: "Riwayat", href: "/jadwal/riwayat" },
  ];

  return (
    <div className="flex flex-wrap gap-1 border-b border-garis pb-3">
      {butir.map((b) => (
        <Link
          key={b.kunci}
          href={b.href}
          className={`rounded-lg px-3 py-1.5 text-sm font-medium ${
            aktif === b.kunci
              ? "bg-hijau-muda text-hijau"
              : "text-tinta-3 hover:bg-permukaan-2 hover:text-tinta"
          }`}
        >
          {b.label}
        </Link>
      ))}
    </div>
  );
}

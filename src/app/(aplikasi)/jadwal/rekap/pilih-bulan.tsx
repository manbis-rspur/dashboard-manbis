"use client";

import { useRouter } from "next/navigation";
import { BULAN } from "@/lib/jadwal";

export function PilihBulan({ bulan, daftar }: { bulan: string; daftar: string[] }) {
  const router = useRouter();
  const sebut = (b: string) => {
    const [t, m] = b.split("-").map(Number);
    return `${BULAN[m - 1]} ${t}`;
  };

  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-tinta-2">Bulan</span>
      <select
        value={bulan}
        onChange={(e) => router.push(`/jadwal/rekap?bulan=${e.target.value}`)}
        className="rounded-lg border border-garis bg-permukaan px-3 py-1.5 text-sm"
      >
        {daftar.map((b) => (
          <option key={b} value={b}>{sebut(b)}</option>
        ))}
      </select>
    </label>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { geserTanggal } from "@/lib/jadwal";

/**
 * Kendali tanggal dan saringan jadwal.
 *
 * Seluruh pilihan disimpan di alamat halaman, bukan di dalam
 * komponen. Jadi tautan "jadwal Senin depan, poli Anak" bisa
 * ditempel di grup WhatsApp dan terbuka sama persis bagi
 * penerimanya -- dan tombol kembali peramban bekerja seperti yang
 * orang harapkan.
 */

type Poli = { id: number; nama: string };

const gaya =
  "rounded border border-garis bg-permukaan px-3 py-2 text-sm outline-none focus:border-hijau focus:ring-2 focus:ring-hijau-muda";

const tombol =
  "rounded border border-garis bg-permukaan px-3 py-2 text-sm hover:bg-permukaan-2";

export function KendaliJadwal({
  tgl,
  poli,
  cari,
  hariIni,
  daftarPoli,
}: {
  tgl: string;
  poli: string;
  cari: string;
  hariIni: string;
  daftarPoli: Poli[];
}) {
  const router = useRouter();

  // Kotak pencarian diketik dulu, baru dikirim. Mengirim tiap
  // ketukan berarti satu permintaan ke peladen per huruf, dan
  // kursor yang melompat ketika jawabannya datang terlambat.
  const [ketikan, setKetikan] = useState(cari);
  useEffect(() => setKetikan(cari), [cari]);

  function pindah(ubah: Record<string, string>) {
    const p = new URLSearchParams();
    const isi = { tgl, poli, cari, ...ubah };
    if (isi.tgl !== hariIni) p.set("tgl", isi.tgl);
    if (isi.poli) p.set("poli", isi.poli);
    if (isi.cari) p.set("cari", isi.cari);
    const q = p.toString();
    router.push(q ? `/jadwal?${q}` : "/jadwal");
  }

  const adaSaringan = poli !== "" || cari !== "";

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => pindah({ tgl: geserTanggal(tgl, -1) })}
          className={tombol}
          aria-label="Sehari sebelumnya"
        >
          ◀
        </button>

        <input
          type="date"
          value={tgl}
          onChange={(e) =>
            e.target.value && pindah({ tgl: e.target.value })
          }
          className={gaya}
          aria-label="Tanggal"
        />

        <button
          type="button"
          onClick={() => pindah({ tgl: geserTanggal(tgl, 1) })}
          className={tombol}
          aria-label="Sehari berikutnya"
        >
          ▶
        </button>

        <button
          type="button"
          onClick={() => pindah({ tgl: hariIni })}
          className={`${tombol} ${tgl === hariIni ? "border-hijau text-hijau" : ""}`}
        >
          Hari ini
        </button>
        <button
          type="button"
          onClick={() => pindah({ tgl: geserTanggal(hariIni, 1) })}
          className={tombol}
        >
          Besok
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <select
          value={poli}
          onChange={(e) => pindah({ poli: e.target.value })}
          className={gaya}
          aria-label="Poli"
        >
          <option value="">Semua poli</option>
          {daftarPoli.map((p) => (
            <option key={p.id} value={String(p.id)}>
              {p.nama}
            </option>
          ))}
        </select>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            pindah({ cari: ketikan.trim() });
          }}
          className="flex gap-2"
        >
          <input
            type="search"
            value={ketikan}
            onChange={(e) => setKetikan(e.target.value)}
            onBlur={() => ketikan.trim() !== cari && pindah({ cari: ketikan.trim() })}
            placeholder="Cari nama dokter"
            className={gaya}
            aria-label="Cari nama dokter"
          />
          <button type="submit" className={tombol}>
            Cari
          </button>
        </form>

        {adaSaringan && (
          <button
            type="button"
            onClick={() => pindah({ poli: "", cari: "" })}
            className="text-sm text-tinta-3 underline underline-offset-4 hover:text-tinta"
          >
            Hapus saringan
          </button>
        )}
      </div>
    </div>
  );
}

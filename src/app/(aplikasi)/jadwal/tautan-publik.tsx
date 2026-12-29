"use client";

import { startTransition, useState, useTransition } from "react";
import { gantiTokenPublik } from "@/lib/jadwal-actions";

/**
 * Tautan jadwal untuk perawat poli, berikut tombol menggantinya.
 *
 * Disembunyikan di dalam <details> karena ini bukan pekerjaan
 * harian siapa pun -- dibuka sekali saat membagikan tautannya,
 * lalu nyaris tidak pernah lagi.
 */
export function TautanPublik({ token }: { token: string }) {
  const [sedang, mulai] = useTransition();
  const [tersalin, setTersalin] = useState(false);
  const [konfirmasi, setKonfirmasi] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);

  const tautan =
    typeof window === "undefined"
      ? `/jadwal/lihat/${token}`
      : `${window.location.origin}/jadwal/lihat/${token}`;

  return (
    <details className="rounded-xl border border-garis bg-permukaan p-4 shadow-lembut">
      <summary className="cursor-pointer text-sm text-tinta-3 hover:text-tinta">
        Tautan jadwal untuk perawat poli
      </summary>

      <div className="mt-3 flex flex-col gap-3">
        <p className="text-sm text-tinta-2">
          Bisa dibuka tanpa login, dan hanya menampilkan jadwal per tanggal —
          tanpa catatan internal maupun nama pengabar.
        </p>

        <code className="block overflow-x-auto rounded border border-garis bg-permukaan-2 px-3 py-2 text-xs">
          {tautan}
        </code>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(tautan);
                setTersalin(true);
                setTimeout(() => setTersalin(false), 2500);
              } catch {
                setTersalin(false);
              }
            }}
            className="rounded-lg border border-garis px-4 py-2 text-sm font-medium hover:bg-permukaan-2"
          >
            {tersalin ? "Tersalin ✓" : "Salin tautan"}
          </button>

          {!konfirmasi ? (
            <button
              type="button"
              onClick={() => setKonfirmasi(true)}
              className="rounded-lg border border-garis px-4 py-2 text-sm text-tinta-3 hover:bg-permukaan-2"
            >
              Ganti tautan
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-oker/40 bg-oker/5 px-3 py-2">
              <span className="text-sm text-tinta-2">
                Tautan lama langsung mati, termasuk yang sudah terlanjur
                dibagikan di grup. Lanjutkan?
              </span>
              <button
                type="button"
                disabled={sedang}
                onClick={() =>
                  startTransition(async () => {
                    const h = await gantiTokenPublik();
                    setGalat(h.pesan);
                    setKonfirmasi(false);
                  })
                }
                className="rounded-lg bg-oker px-3 py-1.5 text-sm font-medium text-white hover:opacity-90 disabled:opacity-60"
              >
                {sedang ? "Mengganti…" : "Ya, ganti"}
              </button>
              <button
                type="button"
                onClick={() => setKonfirmasi(false)}
                className="text-sm text-tinta-3 underline underline-offset-4"
              >
                Batal
              </button>
            </div>
          )}
        </div>

        {galat && <p className="text-sm text-merah">{galat}</p>}
      </div>
    </details>
  );
}

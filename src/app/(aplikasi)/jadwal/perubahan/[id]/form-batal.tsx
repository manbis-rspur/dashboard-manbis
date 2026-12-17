"use client";

import { startTransition, useActionState, useState } from "react";
import { batalkanPerubahan } from "@/lib/jadwal-actions";
import { hasilAwal } from "@/lib/hasil";

/**
 * Membatalkan perubahan yang terlanjur dicatat.
 *
 * Disembunyikan di dalam <details> dan menuntut alasan tertulis.
 * Bukan untuk mempersulit, tetapi karena perubahan yang sudah
 * dikabarkan ke grup sebaiknya tidak dicabut dengan satu klik yang
 * tak sengaja -- dan karena alasan itulah yang muncul di teks
 * pembatalan yang dikirim menyusul ke grup yang sama.
 */
export function FormBatal({ perubahanId }: { perubahanId: number }) {
  const [hasil, kirim, sedang] = useActionState(batalkanPerubahan, hasilAwal);
  const [alasan, setAlasan] = useState("");

  function kirimTanpaReset(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    startTransition(() => kirim(data));
  }

  return (
    <details className="rounded-xl border border-garis bg-permukaan p-4 shadow-lembut">
      <summary className="cursor-pointer text-sm text-tinta-3 hover:text-tinta">
        Batalkan perubahan ini
      </summary>

      <form onSubmit={kirimTanpaReset} className="mt-3 flex flex-col gap-2">
        <input type="hidden" name="perubahan_id" value={perubahanId} />
        <label className="flex flex-col gap-1">
          <span className="text-sm text-tinta-2">Alasan pembatalan</span>
          <input
            name="alasan_batal"
            required
            value={alasan}
            onChange={(e) => setAlasan(e.target.value)}
            placeholder="mis. kabar keliru, dokter tetap praktik"
            className="w-full rounded border border-garis bg-permukaan px-3 py-2 text-sm outline-none focus:border-hijau"
          />
          <span className="text-xs text-tinta-3">
            Alasan ini ikut tampil di teks pembatalan untuk grup.
          </span>
        </label>

        {hasil.pesan && (
          <p className="rounded border border-merah/30 bg-merah/5 px-3 py-2 text-sm text-merah">
            {hasil.pesan}
          </p>
        )}

        <div>
          <button
            type="submit"
            disabled={sedang}
            className="rounded-lg border border-merah/40 px-4 py-2 text-sm font-medium text-merah hover:bg-merah/5 disabled:opacity-60"
          >
            {sedang ? "Membatalkan…" : "Batalkan perubahan"}
          </button>
        </div>
      </form>
    </details>
  );
}

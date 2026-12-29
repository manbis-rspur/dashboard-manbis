"use client";

import { startTransition, useActionState, useState } from "react";
import { tandaiResign } from "@/lib/jadwal-actions";
import { hasilAwal } from "@/lib/hasil";

const gayaInput =
  "w-full rounded border border-garis bg-permukaan px-3 py-2 text-sm outline-none focus:border-hijau focus:ring-2 focus:ring-hijau-muda";

export function FormResign({ dokterId }: { dokterId: number }) {
  const [buka, setBuka] = useState(false);
  const [hasil, kirim, sedang] = useActionState(tandaiResign, hasilAwal);

  /*
   * Dikirim lewat onSubmit, bukan lewat atribut action.
   *
   * React 19 me-reset formulir setiap kali server action selesai --
   * termasuk ketika yang kembali adalah pesan galat. Untuk kotak
   * isian biasa resetnya langsung ditimpa kembali oleh state, tapi
   * untuk dropdown dan kotak centang tidak: DOM-nya kosong
   * sementara state React masih menyimpan pilihannya. Jadi layar
   * memperlihatkan "pilih poli" padahal yang akan terkirim poli
   * yang tadi -- tampilan yang berbohong, dan itu lebih berbahaya
   * daripada sekadar merepotkan.
   *
   * preventDefault menahan reset itu, lalu aksinya dipanggil
   * sendiri. Pemeriksaan bawaan peramban (required) tetap berjalan
   * lebih dulu seperti biasa.
   */
  function kirimTanpaReset(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    startTransition(() => kirim(data));
  }

  if (hasil.berhasil) {
    return (
      <p className="rounded border border-hijau/30 bg-hijau-muda/50 px-3 py-2 text-sm text-hijau">
        {hasil.berhasil}
      </p>
    );
  }

  if (!buka) {
    return (
      <button
        type="button"
        onClick={() => setBuka(true)}
        className="rounded-lg border border-merah/40 px-4 py-2 text-sm font-medium text-merah hover:bg-merah/5"
      >
        Tandai Resign
      </button>
    );
  }

  return (
    <form onSubmit={kirimTanpaReset} className="flex flex-col gap-3">
      <input type="hidden" name="dokter_id" value={dokterId} />

      <p className="text-sm text-tinta-2">
        Datanya tidak dihapus. Nama beliau tetap muncul di jadwal sampai hari
        terakhir praktik, lalu hilang dengan sendirinya — jadi pasien yang
        terlanjur memegang jadwal lama tidak datang ke poli yang kosong.
      </p>

      <label className="flex flex-col gap-1">
        <span className="text-sm text-tinta-2">Hari terakhir praktik</span>
        <input type="date" name="tanggal_nonaktif" required className={gayaInput} />
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-sm text-tinta-2">Kabar ini dari siapa</span>
        <input
          name="sumber_info"
          placeholder="mis. Ns. Fitri, perawat poli penyakit dalam"
          className={gayaInput}
        />
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-sm text-tinta-2">Catatan (boleh kosong)</span>
        <textarea name="catatan" rows={2} className={gayaInput} />
      </label>

      {hasil.pesan && (
        <p className="rounded border border-merah/30 bg-merah/5 px-3 py-2 text-sm text-merah">
          {hasil.pesan}
        </p>
      )}

      <div className="flex gap-2">
        <button
          type="submit"
          disabled={sedang}
          className="rounded-lg bg-merah px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-60"
        >
          {sedang ? "Menyimpan…" : "Simpan penandaan resign"}
        </button>
        <button
          type="button"
          onClick={() => setBuka(false)}
          className="rounded-lg border border-garis px-4 py-2 text-sm hover:bg-permukaan-2"
        >
          Batal
        </button>
      </div>
    </form>
  );
}

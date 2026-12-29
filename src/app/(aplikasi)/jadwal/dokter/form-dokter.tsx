"use client";

import { startTransition, useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { tambahDokter, ubahDokter } from "@/lib/jadwal-actions";
import { hasilAwal } from "@/lib/hasil";

const gayaInput =
  "w-full rounded border border-garis bg-permukaan px-3 py-2 outline-none focus:border-hijau focus:ring-2 focus:ring-hijau-muda";

export type AwalDokter = {
  id: number;
  nama: string;
  tercantum_di_website: boolean;
  tanggal_mulai_praktik: string | null;
  catatan: string | null;
};

export function FormDokter({ awal }: { awal?: AwalDokter }) {
  const router = useRouter();
  const [hasil, kirim, sedang] = useActionState(
    awal ? ubahDokter : tambahDokter,
    hasilAwal,
  );

  // Dikendalikan state, bukan dibiarkan apa adanya: React
  // mengosongkan formulir yang memanggil server action setiap kali
  // selesai, termasuk ketika yang kembali adalah pesan galat. Tanpa
  // ini, nama yang sudah diketik lenyap hanya karena namanya kembar.
  const [nama, setNama] = useState(awal?.nama ?? "");
  const [web, setWeb] = useState(awal?.tercantum_di_website ?? false);
  const [mulai, setMulai] = useState(awal?.tanggal_mulai_praktik ?? "");
  const [catatan, setCatatan] = useState(awal?.catatan ?? "");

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

  // Dokter baru langsung dibawa ke halamannya sendiri, karena di
  // sanalah sesi praktiknya diisi. Menyimpan nama dokter tanpa satu
  // pun jam praktik tidak ada gunanya bagi siapa pun.
  useEffect(() => {
    if (!awal && hasil.berhasil) router.push(`/jadwal/dokter/${hasil.berhasil}`);
  }, [awal, hasil.berhasil, router]);

  return (
    <form onSubmit={kirimTanpaReset} className="flex flex-col gap-4">
      {awal && <input type="hidden" name="id" value={awal.id} />}

      <label className="flex flex-col gap-1">
        <span className="text-sm text-tinta-2">Nama lengkap beserta gelar</span>
        <input
          name="nama"
          value={nama}
          onChange={(e) => setNama(e.target.value)}
          required
          minLength={3}
          placeholder="dr. Nama Lengkap, Sp.PD"
          className={gayaInput}
        />
        <span className="text-xs text-tinta-3">
          Ditulis persis seperti yang dipakai di website dan video TV, supaya
          tidak ada dua ejaan untuk orang yang sama.
        </span>
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-sm text-tinta-2">Tanggal mulai praktik</span>
        <input
          type="date"
          name="tanggal_mulai_praktik"
          value={mulai}
          onChange={(e) => setMulai(e.target.value)}
          className={gayaInput}
        />
        <span className="text-xs text-tinta-3">
          Penanda &ldquo;Baru&rdquo; muncul sendiri selama 30 hari sejak
          tanggal ini. Kosongkan kalau beliau sudah lama praktik.
        </span>
      </label>

      <label className="flex items-start gap-2">
        <input
          type="checkbox"
          name="tercantum_di_website"
          checked={web}
          onChange={(e) => setWeb(e.target.checked)}
          className="mt-1"
        />
        <span className="text-sm text-tinta-2">
          Tercantum di website
          <span className="block text-xs text-tinta-3">
            Dicentang kalau nama beliau memang ditampilkan di website rumah
            sakit — jadi jelas mana yang harus ikut diperbarui saat jadwalnya
            berubah.
          </span>
        </span>
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-sm text-tinta-2">Catatan (boleh kosong)</span>
        <textarea
          name="catatan"
          value={catatan}
          onChange={(e) => setCatatan(e.target.value)}
          rows={2}
          className={gayaInput}
        />
      </label>

      {hasil.pesan && (
        <p className="rounded border border-merah/30 bg-merah/5 px-3 py-2 text-sm text-merah">
          {hasil.pesan}
        </p>
      )}
      {awal && hasil.berhasil && (
        <p className="rounded border border-hijau/30 bg-hijau-muda/50 px-3 py-2 text-sm text-hijau">
          {hasil.berhasil}
        </p>
      )}

      <div>
        <button
          type="submit"
          disabled={sedang}
          className="rounded-lg bg-hijau px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-60"
        >
          {sedang ? "Menyimpan…" : awal ? "Simpan perubahan" : "Simpan lalu isi jadwalnya"}
        </button>
      </div>
    </form>
  );
}

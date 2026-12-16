"use client";

import { startTransition, useActionState, useEffect, useState } from "react";
import { tambahSesi } from "@/lib/jadwal-actions";
import { hasilAwal } from "@/lib/hasil";
import { HARI_ISO } from "@/lib/jadwal";

const gayaInput =
  "rounded border border-garis bg-permukaan px-3 py-2 text-sm outline-none focus:border-hijau focus:ring-2 focus:ring-hijau-muda";

/**
 * Menambah sesi praktik, beberapa hari sekaligus.
 *
 * Hari dipilih sebagai centang, bukan satu per satu formulir:
 * seorang dokter biasanya praktik pada jam yang sama beberapa hari
 * dalam seminggu, dan mengisi formulir yang sama lima kali adalah
 * cara terbaik untuk salah ketik pada kali keempat.
 *
 * Seluruh isiannya dikendalikan state, bukan dibiarkan apa adanya.
 * Formulir yang memanggil server action dikosongkan sendiri oleh
 * React setiap kali selesai -- termasuk ketika yang kembali adalah
 * pesan "bentrok". Tanpa ini, satu bentrok berarti sepuluh kolom
 * harus diketik ulang dari nol, dan orang akan berhenti membaca
 * pesannya.
 */
export function FormSesi({
  dokterId,
  daftarPoli,
}: {
  dokterId: number;
  daftarPoli: { id: number; nama: string }[];
}) {
  const [hasil, kirim, sedang] = useActionState(tambahSesi, hasilAwal);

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

  const [poli, setPoli] = useState("");
  const [hari, setHari] = useState<number[]>([]);
  const [mulai, setMulai] = useState("");
  const [selesai, setSelesai] = useState("");
  const [jenis, setJenis] = useState("reguler");
  const [berlaku, setBerlaku] = useState("");
  const [operasi, setOperasi] = useState(false);

  // Yang dikosongkan hanya setelah benar-benar tersimpan.
  useEffect(() => {
    if (hasil.berhasil) {
      setHari([]);
      setMulai("");
      setSelesai("");
      setOperasi(false);
    }
  }, [hasil.berhasil]);

  function pilihHari(h: number, pilih: boolean) {
    setHari((lama) => (pilih ? [...lama, h] : lama.filter((x) => x !== h)));
  }

  return (
    <form onSubmit={kirimTanpaReset} className="flex flex-col gap-3">
      <input type="hidden" name="dokter_id" value={dokterId} />

      <label className="flex flex-col gap-1">
        <span className="text-sm text-tinta-2">Poli</span>
        <select
          name="poli_id"
          required
          value={poli}
          onChange={(e) => setPoli(e.target.value)}
          className={gayaInput}
        >
          <option value="">— pilih poli —</option>
          {daftarPoli.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nama}
            </option>
          ))}
        </select>
      </label>

      <fieldset className="flex flex-col gap-1">
        <legend className="text-sm text-tinta-2">Hari</legend>
        <div className="flex flex-wrap gap-3 pt-1">
          {HARI_ISO.map((h, i) => (
            <label key={h} className="flex items-center gap-1.5 text-sm">
              <input
                type="checkbox"
                name="hari"
                value={i + 1}
                checked={hari.includes(i + 1)}
                onChange={(e) => pilihHari(i + 1, e.target.checked)}
              />
              {h}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="flex flex-wrap gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-sm text-tinta-2">Jam mulai</span>
          <input
            type="time"
            name="jam_mulai"
            required
            value={mulai}
            onChange={(e) => setMulai(e.target.value)}
            className={gayaInput}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm text-tinta-2">Jam selesai</span>
          <input
            type="time"
            name="jam_selesai"
            required
            value={selesai}
            onChange={(e) => setSelesai(e.target.value)}
            className={gayaInput}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm text-tinta-2">Jenis</span>
          <select
            name="jenis"
            value={jenis}
            onChange={(e) => setJenis(e.target.value)}
            className={gayaInput}
          >
            <option value="reguler">Reguler</option>
            <option value="eksekutif">Eksekutif</option>
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm text-tinta-2">Berlaku mulai</span>
          <input
            type="date"
            name="berlaku_mulai"
            value={berlaku}
            onChange={(e) => setBerlaku(e.target.value)}
            className={gayaInput}
          />
        </label>
      </div>

      <label className="flex items-center gap-2 text-sm text-tinta-2">
        <input
          type="checkbox"
          name="operasi"
          checked={operasi}
          onChange={(e) => setOperasi(e.target.checked)}
        />
        Sesi operasi (OK)
      </label>

      {hasil.pesan && (
        <p className="rounded border border-merah/30 bg-merah/5 px-3 py-2 text-sm text-merah">
          {hasil.pesan}
        </p>
      )}
      {hasil.berhasil && (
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
          {sedang ? "Menyimpan…" : "Tambah sesi"}
        </button>
      </div>
    </form>
  );
}

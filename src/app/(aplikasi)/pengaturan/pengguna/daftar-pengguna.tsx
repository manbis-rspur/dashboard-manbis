"use client";

import { useActionState, useState } from "react";
import {
  buatAkunLogin,
  tambahAnggota,
  ubahAktif,
  ubahPeran,
} from "@/lib/pengguna-actions";
import { hasilAwal } from "@/lib/hasil";
import { aturAkses } from "@/lib/komplain-actions";
import { MODUL } from "@/lib/modul";

export type BarisPengguna = {
  id: number;
  nama: string;
  jabatan: string;
  email: string;
  peran: string;
  aktif: boolean;
  punyaAkun: boolean;
  /** Kode modul yang izinnya sudah dipegang orang ini. */
  modul: string[];
};

const gayaInput =
  "rounded border border-garis bg-permukaan px-3 py-2 outline-none focus:border-hijau focus:ring-2 focus:ring-hijau-muda";

function FormAkun({ pengguna }: { pengguna: BarisPengguna }) {
  const [hasil, kirim, sedang] = useActionState(buatAkunLogin, hasilAwal);

  if (hasil.berhasil) {
    return <p className="text-sm text-hijau">{hasil.berhasil}</p>;
  }

  return (
    <form action={kirim} className="flex flex-wrap items-start gap-2">
      <input type="hidden" name="pengguna_id" value={pengguna.id} />
      <div className="flex flex-col gap-1">
        <input
          name="sandi"
          type="password"
          required
          minLength={8}
          placeholder="Kata sandi awal"
          autoComplete="new-password"
          className={`${gayaInput} w-44 text-sm`}
        />
        {hasil.pesan && <p className="text-xs text-merah">{hasil.pesan}</p>}
      </div>
      <button
        type="submit"
        disabled={sedang}
        className="rounded-lg bg-hijau px-3 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-60"
      >
        {sedang ? "Membuat…" : "Buatkan akun"}
      </button>
    </form>
  );
}

/**
 * Kotak peran dan tombol aktif untuk satu anggota.
 *
 * Keduanya disatukan supaya penolakan dari database — misalnya
 * "harus selalu ada satu Admin aktif" — punya tempat untuk
 * ditampilkan. Sebelumnya kegagalan seperti itu lewat tanpa jejak:
 * pilihannya seolah tersimpan, padahal ditolak.
 */
function KendaliPeran({ pengguna }: { pengguna: BarisPengguna }) {
  const [hasilPeran, ubahPeranAksi] = useActionState(ubahPeran, hasilAwal);
  const [hasilAktif, ubahAktifAksi] = useActionState(ubahAktif, hasilAwal);
  const pesan = hasilPeran.pesan ?? hasilAktif.pesan;

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex flex-wrap items-center gap-2">
        <form action={ubahPeranAksi}>
          <input type="hidden" name="pengguna_id" value={pengguna.id} />
          <select
            name="peran"
            defaultValue={pengguna.peran}
            onChange={(e) => e.currentTarget.form?.requestSubmit()}
            className={`${gayaInput} text-sm`}
            aria-label={`Peran ${pengguna.nama}`}
          >
            <option value="Admin">Admin</option>
            <option value="Staf">Staf</option>
          </select>
        </form>

        <form action={ubahAktifAksi}>
          <input type="hidden" name="pengguna_id" value={pengguna.id} />
          <input type="hidden" name="aktif" value={String(!pengguna.aktif)} />
          <button
            type="submit"
            className="rounded-lg border border-garis px-3 py-2 text-sm font-medium text-tinta-2 hover:bg-permukaan-2"
          >
            {pengguna.aktif ? "Nonaktifkan" : "Aktifkan"}
          </button>
        </form>
      </div>

      {pesan && <p className="max-w-xs text-right text-xs text-merah">{pesan}</p>}
    </div>
  );
}

export function DaftarPengguna({ daftar }: { daftar: BarisPengguna[] }) {
  const [hasilTambah, kirimTambah, sedangTambah] = useActionState(tambahAnggota, hasilAwal);
  const [bukaTambah, setBukaTambah] = useState(false);

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-3">
        {daftar.map((p) => (
          <div
            key={p.id}
            className="flex flex-col gap-3 rounded-xl shadow-lembut border border-garis bg-permukaan p-4"
          >
            <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
              <div className="mr-auto">
                <p className="font-medium">
                  {p.nama}
                  {!p.aktif && (
                    <span className="ml-2 rounded-lg bg-permukaan-2 px-1.5 py-0.5 text-[0.65rem] font-semibold uppercase tracking-wide text-tinta-3">
                      Nonaktif
                    </span>
                  )}
                </p>
                <p className="text-sm text-tinta-3">
                  {p.jabatan} · {p.email}
                </p>
              </div>

              <KendaliPeran pengguna={p} />
            </div>

            <div className="border-t border-garis pt-3">
              {p.peran === "Admin" ? (
                <p className="text-sm text-tinta-3">
                  Sebagai Admin, berhak membuka semua modul.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {MODUL.map((m) => {
                    const punya = p.modul.includes(m.kode);
                    return (
                      <form action={aturAkses} key={m.kode}>
                        <input type="hidden" name="pengguna_id" value={p.id} />
                        <input type="hidden" name="modul" value={m.kode} />
                        <input type="hidden" name="beri" value={String(!punya)} />
                        <button
                          type="submit"
                          title={m.keterangan}
                          className={`rounded px-3 py-1.5 text-sm font-medium ${
                            punya
                              ? "bg-hijau-muda text-hijau"
                              : "border border-garis text-tinta-3 hover:bg-permukaan-2"
                          }`}
                        >
                          {m.nama}
                        </button>
                      </form>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="border-t border-garis pt-3">
              {p.punyaAkun ? (
                <p className="text-sm text-tinta-3">
                  Akun login sudah ada — beliau bisa masuk memakai emailnya.
                </p>
              ) : (
                <FormAkun pengguna={p} />
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="rounded-xl shadow-lembut border border-garis bg-permukaan p-4">
        {!bukaTambah ? (
          <button
            type="button"
            onClick={() => setBukaTambah(true)}
            className="text-sm font-medium text-hijau hover:underline"
          >
            Tambah anggota unit
          </button>
        ) : (
          <form action={kirimTambah} className="flex flex-col gap-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-tinta-3">
              Anggota baru
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <input name="nama" required placeholder="Nama lengkap dan gelar" className={gayaInput} />
              <input name="jabatan" required placeholder="Jabatan" className={gayaInput} />
              <input name="email" type="email" required placeholder="Email kantor" className={gayaInput} />
              <select name="peran" defaultValue="Staf" className={gayaInput} aria-label="Peran">
                <option value="Staf">Staf</option>
                <option value="Admin">Admin</option>
              </select>
            </div>

            {hasilTambah.pesan && <p className="text-sm text-merah">{hasilTambah.pesan}</p>}
            {hasilTambah.berhasil && <p className="text-sm text-hijau">{hasilTambah.berhasil}</p>}

            <div className="flex gap-2">
              <button
                type="submit"
                disabled={sedangTambah}
                className="rounded-lg bg-hijau px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-60"
              >
                {sedangTambah ? "Menyimpan…" : "Simpan anggota"}
              </button>
              <button
                type="button"
                onClick={() => setBukaTambah(false)}
                className="rounded-lg border border-garis px-4 py-2 text-sm font-medium text-tinta-2 hover:bg-permukaan-2"
              >
                Batal
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

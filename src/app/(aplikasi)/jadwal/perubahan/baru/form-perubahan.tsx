"use client";

import { startTransition, useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { catatPerubahan } from "@/lib/jadwal-actions";
import { catatAwal } from "@/lib/hasil";
import { HARI_ISO, jam } from "@/lib/jadwal";

/**
 * Formulir Catat Perubahan.
 *
 * Disusun satu kolom dan bertahap: yang terlihat hanya pertanyaan
 * yang memang berlaku. Orang yang mengisinya sering berdiri di
 * koridor memegang HP sambil mendengar kabar dari perawat poli,
 * jadi setiap kolom yang tidak relevan adalah satu kesempatan
 * tambahan untuk salah.
 *
 * Dikirim lewat onSubmit, bukan atribut action: React 19 me-reset
 * formulir setiap kali server action selesai, dan untuk dropdown
 * serta kotak centang DOM-nya kosong sementara state masih
 * menyimpan pilihannya -- layar yang berbohong. Lihat catatan sama
 * di form-sesi.tsx.
 */

export type SesiRingkas = {
  id: number;
  dokter_id: number;
  hari: number;
  jam_mulai: string;
  jam_selesai: string;
  poli: string;
  berlaku_sampai: string | null;
};

export type DokterRingkas = { id: number; nama: string };

const gayaInput =
  "w-full rounded border border-garis bg-permukaan px-3 py-2 outline-none focus:border-hijau focus:ring-2 focus:ring-hijau-muda";

function Bagian({ judul, anak }: { judul: string; anak: React.ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-2 rounded-xl border border-garis bg-permukaan p-4 shadow-lembut">
      <legend className="px-1 text-xs font-semibold uppercase tracking-[0.14em] text-tinta-3">
        {judul}
      </legend>
      {anak}
    </fieldset>
  );
}

function Pilihan({
  nama,
  nilai,
  terpilih,
  pilih,
  label,
  keterangan,
}: {
  nama: string;
  nilai: string;
  terpilih: string;
  pilih: (v: string) => void;
  label: string;
  keterangan?: string;
}) {
  const aktif = terpilih === nilai;
  return (
    <label
      className={`flex cursor-pointer items-start gap-2 rounded-lg border px-3 py-2.5 ${
        aktif ? "border-hijau bg-hijau-muda/40" : "border-garis hover:bg-permukaan-2"
      }`}
    >
      <input
        type="radio"
        name={nama}
        value={nilai}
        checked={aktif}
        onChange={() => pilih(nilai)}
        className="mt-1"
      />
      <span className="text-sm">
        <span className={aktif ? "font-medium text-hijau" : ""}>{label}</span>
        {keterangan && (
          <span className="block text-xs text-tinta-3">{keterangan}</span>
        )}
      </span>
    </label>
  );
}

export function FormPerubahan({
  daftarDokter,
  semuaSesi: sesiSemuaDokter,
  daftarPoli,
  hariIni,
}: {
  daftarDokter: DokterRingkas[];
  semuaSesi: SesiRingkas[];
  daftarPoli: { id: number; nama: string }[];
  hariIni: string;
}) {
  const router = useRouter();
  const [hasil, kirim, sedang] = useActionState(catatPerubahan, catatAwal);

  const [dokterId, setDokterId] = useState("");
  const [jenis, setJenis] = useState("sementara");
  const [aksi, setAksi] = useState("tutup");
  const [mode, setMode] = useState("rentang");
  const [mulai, setMulai] = useState(hariIni);
  const [selesai, setSelesai] = useState("");
  const [daftar, setDaftar] = useState<string[]>([""]);
  const [cakupan, setCakupan] = useState("semua");
  const [sesiDipilih, setSesiDipilih] = useState<number[]>([]);
  const [jamBaru, setJamBaru] = useState("");
  const [jamSelesaiBaru, setJamSelesaiBaru] = useState("");
  const [pengganti, setPengganti] = useState("");
  const [poli, setPoli] = useState("");
  const [hari, setHari] = useState<number[]>([]);
  const [jenisSesi, setJenisSesi] = useState("reguler");
  const [operasi, setOperasi] = useState(false);
  const [sumber, setSumber] = useState("");
  const [sumberTgl, setSumberTgl] = useState(hariIni);
  const [catatan, setCatatan] = useState("");
  const [perluVideo, setPerluVideo] = useState(false);

  // Perubahan jenis tetap hampir selalu perlu masuk video TV;
  // yang sementara hampir tidak pernah. Dicentang sendiri sesuai
  // kebiasaan itu, dan tetap bisa diubah.
  useEffect(() => setPerluVideo(jenis === "tetap"), [jenis]);

  useEffect(() => {
    if (hasil.id) router.push(`/jadwal/perubahan/${hasil.id}`);
  }, [hasil.id, router]);

  const sesiDokter = sesiSemuaDokter.filter(
    (s) => String(s.dokter_id) === dokterId,
  );

  function kirimTanpaReset(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    startTransition(() => kirim(data));
  }

  return (
    <form onSubmit={kirimTanpaReset} className="flex flex-col gap-4">
      <Bagian
        judul="Dokter"
        anak={
          <>
            <select
              name="dokter_id"
              required
              value={dokterId}
              onChange={(e) => {
                setDokterId(e.target.value);
                setSesiDipilih([]);
              }}
              className={gayaInput}
            >
              <option value="">— pilih dokter —</option>
              {daftarDokter.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.nama}
                </option>
              ))}
            </select>
            {dokterId && sesiDokter.length === 0 && (
              <p className="text-xs text-oker">
                Dokter ini belum punya sesi praktik yang berlaku.
              </p>
            )}
          </>
        }
      />

      <Bagian
        judul="Jenis perubahan"
        anak={
          <>
            <Pilihan
              nama="jenis"
              nilai="sementara"
              terpilih={jenis}
              pilih={setJenis}
              label="Sementara"
              keterangan="Tutup, ganti jam, atau digantikan — pada tanggal tertentu saja. Jadwal tetapnya tidak berubah."
            />
            <Pilihan
              nama="jenis"
              nilai="tetap"
              terpilih={jenis}
              pilih={setJenis}
              label="Tetap"
              keterangan="Jadwal rutinnya memang berubah mulai tanggal tertentu. Jadwal lama tetap tersimpan."
            />
            <p className="text-xs text-tinta-3">
              Dokter baru dan resign dicatat lewat{" "}
              <Link href="/jadwal/dokter" className="underline underline-offset-4">
                Data Dokter
              </Link>
              , supaya tidak ada dua tempat yang bisa berbeda perilaku.
            </p>
          </>
        }
      />

      {jenis === "sementara" && (
        <>
          <Bagian
            judul="Yang terjadi"
            anak={
              <>
                <Pilihan nama="aksi" nilai="tutup" terpilih={aksi} pilih={setAksi} label="Tutup / tidak praktik" />
                <Pilihan nama="aksi" nilai="ganti_jam" terpilih={aksi} pilih={setAksi} label="Ganti jam" />
                <Pilihan nama="aksi" nilai="pengganti" terpilih={aksi} pilih={setAksi} label="Digantikan dokter lain" />

                {aksi === "ganti_jam" && (
                  <div className="mt-1 flex flex-wrap gap-3">
                    <label className="flex flex-col gap-1">
                      <span className="text-sm text-tinta-2">Jam mulai baru</span>
                      <input
                        type="time"
                        name="jam_mulai_baru"
                        required
                        value={jamBaru}
                        onChange={(e) => setJamBaru(e.target.value)}
                        className="rounded border border-garis bg-permukaan px-3 py-2 text-sm"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-sm text-tinta-2">Jam selesai baru</span>
                      <input
                        type="time"
                        name="jam_selesai_baru"
                        required
                        value={jamSelesaiBaru}
                        onChange={(e) => setJamSelesaiBaru(e.target.value)}
                        className="rounded border border-garis bg-permukaan px-3 py-2 text-sm"
                      />
                    </label>
                  </div>
                )}

                {aksi === "pengganti" && (
                  <label className="mt-1 flex flex-col gap-1">
                    <span className="text-sm text-tinta-2">Digantikan oleh</span>
                    <select
                      name="pengganti_dokter_id"
                      required
                      value={pengganti}
                      onChange={(e) => setPengganti(e.target.value)}
                      className={gayaInput}
                    >
                      <option value="">— pilih dokter pengganti —</option>
                      {daftarDokter
                        .filter((d) => String(d.id) !== dokterId)
                        .map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.nama}
                          </option>
                        ))}
                    </select>
                  </label>
                )}
              </>
            }
          />

          <Bagian
            judul="Kapan berlakunya"
            anak={
              <>
                <div className="flex flex-wrap gap-2">
                  <Pilihan nama="mode_tanggal" nilai="rentang" terpilih={mode} pilih={setMode} label="Rentang tanggal" />
                  <Pilihan nama="mode_tanggal" nilai="daftar" terpilih={mode} pilih={setMode} label="Tanggal tertentu" />
                </div>

                {mode === "rentang" ? (
                  <div className="flex flex-wrap gap-3">
                    <label className="flex flex-col gap-1">
                      <span className="text-sm text-tinta-2">Mulai</span>
                      <input
                        type="date"
                        name="tanggal_mulai"
                        required
                        value={mulai}
                        onChange={(e) => setMulai(e.target.value)}
                        className="rounded border border-garis bg-permukaan px-3 py-2 text-sm"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-sm text-tinta-2">Sampai</span>
                      <input
                        type="date"
                        name="tanggal_selesai"
                        value={selesai}
                        onChange={(e) => setSelesai(e.target.value)}
                        className="rounded border border-garis bg-permukaan px-3 py-2 text-sm"
                      />
                      <span className="text-xs text-tinta-3">
                        Kosongkan kalau belum ada kabar kapan kembali.
                      </span>
                    </label>
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    {daftar.map((t, i) => (
                      <div key={i} className="flex gap-2">
                        <input
                          type="date"
                          name="tanggal_list"
                          value={t}
                          onChange={(e) =>
                            setDaftar((l) =>
                              l.map((x, j) => (j === i ? e.target.value : x)),
                            )
                          }
                          className="rounded border border-garis bg-permukaan px-3 py-2 text-sm"
                        />
                        {daftar.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setDaftar((l) => l.filter((_, j) => j !== i))
                            }
                            className="text-sm text-tinta-3 hover:text-merah"
                          >
                            Hapus
                          </button>
                        )}
                      </div>
                    ))}
                    <div>
                      <button
                        type="button"
                        onClick={() => setDaftar((l) => [...l, ""])}
                        className="rounded border border-garis px-3 py-1.5 text-sm hover:bg-permukaan-2"
                      >
                        Tambah tanggal
                      </button>
                    </div>
                  </div>
                )}
              </>
            }
          />
        </>
      )}

      {jenis === "tetap" && (
        <Bagian
          judul="Jadwal barunya"
          anak={
            <>
              <label className="flex flex-col gap-1">
                <span className="text-sm text-tinta-2">Mulai berlaku</span>
                <input
                  type="date"
                  name="tanggal_mulai"
                  required
                  value={mulai}
                  onChange={(e) => setMulai(e.target.value)}
                  className="rounded border border-garis bg-permukaan px-3 py-2 text-sm"
                />
                <span className="text-xs text-tinta-3">
                  Jadwal lama tetap berlaku sampai sehari sebelum tanggal ini,
                  dan tidak dihapus.
                </span>
              </label>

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

              <div className="flex flex-col gap-1">
                <span className="text-sm text-tinta-2">Hari</span>
                <div className="flex flex-wrap gap-3 pt-1">
                  {HARI_ISO.map((h, i) => (
                    <label key={h} className="flex items-center gap-1.5 text-sm">
                      <input
                        type="checkbox"
                        name="hari"
                        value={i + 1}
                        checked={hari.includes(i + 1)}
                        onChange={(e) =>
                          setHari((l) =>
                            e.target.checked
                              ? [...l, i + 1]
                              : l.filter((x) => x !== i + 1),
                          )
                        }
                      />
                      {h}
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap gap-3">
                <label className="flex flex-col gap-1">
                  <span className="text-sm text-tinta-2">Jam mulai</span>
                  <input
                    type="time"
                    name="jam_mulai_baru"
                    required
                    value={jamBaru}
                    onChange={(e) => setJamBaru(e.target.value)}
                    className="rounded border border-garis bg-permukaan px-3 py-2 text-sm"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-sm text-tinta-2">Jam selesai</span>
                  <input
                    type="time"
                    name="jam_selesai_baru"
                    required
                    value={jamSelesaiBaru}
                    onChange={(e) => setJamSelesaiBaru(e.target.value)}
                    className="rounded border border-garis bg-permukaan px-3 py-2 text-sm"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-sm text-tinta-2">Jenis</span>
                  <select
                    name="jenis_sesi"
                    value={jenisSesi}
                    onChange={(e) => setJenisSesi(e.target.value)}
                    className="rounded border border-garis bg-permukaan px-3 py-2 text-sm"
                  >
                    <option value="reguler">Reguler</option>
                    <option value="eksekutif">Eksekutif</option>
                  </select>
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
            </>
          }
        />
      )}

      <Bagian
        judul={jenis === "tetap" ? "Sesi lama yang diganti" : "Sesi mana"}
        anak={
          <>
            <Pilihan
              nama="semua_sesi"
              nilai="semua"
              terpilih={cakupan}
              pilih={setCakupan}
              label="Semua sesi dokter ini"
            />
            <Pilihan
              nama="semua_sesi"
              nilai="pilih"
              terpilih={cakupan}
              pilih={setCakupan}
              label="Sesi tertentu saja"
            />

            {cakupan === "pilih" && (
              <div className="mt-1 flex flex-col gap-1.5">
                {sesiDokter.length === 0 ? (
                  <p className="text-xs text-tinta-3">
                    Pilih dokternya dulu untuk melihat sesi-sesinya.
                  </p>
                ) : (
                  sesiDokter.map((s) => (
                    <label key={s.id} className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        name="sesi_ids"
                        value={s.id}
                        checked={sesiDipilih.includes(s.id)}
                        onChange={(e) =>
                          setSesiDipilih((l) =>
                            e.target.checked
                              ? [...l, s.id]
                              : l.filter((x) => x !== s.id),
                          )
                        }
                      />
                      <span className="tabular-nums">
                        {HARI_ISO[s.hari - 1]} {jam(s.jam_mulai)}–{jam(s.jam_selesai)}
                      </span>
                      <span className="text-tinta-3">{s.poli}</span>
                    </label>
                  ))
                )}
              </div>
            )}
          </>
        }
      />

      <Bagian
        judul="Kabar ini dari siapa"
        anak={
          <>
            <label className="flex flex-col gap-1">
              <span className="text-sm text-tinta-2">Nama pengabar</span>
              <input
                name="sumber_info"
                value={sumber}
                onChange={(e) => setSumber(e.target.value)}
                placeholder="mis. Ns. Fitri, perawat poli jantung"
                className={gayaInput}
              />
              <span className="text-xs text-tinta-3">
                Dicatat supaya kalau jadwalnya ternyata keliru, jelas kepada
                siapa harus bertanya ulang — bukan untuk mencari siapa yang
                salah.
              </span>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-sm text-tinta-2">Tanggal kabar diterima</span>
              <input
                type="date"
                name="sumber_tanggal"
                value={sumberTgl}
                onChange={(e) => setSumberTgl(e.target.value)}
                className="rounded border border-garis bg-permukaan px-3 py-2 text-sm"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-sm text-tinta-2">Catatan (boleh kosong)</span>
              <textarea
                name="catatan"
                rows={2}
                value={catatan}
                onChange={(e) => setCatatan(e.target.value)}
                className={gayaInput}
              />
            </label>
            <label className="flex items-start gap-2 text-sm text-tinta-2">
              <input
                type="checkbox"
                name="perlu_video"
                checked={perluVideo}
                onChange={(e) => setPerluVideo(e.target.checked)}
                className="mt-1"
              />
              <span>
                Perlu masuk video TV
                <span className="block text-xs text-tinta-3">
                  Tercentang sendiri untuk perubahan tetap, karena video TV
                  memuat jadwal rutin.
                </span>
              </span>
            </label>
          </>
        }
      />

      {hasil.pesan && (
        <p className="rounded border border-merah/30 bg-merah/5 px-3 py-2 text-sm text-merah">
          {hasil.pesan}
        </p>
      )}

      <div className="flex gap-2">
        <button
          type="submit"
          disabled={sedang}
          className="rounded-lg bg-hijau px-5 py-2.5 text-sm font-medium text-white hover:opacity-90 disabled:opacity-60"
        >
          {sedang ? "Menyimpan…" : "Simpan perubahan"}
        </button>
        <Link
          href="/jadwal"
          className="rounded-lg border border-garis px-4 py-2.5 text-sm hover:bg-permukaan-2"
        >
          Batal
        </Link>
      </div>
    </form>
  );
}

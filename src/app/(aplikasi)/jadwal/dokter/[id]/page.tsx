import Link from "next/link";
import { notFound } from "next/navigation";
import { bolehAkses, wajibAkses } from "@/lib/akses";
import { createClient } from "@/lib/supabase/server";
import { hariIni } from "@/lib/tugas";
import { HARI_ISO, jam, sebutTanggal } from "@/lib/jadwal";
import { aktifkanDokter, hapusSesi } from "@/lib/jadwal-actions";
import { FormDokter } from "../form-dokter";
import { FormSesi } from "../form-sesi";
import { FormResign } from "../form-resign";

type Sesi = {
  id: number;
  hari: number;
  jam_mulai: string;
  jam_selesai: string;
  jenis: string;
  operasi: boolean;
  berlaku_mulai: string;
  berlaku_sampai: string | null;
  jd_poli: { nama: string } | null;
};

export default async function HalamanDokter({
  params,
}: PageProps<"/jadwal/dokter/[id]">) {
  await wajibAkses("jadwal");
  const bolehUbah = await bolehAkses("jadwal_ubah");

  const { id } = await params;
  const dokterId = Number(id);
  if (!dokterId) notFound();

  const kini = hariIni();
  const supabase = await createClient();

  const { data: dokter } = await supabase
    .from("jd_dokter")
    .select(
      "id, nama, aktif, tercantum_di_website, tanggal_mulai_praktik, tanggal_nonaktif, catatan",
    )
    .eq("id", dokterId)
    .maybeSingle();

  if (!dokter) notFound();

  const { data: dataSesi } = await supabase
    .from("jd_sesi")
    .select(
      "id, hari, jam_mulai, jam_selesai, jenis, operasi, berlaku_mulai, berlaku_sampai, jd_poli(nama)",
    )
    .eq("dokter_id", dokterId)
    .order("hari")
    .order("jam_mulai");

  const sesi = (dataSesi ?? []) as unknown as Sesi[];
  const berjalan = sesi.filter((s) => !s.berlaku_sampai || s.berlaku_sampai >= kini);
  const berakhir = sesi.filter((s) => s.berlaku_sampai && s.berlaku_sampai < kini);

  const { data: dataPoli } = await supabase
    .from("jd_poli")
    .select("id, nama")
    .eq("aktif", true)
    .order("urutan")
    .order("nama");

  const sudahLewat =
    !dokter.aktif ||
    (dokter.tanggal_nonaktif !== null && dokter.tanggal_nonaktif < kini);

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <div>
        <Link
          href="/jadwal/dokter"
          className="text-sm text-tinta-3 hover:text-tinta"
        >
          ← Data Dokter
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">
          {dokter.nama}
        </h1>
        {dokter.tanggal_nonaktif && (
          <p className="mt-1 text-sm text-merah">
            {dokter.tanggal_nonaktif >= kini
              ? `Ditandai resign — hari terakhir praktik ${sebutTanggal(dokter.tanggal_nonaktif)}.`
              : `Sudah resign sejak ${sebutTanggal(dokter.tanggal_nonaktif)}.`}
          </p>
        )}
      </div>

      {/* ---------------- Jadwal tetap ---------------- */}
      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-tinta-3">
          Jadwal tetap
        </h2>

        {berjalan.length === 0 ? (
          <p className="rounded-xl border border-garis bg-permukaan p-4 text-sm text-tinta-3">
            Belum ada sesi praktik yang berlaku.
          </p>
        ) : (
          <div className="overflow-hidden rounded-xl border border-garis bg-permukaan shadow-lembut">
            {berjalan.map((s, i) => (
              <div
                key={s.id}
                className={`flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 ${
                  i > 0 ? "border-t border-garis" : ""
                }`}
              >
                <span className="w-20 shrink-0 text-sm font-medium">
                  {HARI_ISO[s.hari - 1]}
                </span>
                <span className="w-28 shrink-0 text-sm tabular-nums text-tinta-2">
                  {jam(s.jam_mulai)}–{jam(s.jam_selesai)}
                </span>
                <span className="mr-auto text-sm text-tinta-2">
                  {s.jd_poli?.nama ?? "—"}
                </span>
                {s.jenis === "eksekutif" && (
                  <span className="rounded bg-permukaan-2 px-1.5 py-0.5 text-[0.65rem] font-semibold uppercase text-tinta-2">
                    Eksekutif
                  </span>
                )}
                {s.operasi && (
                  <span className="rounded bg-permukaan-2 px-1.5 py-0.5 text-[0.65rem] font-semibold uppercase text-tinta-2">
                    OK
                  </span>
                )}
                {s.berlaku_sampai && (
                  <span className="text-xs text-tinta-3">
                    sampai {s.berlaku_sampai}
                  </span>
                )}
                {bolehUbah && (
                  <form action={hapusSesi}>
                    <input type="hidden" name="sesi_id" value={s.id} />
                    <input type="hidden" name="dokter_id" value={dokter.id} />
                    <button
                      type="submit"
                      className="text-xs text-tinta-3 underline underline-offset-4 hover:text-merah"
                    >
                      Hapus
                    </button>
                  </form>
                )}
              </div>
            ))}
          </div>
        )}

        {berakhir.length > 0 && (
          <details className="text-sm text-tinta-3">
            <summary className="cursor-pointer">
              {berakhir.length} sesi yang masa berlakunya sudah habis
            </summary>
            <ul className="mt-2 flex flex-col gap-1 pl-4">
              {berakhir.map((s) => (
                <li key={s.id} className="tabular-nums">
                  {HARI_ISO[s.hari - 1]} {jam(s.jam_mulai)}–{jam(s.jam_selesai)} ·{" "}
                  {s.jd_poli?.nama} · berakhir {s.berlaku_sampai}
                </li>
              ))}
            </ul>
          </details>
        )}

        {bolehUbah && (
          <details className="rounded-xl border border-garis bg-permukaan p-4 shadow-lembut">
            <summary className="cursor-pointer text-sm font-medium">
              Tambah sesi praktik
            </summary>
            <div className="mt-4">
              <FormSesi
                dokterId={dokter.id}
                daftarPoli={(dataPoli ?? []) as { id: number; nama: string }[]}
              />
            </div>
          </details>
        )}
      </section>

      {/* ---------------- Data dokter ---------------- */}
      {bolehUbah && (
        <section className="flex flex-col gap-3">
          <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-tinta-3">
            Data dokter
          </h2>
          <div className="rounded-xl border border-garis bg-permukaan p-4 shadow-lembut">
            <FormDokter
              awal={{
                id: dokter.id,
                nama: dokter.nama,
                tercantum_di_website: dokter.tercantum_di_website,
                tanggal_mulai_praktik: dokter.tanggal_mulai_praktik,
                catatan: dokter.catatan,
              }}
            />
          </div>
        </section>
      )}

      {/* ---------------- Resign ---------------- */}
      {bolehUbah && (
        <section className="flex flex-col gap-3">
          <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-tinta-3">
            Berhenti praktik
          </h2>
          <div className="rounded-xl border border-garis bg-permukaan p-4 shadow-lembut">
            {sudahLewat || dokter.tanggal_nonaktif ? (
              <form action={aktifkanDokter} className="flex flex-col gap-3">
                <input type="hidden" name="dokter_id" value={dokter.id} />
                <p className="text-sm text-tinta-2">
                  Mengaktifkan kembali akan membuka lagi masa berlaku sesi yang
                  dipotong oleh penandaan resign ini. Sesi yang memang sudah
                  berakhir lebih dulu dibiarkan apa adanya.
                </p>
                <div>
                  <button
                    type="submit"
                    className="rounded-lg bg-hijau px-4 py-2 text-sm font-medium text-white hover:opacity-90"
                  >
                    Aktifkan kembali
                  </button>
                </div>
              </form>
            ) : (
              <FormResign dokterId={dokter.id} />
            )}
          </div>
        </section>
      )}
    </div>
  );
}

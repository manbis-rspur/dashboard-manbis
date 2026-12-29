import Link from "next/link";
import { bolehAkses, wajibAkses } from "@/lib/akses";
import { createClient } from "@/lib/supabase/server";
import { bacaHariBaru, kunciHariBaru } from "@/lib/jadwal-hari";
import { hariIni } from "@/lib/tugas";
import { tanggalPendek } from "@/lib/jadwal";
import {
  fasePerubahan,
  ringkasanPerubahan,
  type Fase,
  type Perubahan,
} from "@/lib/teks-perubahan";
import { TabModul } from "../tab-modul";
import { Centang } from "./centang";
import { SaringanPerubahan } from "./saringan";

type BarisMentah = {
  id: number;
  dokter_id: number;
  jenis: string;
  aksi: string | null;
  mode_tanggal: string;
  tanggal_mulai: string | null;
  tanggal_selesai: string | null;
  tanggal_list: string[] | null;
  jam_mulai_baru: string | null;
  jam_selesai_baru: string | null;
  sumber_info: string | null;
  perlu_video: boolean;
  status: string;
  created_at: string;
  dokter: { nama: string } | null;
  pengganti: { nama: string } | null;
  jd_checklist: { target: string; selesai: boolean }[];
};

const LABEL_JENIS: Record<string, string> = {
  sementara: "Sementara",
  tetap: "Tetap",
  dokter_baru: "Dokter baru",
  resign: "Resign",
};

const LABEL_FASE: Record<Fase, { teks: string; gaya: string }> = {
  akan: { teks: "Akan datang", gaya: "bg-biru-muda text-biru" },
  berlaku: { teks: "Berlaku", gaya: "bg-hijau-muda text-hijau" },
  selesai: { teks: "Selesai", gaya: "bg-permukaan-2 text-tinta-3" },
};

export default async function HalamanDaftarPerubahan({
  searchParams,
}: PageProps<"/jadwal/perubahan">) {
  await wajibAkses("jadwal");

  const sp = await searchParams;
  const ambil = (k: string) => (typeof sp[k] === "string" ? sp[k] : "");
  const status = ambil("status") || "aktif";
  const jenis = ambil("jenis");
  const fase = ambil("fase");
  const poli = ambil("poli");

  const kini = hariIni();
  const supabase = await createClient();

  const [bolehHfis, bolehWeb, bolehUbah] = await Promise.all([
    bolehAkses("jadwal_hfis"),
    bolehAkses("jadwal_web"),
    bolehAkses("jadwal_ubah"),
  ]);

  let kueri = supabase
    .from("jd_perubahan")
    .select(
      "id, dokter_id, jenis, aksi, mode_tanggal, tanggal_mulai, tanggal_selesai, tanggal_list, jam_mulai_baru, jam_selesai_baru, sumber_info, perlu_video, status, created_at, dokter:jd_dokter!jd_perubahan_dokter_id_fkey(nama), pengganti:jd_dokter!jd_perubahan_pengganti_dokter_id_fkey(nama), jd_checklist(target, selesai)",
    )
    // Urutan kedua lewat id bukan hiasan: data migrasi masuk dalam
    // satu perintah, jadi created_at-nya sama persis sampai ke
    // mikrodetik. Tanpa pemutus seri, daftarnya menyusun ulang diri
    // sendiri tiap kali dimuat dan orang kehilangan tempatnya.
    .order("created_at", { ascending: false })
    .order("id", { ascending: false });

  if (status !== "semua") kueri = kueri.eq("status", status);
  if (jenis) kueri = kueri.eq("jenis", jenis);

  const [
    { data: mentah },
    { data: untukRingkasan },
    { data: daftarPoli },
    { data: sesi },
  ] = await Promise.all([
    kueri,
    // Sumber angka ringkasan, sengaja TIDAK ikut disaring.
    //
    // Kotak itu menjawab "berapa yang masih harus saya kerjakan",
    // dan jawaban itu tidak berubah hanya karena layarnya sedang
    // disaring. Sempat ikut saringan, dan akibatnya: menyaring ke
    // "Dibatalkan" membuat kotaknya berbunyi "HFIS sudah selaras"
    // -- lampu hijau palsu untuk orang yang justru sedang mencari
    // pekerjaannya.
    supabase
      .from("jd_perubahan")
      .select(
        "mode_tanggal, tanggal_mulai, tanggal_selesai, tanggal_list, perlu_video, jd_checklist(target, selesai)",
      )
      .eq("status", "aktif"),
    supabase
      .from("jd_poli")
      .select("id, nama")
      .eq("aktif", true)
      .order("urutan"),
    supabase.from("jd_sesi").select("dokter_id, poli_id"),
  ]);

  // Perubahan tidak menyimpan poli -- seorang dokter bisa praktik di
  // lebih dari satu. Jadi saringan poli dijawab lewat sesi dokternya.
  const poliDokter = new Map<number, Set<number>>();
  for (const s of (sesi ?? []) as { dokter_id: number; poli_id: number }[]) {
    const kumpulan = poliDokter.get(s.dokter_id) ?? new Set<number>();
    kumpulan.add(s.poli_id);
    poliDokter.set(s.dokter_id, kumpulan);
  }

  const daftarMentah = (mentah ?? []) as unknown as BarisMentah[];

  // Satu permintaan untuk seluruh halaman, bukan satu per baris:
  // daftar ini memuat 50 perubahan sekaligus.
  const petaHari = await bacaHariBaru(supabase, daftarMentah);

  const semua = daftarMentah.map((b) => {
    const bentuk: Perubahan = {
      jenis: b.jenis as Perubahan["jenis"],
      aksi: b.aksi as Perubahan["aksi"],
      mode_tanggal: b.mode_tanggal as Perubahan["mode_tanggal"],
      tanggal_mulai: b.tanggal_mulai,
      tanggal_selesai: b.tanggal_selesai,
      tanggal_list: b.tanggal_list,
      jam_mulai_baru: b.jam_mulai_baru,
      jam_selesai_baru: b.jam_selesai_baru,
      pengganti_nama: b.pengganti?.nama ?? null,
      hari_baru: petaHari.get(kunciHariBaru(b)) ?? null,
    };
    const centang = (t: string) =>
      b.jd_checklist.find((c) => c.target === t)?.selesai ?? false;
    return {
      ...b,
      bentuk,
      fase: fasePerubahan(bentuk, kini),
      ringkas: ringkasanPerubahan(bentuk),
      hfis: centang("hfis"),
      website: centang("website"),
      video: centang("video"),
    };
  });

  const baris = semua.filter(
    (b) =>
      (!fase || b.fase === fase) &&
      (!poli || poliDokter.get(b.dokter_id)?.has(Number(poli))),
  );

  // Yang dihitung hanya perubahan aktif yang belum lewat.
  // Perubahan bulan lalu yang tak pernah dicentang memang
  // tertinggal, tetapi memasukkannya ke angka ini membuat angkanya
  // tak pernah bisa nol -- dan angka yang tak pernah nol berhenti
  // dibaca orang dalam seminggu.
  type BarisRingkas = {
    mode_tanggal: string;
    tanggal_mulai: string | null;
    tanggal_selesai: string | null;
    tanggal_list: string[] | null;
    perlu_video: boolean;
    jd_checklist: { target: string; selesai: boolean }[];
  };

  const perluDikerjakan = ((untukRingkasan ?? []) as unknown as BarisRingkas[])
    .filter(
      (b) =>
        fasePerubahan(
          {
            jenis: "sementara",
            aksi: null,
            mode_tanggal: b.mode_tanggal as Perubahan["mode_tanggal"],
            tanggal_mulai: b.tanggal_mulai,
            tanggal_selesai: b.tanggal_selesai,
            tanggal_list: b.tanggal_list,
            jam_mulai_baru: null,
            jam_selesai_baru: null,
            pengganti_nama: null,
            // Yang dipakai di sini cuma fasePerubahan, yang hanya
            // membaca tanggalnya. Sisanya sengaja kosong, bukan
            // terlupa.
            hari_baru: null,
          },
          kini,
        ) !== "selesai",
    )
    .map((b) => ({
      perlu_video: b.perlu_video,
      sudah: (t: string) =>
        b.jd_checklist.find((c) => c.target === t)?.selesai ?? false,
    }));

  const sisaHfis = perluDikerjakan.filter((b) => !b.sudah("hfis")).length;
  const sisaWeb = perluDikerjakan.filter((b) => !b.sudah("website")).length;
  const sisaVideo = perluDikerjakan.filter(
    (b) => b.perlu_video && !b.sudah("video"),
  ).length;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Daftar Perubahan
          </h1>
          <p className="mt-1 text-tinta-2">
            Semua perubahan jadwal yang pernah dicatat, beserta kemajuannya.
          </p>
        </div>
        {bolehUbah && (
          <Link
            href="/jadwal/perubahan/baru"
            className="rounded-lg bg-hijau px-4 py-2 text-sm font-medium text-white hover:opacity-90"
          >
            Catat perubahan
          </Link>
        )}
      </div>

      <TabModul aktif="perubahan" />

      {(bolehHfis || bolehWeb) && (
        <div className="flex flex-wrap gap-3">
          {bolehHfis && (
            <KotakSisa
              jumlah={sisaHfis}
              label="belum diperbarui di HFIS"
              kosong="HFIS sudah selaras dengan dashboard."
            />
          )}
          {bolehWeb && (
            <>
              <KotakSisa
                jumlah={sisaWeb}
                label="belum masuk website"
                kosong="Website sudah selaras."
              />
              <KotakSisa
                jumlah={sisaVideo}
                label="belum masuk video TV"
                kosong="Video TV sudah selaras."
              />
            </>
          )}
        </div>
      )}

      <SaringanPerubahan
        status={status}
        jenis={jenis}
        fase={fase}
        poli={poli}
        daftarPoli={(daftarPoli ?? []) as { id: number; nama: string }[]}
      />

      {baris.length === 0 ? (
        <p className="rounded-xl border border-garis bg-permukaan px-4 py-8 text-center text-tinta-3 shadow-lembut">
          Tidak ada perubahan yang cocok dengan saringan ini.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-garis bg-permukaan shadow-lembut">
          <table className="w-full min-w-[46rem] text-sm">
            <thead>
              <tr className="border-b border-garis text-left text-xs uppercase tracking-[0.1em] text-tinta-3">
                <th className="px-4 py-2.5 font-semibold">
                  Dokter &amp; perubahan
                </th>
                <th className="px-3 py-2.5 font-semibold">Jenis</th>
                <th className="px-3 py-2.5 font-semibold">Keadaan</th>
                <th className="px-3 py-2.5 text-center font-semibold">HFIS</th>
                <th className="px-3 py-2.5 text-center font-semibold">Web</th>
                <th className="px-3 py-2.5 text-center font-semibold">Video</th>
                <th className="px-3 py-2.5 font-semibold">Dicatat</th>
              </tr>
            </thead>
            <tbody>
              {baris.map((b) => {
                const dibatalkan = b.status === "dibatalkan";
                return (
                  <tr
                    key={b.id}
                    className={`border-t border-garis align-top ${
                      dibatalkan ? "opacity-55" : ""
                    }`}
                  >
                    <td className="px-4 py-2.5">
                      <Link
                        href={`/jadwal/perubahan/${b.id}`}
                        className="font-medium hover:underline"
                      >
                        {b.dokter?.nama ?? "—"}
                      </Link>
                      <span
                        className={`block text-tinta-3 ${dibatalkan ? "line-through" : ""}`}
                      >
                        {b.ringkas}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-tinta-2">
                      {LABEL_JENIS[b.jenis] ?? b.jenis}
                    </td>
                    <td className="px-3 py-2.5">
                      {dibatalkan ? (
                        <span className="rounded bg-merah/10 px-2 py-0.5 text-xs font-medium text-merah">
                          Dibatalkan
                        </span>
                      ) : (
                        <span
                          className={`rounded px-2 py-0.5 text-xs font-medium ${LABEL_FASE[b.fase].gaya}`}
                        >
                          {LABEL_FASE[b.fase].teks}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <Centang
                        perubahanId={b.id}
                        target="hfis"
                        selesai={b.hfis}
                        boleh={bolehHfis && !dibatalkan}
                        judul="Sudah diperbarui di HFIS / Mobile JKN"
                      />
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <Centang
                        perubahanId={b.id}
                        target="website"
                        selesai={b.website}
                        boleh={bolehWeb && !dibatalkan}
                        judul="Sudah diperbarui di website"
                      />
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      {b.perlu_video ? (
                        <Centang
                          perubahanId={b.id}
                          target="video"
                          selesai={b.video}
                          boleh={bolehWeb && !dibatalkan}
                          judul="Sudah masuk video TV"
                        />
                      ) : (
                        <span
                          className="text-tinta-3"
                          title="Tidak perlu masuk video TV"
                        >
                          –
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-tinta-3">
                      {tanggalPendek(b.created_at.slice(0, 10))}
                      {b.sumber_info && (
                        <span className="block text-xs">
                          dari {b.sumber_info}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function KotakSisa({
  jumlah,
  label,
  kosong,
}: {
  jumlah: number;
  label: string;
  kosong: string;
}) {
  if (jumlah === 0) {
    return (
      <p className="rounded-xl border border-garis bg-hijau-muda/40 px-4 py-3 text-sm text-hijau">
        {kosong}
      </p>
    );
  }
  return (
    <p className="rounded-xl border border-garis bg-permukaan px-4 py-3 text-sm shadow-lembut">
      <span className="text-xl font-semibold text-oker">{jumlah}</span>{" "}
      <span className="text-tinta-2">perubahan {label}</span>
    </p>
  );
}

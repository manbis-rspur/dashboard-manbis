"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { kecilkanLogo, kecilkanKop } from "@/lib/kecilkan-logo";
import { simpanIdentitas, hapusKop } from "@/lib/identitas-actions";

const MAKS_ASLI = 10 * 1024 * 1024;

export function FormIdentitas({
  logoAwal,
  warnaAwal,
  alamatAwal,
  kopAwal,
}: {
  logoAwal: string | null;
  warnaAwal: string | null;
  alamatAwal: string | null;
  kopAwal: string | null;
}) {
  const router = useRouter();
  const berkasRef = useRef<HTMLInputElement>(null);
  const kopRef = useRef<HTMLInputElement>(null);
  const [kop, setKop] = useState(kopAwal);

  const [logo, setLogo] = useState(logoAwal);
  const [alamat, setAlamat] = useState(alamatAwal ?? "");
  const [pesan, setPesan] = useState<string | null>(null);
  const [galat, setGalat] = useState<string | null>(null);
  const [sibuk, setSibuk] = useState(false);

  async function pilih(berkas: File) {
    setGalat(null);
    setPesan(null);

    if (berkas.size > MAKS_ASLI) {
      setGalat("Berkasnya terlalu besar. Maksimal 10 MB.");
      return;
    }

    setSibuk(true);
    try {
      const kecil = await kecilkanLogo(berkas);
      const db = createClient();
      const jalur = `logo/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.png`;

      const { error } = await db.storage.from("publik").upload(jalur, kecil, {
        contentType: "image/png",
        upsert: false,
      });

      if (error) {
        setGalat("Gagal mengunggah: " + error.message);
        return;
      }

      const { data } = db.storage.from("publik").getPublicUrl(jalur);
      setLogo(data.publicUrl);

      // Warna aplikasi tidak lagi ikut berubah mengikuti logo:
      // paletnya sekarang tetap. Nilai lamanya diteruskan apa adanya
      // supaya tidak terhapus dari basis data.
      const h = await simpanIdentitas(data.publicUrl, warnaAwal);
      if (h.ok) {
        setPesan("Logo tersimpan.");
        router.refresh();
      } else {
        setGalat(h.pesan);
      }
    } catch (e) {
      setGalat(e instanceof Error ? e.message : "Gagal mengolah gambar.");
    } finally {
      setSibuk(false);
      if (berkasRef.current) berkasRef.current.value = "";
    }
  }

  async function pilihKop(berkas: File) {
    setGalat(null);
    setPesan(null);

    if (berkas.size > 10 * 1024 * 1024) {
      setGalat("Berkasnya terlalu besar. Maksimal 10 MB.");
      return;
    }

    setSibuk(true);
    try {
      const kecil = await kecilkanKop(berkas);
      const db = createClient();
      const jalur = `kop/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.png`;

      const { error } = await db.storage.from("publik").upload(jalur, kecil, {
        contentType: "image/png",
        upsert: false,
      });

      if (error) {
        setGalat("Gagal mengunggah: " + error.message);
        return;
      }

      const { data } = db.storage.from("publik").getPublicUrl(jalur);
      const h = await simpanIdentitas(logo, warnaAwal, alamat, data.publicUrl);

      if (h.ok) {
        setKop(data.publicUrl);
        setPesan("Kop surat tersimpan. Dokumen cetak sekarang memakai kop ini.");
        router.refresh();
      } else {
        setGalat(h.pesan);
      }
    } catch (e) {
      setGalat(e instanceof Error ? e.message : "Gagal mengolah gambar.");
    } finally {
      setSibuk(false);
      if (kopRef.current) kopRef.current.value = "";
    }
  }

  async function buangKop() {
    setSibuk(true);
    setGalat(null);
    setPesan(null);

    const h = await hapusKop();
    if (h.ok) {
      setKop(null);
      setPesan(h.pesan);
      router.refresh();
    } else {
      setGalat(h.pesan);
    }
    setSibuk(false);
  }

  async function buangLogo() {
    setSibuk(true);
    const h = await simpanIdentitas(null, warnaAwal);
    if (h.ok) {
      setLogo(null);
      setPesan("Logo dihapus.");
      router.refresh();
    } else {
      setGalat(h.pesan);
    }
    setSibuk(false);
  }

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-4">
        <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-tinta-3">
          Logo
        </h2>

        <div className="flex flex-wrap items-center gap-5">
          <div className="flex h-24 w-24 items-center justify-center rounded-lg border border-garis bg-permukaan p-2">
            {logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logo} alt="Logo RSPUR" className="max-h-full max-w-full object-contain" />
            ) : (
              <span className="text-xs text-tinta-3">Belum ada</span>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={sibuk}
                onClick={() => berkasRef.current?.click()}
                className="rounded-lg bg-navy px-4 py-2 text-sm font-medium text-white hover:bg-navy-tua disabled:opacity-60"
              >
                {sibuk ? "Memproses…" : logo ? "Ganti logo" : "Unggah logo"}
              </button>
              {logo && (
                <button
                  type="button"
                  disabled={sibuk}
                  onClick={buangLogo}
                  className="rounded-lg border border-garis px-4 py-2 text-sm font-medium text-tinta-2 hover:bg-permukaan-2 disabled:opacity-60"
                >
                  Hapus logo
                </button>
              )}
            </div>
            <p className="text-xs text-tinta-3">
              PNG dengan latar tembus pandang paling bagus. Maksimal 10 MB.
            </p>
          </div>
        </div>

        <input
          ref={berkasRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const b = e.target.files?.[0];
            if (b) pilih(b);
          }}
        />
      </section>

      <section className="flex flex-col gap-4 border-t border-garis pt-8">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-tinta-3">
            Kop surat untuk dokumen cetak
          </h2>
          <p className="mt-1 text-sm text-tinta-2">
            Kalau kop surat resmi sudah ada dalam bentuk gambar, unggah di sini
            dan dipakai apa adanya — paling tepat, karena tidak perlu disusun
            ulang. Selama kop ini terpasang, logo dan alamat di bawah tidak
            dipakai pada dokumen cetak.
          </p>
        </div>

        <div className="rounded-lg border border-garis bg-permukaan p-3">
          {kop ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={kop} alt="Kop surat" className="w-full" />
          ) : (
            <p className="py-6 text-center text-sm text-tinta-3">
              Belum ada kop surat
            </p>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={sibuk}
            onClick={() => kopRef.current?.click()}
            className="rounded-lg bg-navy px-4 py-2 text-sm font-medium text-white hover:bg-navy-tua disabled:opacity-60"
          >
            {sibuk ? "Memproses…" : kop ? "Ganti kop surat" : "Unggah kop surat"}
          </button>
          {kop && (
            <button
              type="button"
              disabled={sibuk}
              onClick={buangKop}
              className="rounded-lg border border-garis px-4 py-2 text-sm font-medium text-tinta-2 hover:bg-permukaan-2 disabled:opacity-60"
            >
              Hapus kop
            </button>
          )}
        </div>

        <p className="text-xs text-tinta-3">
          PNG selebar kop surat aslinya. Maksimal 10 MB.
        </p>

        <input
          ref={kopRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const b = e.target.files?.[0];
            if (b) pilihKop(b);
          }}
        />
      </section>

      <section className="flex flex-col gap-4 border-t border-garis pt-8">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-tinta-3">
            Alamat pada kop dokumen
          </h2>
          <p className="mt-1 text-sm text-tinta-2">
            Hanya dipakai kalau kop surat di atas belum diunggah. Muncul di
            kanan atas dokumen cetak, di seberang logo. Pindah baris akan ikut
            tercetak.
          </p>
        </div>

        <textarea
          value={alamat}
          onChange={(e) => setAlamat(e.target.value)}
          rows={4}
          placeholder={"Jalan ...\nKecamatan ..., Kota ...\nTelp ... · Email ..."}
          className="w-full rounded-lg border border-garis bg-permukaan px-3 py-2 text-sm outline-none focus:border-navy focus:ring-2 focus:ring-navy-muda"
        />

        <button
          type="button"
          disabled={sibuk}
          onClick={async () => {
            setSibuk(true);
            setGalat(null);
            setPesan(null);
            const h = await simpanIdentitas(logo, warnaAwal, alamat);
            if (h.ok) {
              setPesan("Alamat kop tersimpan.");
              router.refresh();
            } else {
              setGalat(h.pesan);
            }
            setSibuk(false);
          }}
          className="w-fit rounded-lg bg-navy px-4 py-2 text-sm font-medium text-white hover:bg-navy-tua disabled:opacity-60"
        >
          Simpan alamat
        </button>
      </section>

      {pesan && <p className="text-sm text-hijau">{pesan}</p>}
      {galat && <p className="text-sm text-merah">{galat}</p>}
    </div>
  );
}

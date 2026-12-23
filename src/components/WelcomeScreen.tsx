import { useState } from 'react';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import { BrandMark } from './BrandMark';
import { PWAInstallButton } from './PWAInstallButton';

interface WelcomeScreenProps {
  onSignIn: () => Promise<void>;
  error: string | null;
}

const WELCOME_HERO_IMG = '/src/assets/images/brand_welcome_hero_1798031629734.jpg';

export function WelcomeScreen({ onSignIn, error }: WelcomeScreenProps) {
  const [loading, setLoading] = useState(false);

  const handleLogin = async () => {
    setLoading(true);
    try {
      await onSignIn();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F9FA] dark:bg-[#0D0D0F] text-[#111111] dark:text-neutral-100">
      {/* Clean 3-zone top bar */}
      <header className="w-full max-w-[1440px] mx-auto px-6 md:px-10 h-16 flex items-center justify-between gap-8 border-b border-neutral-200 dark:border-neutral-800">
        <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
          <BrandMark size={26} />
          <span className="text-base font-bold tracking-tight">UANG KAS</span>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <PWAInstallButton compact />
          <button
            type="button"
            onClick={handleLogin}
            disabled={loading}
            className="px-4 py-2 text-xs font-medium text-white bg-[#6D001A] hover:bg-[#520014] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {loading ? 'Memproses...' : 'Masuk'}
          </button>
        </div>
      </header>

      {/* Main split hero */}
      <main className="flex-1 w-full max-w-[1440px] mx-auto px-6 md:px-10 py-10 lg:py-16 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-xs font-medium text-[#6D001A] dark:text-rose-400">
              Manajemen Keuangan Pribadi · Rupiah (IDR)
            </p>
            <h1 className="mt-4 text-[clamp(2.25rem,4vw,3.5rem)] font-bold tracking-tight leading-[1.1] text-[#111111] dark:text-white [text-wrap:balance]">
              Kejelasan arus kas dan tabungan yang realistis.
            </h1>
            <p className="mt-5 text-[15px] md:text-base text-neutral-600 dark:text-neutral-400 leading-relaxed max-w-[58ch]">
              Catat pemasukan, pengeluaran, dan transfer antar dompet secara akurat dengan bilangan bulat Rupiah. Susun anggaran, hitung batas belanja harian aman, dan dapatkan analisis cerdas berbasis data nyata Anda.
            </p>

            {error && (
              <div className="mt-6 rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
                {error}
              </div>
            )}

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={handleLogin}
                disabled={loading}
                className="inline-flex items-center gap-2.5 px-6 py-3 text-sm font-medium text-white bg-[#6D001A] hover:bg-[#520014] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {loading ? 'Menghubungkan akun...' : 'Masuk dengan Google'}
                <ArrowRight className="w-4 h-4" />
              </button>
              <span className="inline-flex items-center gap-1.5 text-xs text-neutral-500 dark:text-neutral-400">
                <ShieldCheck className="w-4 h-4 text-[#16A34A]" />
                Saldo awal Rp0 · Tanpa data fiktif
              </span>
            </div>

            <div className="mt-12 pt-8 border-t border-neutral-200 dark:border-neutral-800 grid grid-cols-1 sm:grid-cols-3 gap-6">
              <div>
                <h2 className="text-sm font-semibold text-[#111111] dark:text-neutral-100">
                  Buku Besar Akurat
                </h2>
                <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
                  Transfer internal dan saldo awal tidak menggelembungkan laporan pemasukan.
                </p>
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[#111111] dark:text-neutral-100">
                  Tabungan Cerdas
                </h2>
                <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
                  Strategi alokasi, dana darurat, dan simulasi berdasarkan arus kas bersih aktual.
                </p>
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[#111111] dark:text-neutral-100">
                  Asisten & OCR Struk
                </h2>
                <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
                  Catat lewat bahasa alami atau foto struk dengan konfirmasi penuh sebelum disimpan.
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 flex">
            <div className="relative w-full min-h-[300px] lg:min-h-[480px] rounded-xl overflow-hidden border border-neutral-200 dark:border-neutral-800 bg-neutral-100 dark:bg-neutral-900">
              <img
                src={WELCOME_HERO_IMG}
                alt="Meja perencanaan keuangan pribadi UANG KAS bernuansa burgundy dan batu travertine"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent flex items-end p-6 md:p-8">
                <div className="text-white">
                  <p className="text-xs text-white/80">
                    Prinsip UANG KAS · Asia/Jakarta
                  </p>
                  <p className="mt-1.5 text-lg font-semibold leading-snug max-w-md">
                    Disiplin finansial dimulai dari satu catatan yang jujur.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      <footer className="w-full max-w-[1440px] mx-auto px-6 md:px-10 py-6 border-t border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-4 text-xs text-neutral-500 dark:text-neutral-400">
        <span>UANG KAS · Platform Keuangan Pribadi</span>
        <span>Dikembangkan oleh ABI</span>
      </footer>
    </div>
  );
}

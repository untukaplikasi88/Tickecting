import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  CameraOff,
  Database,
  Package,
  Printer,
  QrCode,
  RefreshCw,
  Search,
  Wrench,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getConditionTextClass, resolveAssetDisplayPhoto } from '../lib/assetPresets';
import { formatDateTimeID } from '../lib/exportUtils';
import { ASSET_CONDITIONS, type Asset, type AssetCondition } from '../types';
import { extractAssetCodeFromInput } from '../lib/assetUrl';
import {
  AssetQRLabelModal,
  AssetQRPreview,
  getAssetQRValue,
} from './AssetQRLabelModal';
import { LightboxModal, type LightboxItem } from './LightboxModal';

interface ScanAssetViewProps {
  onReportAssetIssue: (asset: Asset) => void;
  onSelectTicket: (ticketId: string) => void;
  onOpenAssets: () => void;
}

const READER_ELEMENT_ID = 'it-ops-qr-reader';

const SUPPORTED_FORMATS = [
  Html5QrcodeSupportedFormats.QR_CODE,
  Html5QrcodeSupportedFormats.CODE_128,
  Html5QrcodeSupportedFormats.CODE_39,
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.EAN_8,
  Html5QrcodeSupportedFormats.UPC_A,
  Html5QrcodeSupportedFormats.ITF,
];

export const ScanAssetView: React.FC<ScanAssetViewProps> = ({
  onReportAssetIssue,
  onSelectTicket,
  onOpenAssets,
}) => {
  const {
    assets,
    tickets,
    can,
    connectionMode,
    assetsSchemaReady,
    findAssetByCode,
    changeAssetCondition,
    setActiveTab,
    pushToast,
  } = useApp();

  const [scanning, setScanning] = useState(false);
  const [startingCamera, setStartingCamera] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [manualCode, setManualCode] = useState('');
  const [lastScannedCode, setLastScannedCode] = useState('');
  const [matchedAssetId, setMatchedAssetId] = useState<string | null>(null);
  const [notFoundCode, setNotFoundCode] = useState<string | null>(null);
  const [updatingCondition, setUpdatingCondition] = useState(false);
  const [qrAsset, setQrAsset] = useState<Asset | null>(null);
  const [lightboxItems, setLightboxItems] = useState<LightboxItem[]>([]);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const isRunningRef = useRef(false);
  const handlingScanRef = useRef(false);

  const stopCamera = useCallback(async () => {
    const instance = scannerRef.current;
    if (!instance) {
      setScanning(false);
      isRunningRef.current = false;
      return;
    }
    try {
      if (isRunningRef.current) {
        await instance.stop();
      }
    } catch {
      // Ignore stop errors when camera was already released.
    }
    try {
      instance.clear();
    } catch {
      // Ignore clear errors.
    }
    scannerRef.current = null;
    isRunningRef.current = false;
    setScanning(false);
  }, []);

  useEffect(() => {
    return () => {
      void stopCamera();
    };
  }, [stopCamera]);

  const handleLookupCode = useCallback(
    (rawCode: string, fromCamera = false) => {
      const cleaned = extractAssetCodeFromInput(rawCode);
      if (!cleaned) return;
      setLastScannedCode(cleaned);
      setManualCode(cleaned);

      const found = findAssetByCode(cleaned);
      if (found) {
        setMatchedAssetId(found.id);
        setNotFoundCode(null);
        pushToast(
          'success',
          `${fromCamera ? 'QR/Barcode terbaca' : 'Aset ditemukan'}: ${found.asset_code} (${found.name})`
        );
      } else {
        setMatchedAssetId(null);
        setNotFoundCode(cleaned);
        pushToast('error', `Aset dengan kode "${cleaned}" tidak ditemukan.`);
      }
    },
    [findAssetByCode, pushToast]
  );

  const startCamera = useCallback(async () => {
    setCameraError('');
    setNotFoundCode(null);
    setStartingCamera(true);
    handlingScanRef.current = false;

    try {
      await stopCamera();

      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setCameraError(
          'Browser atau perangkat ini tidak mendukung akses kamera. Gunakan input kode aset manual di bawah.'
        );
        return;
      }

      const instance = new Html5Qrcode(READER_ELEMENT_ID, {
        formatsToSupport: SUPPORTED_FORMATS,
        verbose: false,
      });
      scannerRef.current = instance;

      const onSuccess = (decodedText: string) => {
        if (handlingScanRef.current) return;
        handlingScanRef.current = true;
        void (async () => {
          await stopCamera();
          handleLookupCode(decodedText, true);
        })();
      };

      const scanConfig = {
        fps: 10,
        qrbox: (viewfinderWidth: number, viewfinderHeight: number) => {
          const minEdge = Math.min(viewfinderWidth, viewfinderHeight);
          const size = Math.max(180, Math.min(280, Math.floor(minEdge * 0.72)));
          return { width: size, height: size };
        },
        aspectRatio: 4 / 3,
      };

      try {
        await instance.start({ facingMode: 'environment' }, scanConfig, onSuccess, () => {});
      } catch {
        const cameras = await Html5Qrcode.getCameras();
        if (!cameras || cameras.length === 0) {
          throw new Error('NO_CAMERA');
        }
        const preferred =
          cameras.find((c) => /back|rear|belakang|environment/i.test(c.label)) || cameras[0];
        await instance.start(preferred.id, scanConfig, onSuccess, () => {});
      }

      isRunningRef.current = true;
      setScanning(true);
    } catch (err) {
      await stopCamera();
      const message = err instanceof Error ? err.message : '';
      if (/NotAllowed|Permission|denied/i.test(message)) {
        setCameraError(
          'Izin kamera ditolak oleh browser. Aktifkan izin kamera pada ikon gembok/alamat browser, atau ketik kode aset secara manual.'
        );
      } else if (message === 'NO_CAMERA' || /NotFound|no device/i.test(message)) {
        setCameraError(
          'Kamera tidak terdeteksi pada perangkat ini. Silakan ketik kode aset atau S/N secara manual.'
        );
      } else {
        setCameraError(
          'Kamera tidak dapat dibuka (pastikan halaman diakses via HTTPS / izin kamera aktif). Gunakan input manual di samping.'
        );
      }
    } finally {
      setStartingCamera(false);
    }
  }, [handleLookupCode, stopCamera]);

  const matchedAsset = useMemo(
    () => (matchedAssetId ? assets.find((a) => a.id === matchedAssetId) || null : null),
    [assets, matchedAssetId]
  );

  const recentTickets = useMemo(() => {
    if (!matchedAsset) return [];
    return tickets
      .filter((t) => t.asset_id === matchedAsset.id)
      .slice(0, 3);
  }, [matchedAsset, tickets]);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCode.trim()) {
      pushToast('info', 'Masukkan kode aset atau nomor seri (S/N) terlebih dahulu.');
      return;
    }
    void stopCamera();
    handleLookupCode(manualCode, false);
  };

  const handleConditionChange = async (next: AssetCondition) => {
    if (!matchedAsset || next === matchedAsset.condition) return;
    setUpdatingCondition(true);
    try {
      await changeAssetCondition(matchedAsset, next);
    } finally {
      setUpdatingCondition(false);
    }
  };

  const handleResetScan = () => {
    setMatchedAssetId(null);
    setNotFoundCode(null);
    setLastScannedCode('');
    setManualCode('');
  };

  const canCreateTicket = can('quick_log', 'create');
  const canEditAsset = can('assets', 'edit');

  return (
    <div className="space-y-5">
      {connectionMode === 'supabase' && !assetsSchemaReady && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 text-xs text-amber-900 dark:text-amber-200">
          <div className="flex items-start gap-2.5">
            <Database className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold">
                Tabel Aset Supabase belum terpasang (data masih lokal)
              </div>
              <p className="mt-0.5 text-amber-800/90 dark:text-amber-200/90">
                Jalankan skrip <strong>Migrasi 002 (002_assets_module.sql)</strong> di Supabase SQL
                Editor agar daftar aset dan foto tersinkron lintas perangkat.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className="min-h-[34px] px-3 rounded-lg bg-amber-700 hover:bg-amber-800 text-white font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            Buka SQL Migrasi 002
          </button>
        </div>
      )}

      {/* Scanner & Manual Input Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Real-time QR / Barcode Camera */}
        <section className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <QrCode className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>Pindai QR Code &amp; Barcode</span>
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Cocokkan <strong>Serial Number (S/N)</strong> maupun <strong>Kode Aset</strong> (QR, Code128, EAN).
              </p>
            </div>

            <div className="flex items-center gap-2">
              {!scanning ? (
                <button
                  type="button"
                  onClick={() => void startCamera()}
                  disabled={startingCamera}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  <span>{startingCamera ? 'Membuka...' : 'Mulai Kamera'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void stopCamera()}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                >
                  <CameraOff className="w-4 h-4" />
                  <span>Hentikan</span>
                </button>
              )}
            </div>
          </div>

          <div className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950 min-h-[260px] flex items-center justify-center">
            <div id={READER_ELEMENT_ID} className="w-full" />
            {!scanning && !startingCamera && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6 bg-slate-900/95 text-slate-300 space-y-3">
                <div className="w-14 h-14 rounded-2xl bg-slate-800 border border-slate-700 flex items-center justify-center">
                  <QrCode className="w-7 h-7 text-blue-400" />
                </div>
                <div className="space-y-1 max-w-xs">
                  <p className="text-xs font-semibold text-white">
                    Kamera Siap Digunakan
                  </p>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    Klik <strong>Mulai Kamera</strong> lalu arahkan ke stiker QR atau barcode pada
                    perangkat fisik.
                  </p>
                </div>
              </div>
            )}
            {startingCamera && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/90 text-slate-200 text-xs gap-2">
                <RefreshCw className="w-5 h-5 animate-spin text-blue-400" />
                <span>Meminta akses kamera...</span>
              </div>
            )}
          </div>

          {cameraError && (
            <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{cameraError}</span>
            </div>
          )}
        </section>

        {/* Right: Manual Code Fallback & Quick Picks */}
        <section className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 flex flex-col gap-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Search className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>Input Kode Aset Manual</span>
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Gunakan jika kamera diblokir atau stiker barcode tergores. Bisa memakai scanner USB.
            </p>
          </div>

          <form onSubmit={handleManualSubmit} className="space-y-3">
            <div>
              <label
                htmlFor="manual-asset-code"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Kode Aset atau Serial Number (S/N)
              </label>
              <input
                id="manual-asset-code"
                type="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="Contoh: AST-PRN-001"
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-slate-100"
              />
            </div>

            <button
              type="submit"
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              <Search className="w-4 h-4" />
              <span>Cari Aset</span>
            </button>
          </form>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5 flex-1">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Aset Terdaftar ({assets.length})
              </span>
              <button
                type="button"
                onClick={onOpenAssets}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
              >
                <span>Semua Aset</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>

            {assets.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Belum ada aset tercatat. Tambahkan dulu melalui menu Manajemen Aset.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-1.5 max-h-56 overflow-y-auto pr-1">
                {assets.slice(0, 6).map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => {
                      void stopCamera();
                      handleLookupCode(a.asset_code, false);
                    }}
                    className="w-full text-left px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="font-mono text-xs font-bold text-slate-900 dark:text-slate-100">
                        {a.asset_code}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {a.name} · {a.division_location || a.category}
                      </div>
                    </div>
                    <span className={`text-[11px] font-semibold shrink-0 ${getConditionTextClass(a.condition)}`}>
                      {a.condition}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Not Found Notice */}
      {notFoundCode && (
        <section className="rounded-2xl border border-red-200 dark:border-red-900/70 bg-red-50/70 dark:bg-red-950/30 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-bold text-red-900 dark:text-red-200">
                Aset tidak ditemukan
              </h3>
              <p className="mt-0.5 text-xs text-red-800/90 dark:text-red-200/80">
                Kode <span className="font-mono font-bold">{notFoundCode}</span> belum terdaftar di
                database master aset. Pastikan stiker benar atau tambahkan unit baru.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleResetScan}
              className="min-h-[38px] px-3.5 rounded-xl border border-red-300 dark:border-red-800 text-xs font-semibold text-red-800 dark:text-red-200 hover:bg-red-100 dark:hover:bg-red-900/40 whitespace-nowrap cursor-pointer"
            >
              Ulangi Scan
            </button>
            <button
              type="button"
              onClick={onOpenAssets}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-red-700 hover:bg-red-800 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
            >
              <Package className="w-3.5 h-3.5" />
              <span>Buka Master Aset</span>
            </button>
          </div>
        </section>
      )}

      {/* Matched Asset Result Card */}
      {matchedAsset && (
        <section
          aria-label="Detail aset hasil pemindaian"
          className="rounded-2xl border-2 border-blue-500/60 dark:border-blue-500/50 bg-white dark:bg-slate-900 overflow-hidden shadow-sm"
        >
          <div className="px-5 py-3.5 bg-blue-50 dark:bg-blue-950/40 border-b border-blue-100 dark:border-blue-900/60 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-blue-900 dark:text-blue-200">
                Hasil Pemindaian
              </span>
              {lastScannedCode && (
                <span className="font-mono text-[11px] text-blue-700 dark:text-blue-300">
                  ({lastScannedCode})
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                handleResetScan();
                void startCamera();
              }}
              className="min-h-[32px] inline-flex items-center gap-1 px-3 rounded-lg bg-white dark:bg-slate-800 border border-blue-200 dark:border-blue-800 text-[11px] font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-slate-700 whitespace-nowrap cursor-pointer"
            >
              <QrCode className="w-3.5 h-3.5" />
              <span>Scan Aset Lain</span>
            </button>
          </div>

          <div className="p-5 grid grid-cols-1 md:grid-cols-12 gap-5">
            {/* Photo & QR side-by-side */}
            <div className="md:col-span-4 grid grid-cols-2 md:grid-cols-2 gap-2.5 content-start">
              <button
                type="button"
                onClick={() => {
                  setLightboxItems([
                    {
                      id: `scan-photo-${matchedAsset.id}`,
                      url: resolveAssetDisplayPhoto(matchedAsset),
                      file_name: `${matchedAsset.asset_code} · ${matchedAsset.name}`,
                      attachment_type: 'Foto Aset',
                    },
                  ]);
                  setLightboxIdx(0);
                }}
                aria-label="Perbesar foto aset"
                className="aspect-square rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 cursor-pointer"
              >
                <img
                  src={resolveAssetDisplayPhoto(matchedAsset)}
                  alt={matchedAsset.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </button>
              <AssetQRPreview
                value={getAssetQRValue(matchedAsset)}
                size={150}
                className="w-full aspect-square"
                onClick={(url) => {
                  setLightboxItems([
                    {
                      id: `scan-qr-${matchedAsset.id}`,
                      url,
                      file_name: `${matchedAsset.asset_code}${matchedAsset.serial_number ? ` · S/N: ${matchedAsset.serial_number}` : ''}`,
                      attachment_type: 'Label QR',
                    },
                  ]);
                  setLightboxIdx(0);
                }}
              />
              <div className="col-span-2 text-center font-mono text-[10px] text-slate-500 dark:text-slate-400 truncate">
                {matchedAsset.asset_code} · S/N: {matchedAsset.serial_number || '-'}
              </div>
            </div>

            {/* Specs & Quick Actions */}
            <div className="md:col-span-8 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-mono text-sm font-bold text-blue-700 dark:text-blue-400">
                      {matchedAsset.asset_code}
                    </div>
                    <h3 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-50 leading-snug">
                      {matchedAsset.name}
                    </h3>
                  </div>
                  <span className={`text-sm font-bold ${getConditionTextClass(matchedAsset.condition)}`}>
                    {matchedAsset.condition}
                  </span>
                </div>

                <dl className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div>
                    <dt className="text-slate-500 dark:text-slate-400">Kategori</dt>
                    <dd className="mt-0.5 font-semibold text-slate-900 dark:text-slate-100">
                      {matchedAsset.category}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 dark:text-slate-400">Serial Number (S/N)</dt>
                    <dd className="mt-0.5 font-mono font-semibold text-slate-900 dark:text-slate-100 break-all">
                      {matchedAsset.serial_number || '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 dark:text-slate-400">Divisi / Lokasi</dt>
                    <dd className="mt-0.5 font-semibold text-slate-900 dark:text-slate-100">
                      {matchedAsset.division_location || '—'}
                    </dd>
                  </div>
                </dl>

                {matchedAsset.notes && (
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {matchedAsset.notes}
                  </p>
                )}
              </div>

              {/* 3 Required Quick Actions */}
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {canCreateTicket && (
                  <button
                    type="button"
                    onClick={() => onReportAssetIssue(matchedAsset)}
                    className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Wrench className="w-4 h-4 shrink-0" />
                    <span>Catat Gangguan Aset Ini</span>
                  </button>
                )}

                <label className="flex flex-col justify-center min-h-[44px]">
                  <span className="sr-only">Ubah Kondisi</span>
                  <select
                    aria-label="Ubah Kondisi Aset"
                    value={matchedAsset.condition}
                    disabled={!canEditAsset || updatingCondition}
                    onChange={(e) => void handleConditionChange(e.target.value as AssetCondition)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-slate-100 disabled:opacity-60"
                  >
                    {ASSET_CONDITIONS.map((c) => (
                      <option key={c} value={c}>
                        Kondisi: {c}
                      </option>
                    ))}
                  </select>
                </label>

                <button
                  type="button"
                  onClick={() => setQrAsset(matchedAsset)}
                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap cursor-pointer"
                >
                  <Printer className="w-4 h-4 shrink-0" />
                  <span>Cetak / Unduh Label QR</span>
                </button>
              </div>
            </div>
          </div>

          {/* Recent Linked Tickets */}
          <div className="border-t border-slate-200 dark:border-slate-800 px-5 py-4 space-y-2.5 bg-slate-50/70 dark:bg-slate-950/40">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                Riwayat Tiket Terakhir ({recentTickets.length})
              </h4>
            </div>

            {recentTickets.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Belum ada riwayat tiket yang terhubung langsung ke aset ini.
              </p>
            ) : (
              <ul className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                {recentTickets.map((t) => (
                  <li key={t.id}>
                    <button
                      type="button"
                      onClick={() => onSelectTicket(t.id)}
                      className="w-full text-left px-4 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-1 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-[11px]">
                          <span className="font-mono font-bold text-blue-700 dark:text-blue-400">
                            {t.ticket_code}
                          </span>
                          <span className="font-semibold text-slate-600 dark:text-slate-300">
                            {t.status}
                          </span>
                          <span className="text-slate-400">·</span>
                          <span className="text-slate-500 dark:text-slate-400">
                            {t.pic_name || 'Belum ditugaskan'}
                          </span>
                        </div>
                        <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {t.title}
                        </div>
                      </div>
                      <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400 shrink-0 whitespace-nowrap">
                        {formatDateTimeID(t.created_at)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      )}

      <AssetQRLabelModal asset={qrAsset} onClose={() => setQrAsset(null)} />
      <LightboxModal
        items={lightboxItems}
        activeIndex={lightboxIdx}
        onClose={() => setLightboxIdx(null)}
        onChangeIndex={setLightboxIdx}
      />
    </div>
  );
};

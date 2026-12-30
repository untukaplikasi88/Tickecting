import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import QRCode from 'qrcode';
import {
  CheckCircle2,
  Download,
  Info,
  Printer,
  RotateCcw,
  RotateCw,
  Settings2,
  X,
} from 'lucide-react';
import { buildAssetDetailUrl } from '../lib/assetUrl';
import type { Asset } from '../types';

/** Value encoded in every asset QR code: full Asset Detail URL (compatible with camera scan & SPA routing) */
export function getAssetQRValue(asset: Pick<Asset, 'serial_number' | 'asset_code'>): string {
  return buildAssetDetailUrl(asset);
}

/** Crisp square QR code inside a neat white rounded frame (reusable across cards, detail, forms) */
export const AssetQRPreview: React.FC<{
  value: string;
  size?: number;
  className?: string;
  onClick?: (dataUrl: string) => void;
}> = ({ value, size = 160, className = '', onClick }) => {
  const [dataUrl, setDataUrl] = useState('');

  useEffect(() => {
    let active = true;
    const text = (value || '').trim();
    if (!text) {
      setDataUrl('');
      return;
    }
    QRCode.toDataURL(text, {
      width: Math.max(240, size * 2),
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#000000', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [value, size]);

  if (!value.trim()) {
    return (
      <div
        className={`rounded-2xl bg-white border border-slate-200 flex items-center justify-center text-[11px] text-slate-400 text-center p-2 ${className}`}
      >
        Isi S/N / Kode
      </div>
    );
  }

  const content = (
    <div
      className={`rounded-2xl bg-white border border-slate-200 shadow-xs p-2.5 flex items-center justify-center ${className}`}
    >
      {dataUrl ? (
        <img
          src={dataUrl}
          alt={`QR ${value}`}
          className="w-full h-full object-contain aspect-square"
        />
      ) : (
        <div className="w-full h-full aspect-square flex items-center justify-center text-[11px] text-slate-400">
          QR...
        </div>
      )}
    </div>
  );

  if (onClick && dataUrl) {
    return (
      <button
        type="button"
        onClick={() => onClick(dataUrl)}
        aria-label={`Perbesar QR Code ${value}`}
        className="block w-full cursor-pointer transition-transform hover:scale-[1.02]"
      >
        {content}
      </button>
    );
  }
  return content;
};

interface AssetQRLabelModalProps {
  asset?: Asset | null;
  assets?: Asset[];
  allAssets?: Asset[];
  divisions?: string[];
  onClose: () => void;
}

interface RenderedLabel {
  asset: Asset;
  qrValue: string;
  qrUrl: string;
  stickerUrl: string;
  displayName: string;
  displaySerial: string;
  displayLocation: string;
  displayCode: string;
}

type PrintScale = 85 | 90 | 95 | 100 | 105;
type PrintRotation = 0 | 90 | 180 | 270;
type PrinterProfile = 'p900w' | 'pt-d600';
type PrintOrientation = 'landscape' | 'portrait';

interface PrinterCalibrationSetting {
  widthIn: number;
  lengthIn: number;
  feedIn: number;
  orientation: PrintOrientation;
  scale: PrintScale;
  marginMm: number;
  headersFooters: boolean;
  offsetXMm: number;
  offsetYMm: number;
  showCutGuide: boolean;
}

interface StoredPrinterPreferences {
  activeProfile: PrinterProfile;
  profiles: Record<PrinterProfile, PrinterCalibrationSetting>;
}

interface PrinterProfileConfig {
  id: PrinterProfile;
  model: string;
  shortName: string;
  tapeSpec: string;
  defaults: PrinterCalibrationSetting;
  fileSuffix: string;
}

const PRINTER_SETTINGS_STORAGE_KEY = 'itops.printer_settings.v1';
const DYNAMIC_PRINT_STYLE_ID = 'itops-dynamic-print-page';
const SCALE_OPTIONS: PrintScale[] = [85, 90, 95, 100, 105];
const ROTATION_OPTIONS: PrintRotation[] = [0, 90, 180, 270];

// 600 DPI exact ratios: P900W (2.30" × 0.94") & PT-D600 (3.94" × 0.94", feed 0.08")
const STICKER_W = 1380;
const STICKER_H = 564;

const PRINTER_PROFILES: Record<PrinterProfile, PrinterProfileConfig> = {
  p900w: {
    id: 'p900w',
    model: 'Brother P-touch P900W',
    shortName: 'P900W',
    tapeSpec: '24mm / 0.94" (TZe / HGe)',
    defaults: {
      widthIn: 0.94,
      lengthIn: 2.3,
      feedIn: 0,
      orientation: 'landscape',
      scale: 100,
      marginMm: 0,
      headersFooters: false,
      offsetXMm: 0,
      offsetYMm: 0,
      showCutGuide: true,
    },
    fileSuffix: '2.30x0.94',
  },
  'pt-d600': {
    id: 'pt-d600',
    model: 'Brother P-touch PT-D600',
    shortName: 'PT-D600',
    tapeSpec: '24mm / 0.94" (TZe)',
    defaults: {
      widthIn: 0.94,
      lengthIn: 3.94,
      feedIn: 0.08,
      orientation: 'landscape',
      scale: 100,
      marginMm: 0,
      headersFooters: false,
      offsetXMm: 0,
      offsetYMm: 0,
      showCutGuide: true,
    },
    fileSuffix: '3.94x0.94',
  },
};

function clampNumber(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n * 100) / 100));
}

function sanitizeProfileSetting(
  raw: Partial<PrinterCalibrationSetting> | undefined,
  defaults: PrinterCalibrationSetting
): PrinterCalibrationSetting {
  const scaleRaw = Number(raw?.scale);
  const scale: PrintScale = SCALE_OPTIONS.includes(scaleRaw as PrintScale)
    ? (scaleRaw as PrintScale)
    : defaults.scale;
  return {
    widthIn: clampNumber(raw?.widthIn, 0.35, 2.0, defaults.widthIn),
    lengthIn: clampNumber(raw?.lengthIn, 1.0, 8.0, defaults.lengthIn),
    feedIn: clampNumber(raw?.feedIn, 0, 0.5, defaults.feedIn),
    orientation: raw?.orientation === 'portrait' ? 'portrait' : 'landscape',
    scale,
    marginMm: clampNumber(raw?.marginMm, 0, 5, defaults.marginMm),
    headersFooters:
      typeof raw?.headersFooters === 'boolean' ? raw.headersFooters : defaults.headersFooters,
    offsetXMm: clampNumber(raw?.offsetXMm, -2, 2, defaults.offsetXMm),
    offsetYMm: clampNumber(raw?.offsetYMm, -2, 2, defaults.offsetYMm),
    showCutGuide:
      typeof raw?.showCutGuide === 'boolean' ? raw.showCutGuide : defaults.showCutGuide,
  };
}

function createDefaultPrinterPreferences(): StoredPrinterPreferences {
  return {
    activeProfile: 'p900w',
    profiles: {
      p900w: { ...PRINTER_PROFILES.p900w.defaults },
      'pt-d600': { ...PRINTER_PROFILES['pt-d600'].defaults },
    },
  };
}

function loadPrinterPreferences(): StoredPrinterPreferences {
  const fallback = createDefaultPrinterPreferences();
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(PRINTER_SETTINGS_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<StoredPrinterPreferences>;
    const activeProfile: PrinterProfile =
      parsed.activeProfile === 'pt-d600' ? 'pt-d600' : 'p900w';
    return {
      activeProfile,
      profiles: {
        p900w: sanitizeProfileSetting(parsed.profiles?.p900w, PRINTER_PROFILES.p900w.defaults),
        'pt-d600': sanitizeProfileSetting(
          parsed.profiles?.['pt-d600'],
          PRINTER_PROFILES['pt-d600'].defaults
        ),
      },
    };
  } catch {
    return fallback;
  }
}

function clearDynamicPrintDOMState() {
  if (typeof document === 'undefined') return;
  document.body.classList.remove('printing-asset-labels');
  delete document.body.dataset.printProfile;
  delete document.documentElement.dataset.printProfile;
  const rootStyle = document.documentElement.style;
  rootStyle.removeProperty('--itops-print-w');
  rootStyle.removeProperty('--itops-print-h');
  rootStyle.removeProperty('--itops-print-pad-x');
  rootStyle.removeProperty('--itops-print-pad-y');
  document.getElementById(DYNAMIC_PRINT_STYLE_ID)?.remove();
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function fitSingleLineFont(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxSize: number,
  minSize: number,
  weight: string,
  family: string
): { fontSize: number; text: string } {
  for (let size = maxSize; size >= minSize; size -= 2) {
    ctx.font = `${weight} ${size}px ${family}`;
    if (ctx.measureText(text).width <= maxWidth) {
      return { fontSize: size, text };
    }
  }
  ctx.font = `${weight} ${minSize}px ${family}`;
  let out = text;
  while (out.length > 3 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  return { fontSize: minSize, text: out === text ? text : `${out}…` };
}

function wrapUpToTwoLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  fontSizeSingle: number,
  fontSizeMulti: number,
  weight: string,
  family: string
): { fontSize: number; lines: string[]; lineHeight: number } {
  const clean = text.trim() || '-';
  ctx.font = `${weight} ${fontSizeSingle}px ${family}`;
  if (ctx.measureText(clean).width <= maxWidth) {
    return {
      fontSize: fontSizeSingle,
      lines: [clean],
      lineHeight: Math.round(fontSizeSingle * 1.12),
    };
  }

  ctx.font = `${weight} ${fontSizeMulti}px ${family}`;
  if (ctx.measureText(clean).width <= maxWidth) {
    return {
      fontSize: fontSizeMulti,
      lines: [clean],
      lineHeight: Math.round(fontSizeMulti * 1.12),
    };
  }

  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === 2) break;
    }
  }

  if (lines.length < 2 && current) {
    lines.push(current);
  }

  // Clamp last line with ellipsis if still wider than maxWidth or words remain
  if (lines.length > 2) lines.length = 2;
  const usedWords = lines.join(' ').split(/\s+/).filter(Boolean).length;
  const hadOverflow = usedWords < words.length;
  let last = lines[lines.length - 1] || '';
  if (hadOverflow || ctx.measureText(last).width > maxWidth) {
    while (last.length > 3 && ctx.measureText(`${last}…`).width > maxWidth) {
      last = last.slice(0, -1);
    }
    lines[lines.length - 1] = `${last.replace(/[.,;:\s]+$/, '')}…`;
  }

  return {
    fontSize: fontSizeMulti,
    lines,
    lineHeight: Math.round(fontSizeMulti * 1.12),
  };
}

async function renderHorizontalSticker(
  target: Asset,
  profile: PrinterProfile = 'p900w',
  setting: PrinterCalibrationSetting = PRINTER_PROFILES[profile].defaults
): Promise<RenderedLabel> {
  const isDefaultP900W =
    profile === 'p900w' &&
    Math.abs(setting.lengthIn - 2.3) < 0.005 &&
    Math.abs(setting.widthIn - 0.94) < 0.005;
  const stickerW = isDefaultP900W
    ? STICKER_W
    : Math.max(600, Math.min(4800, Math.round(setting.lengthIn * 600)));
  const stickerH = isDefaultP900W
    ? STICKER_H
    : Math.max(280, Math.min(2400, Math.round(setting.widthIn * 600)));
  const isWide = !isDefaultP900W && stickerW / Math.max(1, stickerH) >= 3.0;
  const heightScale = stickerH / STICKER_H;

  const qrValue = getAssetQRValue(target) || target.asset_code || 'AST';
  const displayName = (target.name || '-').trim();
  const serialText = (target.serial_number || '').trim() || '-';
  const displaySerial = `S/N : ${serialText}`;
  const displayLocation = (target.division_location || target.category || '-').trim();
  const displayCode = (target.asset_code || '-').trim();

  const qrUrl = await QRCode.toDataURL(qrValue, {
    width: Math.max(420, Math.round(512 * heightScale)),
    margin: 2,
    errorCorrectionLevel: 'M',
    color: { dark: '#000000', light: '#FFFFFF' },
  });

  const canvas = document.createElement('canvas');
  canvas.width = stickerW;
  canvas.height = stickerH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return {
      asset: target,
      qrValue,
      qrUrl,
      stickerUrl: qrUrl,
      displayName,
      displaySerial,
      displayLocation,
      displayCode,
    };
  }

  // Pure high-contrast white background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, stickerW, stickerH);

  // Bold rounded black border matching physical Brother P-touch label reference
  const borderPad = Math.max(10, Math.round(18 * heightScale));
  const borderStroke = Math.max(8, Math.round(14 * heightScale));
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = borderStroke;
  drawRoundedRect(
    ctx,
    borderPad,
    borderPad,
    stickerW - borderPad * 2,
    stickerH - borderPad * 2,
    Math.round(54 * heightScale)
  );
  ctx.stroke();

  const qrImg = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Gagal merender QR Code'));
    el.src = qrUrl;
  });

  // Left: crisp square QR Code
  const qrSize = Math.min(Math.round(446 * heightScale), Math.round(stickerW * 0.42));
  const qrX = Math.round((isWide ? 64 : 56) * heightScale);
  const qrY = Math.round((stickerH - qrSize) / 2);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);
  ctx.imageSmoothingEnabled = true;

  // Right: 4 concise wrapped black text lines
  const horizGap = Math.round((isWide ? 56 : 38) * heightScale);
  const textX = qrX + qrSize + horizGap;
  const maxTextW = Math.max(180, stickerW - borderPad - horizGap - textX);
  const sansFamily = '"Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
  const monoFamily = '"IBM Plex Mono", ui-monospace, Consolas, monospace';

  ctx.fillStyle = '#000000';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  const nameBlock = wrapUpToTwoLines(
    ctx,
    displayName,
    maxTextW,
    Math.round((isWide ? 72 : 68) * heightScale),
    Math.round((isWide ? 60 : 56) * heightScale),
    '700',
    sansFamily
  );
  const snBlock = fitSingleLineFont(
    ctx,
    displaySerial,
    maxTextW,
    Math.round((isWide ? 60 : 56) * heightScale),
    Math.round(36 * heightScale),
    '700',
    monoFamily
  );
  const locBlock = fitSingleLineFont(
    ctx,
    displayLocation,
    maxTextW,
    Math.round((isWide ? 58 : 54) * heightScale),
    Math.round(36 * heightScale),
    '600',
    sansFamily
  );
  const codeBlock = fitSingleLineFont(
    ctx,
    displayCode,
    maxTextW,
    Math.round((isWide ? 64 : 60) * heightScale),
    Math.round(38 * heightScale),
    '700',
    monoFamily
  );

  const gap1 = Math.round((nameBlock.lines.length > 1 ? 18 : 26) * heightScale);
  const gap2 = Math.round(18 * heightScale);
  const gap3 = Math.round(18 * heightScale);

  const totalH =
    nameBlock.lines.length * nameBlock.lineHeight +
    gap1 +
    Math.round(snBlock.fontSize * 1.1) +
    gap2 +
    Math.round(locBlock.fontSize * 1.1) +
    gap3 +
    Math.round(codeBlock.fontSize * 1.1);

  let curY = Math.round((stickerH - totalH) / 2);

  // Line 1: Nama Aset (max 2 wrapped lines)
  ctx.font = `700 ${nameBlock.fontSize}px ${sansFamily}`;
  for (const line of nameBlock.lines) {
    ctx.fillText(line, textX, curY);
    curY += nameBlock.lineHeight;
  }
  curY += gap1;

  // Line 2: S/N : <serial_number>
  ctx.font = `700 ${snBlock.fontSize}px ${monoFamily}`;
  ctx.fillText(snBlock.text, textX, curY);
  curY += Math.round(snBlock.fontSize * 1.1) + gap2;

  // Line 3: Divisi / Lokasi
  ctx.font = `600 ${locBlock.fontSize}px ${sansFamily}`;
  ctx.fillText(locBlock.text, textX, curY);
  curY += Math.round(locBlock.fontSize * 1.1) + gap3;

  // Line 4: Kode Aset
  ctx.font = `700 ${codeBlock.fontSize}px ${monoFamily}`;
  ctx.fillText(codeBlock.text, textX, curY);

  return {
    asset: target,
    qrValue,
    qrUrl,
    stickerUrl: canvas.toDataURL('image/png'),
    displayName,
    displaySerial,
    displayLocation,
    displayCode,
  };
}

export const AssetQRLabelModal: React.FC<AssetQRLabelModalProps> = ({
  asset,
  assets,
  allAssets,
  divisions = [],
  onClose,
}) => {
  const isBatchMode = Array.isArray(assets) && assets.length > 0;
  const initialTargets = useMemo(() => {
    if (isBatchMode) return assets;
    return asset ? [asset] : [];
  }, [asset, assets, isBatchMode]);

  const [selectedIds, setSelectedIds] = useState<string[]>(() => initialTargets.map((a) => a.id));
  const [divisionFilter, setDivisionFilter] = useState('ALL');
  const [printerPrefs, setPrinterPrefs] = useState<StoredPrinterPreferences>(() =>
    loadPrinterPreferences()
  );
  const [showPrinterSettings, setShowPrinterSettings] = useState(false);
  const [renderedSignature, setRenderedSignature] = useState('');
  const [rendered, setRendered] = useState<RenderedLabel[]>([]);
  const [generating, setGenerating] = useState(false);
  const [printing, setPrinting] = useState<PrinterProfile | null>(null);
  const [rotation, setRotation] = useState<PrintRotation>(0);

  const printSheetRef = useRef<HTMLDivElement>(null);

  const printerProfile = printerPrefs.activeProfile;
  const activeSetting = printerPrefs.profiles[printerProfile];
  const activeProfileSpec = PRINTER_PROFILES[printerProfile];

  useEffect(() => {
    setSelectedIds(initialTargets.map((a) => a.id));
  }, [initialTargets]);

  useEffect(() => {
    try {
      window.localStorage.setItem(PRINTER_SETTINGS_STORAGE_KEY, JSON.stringify(printerPrefs));
    } catch {
      // Ignore storage quota / privacy mode error
    }
  }, [printerPrefs]);

  const poolAssets = useMemo(() => {
    if (allAssets && allAssets.length > 0) return allAssets;
    return initialTargets;
  }, [allAssets, initialTargets]);

  const activeTargets = useMemo(() => {
    if (!isBatchMode) return initialTargets;
    return poolAssets.filter((a) => selectedIds.includes(a.id));
  }, [initialTargets, isBatchMode, poolAssets, selectedIds]);

  const filteredPoolForPicker = useMemo(() => {
    if (divisionFilter === 'ALL') return poolAssets;
    return poolAssets.filter((a) =>
      (a.division_location || '').toLowerCase().includes(divisionFilter.toLowerCase())
    );
  }, [divisionFilter, poolAssets]);

  const buildRenderSignature = (profile: PrinterProfile, setting: PrinterCalibrationSetting) =>
    `${profile}:${setting.lengthIn.toFixed(2)}x${setting.widthIn.toFixed(2)}`;

  const activeRenderSignature = buildRenderSignature(printerProfile, activeSetting);

  useEffect(() => {
    if (activeTargets.length === 0) {
      setRendered([]);
      setGenerating(false);
      return;
    }
    let active = true;
    setGenerating(true);

    void Promise.all(
      activeTargets.map((item) => renderHorizontalSticker(item, printerProfile, activeSetting))
    )
      .then((results) => {
        if (active) {
          setRendered(results);
          setRenderedSignature(activeRenderSignature);
        }
      })
      .finally(() => {
        if (active) setGenerating(false);
      });

    return () => {
      active = false;
    };
  }, [activeTargets, printerProfile, activeRenderSignature, activeSetting]);

  // Rev 1: Close only via Escape, X, or Tutup button (not backdrop click)
  useEffect(() => {
    if (initialTargets.length === 0) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !printing) onClose();
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [initialTargets.length, onClose, printing]);

  // Ensure print body class, profile attributes, CSS vars, and dynamic @page style are cleaned up on unmount
  useEffect(() => {
    return () => {
      clearDynamicPrintDOMState();
    };
  }, []);

  if (initialTargets.length === 0) return null;

  const setActiveProfile = (profile: PrinterProfile) => {
    setPrinterPrefs((prev) => ({ ...prev, activeProfile: profile }));
  };

  const updateActiveSetting = (patch: Partial<PrinterCalibrationSetting>) => {
    setPrinterPrefs((prev) => {
      const target = prev.activeProfile;
      const defaults = PRINTER_PROFILES[target].defaults;
      return {
        ...prev,
        profiles: {
          ...prev.profiles,
          [target]: sanitizeProfileSetting({ ...prev.profiles[target], ...patch }, defaults),
        },
      };
    });
  };

  const resetActiveProfileToDefault = () => {
    setPrinterPrefs((prev) => {
      const target = prev.activeProfile;
      return {
        ...prev,
        profiles: {
          ...prev.profiles,
          [target]: { ...PRINTER_PROFILES[target].defaults },
        },
      };
    });
    setRotation(0);
  };

  const computePrintLayout = (profile: PrinterProfile, setting: PrinterCalibrationSetting) => {
    const isPortraitPage = setting.orientation === 'portrait';
    const pageWIn = isPortraitPage ? setting.widthIn : setting.lengthIn;
    const pageHIn = isPortraitPage ? setting.lengthIn : setting.widthIn;
    const padXIn = Math.max(0.03, setting.feedIn / 2);
    const padYIn = 0.03;
    const marginIn = setting.marginMm / 25.4;
    const imgWIn = Math.max(0.4, pageWIn - marginIn * 2 - padXIn * 2);
    const imgHIn = Math.max(0.35, pageHIn - marginIn * 2 - padYIn * 2);
    const defaults = PRINTER_PROFILES[profile].defaults;
    const usesPresetPageRule =
      Math.abs(setting.widthIn - defaults.widthIn) < 0.005 &&
      Math.abs(setting.lengthIn - defaults.lengthIn) < 0.005 &&
      Math.abs(setting.marginMm - defaults.marginMm) < 0.01 &&
      setting.orientation === defaults.orientation;

    return { pageWIn, pageHIn, padXIn, padYIn, imgWIn, imgHIn, usesPresetPageRule };
  };

  const activeLayout = computePrintLayout(printerProfile, activeSetting);
  const printProfileForPortal: PrinterProfile = printing ?? printerProfile;
  const portalSetting = printerPrefs.profiles[printProfileForPortal];
  const portalLayout = computePrintLayout(printProfileForPortal, portalSetting);

  const handleDownloadSingle = (item: RenderedLabel) => {
    const a = document.createElement('a');
    a.href = item.stickerUrl || item.qrUrl;
    const dimSuffix = `${activeSetting.lengthIn.toFixed(2)}x${activeSetting.widthIn.toFixed(2)}`;
    a.download = `label-${item.asset.asset_code.toLowerCase()}-${dimSuffix}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handlePrint = async (targetProfile: PrinterProfile) => {
    if (activeTargets.length === 0 || generating || printing) return;
    const targetSetting = printerPrefs.profiles[targetProfile];
    const targetSignature = buildRenderSignature(targetProfile, targetSetting);
    const layout = computePrintLayout(targetProfile, targetSetting);

    setPrinting(targetProfile);
    setActiveProfile(targetProfile);

    const cleanup = () => {
      clearDynamicPrintDOMState();
      setPrinting(null);
      window.removeEventListener('afterprint', cleanup);
    };

    try {
      // If clicked profile differs from currently rendered stickers, generate matching bitmap first
      if (targetSignature !== renderedSignature || rendered.length !== activeTargets.length) {
        const freshStickers = await Promise.all(
          activeTargets.map((item) => renderHorizontalSticker(item, targetProfile, targetSetting))
        );
        setRendered(freshStickers);
        setRenderedSignature(targetSignature);
        await new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
        );
      }

      // Wait for every image inside the document.body print portal to finish decoding
      const sheet = printSheetRef.current;
      if (sheet) {
        const imgs = Array.from(sheet.querySelectorAll('img'));
        await Promise.all(
          imgs.map(async (img) => {
            if (!img.complete || img.naturalWidth === 0) {
              await new Promise<void>((resolve) => {
                img.addEventListener('load', () => resolve(), { once: true });
                img.addEventListener('error', () => resolve(), { once: true });
              });
            }
            if (typeof img.decode === 'function') {
              try {
                await img.decode();
              } catch {
                // Ignore decode failure if already painted
              }
            }
          })
        );
      }

      // Sync CSS custom properties & dynamic @page override cleanly without conflicts
      const rootStyle = document.documentElement.style;
      rootStyle.setProperty('--itops-print-w', `${layout.pageWIn.toFixed(2)}in`);
      rootStyle.setProperty('--itops-print-h', `${layout.pageHIn.toFixed(2)}in`);
      rootStyle.setProperty('--itops-print-pad-x', `${layout.padXIn.toFixed(3)}in`);
      rootStyle.setProperty('--itops-print-pad-y', `${layout.padYIn.toFixed(3)}in`);

      document.getElementById(DYNAMIC_PRINT_STYLE_ID)?.remove();
      if (!layout.usesPresetPageRule) {
        const styleEl = document.createElement('style');
        styleEl.id = DYNAMIC_PRINT_STYLE_ID;
        styleEl.textContent = `@media print {
  @page labelActiveCustom {
    size: ${layout.pageWIn.toFixed(2)}in ${layout.pageHIn.toFixed(2)}in;
    margin: ${targetSetting.marginMm}mm;
  }
  body.printing-asset-labels .itops-print-label-page {
    page: labelActiveCustom !important;
  }
}`;
        document.head.appendChild(styleEl);
      }

      document.documentElement.dataset.printProfile = targetProfile;
      document.body.dataset.printProfile = targetProfile;
      document.body.classList.add('printing-asset-labels');
      window.addEventListener('afterprint', cleanup);

      // Give browser 2 frames to apply @media print & profile CSS variables cleanly
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
      );

      window.print();

      // Safety fallback in case browser doesn't emit afterprint (e.g. mobile WebView)
      window.setTimeout(() => {
        if (document.body.classList.contains('printing-asset-labels')) {
          cleanup();
        }
      }, 2500);
    } catch {
      cleanup();
    }
  };

  const toggleId = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const selectAllFiltered = () => {
    setSelectedIds(filteredPoolForPicker.map((a) => a.id));
  };

  const isSideways = rotation === 90 || rotation === 270;
  const printImgTransform = `translate(${portalSetting.offsetXMm}mm, ${portalSetting.offsetYMm}mm) scale(${
    portalSetting.scale / 100
  }) rotate(${rotation}deg)`;
  const previewImgTransform = `translate(${activeSetting.offsetXMm}mm, ${activeSetting.offsetYMm}mm) scale(${
    activeSetting.scale / 100
  }) rotate(${rotation}deg)`;
  const isPrinting = printing !== null;
  const isWidePreview = activeSetting.lengthIn / Math.max(0.35, activeSetting.widthIn) >= 3.0;
  const hasCustomCalibration =
    activeSetting.offsetXMm !== 0 ||
    activeSetting.offsetYMm !== 0 ||
    activeSetting.marginMm !== 0 ||
    activeSetting.scale !== 100 ||
    activeSetting.orientation !== activeProfileSpec.defaults.orientation ||
    Math.abs(activeSetting.lengthIn - activeProfileSpec.defaults.lengthIn) >= 0.005 ||
    Math.abs(activeSetting.widthIn - activeProfileSpec.defaults.widthIn) >= 0.005 ||
    Math.abs(activeSetting.feedIn - activeProfileSpec.defaults.feedIn) >= 0.005;
  const feedWidthPct =
    activeSetting.feedIn > 0
      ? Math.min(18, Math.max(2.2, (activeSetting.feedIn / Math.max(0.5, activeLayout.pageWIn)) * 100))
      : 0;
  const previewMarginPx = Math.round(activeSetting.marginMm * 2.5);

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Cetak Label QR Aset"
        className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
      >
        <div className="itops-modal-enter w-full max-w-4xl max-h-[92vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-xl">
          {/* Header */}
          <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                {isBatchMode
                  ? `Cetak Label QR Massal (${activeTargets.length} aset)`
                  : `Label Barcode / QR — ${activeTargets[0]?.asset_code}`}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Profil aktif:{' '}
                <strong>
                  {activeSetting.lengthIn.toFixed(2)}&quot; × {activeSetting.widthIn.toFixed(2)}&quot;
                </strong>{' '}
                ({activeProfileSpec.model})
                {activeSetting.feedIn > 0 ? ` · Feed ${activeSetting.feedIn.toFixed(2)}"` : ''} · QR menuju halaman detail aset.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={isPrinting}
                onClick={() => setShowPrinterSettings((prev) => !prev)}
                aria-expanded={showPrinterSettings}
                aria-controls="itops-printer-settings-panel"
                className={`min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-lg border text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                  showPrinterSettings
                    ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-200'
                    : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
                }`}
              >
                <Settings2 className="w-3.5 h-3.5" />
                <span>Setting Printer</span>
                {hasCustomCalibration && (
                  <span
                    className="w-2 h-2 rounded-full bg-amber-500"
                    title="Kalibrasi kustom aktif"
                  />
                )}
              </button>
              <button
                type="button"
                disabled={isPrinting}
                onClick={onClose}
                aria-label="Tutup label QR"
                className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Batch Selector Strip */}
          {isBatchMode && poolAssets.length > 1 && (
            <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Filter divisi cetak label"
                    value={divisionFilter}
                    onChange={(e) => setDivisionFilter(e.target.value)}
                    className="min-h-[36px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                  >
                    <option value="ALL">Semua Divisi</option>
                    {divisions.map((div) => (
                      <option key={div} value={div}>
                        {div}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={selectAllFiltered}
                    className="min-h-[36px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium cursor-pointer"
                  >
                    Pilih Semua ({filteredPoolForPicker.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedIds([])}
                    className="min-h-[36px] px-2.5 rounded-lg text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                  >
                    Kosongkan
                  </button>
                </div>
                <span className="text-[11px] font-mono tabular-nums text-slate-500">
                  Terpilih: {selectedIds.length}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                {filteredPoolForPicker.map((a) => {
                  const checked = selectedIds.includes(a.id);
                  return (
                    <label
                      key={a.id}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] cursor-pointer ${
                        checked
                          ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-800 dark:text-blue-200 font-semibold'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleId(a.id)}
                        className="accent-blue-600"
                      />
                      <span className="font-mono">{a.asset_code}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {/* Scrollable Body: Printer Profile + Setting Printer Panel + Live Preview + Guidance */}
          <div className="flex-1 overflow-y-auto p-5 pb-8 bg-slate-100 dark:bg-slate-950 space-y-4">
            {/* Printer Profile Tabs + Title + Quick Adjustments */}
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div
                  role="tablist"
                  aria-label="Pilih Profil Printer"
                  className="inline-flex flex-wrap items-center gap-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-1"
                >
                  {(['p900w', 'pt-d600'] as PrinterProfile[]).map((profileId) => {
                    const spec = PRINTER_PROFILES[profileId];
                    const profSetting = printerPrefs.profiles[profileId];
                    const active = printerProfile === profileId;
                    return (
                      <button
                        key={profileId}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        disabled={isPrinting}
                        onClick={() => setActiveProfile(profileId)}
                        className={`min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60 ${
                          active
                            ? profileId === 'pt-d600'
                              ? 'bg-emerald-600 text-white shadow-xs'
                              : 'bg-blue-600 text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {spec.shortName} ({profSetting.lengthIn.toFixed(2)}&quot; ×{' '}
                        {profSetting.widthIn.toFixed(2)}&quot;)
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5">
                    <span>Skala</span>
                    <select
                      aria-label="Skala cetak label"
                      value={activeSetting.scale}
                      onChange={(e) =>
                        updateActiveSetting({ scale: Number(e.target.value) as PrintScale })
                      }
                      className="bg-transparent font-mono font-semibold text-slate-900 dark:text-slate-100 focus:outline-none cursor-pointer"
                    >
                      {SCALE_OPTIONS.map((opt) => (
                        <option key={opt} value={opt} className="bg-white dark:bg-slate-900">
                          {opt}%
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5">
                    <RotateCw className="w-3.5 h-3.5 text-slate-500" />
                    <span>Rotasi</span>
                    <select
                      aria-label="Rotasi cetak label"
                      value={rotation}
                      onChange={(e) => setRotation(Number(e.target.value) as PrintRotation)}
                      className="bg-transparent font-mono font-semibold text-slate-900 dark:text-slate-100 focus:outline-none cursor-pointer"
                    >
                      {ROTATION_OPTIONS.map((opt) => (
                        <option key={opt} value={opt} className="bg-white dark:bg-slate-900">
                          {opt}°
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>

              {/* Collapsible Setting Printer Panel (Synced to localStorage, Live Preview & @page) */}
              {showPrinterSettings && (
                <section
                  id="itops-printer-settings-panel"
                  aria-label="Setting Printer Brother P-touch"
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4 shadow-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                    <div>
                      <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                        <Settings2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                        <span>Setting Printer — {activeProfileSpec.model}</span>
                      </h4>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Perubahan langsung menyinkronkan Live Preview, aturan @page, dan tersimpan otomatis.
                      </p>
                    </div>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-mono font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                      {activeProfileSpec.shortName} · {activeSetting.orientation}
                    </span>
                  </div>

                  {/* Primary Dimensions, Feed, Orientation, Scale & Margins */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                    <label className="space-y-1 text-[11px] font-medium text-slate-700 dark:text-slate-300">
                      <span>Width (in)</span>
                      <input
                        type="number"
                        step="0.01"
                        min="0.35"
                        max="2.00"
                        value={activeSetting.widthIn}
                        onChange={(e) =>
                          updateActiveSetting({ widthIn: Number(e.target.value) })
                        }
                        className="w-full min-h-[36px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs text-slate-900 dark:text-slate-100"
                      />
                    </label>

                    <label className="space-y-1 text-[11px] font-medium text-slate-700 dark:text-slate-300">
                      <span>Length (in)</span>
                      <input
                        type="number"
                        step="0.01"
                        min="1.00"
                        max="8.00"
                        value={activeSetting.lengthIn}
                        onChange={(e) =>
                          updateActiveSetting({ lengthIn: Number(e.target.value) })
                        }
                        className="w-full min-h-[36px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs text-slate-900 dark:text-slate-100"
                      />
                    </label>

                    <label className="space-y-1 text-[11px] font-medium text-slate-700 dark:text-slate-300">
                      <span>Feed (in)</span>
                      <input
                        type="number"
                        step="0.01"
                        min="0.00"
                        max="0.50"
                        value={activeSetting.feedIn}
                        onChange={(e) =>
                          updateActiveSetting({ feedIn: Number(e.target.value) })
                        }
                        className="w-full min-h-[36px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs text-slate-900 dark:text-slate-100"
                      />
                    </label>

                    <label className="space-y-1 text-[11px] font-medium text-slate-700 dark:text-slate-300">
                      <span>Orientation</span>
                      <select
                        value={activeSetting.orientation}
                        onChange={(e) =>
                          updateActiveSetting({
                            orientation: e.target.value as PrintOrientation,
                          })
                        }
                        className="w-full min-h-[36px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 cursor-pointer"
                      >
                        <option value="landscape">Landscape</option>
                        <option value="portrait">Portrait</option>
                      </select>
                    </label>

                    <label className="space-y-1 text-[11px] font-medium text-slate-700 dark:text-slate-300">
                      <span>Scale (%)</span>
                      <select
                        value={activeSetting.scale}
                        onChange={(e) =>
                          updateActiveSetting({ scale: Number(e.target.value) as PrintScale })
                        }
                        className="w-full min-h-[36px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs text-slate-900 dark:text-slate-100 cursor-pointer"
                      >
                        {SCALE_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}%
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="space-y-1 text-[11px] font-medium text-slate-700 dark:text-slate-300">
                      <span>Margins (mm)</span>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        max="5"
                        value={activeSetting.marginMm}
                        onChange={(e) =>
                          updateActiveSetting({ marginMm: Number(e.target.value) })
                        }
                        className="w-full min-h-[36px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs text-slate-900 dark:text-slate-100"
                      />
                    </label>
                  </div>

                  {/* Micro-Calibration Offsets + Cut Guide & Headers/Footers Toggles */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
                    <label className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 px-3 py-2 space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] font-medium text-slate-700 dark:text-slate-300">
                        <span>Offset X (Kalibrasi)</span>
                        <span className="font-mono font-semibold">
                          {activeSetting.offsetXMm > 0 ? '+' : ''}
                          {activeSetting.offsetXMm.toFixed(1)} mm
                        </span>
                      </div>
                      <input
                        type="range"
                        min="-2"
                        max="2"
                        step="0.2"
                        value={activeSetting.offsetXMm}
                        onChange={(e) =>
                          updateActiveSetting({ offsetXMm: Number(e.target.value) })
                        }
                        className="w-full accent-blue-600 cursor-pointer"
                      />
                    </label>

                    <label className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 px-3 py-2 space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] font-medium text-slate-700 dark:text-slate-300">
                        <span>Offset Y (Kalibrasi)</span>
                        <span className="font-mono font-semibold">
                          {activeSetting.offsetYMm > 0 ? '+' : ''}
                          {activeSetting.offsetYMm.toFixed(1)} mm
                        </span>
                      </div>
                      <input
                        type="range"
                        min="-2"
                        max="2"
                        step="0.2"
                        value={activeSetting.offsetYMm}
                        onChange={(e) =>
                          updateActiveSetting({ offsetYMm: Number(e.target.value) })
                        }
                        className="w-full accent-blue-600 cursor-pointer"
                      />
                    </label>

                    <label className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 px-3 py-2.5 flex items-center justify-between gap-2 cursor-pointer">
                      <div>
                        <div className="text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                          Garis Batas Potong
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">
                          Cut guide (preview saja)
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        checked={activeSetting.showCutGuide}
                        onChange={(e) =>
                          updateActiveSetting({ showCutGuide: e.target.checked })
                        }
                        className="w-4 h-4 accent-blue-600 cursor-pointer"
                      />
                    </label>

                    <label className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 px-3 py-2.5 flex items-center justify-between gap-2 cursor-pointer">
                      <div>
                        <div className="text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                          Headers &amp; Footers
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">
                          Disarankan Nonaktif
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        checked={activeSetting.headersFooters}
                        onChange={(e) =>
                          updateActiveSetting({ headersFooters: e.target.checked })
                        }
                        className="w-4 h-4 accent-blue-600 cursor-pointer"
                      />
                    </label>
                  </div>

                  {/* Driver Checklist + Left-Aligned Action Buttons */}
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 px-3.5 py-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                    <span className="inline-flex items-center gap-1 font-medium">
                      <CheckCircle2
                        className={`w-3.5 h-3.5 ${
                          activeSetting.scale === 100 ? 'text-emerald-600' : 'text-amber-500'
                        }`}
                      />
                      Skala: <strong>{activeSetting.scale}%</strong> (Default 100%)
                    </span>
                    <span className="inline-flex items-center gap-1 font-medium">
                      <CheckCircle2
                        className={`w-3.5 h-3.5 ${
                          !activeSetting.headersFooters ? 'text-emerald-600' : 'text-amber-500'
                        }`}
                      />
                      Headers &amp; footers:{' '}
                      <strong>{activeSetting.headersFooters ? 'Aktif' : 'Nonaktif'}</strong>
                    </span>
                    <span className="inline-flex items-center gap-1 font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      Pita: <strong>{activeProfileSpec.tapeSpec}</strong>
                    </span>
                    <span className="inline-flex items-center gap-1 font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      Margin: <strong>{activeSetting.marginMm}mm</strong>
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-start gap-2.5 pt-1">
                    <button
                      type="button"
                      disabled={isPrinting}
                      onClick={resetActiveProfileToDefault}
                      className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset Default ({activeProfileSpec.shortName})</span>
                    </button>
                    <button
                      type="button"
                      disabled={activeTargets.length === 0 || generating || isPrinting}
                      onClick={() => void handlePrint(printerProfile)}
                      className={`min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-xl text-xs font-semibold text-white disabled:opacity-60 cursor-pointer ${
                        printerProfile === 'pt-d600'
                          ? 'bg-emerald-600 hover:bg-emerald-700'
                          : 'bg-blue-600 hover:bg-blue-700'
                      }`}
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Uji Cetak / Buka Dialog Print ({activeProfileSpec.shortName})</span>
                    </button>
                  </div>
                </section>
              )}

              {/* Live Preview Header + Active Spec Badges */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200">
                    Live Preview Label ({activeLayout.pageWIn.toFixed(2)}&quot; ×{' '}
                    {activeLayout.pageHIn.toFixed(2)}&quot;)
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Sinkron realtime dengan Setting Printer — QR di kiri, 4 baris info di kanan.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[10px] font-mono font-semibold text-slate-700 dark:text-slate-200">
                    {activeProfileSpec.shortName} · {activeSetting.orientation}
                  </span>
                  {activeSetting.feedIn > 0 && (
                    <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-[10px] font-mono font-semibold text-emerald-700 dark:text-emerald-300">
                      Feed {activeSetting.feedIn.toFixed(2)}&quot;
                    </span>
                  )}
                  {(activeSetting.offsetXMm !== 0 || activeSetting.offsetYMm !== 0) && (
                    <span className="px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-[10px] font-mono font-semibold text-amber-700 dark:text-amber-300">
                      Offset {activeSetting.offsetXMm > 0 ? '+' : ''}
                      {activeSetting.offsetXMm.toFixed(1)} / {activeSetting.offsetYMm > 0 ? '+' : ''}
                      {activeSetting.offsetYMm.toFixed(1)}mm
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Dynamic Proportional Sticker Live Preview */}
            {generating && rendered.length === 0 ? (
              <div className="h-44 flex items-center justify-center text-xs text-slate-500">
                Menyiapkan gambar QR Code beresolusi tinggi...
              </div>
            ) : rendered.length === 0 ? (
              <div className="h-44 flex items-center justify-center text-xs text-slate-500">
                Pilih minimal satu aset untuk menampilkan label QR.
              </div>
            ) : (
              <div
                className={`grid gap-4 ${
                  rendered.length === 1
                    ? isWidePreview
                      ? 'grid-cols-1 max-w-[600px] mx-auto'
                      : 'grid-cols-1 max-w-[460px] mx-auto'
                    : 'grid-cols-1 md:grid-cols-2'
                }`}
              >
                {rendered.map((item) => (
                  <div
                    key={item.asset.id}
                    className="flex flex-col items-center gap-2 rounded-xl bg-white/70 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 p-4"
                  >
                    <div
                      style={{
                        aspectRatio: `${activeLayout.pageWIn} / ${activeLayout.pageHIn}`,
                        padding: `${previewMarginPx}px`,
                      }}
                      className={`relative w-full bg-white rounded-[10px] overflow-hidden shadow-xs flex items-center justify-center ${
                        isWidePreview ? 'max-w-[540px]' : 'max-w-[390px]'
                      } ${
                        activeSetting.showCutGuide
                          ? 'ring-1 ring-dashed ring-sky-500/70'
                          : ''
                      }`}
                    >
                      <div className="relative w-full h-full flex items-center justify-center overflow-hidden">
                        <img
                          src={item.stickerUrl}
                          alt={`Preview label ${item.displayCode}`}
                          style={{
                            transform: previewImgTransform,
                            transformOrigin: 'center center',
                          }}
                          className="w-full h-full object-contain transition-transform duration-150"
                        />
                        {feedWidthPct > 0 && (
                          <div
                            title={`Area Feed ${activeSetting.feedIn.toFixed(2)}"`}
                            style={{ width: `${feedWidthPct}%` }}
                            className="pointer-events-none absolute inset-y-0 right-0 border-l border-dashed border-emerald-500/80 bg-emerald-500/15 flex items-center justify-center"
                          >
                            <span className="-rotate-90 whitespace-nowrap text-[8px] font-mono font-bold text-emerald-700">
                              FEED {activeSetting.feedIn.toFixed(2)}&quot;
                            </span>
                          </div>
                        )}
                      </div>
                      {activeSetting.showCutGuide && (
                        <span className="pointer-events-none absolute top-1 left-1.5 rounded bg-sky-500/15 px-1 py-0.5 text-[9px] font-mono font-semibold text-sky-700">
                          CUT GUIDE
                        </span>
                      )}
                    </div>
                    <div
                      className={`w-full flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 ${
                        isWidePreview ? 'max-w-[540px]' : 'max-w-[390px]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-mono font-semibold text-slate-700 dark:text-slate-200 truncate">
                          {item.displayCode} · {item.displaySerial}
                        </div>
                        <div className="font-mono text-[10px] text-slate-500 dark:text-slate-400 truncate">
                          QR URL: {item.qrValue}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDownloadSingle(item)}
                        className="min-h-[30px] inline-flex items-center gap-1 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 shrink-0 cursor-pointer"
                      >
                        <Download className="w-3 h-3" />
                        <span>PNG 600 DPI</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Dynamic Brother P-touch Printer Guidance */}
            <div
              className={`rounded-xl border px-4 py-3 flex items-start gap-2.5 text-xs ${
                printerProfile === 'pt-d600'
                  ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/80 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
                  : 'border-blue-200 dark:border-blue-900/60 bg-blue-50/80 dark:bg-blue-950/30 text-blue-900 dark:text-blue-200'
              }`}
            >
              <Info
                className={`w-4 h-4 shrink-0 mt-0.5 ${
                  printerProfile === 'pt-d600'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-blue-600 dark:text-blue-400'
                }`}
              />
              <div className="space-y-1 leading-relaxed">
                <div className="font-semibold">
                  Panduan Cetak {activeProfileSpec.model} ({activeSetting.lengthIn.toFixed(2)}&quot; ×{' '}
                  {activeSetting.widthIn.toFixed(2)}&quot;)
                </div>
                {printerProfile === 'pt-d600' ? (
                  <p>
                    Pada dialog cetak browser, pilih printer <strong>Brother P-touch PT-D600</strong>, atur{' '}
                    <strong>Width: {activeSetting.widthIn.toFixed(2)}&quot;</strong>,{' '}
                    <strong>Length: {activeSetting.lengthIn.toFixed(2)}&quot;</strong>,{' '}
                    <strong>Feed: {activeSetting.feedIn.toFixed(2)}&quot;</strong>,{' '}
                    <strong>Orientation: {activeSetting.orientation === 'landscape' ? 'Landscape' : 'Portrait'}</strong>,{' '}
                    <strong>Skala: 100%</strong>, aktifkan <strong>Background graphics</strong>, Margin{' '}
                    <strong>None / 0</strong>, dan <strong>Headers and footers: Nonaktif</strong>.
                  </p>
                ) : (
                  <p>
                    Pada dialog cetak browser, pilih printer <strong>Brother P-touch P900W</strong>, atur{' '}
                    <strong>Width: {activeSetting.widthIn.toFixed(2)}&quot;</strong>,{' '}
                    <strong>Length: {activeSetting.lengthIn.toFixed(2)}&quot;</strong> (pita{' '}
                    <strong>TZe / HGe</strong>),{' '}
                    <strong>Orientation: {activeSetting.orientation === 'landscape' ? 'Landscape' : 'Portrait'}</strong>,{' '}
                    <strong>Skala: 100%</strong>, aktifkan <strong>Background graphics</strong>, Margin{' '}
                    <strong>None / 0</strong>, dan <strong>Headers and footers: Nonaktif</strong>.
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Footer Actions (Left-aligned with safe-area bottom spacing) */}
          <div className="flex flex-wrap items-center justify-start gap-2.5 px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
            <button
              type="button"
              disabled={isPrinting}
              onClick={onClose}
              className="min-h-[42px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              Tutup
            </button>
            {rendered.length === 1 && (
              <button
                type="button"
                disabled={generating || isPrinting}
                onClick={() => handleDownloadSingle(rendered[0])}
                className="min-h-[42px] inline-flex items-center gap-1.5 px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Unduh PNG</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void handlePrint('p900w')}
              disabled={activeTargets.length === 0 || generating || isPrinting}
              className="min-h-[42px] inline-flex items-center gap-1.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>
                {generating && printerProfile === 'p900w'
                  ? 'Menyiapkan QR...'
                  : printing === 'p900w'
                  ? 'Membuka Print...'
                  : activeTargets.length > 1
                  ? `Cetak ${activeTargets.length} Label (P900W — 2.30" x 0.94")`
                  : 'Cetak Label (P900W — 2.30" x 0.94")'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => void handlePrint('pt-d600')}
              disabled={activeTargets.length === 0 || generating || isPrinting}
              className="min-h-[42px] inline-flex items-center gap-1.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>
                {generating && printerProfile === 'pt-d600'
                  ? 'Menyiapkan QR...'
                  : printing === 'pt-d600'
                  ? 'Membuka Print...'
                  : activeTargets.length > 1
                  ? `Cetak ${activeTargets.length} Label (PT-D600 — 3.94" x 0.94")`
                  : 'Cetak Label (PT-D600 — 3.94" x 0.94")'}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Dedicated Print Sheet Portal mounted directly under document.body (fixes blank print pages) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <div id="itops-label-print-sheet" ref={printSheetRef} aria-hidden="true">
            {rendered.map((item) => (
              <div key={item.asset.id} className="itops-print-label-page">
                <img
                  src={item.stickerUrl}
                  alt={item.displayCode}
                  style={{
                    width: `${(isSideways ? portalLayout.imgHIn : portalLayout.imgWIn).toFixed(3)}in`,
                    height: `${(isSideways ? portalLayout.imgWIn : portalLayout.imgHIn).toFixed(3)}in`,
                    objectFit: 'contain',
                    transform: printImgTransform,
                    transformOrigin: 'center center',
                    display: 'block',
                  }}
                />
              </div>
            ))}
          </div>,
          document.body
        )}
    </>
  );
};

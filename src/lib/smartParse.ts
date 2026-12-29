import type {
  AttachmentType,
  TicketCategory,
  TicketPriority,
  TicketSource,
} from '../types';

export interface SmartParseResult {
  title: string;
  source: TicketSource | null;
  reporter_name: string;
  reporter_division: string;
  location_asset: string;
  category: TicketCategory;
  priority: TicketPriority;
  suggestedAttachmentType: AttachmentType | null;
}

const DIVISION_KEYWORDS: { pattern: RegExp; division: string }[] = [
  { pattern: /\b(akunting|accounting|akuntansi)\b/i, division: 'Akunting' },
  { pattern: /\b(finance|keuangan|kasir)\b/i, division: 'Finance / Kasir' },
  { pattern: /\b(hrd|hr|personalia|sdm)\b/i, division: 'HRD' },
  { pattern: /\b(sales|penjualan|marketing|pemasaran)\b/i, division: 'Sales & Marketing' },
  { pattern: /\b(gudang|warehouse|logistik|pengiriman)\b/i, division: 'Gudang & Logistik' },
  { pattern: /\b(resepsionis|front office|lobby|admin)\b/i, division: 'Admin & Front Office' },
  { pattern: /\b(operasional|ops|produksi)\b/i, division: 'Operasional' },
  { pattern: /\b(direksi|direktur|manager|pimpinan)\b/i, division: 'Manajemen' },
];

export function parseQuickText(rawInput: string): SmartParseResult {
  const text = rawInput.trim().replace(/\s+/g, ' ');
  if (!text) {
    return {
      title: '',
      source: null,
      reporter_name: '',
      reporter_division: '',
      location_asset: '',
      category: 'Lainnya',
      priority: 'Sedang',
      suggestedAttachmentType: null,
    };
  }

  const lower = text.toLowerCase();

  // 1. Source detection
  let source: TicketSource | null = null;
  if (/\b(wa|whatsapp|chat|japri|grup)\b/i.test(text)) source = 'WhatsApp';
  else if (/\b(telp|telepon|tlp|nelpon|call|hp|ext)\b/i.test(text)) source = 'Telepon';
  else if (/\b(email|e-mail|mail|surat)\b/i.test(text)) source = 'Email';
  else if (/\b(walk[- ]?in|datang langsung|ketemu|ke ruangan|meja)\b/i.test(text)) source = 'Walk-in';
  else if (/\b(internal|rutin|maintenance|jadwal|monitoring|audit)\b/i.test(text)) source = 'Internal';

  // 2. Category detection
  let category: TicketCategory = 'Lainnya';
  if (/\b(printer|tinta|toner|cartridge|scan|scanner|paper jam|kertas macet|epson|canon|hp laser)\b/i.test(lower)) {
    category = 'Printer';
  } else if (/\b(wifi|wi-fi|internet|jaringan|lan|kabel lan|switch|router|mikrotik|vpn|ip|lemot koneksi|putus-putus|tidak konek|ga konek|gak konek|no internet)\b/i.test(lower)) {
    category = 'Jaringan';
  } else if (/\b(password|login|akun|akses|reset|email kantor|izin|permission|terkunci|locked|user baru|resign|nonaktif|otp)\b/i.test(lower)) {
    category = 'Akun/Akses';
  } else if (/\b(pc|komputer|laptop|monitor|keyboard|mouse|mati total|nyala|cpu|ram|ssd|harddisk|blue screen|bsod|ups|proyektor|cctv|kabel putus)\b/i.test(lower)) {
    category = 'Hardware';
  } else if (/\b(aplikasi|software|windows|office|excel|word|erp|pos|kasir app|error|crash|update|install|instal|antivirus|browser|chrome)\b/i.test(lower)) {
    category = 'Software';
  }

  // 3. Priority detection
  let priority: TicketPriority = 'Sedang';
  if (/\b(critical|kritis|server down|jaringan mati total|semua mati|seluruh kantor|kasir mati|tidak bisa jualan|darurat|urgensi tinggi)\b/i.test(lower)) {
    priority = 'Critical';
  } else if (/\b(urgent|segera|asap|mati total|tidak bisa kerja|ga bisa kerja|gak bisa kerja|error parah|blue screen|bsod|tadi pagi|dari pagi|deadline|bos|direktur|kasir)\b/i.test(lower)) {
    priority = 'Tinggi';
  } else if (/\b(nanti|santai|tidak buru|low|rendah|rutin|jadwal|rapikan|backup rutin|update biasa|cek berkala)\b/i.test(lower)) {
    priority = 'Rendah';
  }

  // 4. Reporter name extraction (patterns like "Bu Rina WA:", "Pak Budi telp:", "Dari Andi:")
  let reporterName = '';
  const reporterMatch =
    text.match(/^((?:bu|ibu|pak|bapak|mas|mbak|mba|kak|sdr|dari)\s+[A-Za-z][A-Za-z.'\s]{1,24}?)(?:\s*(?:wa|whatsapp|telp|telepon|tlp|email|chat|lapor|bilang|minta|infokan)?\s*[:,\-–])/i) ||
    text.match(/^([A-Za-z][A-Za-z.]{2,20})\s+(?:wa|whatsapp|telp|telepon|chat)\s*[:,\-–]/i);
  if (reporterMatch && reporterMatch[1]) {
    reporterName = reporterMatch[1].replace(/\s+/g, ' ').trim();
  }

  // 5. Division detection
  let reporterDivision = '';
  for (const item of DIVISION_KEYWORDS) {
    if (item.pattern.test(text)) {
      reporterDivision = item.division;
      break;
    }
  }

  // 6. Location / Asset extraction
  let locationAsset = '';
  const assetMatch = text.match(
    /\b((?:printer|pc|komputer|laptop|monitor|scanner|router|switch|access point|ap|cctv|ups|mesin absen|pos)\s+[A-Za-z0-9/.\-]+(?:\s+[A-Za-z0-9/.\-]+){0,2})/i
  );
  if (assetMatch && assetMatch[1]) {
    locationAsset = assetMatch[1]
      .replace(/\b(mati|rusak|error|macet|lemot|putus|total|tidak|ga|gak|dari|tadi|pagi|siang|sore)\b.*$/i, '')
      .trim();
    // Capitalize first letter
    if (locationAsset) {
      locationAsset = locationAsset.charAt(0).toUpperCase() + locationAsset.slice(1);
    }
  }

  // 7. Clean summary title (strip leading "Bu Rina WA: ")
  let title = text.replace(/^[^:]{2,35}:\s*/, '').trim();
  if (!title || title.length < 4) title = text;
  if (title.length > 96) {
    title = title.slice(0, 93).trimEnd() + '...';
  }
  title = title.charAt(0).toUpperCase() + title.slice(1);

  return {
    title,
    source,
    reporter_name: reporterName,
    reporter_division: reporterDivision,
    location_asset: locationAsset,
    category,
    priority,
    suggestedAttachmentType: source === 'WhatsApp' ? 'Screenshot WA' : null,
  };
}

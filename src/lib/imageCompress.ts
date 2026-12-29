export interface CompressedImageResult {
  blob: Blob;
  preview_url: string;
  mime_type: string;
  size_bytes: number;
  original_size_bytes: number;
  file_name: string;
}

const MAX_DIMENSION = 1280;
const QUALITY = 0.78;
const ALLOWED_INPUT_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];

function replaceExt(name: string, ext: string): string {
  const clean = name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const dot = clean.lastIndexOf('.');
  return (dot > 0 ? clean.slice(0, dot) : clean) + ext;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    img.src = src;
  });
}

async function decodeWithOrientation(file: File): Promise<{
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fallback to HTMLImageElement below
    }
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImage(objectUrl);
    return {
      source: img,
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      cleanup: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Gagal mengompresi gambar.'));
      },
      mimeType,
      quality
    );
  });
}

export async function compressImageFile(
  file: File,
  fallbackName?: string
): Promise<CompressedImageResult> {
  if (!file.type || !ALLOWED_INPUT_TYPES.includes(file.type.toLowerCase())) {
    if (!file.type.startsWith('image/')) {
      throw new Error('Format file harus berupa gambar (JPG, PNG, atau WebP).');
    }
  }

  const decoded = await decodeWithOrientation(file);
  try {
    let { width, height } = decoded;

    if (width > MAX_DIMENSION || height > MAX_DIMENSION) {
      if (width >= height) {
        height = Math.round((height / width) * MAX_DIMENSION);
        width = MAX_DIMENSION;
      } else {
        width = Math.round((width / height) * MAX_DIMENSION);
        height = MAX_DIMENSION;
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, width);
    canvas.height = Math.max(1, height);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser tidak mendukung Canvas 2D untuk kompresi gambar.');
    }

    // Fill white background for PNG transparency converted to JPEG/WebP
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(decoded.source, 0, 0, canvas.width, canvas.height);

    // Prefer WebP when supported, fallback to JPEG
    let outputMime = 'image/jpeg';
    let blob = await canvasToBlob(canvas, 'image/webp', QUALITY);
    if (blob.type === 'image/webp' && blob.size > 0) {
      outputMime = 'image/webp';
    } else {
      blob = await canvasToBlob(canvas, 'image/jpeg', QUALITY);
    }

    // Keep original only if smaller AND already within 1280px bounds
    const resized =
      decoded.width > MAX_DIMENSION || decoded.height > MAX_DIMENSION;
    const finalBlob =
      resized || blob.size < file.size || file.size > 700 * 1024 ? blob : file;
    const finalMime = finalBlob === file ? file.type || outputMime : outputMime;
    const ext =
      finalMime === 'image/webp' ? '.webp' : finalMime === 'image/png' ? '.png' : '.jpg';

    const previewUrl = await blobToDataUrl(finalBlob);
    const baseName = fallbackName || file.name || `bukti_${Date.now()}`;

    return {
      blob: finalBlob,
      preview_url: previewUrl,
      mime_type: finalMime,
      size_bytes: finalBlob.size,
      original_size_bytes: file.size,
      file_name: replaceExt(baseName, ext),
    };
  } finally {
    decoded.cleanup();
  }
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Gagal membuat preview gambar.'));
    reader.readAsDataURL(blob);
  });
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function isSafeImageUrl(url: string): boolean {
  if (!url) return false;
  if (url.startsWith('https://') || url.startsWith('http://') || url.startsWith('blob:')) {
    return true;
  }
  if (/^data:image\/(jpeg|jpg|png|webp);base64,/i.test(url)) {
    return true;
  }
  return false;
}

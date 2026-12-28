import {type ReportPhoto} from '../types';

export function makeId(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Compresses uploaded/pasted images to crisp report-ready JPEG/PNG data URLs
 * so IndexedDB stays fast and A4 PDF printing remains sharp without bloat.
 */
export async function fileToReportPhoto(file: File, caption = ''): Promise<ReportPhoto> {
  const isPng = file.type === 'image/png';
  const rawDataUrl = await readAsDataUrl(file);

  try {
    const img = await loadImage(rawDataUrl);
    const maxDim = 1400;
    let {width, height} = img;

    if (width > maxDim || height > maxDim) {
      const ratio = Math.min(maxDim / width, maxDim / height);
      width = Math.round(width * ratio);
      height = Math.round(height * ratio);
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return {
        id: makeId('img'),
        dataUrl: rawDataUrl,
        caption,
        mimeType: file.type || 'image/jpeg',
        name: file.name,
      };
    }

    if (!isPng) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
    }
    ctx.drawImage(img, 0, 0, width, height);

    const outMime = isPng && width * height < 600_000 ? 'image/png' : 'image/jpeg';
    const dataUrl = outMime === 'image/png' ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.84);

    return {
      id: makeId('img'),
      dataUrl,
      caption,
      mimeType: outMime,
      name: file.name,
    };
  } catch {
    return {
      id: makeId('img'),
      dataUrl: rawDataUrl,
      caption,
      mimeType: file.type || 'image/jpeg',
      name: file.name,
    };
  }
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal memuat gambar.'));
    img.src = src;
  });
}

export function extractBase64Payload(dataUrl: string): {data: string; mimeType: string} {
  const match = dataUrl.match(/^data:([^;]+);base64,(.*)$/);
  if (!match) {
    return {data: dataUrl, mimeType: 'image/jpeg'};
  }
  return {mimeType: match[1], data: match[2]};
}

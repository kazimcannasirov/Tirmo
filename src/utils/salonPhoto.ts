import { tx } from "../i18n/core";
export const MAX_PHOTO_SOURCE_LENGTH = 100000;
export function validPhotoSource(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > MAX_PHOTO_SOURCE_LENGTH) return false;
  if (/^data:image\/(jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value)) return true;
  try { const u = new URL(value); return value.length <= 2048 && u.protocol === 'https:' && !u.username && !u.password; } catch { return false; }
}
/** Local compression, orientation handling and re-encoding strip image metadata. */
export async function compressSalonPhoto(file: File): Promise<string> {
  if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 12 * 1024 * 1024) throw Error(tx("salon.m1a61deeeb8"));
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url; await img.decode();
    if (!img.width || !img.height || img.width * img.height > 50000000) throw Error(tx("salon.mdaa4f99d88"));
    const canvas = document.createElement('canvas');
    for (const edge of [1280,1080,960,800,640,540,400]) {
      const ratio = Math.min(1, edge / Math.max(img.width,img.height));
      canvas.width = Math.max(1,Math.round(img.width*ratio)); canvas.height = Math.max(1,Math.round(img.height*ratio));
      const context = canvas.getContext('2d'); if (!context) throw Error(tx("salon.m5dd32b2dc5"));
      context.imageSmoothingEnabled = true; context.imageSmoothingQuality = 'high';
      context.fillStyle = '#FAF6F0'; context.fillRect(0,0,canvas.width,canvas.height); context.drawImage(img,0,0,canvas.width,canvas.height);
      for (const quality of [0.86,0.82,0.76,0.7,0.62,0.54]) { let src = canvas.toDataURL('image/webp',quality); if (!src.startsWith('data:image/webp;')) src = canvas.toDataURL('image/jpeg',quality); if (validPhotoSource(src)) return src; }
    }
    throw Error(tx("salon.m7fce00ff41"));
  } finally { URL.revokeObjectURL(url); }
}


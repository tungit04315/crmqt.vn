import { api } from '@/lib/api';
import { compressImage, makeThumb, type Compressed } from '@/lib/image-webp';
import type { ImageDto } from '@/lib/training-images-core';

/** Nén ảnh rồi lưu vào thư viện; trả thông tin ảnh (đường dẫn nội bộ) và kết quả nén. */
export async function uploadToLibrary(file: File, folderId: string | null, name?: string): Promise<{ id: string; src: string; compressed: Compressed }> {
  const compressed = await compressImage(file), thumb = await makeThumb(compressed.dataUrl);
  const r = await api<{ id: string; src: string }>('/api/training/images', { method: 'POST', json: { requestId: crypto.randomUUID(), folderId, name: (name ?? file.name.replace(/\.[^.]+$/, '')).slice(0, 120) || 'Ảnh', dataUrl: compressed.dataUrl, thumb, width: compressed.width, height: compressed.height } });
  return { ...r, compressed };
}
export type { ImageDto };

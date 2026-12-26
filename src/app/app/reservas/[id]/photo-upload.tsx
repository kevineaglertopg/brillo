'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { Icon } from '@/components/icon';
import { useI18n } from '@/lib/i18n/client';

/**
 * Phone photos weigh several MB: more than the server accepts in one request, and slow on mobile data.
 * Shrink them here to a JPEG that still shows the detail. If the browser can't, send the original.
 */
async function shrink(file: File): Promise<File> {
  try {
    const img = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, 2000 / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    img.close();
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.85));
    return blob && (blob.size < file.size || file.type !== 'image/jpeg') ? new File([blob], 'foto.jpg', { type: 'image/jpeg' }) : file;
  } catch {
    return file;
  }
}

export function PhotoUpload({ bookingId, kind, label }: { bookingId: string; kind: 'before' | 'after' | 'issue'; label: string }) {
  const router = useRouter();
  const { t, tr } = useI18n();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    setError(null);
    try {
      for (const original of Array.from(files).slice(0, 10)) {
        const file = await shrink(original);
        const fd = new FormData();
        fd.set('file', file);
        fd.set('bookingId', bookingId);
        fd.set('kind', kind);
        const r = await fetch('/api/photos', { method: 'POST', body: fd });
        if (!r.ok) {
          const msg = (await r.json().catch(() => ({}))).error;
          setError(msg ? tr(msg) : r.status === 413 ? t('La foto es muy pesada. Prueba con otra.', 'The photo is too large. Try another one.') : t('No se pudo subir', 'Upload failed'));
          break;
        }
      }
      if (files.length > 10) setError((e) => e ?? t('Subimos las primeras 10 fotos. Elige las demás de nuevo.', 'We uploaded the first 10 photos. Pick the rest again.'));
    } catch {
      setError(t('Se cortó la conexión. Intenta subirla de nuevo.', 'The connection dropped. Try uploading it again.'));
    }
    setBusy(false);
    if (input.current) input.current.value = '';
    router.refresh();
  }

  return (
    <div>
      <label className="btn btn-sm cursor-pointer">
        <Icon name="camera" /> {busy ? t('Subiendo…', 'Uploading…') : label}
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" disabled={busy} onChange={(e) => upload(e.target.files)} />
      </label>
      {error && <p className="mt-1 text-xs text-red-700">{error}</p>}
    </div>
  );
}

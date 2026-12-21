'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { Icon } from '@/components/icon';
import { useI18n } from '@/lib/i18n/client';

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
    for (const file of Array.from(files).slice(0, 10)) {
      const fd = new FormData();
      fd.set('file', file);
      fd.set('bookingId', bookingId);
      fd.set('kind', kind);
      const r = await fetch('/api/photos', { method: 'POST', body: fd });
      if (!r.ok) {
        const msg = (await r.json().catch(() => ({}))).error;
        setError(msg ? tr(msg) : t('No se pudo subir', 'Upload failed'));
        break;
      }
    }
    setBusy(false);
    if (input.current) input.current.value = '';
    router.refresh();
  }

  return (
    <div>
      <label className="btn btn-sm cursor-pointer">
        <Icon name="camera" /> {busy ? t('Subiendo…', 'Uploading…') : label}
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/heic" capture="environment" multiple className="sr-only" disabled={busy} onChange={(e) => upload(e.target.files)} />
      </label>
      {error && <p className="mt-1 text-xs text-red-700">{error}</p>}
    </div>
  );
}

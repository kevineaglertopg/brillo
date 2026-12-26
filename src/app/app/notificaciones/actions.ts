'use server';

import { requireMe } from '@/lib/auth';
import { getLang } from '@/lib/i18n/server';
import { act, deps } from '@/lib/server';
import { savePrefs } from '@/lib/services/alerts';

export async function savePrefsAction(formData: FormData) {
  const me = await requireMe();
  const lang = await getLang();
  await act(
    () => savePrefs(deps(), me.id, { email: formData.has('email'), whatsapp: formData.has('whatsapp'), phone: String(formData.get('phone') ?? '').trim(), lang }),
    '/app/notificaciones',
    'Avisos guardados',
  );
}

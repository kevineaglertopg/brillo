'use server';

import { requireMe } from '@/lib/auth';
import { act, deps } from '@/lib/server';
import { declineOffer } from '@/lib/services/replacements';

const isId = (s: string) => /^[0-9a-f-]{36}$/i.test(s);

export async function declineOfferAction(formData: FormData) {
  const me = await requireMe('cleaner');
  const id = String(formData.get('id') ?? '');
  await act(async () => isId(id) && declineOffer(deps(), me.id, id), '/app/trabajos', 'Gracias por avisar. Se lo ofrecemos a otra persona.');
}

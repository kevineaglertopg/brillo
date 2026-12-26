'use client';

import { MessagePage } from '@/components/message-page';
import { useI18n } from '@/lib/i18n/client';

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  const { t } = useI18n();
  return (
    <MessagePage title={t('Algo salió mal', 'Something went wrong')} text={t('No pudimos cargar esta página. Intenta de nuevo; si sigue igual, escribe a soporte@naki.cl.', "We couldn't load this page. Try again; if it keeps happening, write to soporte@naki.cl.")} href="/" cta={t('Ir al inicio', 'Go to the home page')}>
      <button type="button" className="btn-primary" onClick={reset}>{t('Intentar de nuevo', 'Try again')}</button>
    </MessagePage>
  );
}

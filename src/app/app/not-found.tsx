import { MessagePage } from '@/components/message-page';
import { getI18n } from '@/lib/i18n/server';

export default async function NotFound() {
  const { t } = await getI18n();
  return <MessagePage title={t('No encontramos lo que buscas', "We can't find what you're looking for")} text={t('Puede que ya no exista, que otra persona haya tomado el trabajo o que no tengas acceso con esta cuenta.', 'It may no longer exist, someone else may have taken the job, or this account may not have access.')} href="/app" cta={t('Volver al inicio', 'Back to home')} />;
}

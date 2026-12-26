import { MessagePage } from '@/components/message-page';
import { getI18n } from '@/lib/i18n/server';

export default async function NotFound() {
  const { t } = await getI18n();
  return <MessagePage title={t('No encontramos esta página', "We can't find this page")} text={t('Puede que el enlace esté mal escrito o que la página ya no exista.', 'The link may be mistyped, or the page no longer exists.')} href="/" cta={t('Ir al inicio', 'Go to the home page')} />;
}

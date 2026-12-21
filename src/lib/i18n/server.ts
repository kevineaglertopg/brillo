import 'server-only';
import { cookies, headers } from 'next/headers';
import { cache } from 'react';
import { LANG_COOKIE, isLang, langFromAcceptLanguage, makeI18n, type I18n, type Lang } from './index';

/** Language of the current request: the user's choice (cookie), else the browser's preference, else Spanish. */
export const getLang = cache(async (): Promise<Lang> => {
  const chosen = (await cookies()).get(LANG_COOKIE)?.value;
  if (isLang(chosen)) return chosen;
  return langFromAcceptLanguage((await headers()).get('accept-language'));
});

export const getI18n = cache(async (): Promise<I18n> => makeI18n(await getLang()));

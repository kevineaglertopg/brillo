import { cookies } from 'next/headers';
import { DESIGN_COOKIE, isDesign, type Design } from './design';

export async function getDesign(): Promise<Design> {
  const v = (await cookies()).get(DESIGN_COOKIE)?.value;
  return isDesign(v) ? v : 'a';
}

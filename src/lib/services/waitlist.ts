import { z } from 'zod';
import { WAITLIST_COMUNAS } from '@/lib/comunas';
import { asService, type Sql } from '@/lib/db/sql';

export const SEGMENTS = {
  host: 'Anfitrión de Airbnb',
  manager: 'Administro varias propiedades',
  home: 'Mi hogar',
  office: 'Mi oficina',
  cleaner: 'Quiero trabajar limpiando',
} as const;

export const SEGMENTS_EN: Record<keyof typeof SEGMENTS, string> = {
  host: 'Airbnb host',
  manager: 'I manage several properties',
  home: 'My home',
  office: 'My office',
  cleaner: 'I want to work as a cleaner',
};

export const WaitlistInput = z.object({
  email: z.string().trim().toLowerCase().email().max(200),
  name: z.string().trim().max(120).default(''),
  segment: z.enum(Object.keys(SEGMENTS) as [keyof typeof SEGMENTS, ...(keyof typeof SEGMENTS)[]]),
  comuna: z.union([z.enum(WAITLIST_COMUNAS as [string, ...string[]]), z.literal('Otra'), z.literal('')]).default(''),
  properties: z.coerce.number().int().min(0).max(1000).optional(),
  source: z.string().trim().max(80).optional(),
});

/** Adds or updates a waitlist entry (signing up twice just updates it). */
export async function joinWaitlist(sql: Sql, raw: z.input<typeof WaitlistInput>) {
  const w = WaitlistInput.parse(raw);
  await asService(sql, (tx) =>
    tx.query(
      `insert into public.waitlist (email, name, segment, comuna, properties, source) values ($1,$2,$3,$4,$5,$6)
       on conflict (lower(email)) do update set name = coalesce(nullif(excluded.name, ''), waitlist.name), segment = excluded.segment,
         comuna = coalesce(nullif(excluded.comuna, ''), waitlist.comuna), properties = coalesce(excluded.properties, waitlist.properties)`,
      [w.email, w.name, w.segment, w.comuna, w.properties ?? null, w.source ?? null],
    ),
  );
}

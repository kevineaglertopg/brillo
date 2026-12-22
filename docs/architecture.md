# Architecture

```
Browser ──► Next.js 16 (App Router, server actions)
              │  auth: Supabase Auth (cookies)            [dev: one-click demo users]
              │  reads: SQL as the user  → Postgres RLS decides visibility
              │  writes: booking service (service role) → domain state machine
              ▼
          Postgres (Supabase)  ◄── payment_ops outbox ──► PaymentProvider (Mercado Pago | mock)
          Storage (photos, signed URLs)                    ▲ webhook (signature-verified, re-fetched)
          cron /api/cron/tick: auto-release · auto-escalate · expire unpaid · retry PSP ops
```

## Layers

| Layer | Path | Notes |
|---|---|---|
| Domain | `src/core` | Pure TS: pricing, checklist, **booking state machine** (`transition()` returns next state + effects). No I/O. |
| Service | `src/lib/services/bookings.ts` | Loads state, computes server-side facts (evidence counts, schedule conflicts), runs `transition()`, persists via `apply_booking_transition()` in one transaction with optimistic versioning. |
| Payments | `src/lib/payments` | `PaymentProvider` interface; `MockProvider`; `MercadoPagoProvider` (REST, idempotency keys). |
| Database | `supabase/migrations` | Schema, RLS, `apply_booking_transition`, `claim_payment_ops` (`for update skip locked`). |
| UI | `src/app` | Server components; the only client components are the booking form (live quote), photo upload and card form. |

## Money invariants

- `charge − refund = cleaner payout + platform net` for every settlement (property-tested over random amounts).
- Naki never stores card data and never holds a user balance; it only instructs the PSP to capture, void or refund.
- Every PSP instruction is written to `payment_ops` **in the same transaction** as the booking change, then executed with an idempotency key; failures retry with exponential backoff and alert staff after 8 attempts.

## Security

- RLS on every table. Users cannot change booking status, ratings, roles, verification or ledger rows (tested).
- Column-level grants: users may update only harmless columns of their own profile.
- Addresses and door codes live in `property_access`, visible only to the owner, staff, and the assigned cleaner within 48 h of the job.
- Unpaid bookings are invisible to cleaners. Signup metadata cannot grant staff roles.
- Photos: server-generated paths, type/size limits, signed URLs, permission checked before storage.
- Mercado Pago webhooks: HMAC signature check, then the payment is re-read from the API.
- Dev auth mode refuses to run on a Vercel production deployment; the mock PSP refuses to run in production.

## Known gaps / next steps

1. Mercado Pago sandbox validation (authorization lifetime, partial capture), or the split/OAuth model depending on legal advice.
2. Identity verification provider (cédula + selfie) instead of manual admin checks.
3. Airbnb calendar: see [airbnb-calendar.md](airbnb-calendar.md). Other calendars (Booking.com) are not supported, and the unused `properties.ical_url` column can be dropped.
4. Recurring bookings (`recurrence`, `series_id` columns exist; generator not built).
5. Real providers for payouts, WhatsApp and receipts: simulated today, see [automatizacion.md](automatizacion.md).
6. Realtime chat (currently refresh-based).

# Airbnb calendar

A host pastes the calendar link of each listing in **/app/calendario**. Each guest checkout becomes a suggested cleaning. The host schedules it with one click or skips it. More than 3 days ahead nothing is paid: the app asks for the payment 3 days before, reminds at 48 h and releases the date at 24 h if it is still unpaid. Nothing is booked, moved, cancelled or charged automatically.

- **What Airbnb's link gives:** the dates of each reservation. No checkout time, guest name or number of guests, so the host sets the usual times. Dates the host blocked are ignored. Naki never stores the reservation link or phone digits that the file includes.
- **When it is read:** when connecting, then by `/api/cron/tick`, at most every 30 minutes per calendar and 20 calendars per run. That endpoint has to be called every few minutes; Airbnb's own file can also lag behind.
- **Changes:** a suggestion follows the reservation if it moves or is cancelled. If the cleaning is already booked, the host gets one notification and decides.
- **Broken downloads:** anything that is not a complete calendar counts as an error and changes nothing.

## Safety

- The link works like a password, so it is not in `properties` (cleaners can read that row). `property_calendars` and `calendar_turnovers` are only reachable by the server, and the link is never sent back to the browser.
- The server only fetches `https://` calendar paths on the Airbnb domains listed in `src/core/calendar.ts`, checks every redirect, and limits time and size.

## Turning it on

Apply `supabase/migrations/20261222000011_airbnb_calendar.sql`. Until then the page says "coming soon" and the scheduled task skips it. Disconnecting a calendar never affects cleanings already booked.

Code: `src/core/calendar.ts` (reading and comparing), `src/lib/services/calendars.ts` (everything else).

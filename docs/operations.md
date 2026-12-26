# Operación

## Tareas automáticas (cada 5 minutos)

El endpoint `/api/cron/tick` libera pagos cuyo plazo de revisión venció, escala reclamos sin acuerdo,
vence reservas impagas o transferencias que no llegaron y reintenta operaciones de pago.

El plan gratuito de Vercel solo permite crons diarios, así que el disparador principal está en
Supabase (`pg_cron` + `pg_net`). El cron diario de `vercel.json` queda como respaldo.

```sql
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('brillo-tick', '*/5 * * * *', $$
  select net.http_get(
    url := 'https://TU-DOMINIO/api/cron/tick',
    headers := jsonb_build_object('Authorization', 'Bearer ' || 'CRON_SECRET'),
    timeout_milliseconds := 25000)
$$);
-- revisar ejecuciones:
select status_code, created from net._http_response order by created desc limit 5;
-- pausar: select cron.unschedule('brillo-tick');
```

Reemplaza `TU-DOMINIO` y `CRON_SECRET` (el mismo valor configurado en Vercel).

Después de esas tareas corre la automatización diaria (transferencias, reemplazos, avisos, boletas y resumen mensual): ver [automatizacion.md](automatizacion.md).

## Limpiadores: índice de cumplimiento

- Cancelar con 24 h o más de anticipación: sin consecuencias.
- Cancelar con menos de 24 h o no presentarse: queda una incidencia y baja el índice
  (`trabajos completados / (completados + incidencias no justificadas)`), visible para los clientes.
- Sin multas ni suspensiones automáticas. Soporte puede justificar incidencias (fuerza mayor)
  en **Casos → Incidencias de limpiadores**. El administrador puede suspender manualmente
  solo en casos graves (fraude, mal comportamiento).

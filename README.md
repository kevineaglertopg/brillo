# Naki

Marketplace de limpieza para anfitriones de Airbnb y administradores de propiedades en Chile, con **pago retenido en garantía** hasta que el cliente aprueba el trabajo.

- **Anfitriones**: registran propiedades, reservan con precio fijo, ven checklist + fotos, aprueban o reclaman.
- **Limpiadores**: verificación, trabajos disponibles por comuna, check-in, checklist por ambiente, fotos, pago asegurado.
- **Soporte**: cola de casos, negociación de reembolsos, resolución con evidencias, reasignación con bono.
- **Administración**: verificación de limpiadores, pagos a limpiadores (CSV para el banco), auditoría, métricas.
- **Seguridad y confianza**: código de conducta que cada limpiador acepta antes de trabajar, foto del antes obligatoria, reclamos por objetos faltantes directo a Soporte, reportes de incidentes y chat sin datos de contacto. Ver [`docs/seguridad-y-metricas.md`](docs/seguridad-y-metricas.md).
- **Métricas y lista de espera**: banner de cookies con consentimiento, métricas propias sin IP, panel de embudo y lista de espera exportable.
- **Retención**: comisión decreciente por nivel y por cliente recurrente, pago a limpiadoras el mismo día, niveles de cliente gratis por uso, prepago por transferencia para cuentas habilitadas (oculto en el piloto: solo tarjeta), reemplazo garantizado y alerta de clientes que dejan de reservar. Ver [`docs/retencion.md`](docs/retencion.md).

## Correr en local (sin cuentas externas)

```bash
npm install
npm run devdb      # Postgres embebido con migraciones y datos de demo (puerto 54329)
npm run dev        # en otra terminal → http://localhost:3000
```

`.env.development` activa el **modo demo**: login con un clic (anfitriona, administrador de propiedades, limpiadoras, soporte, admin) y pagos simulados. `npm run devdb -- --reset` reinicia los datos.

## Pruebas

```bash
npm test           # 132 pruebas: dominio, RLS en Postgres real (PGlite), flujos completos del servicio, adaptador de Mercado Pago
npm run typecheck
npm run build
```

## Producción

1. **Supabase**: crea el proyecto, aplica `supabase/migrations/*` (`supabase db push`), activa Auth por correo y carga las plantillas de [`supabase/templates`](supabase/templates/README.md).
2. **Mercado Pago**: credenciales de producción, `PAYMENT_PROVIDER=mercadopago`, webhook a `/api/webhooks/mercadopago` con secreto.
3. **Vercel**: variables de `.env.example`. Las tareas automáticas corren cada 5 min desde Supabase (`pg_cron`); ver [`docs/operations.md`](docs/operations.md).
4. Revisión legal y tributaria antes de lanzar: ver [`docs/legal-brief-es.md`](docs/legal-brief-es.md).

## Arquitectura

Ver [`docs/architecture.md`](docs/architecture.md).

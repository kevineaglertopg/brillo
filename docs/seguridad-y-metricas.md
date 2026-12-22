# Seguridad, confianza y métricas

## Código de conducta de limpiadores

- Texto en `src/core/conduct.ts` (versión `CONDUCT_VERSION`). Página pública en `/conducta`, enlazada desde el pie de página y la sección "Tu casa queda en buenas manos".
- Un limpiador verificado **no puede aceptar trabajos** hasta aceptar la versión vigente (`performAction('accept')`). La aceptación se guarda con fecha en `cleaner_profiles.conduct_version` / `conduct_accepted_at`, y solo la escribe el servidor.
- Si se cambia el texto de forma relevante, sube `CONDUCT_VERSION`: todos deberán aceptarlo de nuevo.
- En la página del trabajo, el limpiador ve recordatorios antes del check-in y la advertencia de no compartir códigos ni copiar llaves.

## Evidencia y antirrobo

| Medida | Dónde |
|---|---|
| **Foto del antes obligatoria para el check-in** (`minBeforePhotos`, por defecto 1). Protege al limpiador ante reclamos falsos y al cliente ante daños. | `performAction('check_in')` |
| **Motivo "Falta un objeto"** en los reclamos: pasa directo a Soporte, sin negociación, con el pago retenido y aviso URGENTE. | `booking-machine.ts` (`open_dispute`) |
| **Reportes de incidentes**: el limpiador reporta daños accidentales (sin bajar su índice) o problemas de seguridad; el cliente reporta objetos faltantes o problemas de seguridad hasta 7 días después del turno. Van a la cola de Soporte en `/app/casos`. | `src/lib/services/safety.ts`, tabla `incident_reports` |
| **Chat sin datos de contacto**: se ocultan teléfonos, correos y enlaces de WhatsApp/Instagram entre cliente y limpiador (`maskContactsInChat`). | `src/core/contact-mask.ts` |
| **Consejos para anfitriones** (guardar objetos de valor, marcar zonas privadas) en Propiedades y en cada reserva. | `HOST_SAFETY_TIPS` |

Nada suspende cuentas automáticamente: un reporte no es prueba y los reclamos falsos para recuperar dinero son un abuso conocido. Soporte decide con el registro del turno (hora de check-in, fotos, checklist, chat).

## Cookies y métricas

- Banner propio (`src/components/cookie-consent.tsx`): **Aceptar**, **Rechazar** (igual de fácil) y **Configurar**. Se puede cambiar en "Preferencias de cookies" al pie de la página.
- Necesarias: sesión, seguridad y `naki_consent` (6 meses). Métricas (solo con permiso): `naki_vid`, identificador aleatorio de 12 meses.
- Eventos en la tabla `analytics_events` (solo el servidor puede leerla): visitas, clics en los botones principales (`data-track`), reserva creada, inscripción en la lista de espera. No se guarda IP ni navegador completo; las rutas se guardan sin ids; los datos se borran a los 13 meses (tarea programada). Los bots no se cuentan.
- Panel en `/app/admin/metricas`: visitantes, páginas, fuentes (utm_source o sitio de origen), dispositivos, tasa de aceptación del banner y embudo hasta el pago.
- Para medir campañas, usa enlaces con `?utm_source=instagram&utm_campaign=lanzamiento`.

## Lista de espera

- Formulario en la página principal (`#lista-de-espera`): nombre, correo, tipo (anfitrión, administrador, hogar, oficina, limpiador), comuna y n° de propiedades, con consentimiento explícito.
- Panel en `/app/admin/metricas` y descarga en CSV (`/api/admin/waitlist.csv`) para los correos del lanzamiento y como evidencia de demanda en las postulaciones a fondos.

## Pendiente de revisión legal

El código de conducta, la sección de cookies de la política de privacidad y el texto de consentimiento de la lista de espera son borradores: deben revisarse con el abogado junto con los términos (Ley 21.719).

# Retención: que quedarse en la app convenga más que arreglar por fuera

Con la comisión base (10 % al cliente + 10 % a la limpiadora), un cliente y una limpiadora que acuerdan por fuera se ahorran unos $3.600 cada uno por turno. Estas funciones buscan que quedarse valga más que eso, sin multas ni prohibiciones.

| Medida | Cómo funciona | Dónde está |
|---|---|---|
| **Comisión que baja con la lealtad** | Nivel Inicial 10 %, Plata 7 % (20 trabajos, ≥ 90 % de cumplimiento, ≥ 4,5★), Oro 5 % (60 trabajos, ≥ 95 %, ≥ 4,7★). Con un cliente al que ya atendió 3 veces o más, la limpiadora paga 5 %. Se aplica al aceptar el turno; el cliente paga lo mismo. Si la limpiadora se va del turno, vuelve la comisión base. | `src/core/loyalty.ts`, `performAction('accept')` |
| **Pago el mismo día** | Lo liberado antes de las 18:00 (hora de Chile) se transfiere el mismo día; lo posterior, al día siguiente antes de las 12:00. La notificación de pago lo promete con la hora exacta; el panel de administración ordena los pagos por plazo y marca los atrasados. La limpiadora ve sus "pagos en camino" en su perfil. | `payoutDueAt()` en `src/lib/services/time.ts`, panel `/app/admin`, `/app/perfil` |
| **Plan mensual por propiedad** | $9.990 al mes por propiedad: mientras está activo, las limpiezas de esa propiedad no pagan tarifa de servicio. Por ahora se paga por transferencia con el código del plan; un administrador registra el pago, que activa o extiende el plan 30 días. Recordatorio 5 días antes de vencer. | `src/lib/services/plans.ts`, migración `20261208000008_property_plans.sql`, `/app/propiedades` |
| **Reemplazo garantizado** | Si un turno pagado sigue sin limpiadora a 12 h del inicio, el bono sube a 25 % del pago, se avisa a las limpiadoras de la comuna y a Soporte. Una solicitud directa sin respuesta a 18 h del inicio se abre a todas. Si nadie llega, la reserva se cancela con devolución del 100 %. | acciones `boost_replacement`, `release_request`, `expire_unfilled` en `booking-machine.ts`, ejecutadas por el cron |
| **Alerta de posibles acuerdos por fuera** | El panel de administración lista parejas cliente–limpiadora con 3 o más limpiezas en que el cliente dejó de reservar hace más de 21 días, para llamarlo y ofrecerle el plan. | `adminOverview()` en `src/lib/queries.ts` |

Todos los valores (niveles, porcentajes, precio del plan, plazos) están en `platform_settings` y se pueden ajustar sin desplegar código.

## Lo que depende de terceros

- **Pago instantáneo automático**: hoy el pago a limpiadoras es una transferencia que hace un administrador. Para que sea automático hace falta el modelo de split de Mercado Pago (cuenta vinculada de cada limpiadora) o una API bancaria de transferencias. La validación legal del modelo de custodia está pendiente (`docs/legal-brief-es.md`).
- **Cobro recurrente del plan con tarjeta**: requiere Suscripciones de Mercado Pago (preapproval). `recordPlanPayment()` es el único punto que habría que conectar al webhook.
- **Split en Mercado Pago con comisión variable**: el monto de la plataforma se informa al autorizar el pago, antes de saber qué limpiadora toma el turno. Con split real, hay que fijar la comisión al capturar.

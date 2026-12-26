# Automatización diaria

Panel: `/app/admin/automatizacion`. Corre después de las tareas de pago en `/api/cron/tick`, cada 5 minutos.
Cada paso es independiente: si falla uno, los demás siguen.

| Parte | Hoy | Para que sea real |
|---|---|---|
| Pagos en lote | Simulado (`src/lib/payouts`) | Cuenta de empresa en Fintoc (solo empresas residentes en Chile), claves API y JWS, saldo en esa cuenta; escribir el adaptador `PayoutProvider` y el webhook |
| Correo | Real si existen `RESEND_API_KEY` y `EMAIL_FROM`; si no, simulado | Cuenta en Resend y dominio naki.cl verificado |
| WhatsApp | Simulado (`src/lib/messaging`) | Cuenta de empresa verificada en Meta, número propio y plantillas aprobadas; escribir el envío |
| Reemplazos | Real | Nada |
| Boletas | Simulado (`src/lib/tax`) | SpA con inicio de actividades, certificado digital y un proveedor de documentos electrónicos; escribir el adaptador `TaxProvider` |
| Resumen al contador | El cálculo es real; el envío depende del correo | Correo real |
| Soporte automático | Real, con respuestas fijas (`src/core/support-bot.ts`) | Nada |

## Reglas que protegen la plata

- Un pago aprobado pasa a `sending` en la misma transacción, así que no se puede aprobar dos veces.
- El id de cada transferencia es la clave de idempotencia del proveedor.
- Si el proveedor nunca confirma, la transferencia queda en `review`: una persona mira el banco antes de volver a pagar.
- Si alguien cambia su cuenta, se le avisa y su pago aparece sin marcar durante 48 horas.
- Las simulaciones solo funcionan con pagos simulados (`PAYMENT_PROVIDER=mock`). Con pagos reales y sin proveedor, los pagos y las boletas quedan pendientes en vez de aparecer como hechos.

## Antes de lanzar

1. Partir con una base de datos limpia: los pagos y boletas de la demostración no deben mezclarse con los reales.
2. Confirmar con el contador qué documento corresponde: aquí se supone boleta con IVA incluido por la tarifa del anfitrión y otro documento por la comisión del limpiador (factura si tiene giro).
3. Revisar con un abogado la Ley 21.719 para los datos bancarios y el consentimiento de WhatsApp.

En la simulación, las cuentas terminadas en `0000` son rechazadas, para ver qué pasa cuando falla una transferencia.

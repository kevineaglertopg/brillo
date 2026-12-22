# Naki — Minuta para revisión legal y tributaria (Chile)

> Preparada para reunión con abogado(a) y contador(a). No es asesoría legal: resume el modelo de negocio, cómo está construido el flujo de dinero y las preguntas que necesitamos resolver antes del lanzamiento.

## 1. Qué es Naki

Marketplace web que conecta **anfitriones de arriendo de corto plazo (Airbnb) y administradores de propiedades** con **limpiadores independientes** en Santiago. El anfitrión reserva una limpieza con precio fijo; un limpiador verificado la acepta, la ejecuta siguiendo un checklist por ambiente y sube fotos; el anfitrión aprueba y recién entonces se libera el pago.

Competencia directa identificada: Tasky (modelo distinto).

## 2. Flujo del dinero (como está implementado)

| Paso | Qué pasa con el dinero | Quién lo tiene |
|---|---|---|
| Limpieza programada (> 3 días antes) | Nada: no se cobra ni se retiene. Se pide el pago 3 días antes y, si no llega 24 h antes, se libera la fecha | Cliente |
| Reserva pagada (≤ 3 días antes) | Se **autoriza** la tarjeta por el total (no se cobra) | Emisor de la tarjeta / proveedor de pagos (PSP) |
| Pago voluntario antes de esos 3 días, o retención que cumple 6 días sin cerrarse (reclamo largo) | Se **cobra** el total y queda pendiente de liquidación | PSP (cuenta de Naki en el PSP) |
| Limpiador envía checklist + fotos | Empieza ventana de revisión de **24 h** | Igual |
| Cliente aprueba o vence la ventana | Se **captura** el total. Se registra: pago al limpiador (90 % del servicio + bonos + propinas), ingreso Naki (tarifa de 15 % en las 3 primeras limpiezas con cada limpiador y 10 % después, mínimo $2.500, + comisión 10 %) | PSP → transferencia al limpiador |
| Reclamo | Negociación de % de reembolso → acuerdo o decisión de Soporte. Se captura solo la parte no reembolsada (o se anula la autorización si es 100 %) | PSP |
| Cancelación ≥ 24 h | Se anula la autorización / reembolso 100 % | — |
| Cancelación < 24 h con limpiador asignado | Se cobra 50 %; el limpiador recibe 50 % de su pago | PSP |

Pagos a limpiadores: hoy es un **lote de transferencias bancarias** aprobado por un administrador (con CSV para el banco). Alternativa: modelo "split" del PSP en que cada limpiador tiene su propia cuenta y el PSP le paga directo.

Naki **no** mantiene saldos ni billeteras de usuarios, ni almacena datos de tarjetas.

## 3. Preguntas para el abogado

### 3.1 Custodia de fondos y regulación financiera
1. ¿El esquema "autorización y captura vía PSP" + "mandato de cobro" (Naki cobra por cuenta del limpiador y le transfiere) puede considerarse **captación de dineros del público** (Ley General de Bancos, art. 39) o actividad regulada por la **Ley 20.950** (medios de pago con provisión de fondos) o la **Ley Fintec 21.521**?
2. Si el cliente elige pagar con más de 3 días, o un reclamo dura más que la retención (7 días), el dinero se cobra y queda en la cuenta de Naki en el PSP. ¿Conviene en cambio (a) no permitir el pago anticipado, o (b) usar el modelo split del PSP para que el dinero nunca pase por la cuenta de Naki?
3. ¿Qué debe decir el contrato de **mandato** con el limpiador? (alcance, plazos de rendición, comisión, facultad de Naki para decidir reclamos).
4. ¿Hay obligaciones ante la **UAF** (prevención de lavado de activos) para este tipo de intermediación?

### 3.2 Ley 21.431 — trabajadores de plataformas digitales
La plataforma: fija el precio, asigna trabajos por comuna, registra calificaciones, aplica "faltas" por cancelaciones tardías y puede suspender cuentas.
5. Con estas funciones, ¿los limpiadores califican como **trabajadores independientes de plataforma** o hay riesgo de **dependencia**? ¿Qué funciones conviene ajustar (p. ej. permitir que el limpiador fije su tarifa, eliminar penalizaciones automáticas)?
6. Obligaciones concretas si son independientes: contrato escrito con contenido mínimo, información de tarifas, cotizaciones previsionales y **seguro de accidentes (Ley 16.744)**, derecho a desconexión, protección de datos, canal de reclamos, no discriminación algorítmica.

### 3.3 Protección al consumidor (Ley 19.496 y Ley 21.398)
7. Muchos anfitriones son personas naturales → consumidores. ¿Son válidas: la liberación automática a las 24 h, el cobro del 50 % por cancelación tardía, y que Soporte de Naki decida los reclamos? ¿Riesgo de **cláusulas abusivas** (art. 16)?
8. ¿Aplica **derecho a retracto** en contratación electrónica de servicios? ¿Cómo excluirlo correctamente?
9. Información obligatoria de precio total, plazos de reembolso y canal de atención.

### 3.4 Datos personales (Ley 21.719, vigente desde diciembre de 2026)
Tratamos: RUT, cédula, selfie, **certificado de antecedentes**, fotos dentro de viviendas, direcciones y **códigos de acceso**.
10. Base de licitud y consentimiento para verificación de identidad y antecedentes (¿son datos sensibles?). Plazos de conservación.
11. ¿Necesitamos delegado de protección de datos, registro de actividades, evaluación de impacto?
12. Transferencia internacional (base de datos en EE.UU., Supabase/AWS us-west-2). ¿Conviene región São Paulo?

### 3.5 Responsabilidad
13. Daños a la propiedad o hurtos: límite de responsabilidad de Naki, seguro de responsabilidad civil, procedimiento. Cuando el anfitrión trae a su propio limpiador, Naki informa antes de reservar que no cubre daños: ¿es válida esa exclusión frente al art. 43 de la Ley 19.496?
14. Estructura societaria recomendada (SpA) y términos y condiciones (hay borrador en `/terminos`).

## 4. Preguntas para el contador

15. **IVA**: ¿Naki emite boleta/factura solo por su tarifa (15 % o 10 %) y comisión (10 %), o por el total?
16. Limpiadores personas naturales: ¿emiten **boleta de honorarios** al anfitrión o a Naki? ¿Quién retiene (15,25 % en 2026)? ¿Naki puede emitir boletas de prestación de servicios de terceros por cuenta del limpiador?
17. Tratamiento contable del dinero en tránsito (cobrado, no liquidado) y de los reembolsos parciales.
18. Propinas: ¿son renta del limpiador? ¿Cómo documentarlas?

## 5. Decisiones que dependen de estas respuestas

- Proveedor de pagos y modelo (autorización/captura con mandato vs. split con cuenta por limpiador): **Mercado Pago** es la primera opción; también Kushki, Transbank Webpay Plus Mall, Flow. El código ya está desacoplado del proveedor.
- Si se debe evitar cualquier cobro anticipado, se puede quitar la opción de pagar con más de 3 días de anticipación.
- Ajustes al sistema de faltas/suspensiones según Ley 21.431.

## 6. Pago por transferencia bancaria (agregado)

**En el piloto está desactivado: solo se paga con tarjeta.** Si se activa más adelante, además de la tarjeta (donde el PSP retiene los fondos) el anfitrión podría pagar por **transferencia a la cuenta bancaria de Naki**. En ese caso el dinero **sí queda en una cuenta de Naki** hasta liquidar la reserva, y los reembolsos se hacen por transferencia. Preguntas:

19. ¿Mantener fondos de clientes en la cuenta de la empresa bajo mandato de cobro es aceptable, o requiere una cuenta separada / un tercero (p. ej. Khipu, Fintoc, cuenta de custodia)?
20. ¿Cómo se contabilizan estos fondos de terceros (pasivo) y qué respaldo documental se necesita?

## 7. Limpieza de hogares (agregado)

Además de propiedades de arriendo corto, Naki ofrece limpiezas puntuales de viviendas particulares.

21. Si una misma persona limpia el mismo hogar de forma regular (por ejemplo, semanal), ¿puede configurarse una relación de **trabajadora de casa particular (Ley 20.786)** con el hogar o con Naki? ¿Cómo estructurar un plan recurrente para evitarlo, o cumplirlo si corresponde?

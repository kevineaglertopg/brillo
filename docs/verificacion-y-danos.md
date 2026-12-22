# Verificación de limpiadores, compromiso y política de daños

Estado: demo. No se ejecuta ninguna verificación real ni se guardan documentos. Todo lo legal debe revisarlo un abogado antes del lanzamiento, junto con la [política de reclamos](https://claude.ai/artifact/Eyt5TCCfWn7PDLVyh3dw4P).

## 1. Cinco verificaciones obligatorias y una opcional

| Paso | Cómo se hace | Qué guarda Naki |
|---|---|---|
| Identidad | Selfie en vivo comparada con la cédula (videollamada; después, un proveedor) | Resultado y fecha |
| Certificado de antecedentes (**opcional**) | Si el limpiador quiere, lo saca gratis en registrocivil.cl ("fines especiales") y lo muestra; Naki valida el código de verificación. Gana la insignia "Antecedentes verificados", que el cliente ve al elegir limpiador y en la reserva | Solo la fecha de revisión. La insignia dura 12 meses |
| Registro de inhabilidades para trabajar con menores (Ley 20.594) | Consulta por RUT en el Registro Civil | Que se hizo y la fecha |
| Dos referencias laborales | Llamada de Soporte | Que se verificaron |
| Compromiso y prueba | Código de conducta + política de daños + 5 casos prácticos + 3 casillas (incluye autorizar las verificaciones) | Versión aceptada y fecha |
| Cuenta bancaria a su nombre | Mismo RUT que la cédula | Datos de pago |

- El admin aprueba con las cinco obligatorias marcadas. El certificado nunca bloquea el registro ni los trabajos; si vence, solo se pierde la insignia.
- Por qué es opcional: la Dirección del Trabajo dice que en general no se puede exigir, salvo que sea indispensable para el cargo, y no hay una ley que lo pida para limpiadores (a diferencia de los conductores con la Ley Uber). Decisión de Kevin del 22-12-2026.
- Un RUT solo puede estar en una cuenta.

**Por qué no se guarda el certificado:** la Ley 21.719 (art. 25, vigente desde el 15-10-2027) reserva el tratamiento de datos penales a organismos públicos, y la Dirección del Trabajo limita pedirlo. El abogado debe confirmar si Naki puede siquiera pedir que se lo muestren.

## 2. Compromiso del limpiador (CONDUCT_VERSION 2026-12-v2)

Antes de tomar trabajos, el limpiador:
1. Lee el código de conducta (8 reglas, incluida "no tomes nada de la propiedad").
2. Lee la tabla "Si algo se daña o falta: quién responde".
3. Responde 5 casos prácticos (dinero en el suelo, jarrón quebrado, desconocido en la puerta, pago por fuera, cajón con joyas). Una respuesta mala muestra por qué y se puede corregir. El servidor vuelve a corregir.
4. Marca tres compromisos: cumplir el código y no tomar nada, reportar al tiro cualquier daño, y autorizar las verificaciones.

Los limpiadores que aceptaron la v1 deben aceptar la v2 antes de su próximo trabajo.

## 3. Política de daños: quién responde

Principio: **el cliente siempre trata con Naki** (el art. 43 de la Ley 19.496 hace responder al intermediario de todos modos) y **un accidente reportado a tiempo nunca le cuesta al limpiador**.

| Situación | Cliente | Limpiador |
|---|---|---|
| Daño accidental reportado en el turno | Garantía Naki paga reparación o reposición hasta el tope por evento | No paga; no afecta su índice |
| Daño encontrado después, no reportado | Naki responde igual | Falta registrada; si lo escondió, falta grave (suspensión). No se descuenta del pago |
| Desgaste o daño previo (fotos del antes) | No se cubre | Nada |
| Robo o daño intencional acreditado | Reembolso del servicio + compensación hasta el tope; registros a Carabineros/PDI/Fiscalía | Cuenta cerrada, RUT bloqueado; Naki puede cobrarle por vía judicial |
| Sin pruebas o reclamo falso | Sin compensación; un reclamo falso acreditado puede cerrar la cuenta del cliente | Se libera el pago, sin falta |

**Limpiador propio:** si el anfitrión trae a su limpiador (`mode = 'byoc'`), Naki no cubre daños, pérdidas ni robos y esa limpieza no aporta al fondo. Se avisa al elegir la opción, antes de reservar. Si Naki envía un reemplazo, esa limpieza sí tiene cobertura. Hay que validar con el abogado esta exclusión frente al art. 43.

**Garantía Naki (propuesta, ajustable en `platform_settings`):**
- Tope por evento: `damageGuaranteeCapClp` = $300.000.
- Fondo: `guaranteeReservePct` = 2 % de cada limpieza completada, salvo con limpiador propio. En Casos se ve lo apartado, lo pagado y el saldo de los últimos 12 meses. Es un cálculo para planificar, no una cuenta separada.
- Sobre el tope: Naki revisa caso a caso. Cuando exista una póliza (fidelidad funcionaria para robo + responsabilidad civil para daños), se agrega como segundo nivel. Hoy no hay póliza, y la app no lo promete.

## 4. Cómo cierra Soporte un reporte

En Casos → "Cerrar con resultado": resultado (accidente, daño no reportado, desgaste previo, robo, daño intencional, sin pruebas, reclamo falso), compensación y quién la paga (Garantía Naki, seguro o acuerdo escrito con el limpiador), y la explicación. Ambas partes reciben el aviso. Solo con robo o daño intencional se puede marcar "cerrar la cuenta y bloquear el RUT": se suspende la cuenta y se guarda un hash del RUT en `banned_identities`, de modo que ese RUT no puede volver a registrarse (sin revelar el motivo).

Los clientes ahora pueden reportar "Daño en la propiedad" hasta 7 días después (antes solo objeto faltante).

## Pendiente para el abogado
- Si Naki puede invitar a mostrar el certificado de antecedentes a cambio de una insignia, y si puede exigir la consulta del registro de inhabilidades a trabajadores independientes.
- Si se puede cobrar al limpiador un robo o daño intencional, y qué debe decir su contrato.
- Bloqueo de RUT y Ley 21.431 (aviso de 30 días a quien lleva 6 meses o más).
- Monto del tope y si debe publicarse.

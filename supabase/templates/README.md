# Plantillas de correo (Supabase Auth)

Supabase envía los correos de autenticación con sus plantillas por defecto (en inglés y sin marca). Para usar la marca Naki:

1. En el panel de Supabase: **Authentication → Emails → Templates → Confirm signup**.
2. **Asunto:** `Confirma tu cuenta en Naki`
3. **Cuerpo:** pega el contenido de [`confirmar-registro.html`](confirmar-registro.html).
4. En **Authentication → Emails → SMTP Settings**, configura un remitente propio (por ejemplo `hola@naki.cl`, nombre "Naki"). Sin SMTP propio, Supabase usa su remitente genérico con un límite bajo de envíos.

Esto no requiere migraciones ni cambios en la base de datos.

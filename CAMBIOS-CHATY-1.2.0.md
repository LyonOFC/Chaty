# Cambios de Chaty 1.2.0

- Se inicializa la cuenta oficial ficticia de empresa `+1 416-555-0142` con el nombre Chaty, logo del proyecto e insignia interna de verificación.
- Contraseña inicial de la cuenta oficial: `Chaty 2026`. El servidor la guarda como hash scrypt.
- La cuenta oficial se añade automáticamente a los contactos de los usuarios existentes y de los nuevos registros. Sus estados son públicos aunque el usuario no la haya agregado.
- Estados de texto, imagen y vídeo; expiran a las 24 horas. Los vídeos se validan a un máximo de 60 segundos.
- Los archivos se dividen en fragmentos de 180 KB y se guardan en Turso. Límite actual del archivo: 18 MB.
- Se registra quién vio cada estado y el propietario puede consultar la lista.
- Se eliminan estados expirados y sus fragmentos/vistas al consultar estados.
- Invitaciones de grupo con enlaces `/join/<token>`, tarjeta de vista previa con nombre/foto/participantes y acción para unirse.
- Upstash Redis notifica en tiempo real cuando aparece un estado o cambia su contador de vistas.

## Archivos modificados
`index.js`, `app.js`, `index.html`, `style.css`.

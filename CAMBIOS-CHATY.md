# Cambios de esta actualización (rediseño neón)

- Nuevo diseño oscuro morado/azul como tus capturas: logo nuevo (burbuja con anillo), login y registro rediseñados, cabecera con logo, lista de chats con separadores y botón «Nuevo» flotante, burbujas y barra de mensaje nuevas.
- El login y el registro mantienen exactamente las mismas funciones (número, contraseña, país, números para elegir, nombre, foto). Solo cambió el aspecto.
- Nuevo «Fondo del chat» en Ajustes > Apariencia: Automático, Noche, Aurora, Ondas, Neón, Estrellas y Liso. Se guarda en el teléfono.
- El tema claro sigue existiendo con los mismos colores base.

---

# Cambios de esta actualización (stickers estilo WhatsApp y menús)

- Los stickers ahora son pequeños y sin globo en el chat; en «Mis stickers» y en el selector se ven en cuadrícula de 4 columnas, como en WhatsApp.
- El creador ya no aparece debajo de cada sticker: se ve solo al tocar el sticker → «Información del sticker» (ahí está «Agregar a mis stickers» y «Reenviar»).
- Nuevo selector de stickers dentro del botón de emojis (pestañas Emojis / Stickers): al tocar uno se envía; el botón + crea uno nuevo.
- Crear sticker ya no usa ventana prompt(): hay una hoja con vista previa y texto opcional.
- Menús sin repetir: «Mensajes guardados», «Mis stickers», «Chats ocultos», «Contactos bloqueados» y «Dispositivos vinculados · BETA» solo están en el menú de tres rayas. «Mi perfil» solo tiene tu perfil; «Ajustes» tiene privacidad, notificaciones y apariencia.
- Se quitaron del botón «Nuevo» y del botón + del chat las opciones repetidas.
- Se arregló que una foto se mostrara como texto en la tarjeta de aviso y la vista previa.
- IMPORTANTE: también hay que subir index.js (servidor) para que acepte el formato de sticker.

---

# Cambios de esta actualización

- Se refuerza el marcado de lectura al entrar en una conversación y se sincronizan los contadores de lectura/entrega.
- Se limita el gesto horizontal accidental en el área de mensajes y se mejora el recorte visual de las citas de respuesta largas.
- Se reorganiza la navegación: menú de tres líneas, botón de acciones en la parte inferior y accesos de perfil/ajustes.
- Se añade el modo de apariencia predeterminado del teléfono, además de claro y oscuro.
- Se añade la pantalla informativa de «Dispositivos vinculados · Beta», marcada como «Disponible próximamente» y sin función activa.
- Se añade envío de fotos, guardado y reenvío de fotos/mensajes, y creación de stickers desde imágenes con texto y firma opcionales.
- Se añade una galería local de stickers, una lista local de mensajes guardados y la opción de ocultar/restaurar chats de la lista.

## Límites actuales

- Los mensajes guardados, stickers y chats ocultos se guardan en el almacenamiento local del dispositivo; todavía no se sincronizan entre dispositivos.
- «Quitar de la lista» oculta el chat en este dispositivo, no borra el historial de la base de datos ni elimina el chat para la otra persona.
- Los stickers se envían como imágenes estáticas; todavía no hay paquetes sincronizados ni stickers animados.
- El envío de imágenes está limitado a imágenes comprimidas de hasta aproximadamente 190 KB por mensaje para ajustarse al tamaño actual de la API.
- Se verificó la sintaxis JavaScript y la preparación de los archivos web del APK. No se ejecutó una compilación Android completa ni pruebas reales entre dos teléfonos desde este entorno.

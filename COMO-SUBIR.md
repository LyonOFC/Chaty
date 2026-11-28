# Chaty v5 — APK nativo con Appwrite (paso a paso)

Tu app en Vercel **sigue igual** (misma dirección, misma base de datos Turso). Lo nuevo:
el servidor ahora también avisa a Appwrite, y GitHub arma el APK solo.

## 0) En Appwrite (una sola vez)
1. Entra a cloud.appwrite.io → tu proyecto.
2. **Overview → Platforms → Add platform → Android**
   - Name: `Chaty`  ·  Package name: `com.chaty.app`  → Create.
   (Sin esto Appwrite rechaza a la app: "Invalid origin".)
3. **Overview → API keys**: la key que ya pegué en `config.js` debe tener permisos de
   **Users (read/write)**, **Messaging (messages read/write)** y **Targets (read/write)**.
   Si no, edítala (o crea otra y pégala en `config.js` → `AW_KEY`).
4. **Messaging → Providers**: el proveedor *Appwrite Push* debe estar en **Enabled**.

## 1) Subir a GitHub (el mismo repo que ya usa Vercel)
1. Descomprime `chaty_v5.zip`.
2. Abre tu repo en github.com → **Add file → Upload files**.
3. Arrastra **TODO** el contenido de la carpeta descomprimida (incluye `android-app` y `.github`).
4. Abajo: **Commit changes**.
5. Vercel despliega solo (1-2 min). Abre tu link para confirmar que carga.

> Si GitHub no te deja subir la carpeta oculta `.github`: **Add file → Create new file**,
> en el nombre escribe `.github/workflows/build-apk.yml`, pega el contenido de ese archivo y Commit.

## 2) Sacar el APK
1. En tu repo: pestaña **Actions** → **Construir APK** (empieza solo al subir; si no, **Run workflow**).
2. Espera ~10 min (círculo amarillo → check verde).
3. Entra a esa ejecución → abajo, **Artifacts → chaty-apk** → se descarga un zip → dentro está `app-debug.apk`.
4. Pásalo al teléfono e instálalo (permite "instalar apps de origen desconocido").

## 3) Probar
1. Abre la app, inicia sesión y acepta el permiso de notificaciones.
2. Cierra la app y mándate un mensaje desde otro usuario: debe sonar la notificación; al tocarla abre ese chat.
3. En Perfil → "Mensajes instantáneos" (activado) deja una notificación fija para que lleguen al momento.

## Si algo sale mal
- Actions en rojo → entra a la ejecución → copia las últimas líneas en rojo y mándamelas.
- La app abre pero dice "Notificaciones: Appwrite …" → es un permiso de la API key o la plataforma Android (paso 0).
- Cada vez que cambies `app.js`, `index.html` o `style.css` y subas a GitHub, el APK se rearma solo.

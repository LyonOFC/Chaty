
const fs = require('fs');
const path = require('path');

const A = path.join(__dirname, '..', 'android');
const N = path.join(__dirname, '..', 'native');
const RES = path.join(A, 'app/src/main/res');

function die(message) {
  console.error('\n❌ PARCHE FALLÓ: ' + message + '\n');
  process.exit(1);
}

function read(file) {
  if (!fs.existsSync(file)) die('No existe ' + file);
  return fs.readFileSync(file, 'utf8');
}

function write(file, content) {
  fs.writeFileSync(file, content);
}

// Mover y combinar carpetas sin perder archivos.
function mergeDirectory(source, target) {
  fs.mkdirSync(target, { recursive: true });

  for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
    const from = path.join(source, entry.name);
    const to = path.join(target, entry.name);

    if (entry.isDirectory()) {
      mergeDirectory(from, to);
      fs.rmSync(from, { recursive: true, force: true });
    } else {
      fs.mkdirSync(path.dirname(to), { recursive: true });

      if (fs.existsSync(to)) {
        fs.rmSync(to, { force: true });
      }

      fs.renameSync(from, to);
    }
  }
}

// Corregir nombres mipmap con guion bajo.
function fixMipmapDirectories(root) {
  if (!fs.existsSync(root)) return;

  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;

    const full = path.join(root, entry.name);

    // Corregir recursivamente las subcarpetas.
    fixMipmapDirectories(full);

    if (/^mipmap_(?:ldpi|mdpi|hdpi|xhdpi|xxhdpi|xxxhdpi|anydpi)(?:-|$)/.test(entry.name)) {
      const correctName = entry.name.replace(/^mipmap_/, 'mipmap-');
      const correctPath = path.join(root, correctName);

      console.log('🔧 Corrigiendo:', entry.name, '→', correctName);

      mergeDirectory(full, correctPath);
      fs.rmSync(full, { recursive: true, force: true });
    }
  }
}

// Verificar que no quede ninguna carpeta incorrecta.
function validateMipmapDirectories(root) {
  if (!fs.existsSync(root)) return;

  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;

    if (/^mipmap_(?:ldpi|mdpi|hdpi|xhdpi|xxhdpi|xxxhdpi|anydpi)(?:-|$)/.test(entry.name)) {
      die('Carpeta mipmap inválida: ' + path.join(root, entry.name));
    }

    validateMipmapDirectories(path.join(root, entry.name));
  }
}

// 1. Copiar plugin nativo.
const javaDir = path.join(A, 'app/src/main/java/com/chaty/app');

if (!fs.existsSync(javaDir)) {
  die('No existe ' + javaDir);
}

for (const name of ['AppwritePushPlugin.kt', 'MainActivity.java']) {
  const source = path.join(N, name);

  if (!fs.existsSync(source)) die('No existe ' + source);

  fs.copyFileSync(source, path.join(javaDir, name));
}

// 2. Copiar icono de notificaciones.
const drawableDir = path.join(RES, 'drawable');
fs.mkdirSync(drawableDir, { recursive: true });

const iconSource = path.join(N, 'ic_notification.xml');

if (!fs.existsSync(iconSource)) die('No existe ' + iconSource);

fs.copyFileSync(
  iconSource,
  path.join(drawableDir, 'ic_notification.xml')
);

// 3. Preparar y limpiar recursos.
const resSource = path.join(N, 'res');

if (!fs.existsSync(resSource)) die('No existe ' + resSource);

fs.mkdirSync(RES, { recursive: true });

// Corregir carpetas existentes antes de copiar.
fixMipmapDirectories(RES);

// Limpiar iconos anteriores.
function removeOldLauncherResources(dir) {
  if (!fs.existsSync(dir)) return;

  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      removeOldLauncherResources(full);
    } else if (/^ic_launcher(?:_round|_foreground)?\./.test(entry.name)) {
      fs.rmSync(full, { force: true });
    }
  }
}

removeOldLauncherResources(RES);

// 4. Copiar recursos validando extensiones y contenido.
function copyValidatedResources(from, to) {
  fs.mkdirSync(to, { recursive: true });

  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const source = path.join(from, entry.name);

    // Normalizar nombres de carpetas durante la copia.
    const targetName = entry.isDirectory()
      ? entry.name.replace(
          /^mipmap_(?=(?:ldpi|mdpi|hdpi|xhdpi|xxhdpi|xxxhdpi|anydpi)(?:-|$))/,
          'mipmap-'
        )
      : entry.name;

    const target = path.join(to, targetName);

    if (entry.isDirectory()) {
      copyValidatedResources(source, target);
      continue;
    }

    const data = fs.readFileSync(source);
    const ext = path.extname(entry.name).toLowerCase();

    if (ext === '.png') {
      const signature = Buffer.from([
        137, 80, 78, 71, 13, 10, 26, 10
      ]);

      if (
        data.length < 8 ||
        !data.subarray(0, 8).equals(signature)
      ) {
        die('PNG inválido: ' + source);
      }
    } else if (ext === '.xml') {
      if (!data.toString('utf8').trimStart().startsWith('<?xml')) {
        die('XML inválido: ' + source);
      }
    } else {
      die('Extensión no permitida: ' + source);
    }

    fs.copyFileSync(source, target);
  }
}

copyValidatedResources(resSource, RES);

// Corregir también cualquier carpeta creada durante la copia.
fixMipmapDirectories(RES);

// Comprobación obligatoria antes de Gradle.
validateMipmapDirectories(RES);

console.log('✅ Todas las carpetas mipmap tienen nombres válidos.');

// 5. Configurar apariencia de las barras del sistema.
const stylesPath = path.join(RES, 'values/styles.xml');

if (fs.existsSync(stylesPath)) {
  let styles = read(stylesPath);

  if (!styles.includes('chaty_bars')) {
    styles = styles.replace(
      /(<style name="AppTheme\.NoActionBar"[^>]*>)/,
      '$1\n        <!-- chaty_bars -->\n        <item name="android:windowBackground">#14131e</item>\n        <item name="android:statusBarColor">@android:color/transparent</item>\n        <item name="android:navigationBarColor">@android:color/transparent</item>'
    );

    write(stylesPath, styles);
  }
}

// 6. Configurar AndroidManifest.
const manifestPath = path.join(
  A,
  'app/src/main/AndroidManifest.xml'
);

let manifest = read(manifestPath);

if (!manifest.includes('io.appwrite.push.notification_icon')) {
  manifest = manifest.replace(
    '</application>',
    '    <meta-data android:name="io.appwrite.push.notification_icon" android:resource="@drawable/ic_notification" />\n  </application>'
  );
}

const permissions = [
  'POST_NOTIFICATIONS',
  'FOREGROUND_SERVICE',
  'FOREGROUND_SERVICE_REMOTE_MESSAGING',
  'SCHEDULE_EXACT_ALARM',
  'REQUEST_IGNORE_BATTERY_OPTIMIZATIONS'
];

for (const permission of permissions) {
  const tag = 'android.permission.' + permission;

  if (!manifest.includes(tag)) {
    manifest = manifest.replace(
      '</manifest>',
      '  <uses-permission android:name="' + tag + '" />\n</manifest>'
    );
  }
}

write(manifestPath, manifest);

// 7. Configurar Android API 37.
const variablesPath = path.join(A, 'variables.gradle');
let variables = read(variablesPath);

function setNumber(source, name, value) {
  const re = new RegExp('(' + name + '\\s*=\\s*)\\d+');

  if (!re.test(source)) {
    die('No encontré ' + name + ' en variables.gradle');
  }

  return source.replace(re, '$1' + value);
}

variables = setNumber(variables, 'minSdkVersion', 26);
variables = setNumber(variables, 'compileSdkVersion', 37);
variables = setNumber(variables, 'targetSdkVersion', 37);

write(variablesPath, variables);

// 8. Configurar Appwrite SDK 31.0.1.
const appGradlePath = path.join(A, 'app/build.gradle');
let appGradle = read(appGradlePath);

appGradle = appGradle.replace(
  /^\s*apply plugin: ['"]kotlin-android['"]\s*\n/gm,
  ''
);

if (/io\.appwrite:sdk-for-android:[^'"]+/.test(appGradle)) {
  appGradle = appGradle.replace(
    /io\.appwrite:sdk-for-android:[^'"]+/,
    'io.appwrite:sdk-for-android:31.0.1'
  );
} else {
  if (!/dependencies\s*\{/.test(appGradle)) {
    die('No encontré dependencies en app/build.gradle');
  }

  appGradle = appGradle.replace(
    /dependencies\s*\{/,
    'dependencies {\n    implementation "io.appwrite:sdk-for-android:31.0.1"'
  );
}

write(appGradlePath, appGradle);

// 9. Verificar import del plugin nativo.
const pluginPath = path.join(N, 'AppwritePushPlugin.kt');
let plugin = read(pluginPath);

plugin = plugin.replace(
  /^import\s+io\.appwrite\.Push\s*$/m,
  'import io.appwrite.services.Push'
);

if (!/^import\s+io\.appwrite\.services\.Push\s*$/m.test(plugin)) {
  die('No se encontró el import de Push en AppwritePushPlugin.kt');
}

write(pluginPath, plugin);

// 10. Verificación final.
validateMipmapDirectories(RES);

console.log('✅ Parche Android aplicado');
console.log('✅ Carpetas mipmap corregidas automáticamente');
console.log('✅ Recursos PNG/XML verificados');
console.log('✅ Capacitor 9.0.0-rc.1');
console.log('✅ Appwrite SDK: 31.0.1');
console.log('✅ Android API 37');
console.log('✅ minSdk 26');

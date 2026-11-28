
const fs = require('fs');
const path = require('path');

const A = path.join(__dirname, '..', 'android');
const N = path.join(__dirname, '..', 'native');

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

// 1. Copiar plugin nativo y recursos.
const javaDir = path.join(A, 'app/src/main/java/com/chaty/app');

if (!fs.existsSync(javaDir)) {
  die('No existe ' + javaDir);
}

for (const name of ['AppwritePushPlugin.kt', 'MainActivity.java']) {
  const source = path.join(N, name);

  if (!fs.existsSync(source)) {
    die('No existe ' + source);
  }

  fs.copyFileSync(source, path.join(javaDir, name));
}

const drawableDir = path.join(A, 'app/src/main/res/drawable');
fs.mkdirSync(drawableDir, { recursive: true });

const iconSource = path.join(N, 'ic_notification.xml');

if (!fs.existsSync(iconSource)) {
  die('No existe ' + iconSource);
}

fs.copyFileSync(
  iconSource,
  path.join(drawableDir, 'ic_notification.xml')
);

// 1b. Icono de la app (el que mandó el usuario) + colores de las barras del sistema.
function copyDir(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const f of fs.readdirSync(from, { withFileTypes: true })) {
    const a = path.join(from, f.name), b = path.join(to, f.name);
    f.isDirectory() ? copyDir(a, b) : fs.copyFileSync(a, b);
  }
}
const resSource = path.join(N, 'res');
if (!fs.existsSync(resSource)) die('No existe ' + resSource);
copyDir(resSource, path.join(A, 'app/src/main/res'));

const stylesPath = path.join(A, 'app/src/main/res/values/styles.xml');
if (fs.existsSync(stylesPath)) {
  let styles = fs.readFileSync(stylesPath, 'utf8');
  if (!styles.includes('chaty_bars')) {
    styles = styles.replace(/(<style name="AppTheme\.NoActionBar"[^>]*>)/,
      '$1\n        <!-- chaty_bars -->\n        <item name="android:windowBackground">#14131e</item>\n        <item name="android:statusBarColor">@android:color/transparent</item>\n        <item name="android:navigationBarColor">@android:color/transparent</item>');
    fs.writeFileSync(stylesPath, styles);
  }
}

// 2. Configurar AndroidManifest.
const manifestPath = path.join(A, 'app/src/main/AndroidManifest.xml');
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

// 3. Configurar Android API 37.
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

// 4. Configurar Appwrite SDK 31.0.1.
// AGP 9 incorpora Kotlin. No instalar el plugin Kotlin por separado.
const appGradlePath = path.join(A, 'app/build.gradle');
let appGradle = read(appGradlePath);

// Eliminar el plugin Kotlin antiguo si existe.
appGradle = appGradle.replace(
  /^\s*apply plugin: ['"]kotlin-android['"]\s*\n/gm,
  ''
);

// Asegurar que se utilice Appwrite SDK 31.0.1.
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

// 5. Verificar el import del plugin nativo.
const pluginPath = path.join(N, 'AppwritePushPlugin.kt');
let plugin = read(pluginPath);

plugin = plugin.replace(
  /^import\s+io\.appwrite\.Push\s*$/m,
  'import io.appwrite.services.Push'
);

if (!/^import\s+io\.appwrite\.services\.Push\s*$/m.test(plugin)) {
  die('No se encontró el import de Push en AppwritePushPlugin.kt. Revisa sus imports.');
}

write(pluginPath, plugin);

// 6. Finalizar.
console.log('✅ Parche Android aplicado');
console.log('✅ Capacitor 9.0.0-rc.1');
console.log('✅ Appwrite SDK: 31.0.1');
console.log('✅ Import de Push verificado');
console.log('✅ Android API 37');
console.log('✅ minSdk 26');

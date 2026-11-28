// Se ejecuta DESPUÉS de "npx cap add android": instala el plugin de Appwrite Push en el proyecto Android.
const fs = require('fs'), path = require('path');
const A = path.join(__dirname, '..', 'android'), N = path.join(__dirname, '..', 'native');
const die = m => { console.error('\n❌ PARCHE FALLÓ: ' + m + '\n'); process.exit(1); };
const rd = p => { if (!fs.existsSync(p)) die('no existe ' + p); return fs.readFileSync(p, 'utf8'); };

// 1) Copiar plugin, MainActivity e icono
const java = path.join(A, 'app/src/main/java/com/chaty/app');
if (!fs.existsSync(java)) die('no existe ' + java + ' (¿cambió el appId?)');
fs.copyFileSync(path.join(N, 'AppwritePushPlugin.kt'), path.join(java, 'AppwritePushPlugin.kt'));
fs.copyFileSync(path.join(N, 'MainActivity.java'), path.join(java, 'MainActivity.java'));
const dr = path.join(A, 'app/src/main/res/drawable');
fs.mkdirSync(dr, { recursive: true });
fs.copyFileSync(path.join(N, 'ic_notification.xml'), path.join(dr, 'ic_notification.xml'));

// 2) AndroidManifest: icono y permisos
const mp = path.join(A, 'app/src/main/AndroidManifest.xml');
let m = rd(mp);
if (!m.includes('io.appwrite.push.notification_icon')) {
  m = m.replace('</application>', '    <meta-data android:name="io.appwrite.push.notification_icon" android:resource="@drawable/ic_notification" />\n    </application>');
  const perms = ['POST_NOTIFICATIONS', 'FOREGROUND_SERVICE', 'FOREGROUND_SERVICE_REMOTE_MESSAGING', 'SCHEDULE_EXACT_ALARM', 'REQUEST_IGNORE_BATTERY_OPTIMIZATIONS']
    .filter(p => !m.includes('android.permission.' + p + '"'))
    .map(p => `    <uses-permission android:name="android.permission.${p}" />`).join('\n');
  m = m.replace('</manifest>', perms + '\n</manifest>');
  fs.writeFileSync(mp, m);
}

// 3) SDK
const vp = path.join(A, 'variables.gradle');
let v = rd(vp);
v = v.replace(/minSdkVersion\s*=\s*\d+/, 'minSdkVersion = 24')
     .replace(/targetSdkVersion\s*=\s*\d+/, 'targetSdkVersion = 34');
fs.writeFileSync(vp, v);

// 4) Kotlin + Android Gradle Plugin
const bp = path.join(A, 'build.gradle');
let b = rd(bp);
if (!b.includes('kotlin-gradle-plugin')) {
  const re = /(\n\s*)classpath\s+['"]com\.android\.tools\.build:gradle:/;
  if (!re.test(b)) die('no encontré la línea de com.android.tools.build en android/build.gradle');
  b = b.replace(re, "$1classpath 'org.jetbrains.kotlin:kotlin-gradle-plugin:2.2.0'$1classpath 'com.android.tools.build:gradle:");
}
const agp = /com\.android\.tools\.build:gradle:[0-9.]+/;
if (!agp.test(b)) die('no encontré la versión de Android Gradle Plugin en android/build.gradle');
b = b.replace(agp, 'com.android.tools.build:gradle:8.9.1');
fs.writeFileSync(bp, b);

// 5) Gradle Wrapper
const wp = path.join(A, 'gradle/wrapper/gradle-wrapper.properties');
let w = rd(wp);
if (!/gradle-8\.11\.1-(?:all|bin)\.zip/.test(w)) {
  if (!/distributionUrl=.*gradle-[0-9.]+-(?:all|bin)\.zip/.test(w))
    die('no encontré distributionUrl en gradle-wrapper.properties');
  w = w.replace(/gradle-[0-9.]+-(?:all|bin)\.zip/, 'gradle-8.11.1-bin.zip');
  fs.writeFileSync(wp, w);
}

// 6) Módulo app
const ap = path.join(A, 'app/build.gradle');
let a = rd(ap);
if (!a.includes('io.appwrite:sdk-for-android')) {
  if (!/apply plugin: 'com\.android\.application'/.test(a))
    die("android/app/build.gradle no tiene apply plugin: 'com.android.application'");
  a = a.replace(/apply plugin: 'com\.android\.application'/, "apply plugin: 'com.android.application'\napply plugin: 'kotlin-android'");
  if (!a.includes('VERSION_21'))
    a = a.replace(/android\s*{/, 'android {\n    compileOptions {\n        sourceCompatibility JavaVersion.VERSION_21\n        targetCompatibility JavaVersion.VERSION_21\n    }');
  a = a.replace(/dependencies\s*{/, 'dependencies {\n    implementation "io.appwrite:sdk-for-android:31.3.0"\n    implementation "org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0"');
  fs.writeFileSync(ap, a);
}
console.log('✅ Plugin de Appwrite Push instalado en el proyecto Android');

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

// 1. Copiar plugin nativo y recursos
const javaDir = path.join(A, 'app/src/main/java/com/chaty/app');

if (!fs.existsSync(javaDir)) die('No existe ' + javaDir);

for (const name of ['AppwritePushPlugin.kt', 'MainActivity.java']) {
  const source = path.join(N, name);
  if (!fs.existsSync(source)) die('No existe ' + source);
  fs.copyFileSync(source, path.join(javaDir, name));
}

const drawableDir = path.join(A, 'app/src/main/res/drawable');
fs.mkdirSync(drawableDir, { recursive: true });

fs.copyFileSync(
  path.join(N, 'ic_notification.xml'),
  path.join(drawableDir, 'ic_notification.xml')
);

// 2. AndroidManifest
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

// 3. SDK Android
const variablesPath = path.join(A, 'variables.gradle');
let variables = read(variablesPath);

function setGradleVariable(source, name, value) {
  const expression = new RegExp('(' + name + '\\s*=\\s*)\\d+');

  if (!expression.test(source)) {
    die('No encontré ' + name + ' en variables.gradle');
  }

  return source.replace(expression, '$1' + value);
}

variables = setGradleVariable(variables, 'compileSdkVersion', 36);
variables = setGradleVariable(variables, 'minSdkVersion', 24);
variables = setGradleVariable(variables, 'targetSdkVersion', 34);

write(variablesPath, variables);

// 4. Gradle y Kotlin
const rootGradlePath = path.join(A, 'build.gradle');
let rootGradle = read(rootGradlePath);

if (!rootGradle.includes('org.jetbrains.kotlin:kotlin-gradle-plugin')) {
  const androidClasspath =
    /(\n\s*)classpath\s+['"]com\.android\.tools\.build:gradle:[^'"]+['"]/;

  if (!androidClasspath.test(rootGradle)) {
    die('No encontré el classpath de Android Gradle Plugin');
  }

  rootGradle = rootGradle.replace(
    androidClasspath,
    (match, indent) =>
      indent + "classpath 'org.jetbrains.kotlin:kotlin-gradle-plugin:2.2.0'" +
      indent + "classpath 'com.android.tools.build:gradle:8.10.1'"
  );
} else {
  rootGradle = rootGradle.replace(
    /com\.android\.tools\.build:gradle:[^'"]+/,
    'com.android.tools.build:gradle:8.10.1'
  );

  rootGradle = rootGradle.replace(
    /org\.jetbrains\.kotlin:kotlin-gradle-plugin:[^'"]+/,
    'org.jetbrains.kotlin:kotlin-gradle-plugin:2.2.0'
  );
}

write(rootGradlePath, rootGradle);

// 5. Gradle Wrapper
const wrapperPath = path.join(
  A,
  'gradle/wrapper/gradle-wrapper.properties'
);

let wrapper = read(wrapperPath);

if (!/distributionUrl=.*gradle-8\.11\.1-(?:all|bin)\.zip/.test(wrapper)) {
  if (!/distributionUrl=.*gradle-[0-9.]+-(?:all|bin)\.zip/.test(wrapper)) {
    die('No encontré distributionUrl');
  }

  wrapper = wrapper.replace(
    /gradle-[0-9.]+-(?:all|bin)\.zip/,
    'gradle-8.11.1-bin.zip'
  );

  write(wrapperPath, wrapper);
}

// 6. Appwrite SDK
const appGradlePath = path.join(A, 'app/build.gradle');
let appGradle = read(appGradlePath);

if (!appGradle.includes("apply plugin: 'kotlin-android'")) {
  if (!appGradle.includes("apply plugin: 'com.android.application'")) {
    die('No encontré el plugin Android application');
  }

  appGradle = appGradle.replace(
    "apply plugin: 'com.android.application'",
    "apply plugin: 'com.android.application'\napply plugin: 'kotlin-android'"
  );
}

if (/io\.appwrite:sdk-for-android:[^'"]+/.test(appGradle)) {
  appGradle = appGradle.replace(
    /io\.appwrite:sdk-for-android:[^'"]+/,
    'io.appwrite:sdk-for-android:30.0.0'
  );
} else {
  if (!/dependencies\s*\{/.test(appGradle)) {
    die('No encontré dependencies en app/build.gradle');
  }

  appGradle = appGradle.replace(
    /dependencies\s*\{/,
    'dependencies {\n    implementation "io.appwrite:sdk-for-android:30.0.0"'
  );
}

write(appGradlePath, appGradle);

console.log('✅ Parche Android aplicado');
console.log('✅ Appwrite SDK: 30.0.0');
console.log('✅ Android API: 36');
console.log('✅ AGP: 8.10.1');
console.log('✅ Gradle: 8.11.1');
console.log('✅ Kotlin: 2.2.0');

// Configuración de Chaty. El repo es privado, así que las llaves van aquí directo.
// Si algún día pones variables de entorno en Vercel, esas tienen prioridad sobre estas.
const env = process.env;
module.exports = {
  TURSO_URL: env.TURSO_DATABASE_URL || 'libsql://hola-lyonofc.aws-ap-south-1.turso.io',
  TURSO_TOKEN: env.TURSO_AUTH_TOKEN || 'eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9.eyJhIjoicnciLCJpYXQiOjE3OTU3NDAxMzIsImlkIjoiMDFhMjFhNzMtNDMwMS03NWQwLWFhZWUtZTBkOTk4YTgwZTMyIiwia2lkIjoianFyMTNqd1hQWVN2MU14cUFTazhOSWdkV2dlSU5JbHkzNWJVanJickZmWSIsInJpZCI6IjZhNzc3Yjg2LTg5NWEtNDkzOC05YWY4LWViOTJkOGVmYTZhMyJ9.cLxZLzeIb_feqTi5uIB5HILjunKbbj6JDDOImReidzq6mmB2lm7q6Fd448B-NRxR2aQo4ByprgxzWmfpE-UGCQ',
  UPSTASH_URL: env.UPSTASH_REDIS_REST_URL || 'https://humble-polecat-222785.upstash.io',
  UPSTASH_TOKEN: env.UPSTASH_REDIS_REST_TOKEN || 'gQAAAAAAA2ZBAAIgcDExYWIyZGNkZGY1NzI0MmFmOTBiYzIzNTdjNjAyMzUyZQ',
  VAPID_JWK: env.VAPID_PRIVATE_JWK || env.VAPID_PRIVATE_KEY || {
    alg: 'ES256', key_ops: ['sign'], ext: true, kty: 'EC',
    x: '1gw3DDVBpfNWGZD4RWtALewrXW0Wt86APgPdk6ZDtYA',
    y: 'bPFjRorOSH__ngKqUaPiwOsGxXu7BNgJ4Cr-dNsu_HQ',
    crv: 'P-256',
    d: 'VBUT8o492jVTXjVUrtz1kyMdxmaY2mS8O30Nt1UxKus'
  },
  VAPID_SUBJECT: env.VAPID_SUBJECT || 'mailto:admin@chaty.app',
  // APK (TWA). Pega aquí los datos que te da PWABuilder al generar el Android package
  // (ver LEEME.txt). Sirven para que la app abra a pantalla completa, sin barra del navegador.
  TWA_PACKAGE: env.TWA_PACKAGE || '',   // ej. 'app.vercel.chaty_weld.twa'
  TWA_SHA256: env.TWA_SHA256 || '',     // ej. 'AB:CD:12:...'  (SHA-256 fingerprint)
  // Appwrite (notificaciones push del APK). La API key solo vive en el servidor, nunca dentro del APK.
  AW_ENDPOINT: env.AW_ENDPOINT || 'https://nyc.cloud.appwrite.io/v1',
  AW_PROJECT: env.AW_PROJECT || '6b0a25710031513eaf6e',
  AW_KEY: env.AW_KEY || 'standard_7420d7ecbb114def941ffbf29d2772da402e5b0f2d5f6f30d72280d9074f644ef475ffeb45bd2782e22ad2990ac1b7fb6a94881d797862b89df48da54012fba53caffa65795d94bd8140bf49d8b012f8224204c6d637b85181ef18577ce763fb4f188269ff572f490c6030dd011eff19ca628206442db9f85ca2c7d3ebb3053f',
  // APK (TWA con PWABuilder): pega aquí el paquete y la huella SHA-256 que te da PWABuilder al generar el APK.
  // Sirve para que la app abra a pantalla completa, sin barra de dirección.
  TWA_PACKAGE: env.TWA_PACKAGE || '',            // ej. 'app.vercel.chaty_weld.twa'
  TWA_SHA256: env.TWA_SHA256 || '',              // ej. '14:6D:E9:...'
  SESSION_SECRET: env.SESSION_SECRET || '',
  HOST_SECRET: env.HOST_SECRET || 'c50fc04b9af628b03241dbe876a6a51edaaade9f',      // verificación de Chaty Host
  BAILS_URL: env.BAILS_URL || 'https://chaty-baileys.vercel.app',   // API de bots (Chaty Baileys)
  BAILS_SECRET: env.BAILS_SECRET || 'f4c299dd26c052387c4216898f8db720a37672c7'
};

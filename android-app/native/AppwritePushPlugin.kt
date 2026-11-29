package com.chaty.app   // <-- cambia por el applicationId de tu app (capacitor.config.ts → appId)

import android.Manifest
import android.app.Notification
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.app.NotificationManagerCompat
import androidx.core.view.WindowCompat
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import io.appwrite.Client
import io.appwrite.services.Push
import io.appwrite.services.Account
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import org.json.JSONObject

/**
 * Puente Capacitor <-> Appwrite Push (SDK nativo de Android, sin Firebase).
 *
 * Flujo:
 *   1. JS llama signInToken() -> crea la sesión NATIVA con el token que da el servidor
 *   2. JS llama subscribe() -> el SDK abre la conexión con el broker de Appwrite
 *   3. Llegan eventos a JS:  notificationReceived (app abierta) / notificationOpened (tap)
 *   4. JS llama signOut() -> push.close() + se borra la sesión nativa
 */
@CapacitorPlugin(
    name = "AppwritePush",
    permissions = [Permission(strings = [Manifest.permission.POST_NOTIFICATIONS], alias = "notifications")]
)
class AppwritePushPlugin : Plugin() {

    // Credenciales públicas del proyecto (no son secretas).
    private val endpoint = "https://nyc.cloud.appwrite.io/v1"
    private val projectId = "6b0a25710031513eaf6e"

    private lateinit var client: Client
    private lateinit var account: Account
    private var push: Push? = null
    private var stopTapListener: (() -> Unit)? = null
    private var subscribed = false

    // Las llamadas de red/MQTT del SDK son suspend y no deben correr en el hilo principal.
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    override fun load() {
        // 1) Inicializar el cliente de Appwrite con endpoint + project ID.
        client = Client(context)
            .setEndpoint(endpoint)
            .setProject(projectId)
        account = Account(client)

        // 2) Dejar listo el escucha de taps, para no perder el tap que abrió la app.
        bindPush()
    }

    /** Crea una instancia de Push y engancha el escucha de taps en notificaciones. */
    private fun bindPush() {
        stopTapListener?.invoke()
        val p = Push(client, activity)   // se pasa la Activity para poder pedir el permiso POST_NOTIFICATIONS (Android 13+)
        push = p

        // Taps mientras la app está en ejecución (en segundo plano o abierta)
        stopTapListener = p.onNotificationOpened { opened ->
            notifyListeners("notificationOpened", mapToJs(opened.data))
        }

        // El tap que LANZÓ la app desde cerrada. retainUntilConsumed = true:
        // si React aún no registró el listener, el evento espera hasta que lo haga.
        p.getInitialNotification()?.let { opened ->
            notifyListeners("notificationOpened", mapToJs(opened.data), true)
        }
    }

    // ───────────────────────── Métodos expuestos a JS ─────────────────────────

    private fun notifEnabled(): Boolean = NotificationManagerCompat.from(context).areNotificationsEnabled()

    /** ¿Están activadas las notificaciones de Chaty en el sistema? */
    @PluginMethod
    fun notifStatus(call: PluginCall) {
        call.resolve(JSObject().put("enabled", notifEnabled()))
    }

    /** Muestra el cuadro de permiso del sistema (Android 13+). En versiones viejas no hace falta. */
    @PluginMethod
    fun requestNotif(call: PluginCall) {
        if (notifEnabled() || Build.VERSION.SDK_INT < 33) {
            call.resolve(JSObject().put("enabled", notifEnabled())); return
        }
        requestPermissionForAlias("notifications", call, "notifCallback")
    }

    @PermissionCallback
    fun notifCallback(call: PluginCall) {
        call.resolve(JSObject().put("enabled", notifEnabled()))
    }

    /** Abre los ajustes de notificaciones de Chaty (por si el usuario ya rechazó el permiso antes). */
    @PluginMethod
    fun openNotifSettings(call: PluginCall) {
        try {
            val i = Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                .putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(i)
            call.resolve()
        } catch (e: Exception) {
            try {
                context.startActivity(
                    Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + context.packageName))
                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                )
                call.resolve()
            } catch (e2: Exception) {
                call.reject(e2.message ?: "No se pudo abrir los ajustes")
            }
        }
    }

    /**
     * Quita de la barra del teléfono las notificaciones de los chats que YA NO tienen mensajes sin leer.
     * Así desaparece el puntito rojo del icono cuando ya viste todo.
     * JS manda keep = ids de chats que todavía tienen mensajes sin leer (esos se dejan).
     */
    @PluginMethod
    fun syncNotifs(call: PluginCall) {
        try {
            val keep = HashSet<String>()
            val arr = call.getArray("keep")
            if (arr != null) for (i in 0 until arr.length()) keep.add(arr.optString(i))
            val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            for (sbn in nm.activeNotifications) {
                // la notificación fija del servicio de "Mensajes instantáneos" no se toca
                if ((sbn.notification.flags and Notification.FLAG_ONGOING_EVENT) != 0) continue
                val tag = sbn.tag
                if (tag == null) { if (keep.isEmpty()) nm.cancel(sbn.id); continue }
                if (!keep.contains(tag)) nm.cancel(tag, sbn.id)
            }
        } catch (_: Exception) {}
        call.resolve()
    }

    /** Pinta la franja de la barra de estado/navegación y pone los iconos claros u oscuros. */
    @PluginMethod
    fun setBars(call: PluginCall) {
        val color = try { Color.parseColor(call.getString("color") ?: "#14131e") } catch (e: Exception) { Color.parseColor("#14131e") }
        val dark = call.getBoolean("dark", true) ?: true
        activity.runOnUiThread {
            try {
                val w = activity.window
                w.decorView.setBackgroundColor(color)
                val c = WindowCompat.getInsetsController(w, w.decorView)
                c.isAppearanceLightStatusBars = !dark
                c.isAppearanceLightNavigationBars = !dark
            } catch (_: Exception) {}
            call.resolve()
        }
    }

    /** ¿Ya hay una sesión nativa guardada? (sobrevive a reinicios de la app) */
    @PluginMethod
    fun isSignedIn(call: PluginCall) {
        scope.launch {
            try {
                val user = account.get()
                call.resolve(JSObject().put("signedIn", true).put("userId", user.id))
            } catch (e: Exception) {
                call.resolve(JSObject().put("signedIn", false))
            }
        }
    }

    /**
     * Abre la sesión NATIVA con el token que genera el servidor de Chaty (acción "ptoken").
     * El usuario de Appwrite es "u" + el número de teléfono. No se usa contraseña.
     */
    @PluginMethod
    fun signInToken(call: PluginCall) {
        val userId = call.getString("userId")
        val secret = call.getString("secret")
        if (userId.isNullOrBlank() || secret.isNullOrBlank()) {
            call.reject("userId y secret son obligatorios"); return
        }
        scope.launch {
            try {
                // Si quedó una sesión vieja, se limpia para evitar "session is active".
                try { account.deleteSession("current") } catch (_: Exception) {}
                val session = account.createSession(userId, secret)
                call.resolve(JSObject().put("userId", session.userId))
            } catch (e: Exception) {
                call.reject(e.message ?: "No se pudo abrir la sesión nativa")
            }
        }
    }

    /** Se suscribe a las notificaciones del usuario (topic users/<USER_ID>). */
    @PluginMethod
    fun subscribe(call: PluginCall) {
        scope.launch {
            try {
                if (subscribed) {            // evita conexiones duplicadas
                    push?.close()
                    bindPush()
                }
                // Sin topic: escucha los mensajes enviados a este usuario y activa la entrega
                // en segundo plano (el SDK muestra la notificación del sistema solo).
                push!!.subscribe { message ->
                    // Se ejecuta cuando la app está en pantalla: aquí actualiza React.
                    notifyListeners("notificationReceived", messageToJs(message.data))
                }
                subscribed = true
                call.resolve()
            } catch (e: Exception) {
                notifyListeners("pushError", JSObject().put("message", e.message ?: "error"))
                call.reject(e.message ?: "No se pudo suscribir")
            }
        }
    }

    /** Cierra la conexión push y la sesión nativa. Llamar al cerrar sesión. */
    @PluginMethod
    fun signOut(call: PluginCall) {
        scope.launch {
            try {
                push?.close()                 // ¡antes de borrar la sesión!
                subscribed = false
                try { account.deleteSession("current") } catch (_: Exception) {}
                call.resolve()
            } catch (e: Exception) {
                call.reject(e.message ?: "No se pudo cerrar")
            }
        }
    }

    /** Entrega inmediata en segundo plano (servicio en primer plano). Ver INSTALL.md. */
    @PluginMethod
    fun setForeground(call: PluginCall) {
        val enabled = call.getBoolean("enabled", false) ?: false
        scope.launch {
            try {
                push?.setForeground(enabled)
                call.resolve()
            } catch (e: Exception) {
                call.reject(e.message ?: "No se pudo cambiar el modo")
            }
        }
    }

    /** Estado de la entrega en segundo plano (¿puede llegar tarde?). */
    @PluginMethod
    fun getBackgroundStatus(call: PluginCall) {
        val s = Push.backgroundStatus(context)
        call.resolve(
            JSObject()
                .put("bestEffort", s.bestEffort)
                .put("exactAlarms", s.exactAlarms)
                .put("backgroundRestricted", s.backgroundRestricted)
                .put("ignoringBatteryOptimizations", s.ignoringBatteryOptimizations)
                .put("foregroundService", s.foregroundService)
        )
    }

    /** Pide al usuario los permisos que hacen la entrega más puntual. */
    @PluginMethod
    fun requestBackgroundPermissions(call: PluginCall) {
        val s = Push.backgroundStatus(context)
        if (!s.exactAlarms) Push.requestExactAlarms(context)
        if (s.backgroundRestricted && !s.ignoringBatteryOptimizations) {
            Push.requestIgnoreBatteryOptimizations(context)
        }
        call.resolve()
    }

    override fun handleOnDestroy() {
        stopTapListener?.invoke()
        super.handleOnDestroy()
    }

    // ───────────────────────── Utilidades ─────────────────────────

    /** message.data llega como JSON: {messageId, notification:{title,body}, data:{...}} */
    private fun messageToJs(raw: String): JSObject {
        val out = JSObject()
        try {
            val json = JSONObject(raw)
            val n = json.optJSONObject("notification")
            out.put("messageId", json.optString("messageId"))
            out.put("title", n?.optString("title") ?: "")
            out.put("body", n?.optString("body") ?: "")
            out.put("data", json.optJSONObject("data") ?: JSONObject())
        } catch (e: Exception) {
            out.put("raw", raw)
        }
        return out
    }

    private fun mapToJs(map: Map<String, Any?>): JSObject =
        JSObject().put("data", JSONObject(map))
}

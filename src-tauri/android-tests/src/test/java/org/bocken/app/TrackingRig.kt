package org.bocken.app

import android.Manifest
import android.app.Application
import android.app.Notification
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.location.Location
import android.location.LocationManager
import android.os.Looper
import androidx.test.core.app.ApplicationProvider
import org.json.JSONArray
import org.json.JSONObject
import org.robolectric.Robolectric
import org.robolectric.Shadows.shadowOf
import org.robolectric.android.controller.ServiceController
import java.time.Duration

/** Drives the real tracking service: a phone being carried north at a steady pace. */
class TrackingRig {
    val app: Application = ApplicationProvider.getApplicationContext()
    private val locations = app.getSystemService(Context.LOCATION_SERVICE) as LocationManager
    private var lat = 47.0
    lateinit var controller: ServiceController<LocationForegroundService>

    init {
        shadowOf(app).grantPermissions(
            Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION,
            Manifest.permission.ACCESS_BACKGROUND_LOCATION,
            Manifest.permission.ACTIVITY_RECOGNITION, Manifest.permission.POST_NOTIFICATIONS
        )
        shadowOf(locations).setProviderEnabled(LocationManager.GPS_PROVIDER, true)
    }

    fun start(config: String = "{}", startPaused: Boolean = false) = apply {
        create(Intent(app, LocationForegroundService::class.java).apply {
            putExtra("ttsConfig", config)
            putExtra("startPaused", startPaused)
        })
    }

    /** As the page asks for it, or as the system does with a null intent. */
    fun resume(bySystem: Boolean = false) = apply {
        create(if (bySystem) null else Intent(app, LocationForegroundService::class.java).putExtra(LocationForegroundService.EXTRA_RESUME, true))
    }

    private fun create(intent: Intent?) {
        controller = Robolectric.buildService(LocationForegroundService::class.java)
        controller.create()
        controller.get().onStartCommand(intent, 0, 1)
        idle()
    }

    val service: LocationForegroundService get() = controller.get()

    /** The process is gone: no onDestroy clean-up by us, only what Android tears down. */
    fun die() = apply { controller.destroy(); idle() }

    /** Walk [metres] over [seconds], with a fix at the end. */
    fun move(metres: Double, seconds: Long = 3) = apply {
        pass(seconds)
        lat += metres / 111_194.93
        val fix = Location(LocationManager.GPS_PROVIDER).apply {
            latitude = lat
            longitude = 8.0
            accuracy = 5f
            time = System.currentTimeMillis()
            elapsedRealtimeNanos = android.os.SystemClock.elapsedRealtimeNanos()
        }
        shadowOf(locations).simulateLocation(fix)
        idle()
    }

    fun pass(seconds: Long) = apply { shadowOf(Looper.getMainLooper()).idleFor(Duration.ofSeconds(seconds)) }
    private fun idle() = shadowOf(Looper.getMainLooper()).idle()

    /** The simulated time (a test class itself sees the real clock). */
    val now: Long get() = System.currentTimeMillis()

    val state: JSONObject get() = JSONObject(LocationForegroundService.sessionStateJson(app))
    val metres: Double get() = state.getDouble("totalDistanceKm") * 1000
    val interval: JSONObject get() = JSONObject(LocationForegroundService.getIntervalState())
    val points: List<JSONObject>
        get() = JSONArray(LocationForegroundService.pointsSince(0)).let { a -> (0 until a.length()).map(a::getJSONObject) }

    /** The distance the page shows and saves: the same sum over the points it is given. */
    val metresOnPage: Double
        get() = points.zipWithNext().sumOf { (a, b) ->
            if (b.optBoolean("gap") || b.optBoolean("paused")) 0.0
            else Math.abs(b.getDouble("lat") - a.getDouble("lat")) * 111_194.93
        }

    fun notification(id: Int): Notification? =
        shadowOf(app.getSystemService(NotificationManager::class.java)).getNotification(id)

    fun notificationText(id: Int): String = notification(id)?.extras.let {
        "${it?.getCharSequence(Notification.EXTRA_TITLE)} ${it?.getCharSequence(Notification.EXTRA_TEXT)}"
    }
}

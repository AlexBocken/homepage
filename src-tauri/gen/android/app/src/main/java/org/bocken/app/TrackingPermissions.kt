package org.bocken.app

import android.Manifest
import android.app.Activity
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat

/**
 * Asks for what a GPS workout needs, one dialog after the other. Android drops a
 * request made while another is open, so asking for everything at once meant that on
 * the first run only the first question ever appeared: no cadence, and no location
 * for a service the system restarts in the background.
 */
object TrackingPermissions {
    const val REQUEST = 1004

    private val waiting = ArrayDeque<Array<String>>()
    private var asking = false

    private fun missing(context: Context, since: Int, permission: String) =
        Build.VERSION.SDK_INT >= since &&
            ContextCompat.checkSelfPermission(context, permission) != PackageManager.PERMISSION_GRANTED

    /** Call on the main thread. Does nothing while questions are still open. */
    fun ask(activity: Activity) {
        if (asking) return
        waiting.clear()
        val first = buildList {
            // The tracking notification
            if (missing(activity, Build.VERSION_CODES.TIRAMISU, Manifest.permission.POST_NOTIFICATIONS)) {
                add(Manifest.permission.POST_NOTIFICATIONS)
            }
            // The step detector, for cadence
            if (missing(activity, Build.VERSION_CODES.Q, Manifest.permission.ACTIVITY_RECOGNITION)) {
                add(Manifest.permission.ACTIVITY_RECOGNITION)
            }
        }
        if (first.isNotEmpty()) waiting.add(first.toTypedArray())
        // Has to be asked on its own, and only once the app may use location at all.
        if (missing(activity, Build.VERSION_CODES.Q, Manifest.permission.ACCESS_BACKGROUND_LOCATION) &&
            !missing(activity, 0, Manifest.permission.ACCESS_FINE_LOCATION)
        ) {
            waiting.add(arrayOf(Manifest.permission.ACCESS_BACKGROUND_LOCATION))
        }
        next(activity)
    }

    private fun next(activity: Activity) {
        val permissions = waiting.removeFirstOrNull()
        asking = permissions != null
        if (permissions != null) ActivityCompat.requestPermissions(activity, permissions, REQUEST)
    }

    /** From the activity's onRequestPermissionsResult. */
    fun onResult(activity: Activity, requestCode: Int, permissions: Array<out String>, results: IntArray) {
        if (requestCode != REQUEST) return
        val steps = permissions.indexOf(Manifest.permission.ACTIVITY_RECOGNITION)
        if (steps >= 0 && results.getOrNull(steps) == PackageManager.PERMISSION_GRANTED) {
            LocationForegroundService.instance?.onActivityRecognitionGranted()
        }
        next(activity)
    }
}

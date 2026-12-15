package org.bocken.app

import android.Manifest
import android.app.Activity
import android.content.pm.PackageManager
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

/** Android shows one permission dialog at a time and drops a request made meanwhile. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34], instrumentedPackages = ["org.bocken.app"])
class PermissionsTest {
    class Recorder : Activity() {
        val dropped = mutableListOf<Int>()
        override fun onRequestPermissionsResult(code: Int, permissions: Array<out String>, results: IntArray) {
            // A request made while another is open is answered at once, with nothing in it.
            if (results.isEmpty()) dropped += code
            else TrackingPermissions.onResult(this, code, permissions, results)
        }
    }

    private val activity = Robolectric.buildActivity(Recorder::class.java).setup().get()
    private val open get() = shadowOf(activity).lastRequestedPermission?.requestedPermissions?.toList()

    /** The user answers the dialog that is open. */
    private fun answer(result: Int) {
        val request = shadowOf(activity).lastRequestedPermission
        val field = Activity::class.java.getDeclaredField("mHasCurrentPermissionsRequest").apply { isAccessible = true }
        field.setBoolean(activity, false)
        activity.onRequestPermissionsResult(
            request.requestCode, request.requestedPermissions, IntArray(request.requestedPermissions.size) { result }
        )
    }

    @Test fun `asks for everything on the first run, one dialog after the other`() {
        shadowOf(RuntimeEnvironment.getApplication()).grantPermissions(Manifest.permission.ACCESS_FINE_LOCATION)
        val bridge = AndroidBridge(activity)
        bridge.startLocationService("{}", true)
        bridge.startLocationService("{}", false) // pressing start while the first is still open
        assertEquals(listOf(Manifest.permission.POST_NOTIFICATIONS, Manifest.permission.ACTIVITY_RECOGNITION), open)
        answer(PackageManager.PERMISSION_DENIED) // a no does not end the questions
        assertEquals(listOf(Manifest.permission.ACCESS_BACKGROUND_LOCATION), open)
        answer(PackageManager.PERMISSION_GRANTED)
        assertEquals(emptyList<Int>(), activity.dropped)
    }

    @Test fun `asks nothing when everything is granted`() {
        shadowOf(RuntimeEnvironment.getApplication()).grantPermissions(
            Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_BACKGROUND_LOCATION,
            Manifest.permission.POST_NOTIFICATIONS, Manifest.permission.ACTIVITY_RECOGNITION
        )
        AndroidBridge(activity).startLocationService("{}", false)
        assertEquals(null, open)
    }
}

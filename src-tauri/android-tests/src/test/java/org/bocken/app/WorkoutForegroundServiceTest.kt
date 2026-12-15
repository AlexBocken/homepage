package org.bocken.app

import android.app.Application
import android.app.Notification
import android.app.NotificationManager
import android.content.Intent
import android.os.Looper
import androidx.test.core.app.ApplicationProvider
import org.json.JSONArray
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.android.controller.ServiceController
import org.robolectric.annotation.Config
import java.time.Duration

/** The strength workout's notification: sets can be ticked off without the app open. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34], instrumentedPackages = ["org.bocken.app"])
class WorkoutForegroundServiceTest {
    private val app: Application = ApplicationProvider.getApplicationContext()
    private lateinit var controller: ServiceController<WorkoutForegroundService>

    private fun set(ex: Int, i: Int, rest: Int = 60, hold: Int = 0) =
        """{"exerciseIdx":$ex,"setIdx":$i,"exerciseName":"Übung $ex","setLabel":"Set ${i + 1} of 2","weight":60,
            "reps":8,"isDuration":${hold > 0},"holdSecs":$hold,"restSecs":$rest}"""
    private fun state(vararg sets: String) = """{"sets":[${sets.joinToString(",")}]}"""

    private fun send(action: String, extras: Intent.() -> Unit = {}) {
        controller.get().onStartCommand(Intent(action).apply(extras), 0, 1)
        shadowOf(Looper.getMainLooper()).idle()
    }
    private fun start(vararg sets: String) = send(WorkoutForegroundService.ACTION_START) {
        putExtra(WorkoutForegroundService.EXTRA_STATE, state(*sets))
    }
    private fun pass(seconds: Long) = shadowOf(Looper.getMainLooper()).idleFor(Duration.ofSeconds(seconds))
    private fun events(): List<JSONObject> =
        JSONArray(WorkoutForegroundService.drainActions()).let { a -> (0 until a.length()).map(a::getJSONObject) }
    private val notification: Notification?
        get() = shadowOf(app.getSystemService(NotificationManager::class.java))
            .getNotification(WorkoutForegroundService.NOTIFICATION_ID)
    private val shown: String
        get() = notification!!.extras.let { "${it.getCharSequence(Notification.EXTRA_TITLE)} ${it.getCharSequence(Notification.EXTRA_TEXT)}" }
    private val buttons: List<String> get() = notification!!.actions?.map { it.title.toString() } ?: emptyList()

    @Before fun create() {
        controller = Robolectric.buildService(WorkoutForegroundService::class.java).create()
    }
    @After fun destroy() {
        controller.destroy()
        WorkoutForegroundService.drainActions()
    }

    @Test fun `shows the current set`() {
        start(set(0, 0), set(0, 1))
        assertTrue(shown, shown.contains("Übung 0"))
        assertTrue(WorkoutForegroundService.running)
    }

    @Test fun `completing a set reports it once and moves on`() {
        start(set(0, 0), set(1, 0))
        send(WorkoutForegroundService.ACTION_COMPLETE_SET)
        val event = events().single()
        assertEquals("complete", event.getString("type"))
        assertEquals(0, event.getInt("exerciseIdx"))
        assertEquals(60, event.getInt("restTotal"))
        assertEquals(60.0, event.getDouble("weight"), 0.0)
        assertTrue("drained twice", events().isEmpty())
        pass(61)
        assertTrue(shown, shown.contains("Übung 1"))
    }

    @Test fun `tapping complete beyond the last set does nothing`() {
        start(set(0, 0, rest = 0))
        repeat(3) { send(WorkoutForegroundService.ACTION_COMPLETE_SET) }
        assertEquals(1, events().size)
    }

    @Test fun `the rest can be lengthened, but never ends in the past`() {
        start(set(0, 0), set(0, 1))
        send(WorkoutForegroundService.ACTION_COMPLETE_SET)
        val rest = events().single()
        send(WorkoutForegroundService.ACTION_ADJUST_REST) { putExtra(WorkoutForegroundService.EXTRA_DELTA, 30) }
        val longer = events().single()
        assertEquals("restAdjust", longer.getString("type"))
        assertEquals(90, longer.getInt("total"))
        assertEquals(rest.getLong("restStartedAt") + 90_000, longer.getLong("endsAt"))
        pass(80)
        send(WorkoutForegroundService.ACTION_ADJUST_REST) { putExtra(WorkoutForegroundService.EXTRA_DELTA, -30) }
        assertEquals(rest.getLong("restStartedAt") + 80_000, events().single().getLong("endsAt"))
    }

    @Test fun `a timed hold completes its set by itself`() {
        start(set(0, 0, hold = 30), set(1, 0))
        assertTrue(buttons.toString(), buttons.contains("Start"))
        send(WorkoutForegroundService.ACTION_START_HOLD)
        assertEquals("holdStart", events().single().getString("type"))
        pass(29)
        assertTrue(events().isEmpty())
        pass(2)
        assertEquals("complete", events().single().getString("type"))
    }

    @Test fun `a hold started in the app is only shown, never completed here`() {
        start(set(0, 0, hold = 30), set(1, 0))
        val ends = controller.get().run { TrackingRig().now + 30_000 }
        send(WorkoutForegroundService.ACTION_MIRROR_HOLD) {
            putExtra(WorkoutForegroundService.EXTRA_HOLD_ENDS_AT, ends)
            putExtra(WorkoutForegroundService.EXTRA_HOLD_TOTAL, 30)
        }
        pass(40)
        assertTrue(events().isEmpty())
        assertTrue(shown, shown.contains("Übung 0"))
    }

    @Test fun `stopping clears the notification and everything scheduled`() {
        start(set(0, 0, hold = 30))
        send(WorkoutForegroundService.ACTION_START_HOLD)
        events()
        send(WorkoutForegroundService.ACTION_STOP)
        pass(60)
        assertTrue("a hold finished after the workout was over", events().isEmpty())
        assertFalse(WorkoutForegroundService.running)
        assertNull(notification)
    }
}

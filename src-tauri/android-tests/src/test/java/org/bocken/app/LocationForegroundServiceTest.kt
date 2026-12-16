package org.bocken.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
// Instrumenting our own package makes System.currentTimeMillis() follow the simulated clock.
@Config(sdk = [34], instrumentedPackages = ["org.bocken.app"])
class LocationForegroundServiceTest {
    private val timed = """{"intervals":[
        {"label":"Schnell","durationType":"time","durationValue":60},
        {"label":"Locker","durationType":"time","durationValue":60}]}"""
    private val byDistance = """{"intervals":[
        {"label":"Schnell","durationType":"distance","durationValue":100},
        {"label":"Locker","durationType":"distance","durationValue":100}]}"""

    @Test fun `the service runs on the simulated clock`() {
        val rig = TrackingRig().start()
        val before = rig.now
        rig.pass(90)
        assertEquals(90_000.0, (rig.now - before).toDouble(), 50.0)
        rig.move(10.0)
        assertTrue(rig.notificationText(LocationForegroundService.NOTIFICATION_ID).contains("1:33"))
    }

    // --- Recording ---

    @Test fun `adds up the distance and keeps every point`() {
        val rig = TrackingRig().start()
        repeat(11) { rig.move(10.0) }
        assertEquals(100.0, rig.metres, 0.5)
        assertEquals(11, rig.points.size)
        assertTrue(rig.state.getBoolean("tracking"))
        assertNotNull(rig.notification(LocationForegroundService.NOTIFICATION_ID))
    }

    @Test fun `the page can read the route again from the start`() {
        val rig = TrackingRig().start()
        repeat(5) { rig.move(10.0) }
        assertEquals(5, rig.points.size)
        assertEquals(5, rig.points.size)
        assertEquals("[]", LocationForegroundService.pointsSince(99))
    }

    @Test fun `a second start does not record every point twice`() {
        val rig = TrackingRig().start()
        rig.service.onStartCommand(android.content.Intent().putExtra(LocationForegroundService.EXTRA_RESUME, true), 0, 2)
        rig.move(10.0)
        assertEquals(1, rig.points.size)
    }

    // --- Pausing ---

    @Test fun `movement while paused does not count`() {
        val rig = TrackingRig().start()
        repeat(3) { rig.move(10.0) }
        rig.service.doPause()
        repeat(5) { rig.move(100.0) }
        rig.service.doResume()
        repeat(3) { rig.move(10.0) }
        assertEquals(40.0, rig.metres, 0.5)
    }

    @Test fun `the page counts the same distance as the notification after a pause`() {
        val rig = TrackingRig().start()
        repeat(3) { rig.move(10.0) }
        rig.service.doPause()
        repeat(5) { rig.move(100.0) }
        rig.service.doResume()
        repeat(3) { rig.move(10.0) }
        assertEquals(rig.metres, rig.metresOnPage, 0.5)
    }

    @Test fun `a pause too short for a fix is a gap as well`() {
        val rig = TrackingRig().start()
        repeat(3) { rig.move(10.0) }
        rig.service.doPause()
        rig.service.doResume()
        repeat(3) { rig.move(10.0) }
        assertEquals(rig.metres, rig.metresOnPage, 0.5)
    }

    // --- Intervals ---

    @Test fun `distance intervals advance and complete`() {
        val rig = TrackingRig().start(byDistance)
        repeat(6) { rig.move(10.0) }
        assertEquals(0, rig.interval.getInt("currentIndex"))
        assertEquals(0.5, rig.interval.getDouble("progress"), 0.01)
        repeat(6) { rig.move(10.0) }
        assertEquals("Locker", rig.interval.getString("currentLabel"))
        repeat(11) { rig.move(10.0) }
        assertTrue(rig.interval.getBoolean("complete"))
    }

    @Test fun `a timed interval stands still while paused`() {
        val rig = TrackingRig().start(timed)
        repeat(10) { rig.move(10.0) } // 30 s
        rig.service.doPause()
        rig.pass(120)
        assertEquals(0.5, rig.interval.getDouble("progress"), 0.02)
        rig.service.doResume()
        rig.move(10.0) // 33 s
        assertEquals("Schnell", rig.interval.getString("currentLabel"))
        repeat(10) { rig.move(10.0) } // 63 s
        assertEquals("Locker", rig.interval.getString("currentLabel"))
    }

    @Test fun `a timed interval ends on time without a GPS signal`() {
        val rig = TrackingRig().start(timed)
        rig.move(10.0)
        rig.pass(61)
        assertEquals("Locker", rig.interval.getString("currentLabel"))
    }

    // --- Surviving ---

    @Test fun `a killed run comes back from disk and goes on`() {
        for (bySystem in listOf(true, false)) {
            val rig = TrackingRig().start(byDistance)
            repeat(6) { rig.move(10.0) }
            val id = rig.state.getString("sessionId")
            rig.die()
            assertFalse(rig.state.getBoolean("tracking"))
            assertTrue(rig.state.getBoolean("recoverable"))

            rig.resume(bySystem)
            assertEquals(id, rig.state.getString("sessionId"))
            assertEquals(6, rig.points.size)
            assertEquals(50.0, rig.metres, 0.5)
            assertEquals(0.5, rig.interval.getDouble("progress"), 0.01)
            repeat(3) { rig.move(10.0) }
            assertEquals(70.0, rig.metres, 0.5)
            LocationForegroundService.markStopped(rig.app)
            rig.die()
        }
    }

    @Test fun `restarted in the background without access to the location it says so`() {
        val rig = TrackingRig().start()
        repeat(6) { rig.move(10.0) }
        rig.die()
        shadowOf(rig.app).denyPermissions(android.Manifest.permission.ACCESS_BACKGROUND_LOCATION)
        rig.resume(bySystem = true)
        assertFalse(rig.state.getBoolean("tracking"))
        assertNotNull(rig.notification(LocationForegroundService.INTERRUPTED_NOTIFICATION_ID))

        // Opening the app is all it takes.
        rig.resume()
        assertTrue(rig.state.getBoolean("tracking"))
        assertEquals(6, rig.points.size)
        assertNull(rig.notification(LocationForegroundService.INTERRUPTED_NOTIFICATION_ID))
    }

    @Test fun `the stretch covered while killed is no straight line, on the page either`() {
        val rig = TrackingRig().start()
        repeat(6) { rig.move(10.0) }
        rig.die()
        rig.move(5000.0, 600)
        rig.resume()
        repeat(3) { rig.move(10.0) }
        assertEquals(70.0, rig.metres, 0.5)
        assertEquals(rig.metres, rig.metresOnPage, 0.5)
    }

    @Test fun `a half-written last line costs only that point`() {
        val rig = TrackingRig().start()
        repeat(6) { rig.move(10.0) }
        rig.die()
        LocationForegroundService.trackFile(rig.app).appendText("""{"lat":47.1,"ln""")
        rig.resume()
        assertEquals(6, rig.points.size)
        // …and the next point must not be glued to the torn one.
        repeat(2) { rig.move(10.0) }
        rig.die()
        rig.resume()
        assertEquals(8, rig.points.size)
    }

    @Test fun `after an empty battery the total catches up with the saved route`() {
        val rig = TrackingRig().start()
        repeat(4) { rig.move(10.0) }
        val prefs = rig.app.getSharedPreferences("gps_session", android.content.Context.MODE_PRIVATE)
        val older = prefs.getFloat("totalDistanceKm", 0f)
        repeat(3) { rig.move(10.0) }
        rig.die()
        // The route made it to disk, the counters written along with it did not
        prefs.edit().putFloat("totalDistanceKm", older).commit()
        rig.resume()
        assertEquals(rig.metresOnPage, rig.metres, 0.5)
        assertEquals(60.0, rig.metres, 0.5)
    }

    @Test fun `a run killed while paused comes back paused`() {
        val rig = TrackingRig().start()
        repeat(3) { rig.move(10.0) }
        rig.service.doPause()
        rig.die()
        rig.resume()
        assertTrue(rig.state.getBoolean("paused"))
        repeat(3) { rig.move(100.0) }
        assertEquals(20.0, rig.metres, 0.5)
    }

    @Test fun `stopping ends the session for good, even if a fix arrives late`() {
        val rig = TrackingRig().start()
        repeat(3) { rig.move(10.0) }
        LocationForegroundService.markStopped(rig.app)
        rig.move(10.0)
        rig.die()
        assertFalse(rig.state.getBoolean("recoverable"))
        rig.resume()
        assertFalse(rig.state.getBoolean("tracking"))
    }

    @Test fun `the pre-start preview is not worth recovering`() {
        val rig = TrackingRig().start(startPaused = true)
        repeat(3) { rig.move(10.0) }
        assertTrue(rig.state.getBoolean("prestart"))
        rig.die()
        assertFalse(rig.state.getBoolean("recoverable"))
    }

    @Test fun `a new run starts from nothing`() {
        val rig = TrackingRig().start()
        repeat(6) { rig.move(10.0) }
        LocationForegroundService.markStopped(rig.app)
        rig.die()
        rig.start()
        assertEquals(0, rig.points.size)
        assertEquals(0.0, rig.metres, 0.0)
    }

    @Test fun `starting a run leaves the strength workout's notification alone`() {
        val rig = TrackingRig()
        val manager = rig.app.getSystemService(android.app.NotificationManager::class.java)
        @Suppress("DEPRECATION")
        manager.notify(WorkoutForegroundService.NOTIFICATION_ID, android.app.Notification.Builder(rig.app).build())
        rig.start()
        assertNotNull(rig.notification(WorkoutForegroundService.NOTIFICATION_ID))
    }

    @Test fun `after stopping nothing listens for locations any more`() {
        val rig = TrackingRig().start()
        rig.move(10.0)
        LocationForegroundService.markStopped(rig.app)
        rig.die()
        rig.move(10.0)
        assertEquals(1, rig.points.size)
        assertNull(LocationForegroundService.instance)
    }

    // --- The spoken summary ---

    private val spoken = """{"enabled":true,"triggerType":"distance","triggerValue":10,"metrics":["totalDistance"]}"""

    @Test fun `finishing without speech ends the service at once`() {
        val rig = TrackingRig().start()
        repeat(5) { rig.move(10.0) }
        LocationForegroundService.markStopped(rig.app)
        rig.service.finish()
        assertTrue(shadowOf(rig.service).isStoppedBySelf)
    }

    @Test fun `stopping is meant for the last start only, not for one on its way`() {
        val rig = TrackingRig().start()
        rig.service.onStartCommand(android.content.Intent(rig.app, LocationForegroundService::class.java), 0, 7)
        rig.service.finish()
        assertEquals(7, shadowOf(rig.service).stopSelfId)
    }

    @Test fun `a new run started while the last summary is spoken is not ended with it`() {
        val rig = TrackingRig().start(spoken)
        rig.service.onInit(android.speech.tts.TextToSpeech.SUCCESS)
        repeat(5) { rig.move(10.0) }
        LocationForegroundService.markStopped(rig.app)
        rig.service.finish()
        assertFalse(rig.state.getBoolean("tracking"))

        rig.service.onStartCommand(android.content.Intent(), 0, 2)
        rig.pass(60)
        assertTrue(rig.state.getBoolean("tracking"))
        rig.move(10.0)
        assertEquals(1, rig.points.size)
    }
}

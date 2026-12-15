package org.bocken.app

import android.app.Activity

/** Stands in for the real one, which extends Tauri's activity. */
class MainActivity : Activity() {
    companion object {
        fun consumePendingRoute(): String = ""
    }
}

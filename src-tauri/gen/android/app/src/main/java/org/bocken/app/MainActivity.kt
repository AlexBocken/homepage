package org.bocken.app

import android.content.Intent
import android.os.Bundle
import android.view.ViewGroup
import android.webkit.WebView
import androidx.activity.addCallback
import androidx.activity.enableEdgeToEdge

class MainActivity : TauriActivity() {

  companion object {
    /** Route stashed by a notification tap, consumed once by the WebView via
     *  AndroidBridge.consumePendingRoute() (native→JS is poll-based here). */
    @Volatile
    private var pendingRoute: String? = null

    fun consumePendingRoute(): String {
      val r = pendingRoute
      pendingRoute = null
      return r ?: ""
    }
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
    // On the first page "back" used to finish the activity, and Tauri then ends the
    // process: a run was interrupted until Android restarted the service. Go to the
    // background instead. Registered before the web view's own handler, which comes
    // first and only passes on what it has no history for.
    onBackPressedDispatcher.addCallback(this) { moveTaskToBack(true) }
    captureRoute(intent)
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    captureRoute(intent)
  }

  private fun captureRoute(intent: Intent?) {
    intent?.getStringExtra("navigateTo")?.let { if (it.isNotEmpty()) pendingRoute = it }
  }

  private var page: WebView? = null

  override fun onDestroy() {
    super.onDestroy()
    // Tauri leaves the old web view behind when Android rebuilds the activity. It
    // would go on running the site unseen: timers, sync and all.
    page?.let {
      (it.parent as? ViewGroup)?.removeView(it)
      it.destroy()
    }
    page = null
  }

  override fun onWebViewCreate(webView: WebView) {
    page = webView
    if (BuildConfig.E2E) WebView.setWebContentsDebuggingEnabled(true)
    webView.addJavascriptInterface(AndroidBridge(this), "AndroidBridge")
  }

  override fun onRequestPermissionsResult(
    requestCode: Int,
    permissions: Array<out String>,
    grantResults: IntArray
  ) {
    super.onRequestPermissionsResult(requestCode, permissions, grantResults)
    TrackingPermissions.onResult(this, requestCode, permissions, grantResults)
  }
}

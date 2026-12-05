package com.example.ui.util

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.util.Log
import android.widget.Toast
import java.math.BigDecimal

private const val TAG = "ExternalIntents"
private const val NO_HANDLER_MESSAGE = "No app can open this link"
private const val GEO_SCHEME = "geo"

/**
 * Opens an `http`/`https` URL in an external app (usually the browser).
 *
 * Returns `true` only when a launch actually happened; a failure always ends in
 * a [Toast] plus a log line, never in silence.
 */
fun Context.openExternal(
  url: String,
  fallbackMessage: String = NO_HANDLER_MESSAGE,
): Boolean {
  val trimmed = url.trim()
  if (!isWebUrl(trimmed)) {
    Toast.makeText(this, fallbackMessage, Toast.LENGTH_LONG).show()
    Log.w(TAG, "Refused to open unsupported or blank URL: '$trimmed'")
    return false
  }

  val error = launchExternal(trimmed)
  if (error == null) return true

  Toast.makeText(this, fallbackMessage, Toast.LENGTH_LONG).show()
  Log.w(TAG, "Could not open $trimmed", error)
  return false
}

/**
 * Opens Google Maps through the keyless Maps URLs API, falling back to the
 * legacy `geo` URI scheme. Returns `false` only when both attempts fail, and
 * reports that failure with a [Toast] carrying the link.
 */
fun Context.openInGoogleMaps(
  lat: Double,
  lng: Double,
  label: String?,
  directions: Boolean = false,
): Boolean {
  val mapsUrl = if (directions) {
    ExternalUrls.googleMapsDirections(lat, lng)
  } else {
    ExternalUrls.googleMapsPlace(lat, lng, label)
  }
  val mapsError = launchExternal(mapsUrl)
  if (mapsError == null) return true

  val geoUrl = geoUri(lat, lng, label)
  val geoError = launchExternal(geoUrl)
  if (geoError == null) return true

  Toast.makeText(
    this,
    "No app can open this map: $mapsUrl",
    Toast.LENGTH_LONG,
  ).show()
  Log.w(TAG, "Could not open map $mapsUrl (fallback $geoUrl)", geoError)
  return false
}

private fun isWebUrl(url: String): Boolean {
  if (url.isBlank()) return false
  val scheme = Uri.parse(url).scheme?.lowercase()
  return scheme == "http" || scheme == "https"
}

/** Returns `null` when a handler accepted the intent, otherwise the failure. */
private fun Context.launchExternal(url: String): Throwable? {
  if (url.isBlank()) return IllegalArgumentException("Blank URL")

  val uri = Uri.parse(url)
  if (uri.scheme.isNullOrBlank()) {
    return IllegalArgumentException("URL has no scheme: $url")
  }

  val intent = Intent(Intent.ACTION_VIEW, uri).apply {
    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
  }
  // Failures are reported by openExternal/openInGoogleMaps, which also decide
  // whether a second (geo) attempt is worth trying.
  return try {
    startActivity(intent)
    null
  } catch (e: Exception) {
    e
  }
}

private fun geoUri(lat: Double, lng: Double, label: String?): String {
  val coordinates = "${plain(lat)},${plain(lng)}"
  val query = if (label.isNullOrBlank()) {
    coordinates
  } else {
    "$coordinates(${Uri.encode(label)})"
  }
  return "$GEO_SCHEME:$coordinates?q=$query"
}

private fun plain(value: Double): String =
  if (value.isFinite()) BigDecimal.valueOf(value).toPlainString() else "0"

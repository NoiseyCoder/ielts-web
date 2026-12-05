package com.example.ui.util

import java.math.BigDecimal
import java.net.URLEncoder

/**
 * Keyless URL builders for every external destination the app opens.
 *
 * Deliberately pure Kotlin (no `android.*` imports) so the URL contract can be
 * unit-tested on the JVM. Android launching lives in `ExternalIntents.kt`.
 */
object ExternalUrls {
  private const val MAPS_BASE = "https://www.google.com/maps"
  private const val OPEN_LIBRARY_BASE = "https://openlibrary.org"

  /**
   * Google Maps place pin. `label` is accepted for call sites that have a human
   * name, but the `api=1` contract stays coordinate-only so it always resolves.
   */
  fun googleMapsPlace(lat: Double, lng: Double, label: String?): String =
    "$MAPS_BASE/search/?api=1&query=${coordinates(lat, lng)}"

  fun googleMapsDirections(lat: Double, lng: Double): String =
    "$MAPS_BASE/dir/?api=1&destination=${coordinates(lat, lng)}&travelmode=driving"

  fun googleMapsSearch(query: String): String =
    "$MAPS_BASE/search/?api=1&query=${encode(query)}"

  /** Accepts `/works/OL1W`, `works/OL1W` or a bare `OL1W`. */
  fun openLibraryWork(key: String): String {
    val normalized = key.trim().removePrefix("/")
    val path = when {
      normalized.startsWith("works/") -> normalized
      normalized.isBlank() -> ""
      else -> "works/$normalized"
    }
    return if (path.isBlank()) OPEN_LIBRARY_BASE else "$OPEN_LIBRARY_BASE/$path"
  }

  private fun coordinates(lat: Double, lng: Double): String =
    "${plain(lat)},${plain(lng)}"

  private fun plain(value: Double): String =
    if (value.isFinite()) BigDecimal.valueOf(value).toPlainString() else "0"

  private fun encode(value: String): String =
    URLEncoder.encode(value, Charsets.UTF_8.name()).replace("+", "%20")
}

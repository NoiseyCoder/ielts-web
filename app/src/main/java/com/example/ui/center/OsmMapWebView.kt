package com.example.ui.center

import android.annotation.SuppressLint
import android.os.Handler
import android.os.Looper
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Directions
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material.icons.filled.MyLocation
import androidx.compose.material.icons.filled.OpenInNew
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import com.example.data.models.PartnerCenter
import com.example.ui.util.openInGoogleMaps

private class MapJsBridge(
    private val onMarkerSelected: (String) -> Unit
) {
    private val mainHandler = Handler(Looper.getMainLooper())

    @JavascriptInterface
    fun onCenterClicked(centerId: String) {
        mainHandler.post {
            onMarkerSelected(centerId)
        }
    }
}

@SuppressLint("SetJavaScriptEnabled")
@Composable
fun PartnerCentersOsmMap(
    centers: List<PartnerCenter>,
    selectedCenterId: String?,
    onCenterMarkerClick: (PartnerCenter) -> Unit,
    modifier: Modifier = Modifier,
    geocodedFocus: Pair<Double, Double>? = null,
    geocodedLabel: String? = null
) {
    val context = LocalContext.current
    var webViewRef by remember { mutableStateOf<WebView?>(null) }
    val latestCenters by rememberUpdatedState(centers)
    val latestCallback by rememberUpdatedState(onCenterMarkerClick)

    val jsBridge = remember {
        MapJsBridge { clickedId ->
            latestCenters.find { it.id == clickedId }?.let { center ->
                latestCallback(center)
            }
        }
    }

    val htmlContent = remember(centers, selectedCenterId, geocodedFocus, geocodedLabel) {
        buildLeafletHtml(
            centers = centers,
            selectedCenterId = selectedCenterId,
            defaultZoom = if (geocodedFocus != null || centers.size == 1) 13 else 7,
            geocodedFocus = geocodedFocus,
            geocodedLabel = geocodedLabel
        )
    }
    val renderKey = "${centers.joinToString(",") { it.id }}|$selectedCenterId|${geocodedFocus?.first},${geocodedFocus?.second}"

    Card(
        modifier = modifier
            .fillMaxWidth()
            .height(240.dp)
            .testTag("osm_map_container"),
        shape = RoundedCornerShape(20.dp),
        elevation = CardDefaults.cardElevation(defaultElevation = 3.dp)
    ) {
        Box(modifier = Modifier.fillMaxSize()) {
            AndroidView(
                factory = { ctx ->
                    WebView(ctx).apply {
                        settings.javaScriptEnabled = true
                        settings.domStorageEnabled = true
                        settings.cacheMode = WebSettings.LOAD_DEFAULT
                        settings.useWideViewPort = true
                        settings.loadWithOverviewMode = true
                        webChromeClient = WebChromeClient()
                        webViewClient = WebViewClient()
                        addJavascriptInterface(jsBridge, "AndroidMapBridge")
                        tag = renderKey
                        loadDataWithBaseURL("https://openstreetmap.org", htmlContent, "text/html", "UTF-8", null)
                        webViewRef = this
                    }
                },
                update = { webView ->
                    webViewRef = webView
                    val previousTag = webView.tag as? String
                    if (previousTag != renderKey) {
                        webView.tag = renderKey
                        webView.loadDataWithBaseURL("https://openstreetmap.org", htmlContent, "text/html", "UTF-8", null)
                    }
                },
                modifier = Modifier
                    .fillMaxSize()
                    .testTag("osm_map_webview")
            )

            // Top-left Live Map Badge
            Surface(
                modifier = Modifier
                    .align(Alignment.TopStart)
                    .padding(10.dp),
                shape = RoundedCornerShape(12.dp),
                color = MaterialTheme.colorScheme.primary.copy(alpha = 0.92f),
                shadowElevation = 2.dp
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Icon(
                        imageVector = Icons.Default.LocationOn,
                        contentDescription = null,
                        tint = Color.White,
                        modifier = Modifier.size(14.dp)
                    )
                    Spacer(modifier = Modifier.width(4.dp))
                    Text(
                        text = "Interactive Map • ${centers.size} Pins",
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.Bold,
                        color = Color.White
                    )
                }
            }

            // Right-side Zoom & Reset Controls
            Column(
                modifier = Modifier
                    .align(Alignment.TopEnd)
                    .padding(10.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                SmallFloatingActionButton(
                    onClick = { webViewRef?.evaluateJavascript("if (window.zoomInMap) window.zoomInMap();", null) },
                    modifier = Modifier
                        .size(36.dp)
                        .testTag("map_zoom_in_button"),
                    containerColor = MaterialTheme.colorScheme.surface,
                    contentColor = MaterialTheme.colorScheme.primary,
                    shape = CircleShape
                ) {
                    Icon(Icons.Default.Add, contentDescription = "Zoom in", modifier = Modifier.size(18.dp))
                }

                SmallFloatingActionButton(
                    onClick = { webViewRef?.evaluateJavascript("if (window.zoomOutMap) window.zoomOutMap();", null) },
                    modifier = Modifier
                        .size(36.dp)
                        .testTag("map_zoom_out_button"),
                    containerColor = MaterialTheme.colorScheme.surface,
                    contentColor = MaterialTheme.colorScheme.primary,
                    shape = CircleShape
                ) {
                    Icon(Icons.Default.Remove, contentDescription = "Zoom out", modifier = Modifier.size(18.dp))
                }

                SmallFloatingActionButton(
                    onClick = { webViewRef?.evaluateJavascript("if (window.resetMapView) window.resetMapView();", null) },
                    modifier = Modifier
                        .size(36.dp)
                        .testTag("map_reset_button"),
                    containerColor = MaterialTheme.colorScheme.surface,
                    contentColor = MaterialTheme.colorScheme.primary,
                    shape = CircleShape
                ) {
                    Icon(Icons.Default.MyLocation, contentDescription = "Reset map view", modifier = Modifier.size(18.dp))
                }
            }

            // Bottom-left Open External Maps button for first/selected center
            val targetCenter = centers.find { it.id == selectedCenterId } ?: centers.firstOrNull()
            if (targetCenter != null) {
                Surface(
                    onClick = {
                        context.openInGoogleMaps(
                            targetCenter.latitude,
                            targetCenter.longitude,
                            targetCenter.name,
                        )
                    },
                    modifier = Modifier
                        .align(Alignment.BottomStart)
                        .padding(10.dp)
                        .testTag("open_external_maps_button"),
                    shape = RoundedCornerShape(12.dp),
                    color = MaterialTheme.colorScheme.surface.copy(alpha = 0.95f),
                    shadowElevation = 2.dp
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(
                            imageVector = Icons.Default.Directions,
                            contentDescription = "Get Directions",
                            tint = MaterialTheme.colorScheme.primary,
                            modifier = Modifier.size(15.dp)
                        )
                        Spacer(modifier = Modifier.width(5.dp))
                        Text(
                            text = "Directions",
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.primary
                        )
                        Spacer(modifier = Modifier.width(3.dp))
                        Icon(
                            imageVector = Icons.Default.OpenInNew,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.primary,
                            modifier = Modifier.size(12.dp)
                        )
                    }
                }
            }
        }
    }
}

@SuppressLint("SetJavaScriptEnabled")
@Composable
fun SingleCenterOsmMap(
    center: PartnerCenter,
    modifier: Modifier = Modifier
) {
    val context = LocalContext.current
    val htmlContent = remember(center.id, center.latitude, center.longitude) {
        buildLeafletHtml(
            centers = listOf(center),
            selectedCenterId = center.id,
            defaultZoom = 15
        )
    }

    Card(
        modifier = modifier
            .fillMaxWidth()
            .testTag("center_detail_map_card"),
        shape = RoundedCornerShape(20.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
    ) {
        Column(modifier = Modifier.fillMaxWidth()) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(190.dp)
                    .clip(RoundedCornerShape(topStart = 20.dp, topEnd = 20.dp))
                    .background(Color(0xFFDCECE2))
            ) {
                AndroidView(
                    factory = { ctx ->
                        WebView(ctx).apply {
                            settings.javaScriptEnabled = true
                            settings.domStorageEnabled = true
                            settings.cacheMode = WebSettings.LOAD_DEFAULT
                            webChromeClient = WebChromeClient()
                            webViewClient = WebViewClient()
                            loadDataWithBaseURL("https://openstreetmap.org", htmlContent, "text/html", "UTF-8", null)
                        }
                    },
                    update = { webView ->
                        val prevId = webView.tag as? String
                        if (prevId != center.id) {
                            webView.tag = center.id
                            webView.loadDataWithBaseURL("https://openstreetmap.org", htmlContent, "text/html", "UTF-8", null)
                        }
                    },
                    modifier = Modifier.fillMaxSize()
                )

                Surface(
                    modifier = Modifier
                        .align(Alignment.TopStart)
                        .padding(10.dp),
                    shape = RoundedCornerShape(10.dp),
                    color = MaterialTheme.colorScheme.primary.copy(alpha = 0.9f)
                ) {
                    Text(
                        text = "${"%.4f".format(center.latitude)}, ${"%.4f".format(center.longitude)}",
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.Bold,
                        color = Color.White,
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                    )
                }
            }

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp, vertical = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = "Center Location Map",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                    Text(
                        text = center.address,
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 1
                    )
                }

                Spacer(modifier = Modifier.width(8.dp))

                FilledTonalButton(
                    onClick = {
                        context.openInGoogleMaps(
                            center.latitude,
                            center.longitude,
                            center.name,
                            directions = true,
                        )
                    },
                    modifier = Modifier.testTag("center_detail_directions_button")
                ) {
                    Icon(
                        imageVector = Icons.Default.Directions,
                        contentDescription = "Get Directions",
                        modifier = Modifier.size(16.dp)
                    )
                    Spacer(modifier = Modifier.width(6.dp))
                    Text("Directions", style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold)
                }
            }
        }
    }
}

private fun escapeJsString(value: String): String {
    return value
        .replace("\\", "\\\\")
        .replace("\"", "\\\"")
        .replace("'", "\\'")
        .replace("\n", " ")
}

private fun buildLeafletHtml(
    centers: List<PartnerCenter>,
    selectedCenterId: String?,
    defaultZoom: Int,
    geocodedFocus: Pair<Double, Double>? = null,
    geocodedLabel: String? = null
): String {
    val validCenters = centers.filter { it.latitude != 0.0 || it.longitude != 0.0 }
    val centerLat = geocodedFocus?.first
        ?: if (validCenters.isNotEmpty()) validCenters.map { it.latitude }.average() else 23.7808
    val centerLng = geocodedFocus?.second
        ?: if (validCenters.isNotEmpty()) validCenters.map { it.longitude }.average() else 90.4000

    val focusJs = if (geocodedFocus != null) {
        """{ lat: ${geocodedFocus.first}, lng: ${geocodedFocus.second}, label: "${escapeJsString(geocodedLabel ?: "Searched Location")}" }"""
    } else {
        "null"
    }

    val markersJs = validCenters.joinToString(",\n") { c ->
        val seats = c.slots.sumOf { it.seatsRemaining }
        val isSelected = c.id == selectedCenterId
        """{
            id: "${escapeJsString(c.id)}",
            name: "${escapeJsString(c.name)}",
            city: "${escapeJsString(c.city)}",
            address: "${escapeJsString(c.address)}",
            lat: ${c.latitude},
            lng: ${c.longitude},
            seats: $seats,
            selected: $isSelected
        }""".trimIndent()
    }

    return """
<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <style>
    html, body, #map { height: 100%; width: 100%; margin: 0; padding: 0; background: #E3F3EA; font-family: sans-serif; }
    .emerald-pin {
      width: 24px; height: 24px; border-radius: 50% 50% 50% 0;
      background: #0F6E4C; position: absolute; transform: rotate(-45deg);
      border: 2px solid #FFFFFF; box-shadow: 0 2px 6px rgba(0,0,0,0.35);
    }
    .emerald-pin.selected { background: #D97706; transform: rotate(-45deg) scale(1.2); }
    .search-focus-pin {
      width: 18px; height: 18px; border-radius: 50%;
      background: #2563EB; border: 3px solid #FFFFFF;
      box-shadow: 0 2px 8px rgba(37,99,235,0.55);
    }
    .fallback-grid {
      display: flex; flex-direction: column; justify-content: center; align-items: center;
      height: 100%; padding: 14px; box-sizing: border-box;
      background-image: linear-gradient(#CBE6D6 1px, transparent 1px), linear-gradient(90deg, #CBE6D6 1px, transparent 1px);
      background-size: 28px 28px;
    }
    .fallback-pins { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; margin-top: 8px; }
    .fallback-chip {
      background: #0F6E4C; color: #fff; border-radius: 999px; padding: 6px 12px;
      font-size: 12px; font-weight: bold; border: none; cursor: pointer;
      box-shadow: 0 2px 5px rgba(0,0,0,0.2);
    }
  </style>
</head>
<body>
  <div id="map"></div>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <script>
    var centers = [$markersJs];
    var focusPoint = $focusJs;
    var mapInstance = null;
    var defaultLat = $centerLat;
    var defaultLng = $centerLng;
    var defaultZoom = $defaultZoom;

    function notifyAndroid(centerId) {
      if (window.AndroidMapBridge && window.AndroidMapBridge.onCenterClicked) {
        window.AndroidMapBridge.onCenterClicked(centerId);
      }
    }

    function renderFallbackMap() {
      var container = document.getElementById('map');
      var html = '<div class="fallback-grid">' +
        '<div style="font-size:12px;font-weight:bold;color:#0A4F36;">Bangladesh Partner Centers Coordinate Map</div>' +
        '<div class="fallback-pins">';
      for (var i = 0; i < centers.length; i++) {
        var c = centers[i];
        html += '<button class="fallback-chip" onclick="notifyAndroid(\'' + c.id + '\')">' +
          c.city + ': ' + c.lat.toFixed(2) + ', ' + c.lng.toFixed(2) + ' (' + c.seats + ' seats)</button>';
      }
      html += '</div></div>';
      container.innerHTML = html;
    }

    if (typeof L !== 'undefined') {
      mapInstance = L.map('map', { zoomControl: false }).setView([defaultLat, defaultLng], defaultZoom);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap'
      }).addTo(mapInstance);

      var bounds = [];
      if (focusPoint) {
        var focusIcon = L.divIcon({
          className: 'search-pin-wrapper',
          html: '<div class="search-focus-pin"></div>',
          iconSize: [20, 20],
          iconAnchor: [10, 10]
        });
        L.marker([focusPoint.lat, focusPoint.lng], { icon: focusIcon })
          .addTo(mapInstance)
          .bindPopup('<b>Search Area</b><br/>' + focusPoint.label);
        bounds.push([focusPoint.lat, focusPoint.lng]);
      }

      for (var i = 0; i < centers.length; i++) {
        (function(c) {
          var icon = L.divIcon({
            className: 'custom-pin-wrapper',
            html: '<div class="emerald-pin ' + (c.selected ? 'selected' : '') + '"></div>',
            iconSize: [26, 26],
            iconAnchor: [13, 26]
          });
          var marker = L.marker([c.lat, c.lng], { icon: icon }).addTo(mapInstance);
          marker.bindPopup('<b>' + c.name + '</b><br/>' + c.address + '<br/><span style="color:#0F6E4C;font-weight:bold;">' + c.seats + ' seats open</span>');
          marker.on('click', function() { notifyAndroid(c.id); });
          bounds.push([c.lat, c.lng]);
        })(centers[i]);
      }

      if (focusPoint) {
        mapInstance.setView([focusPoint.lat, focusPoint.lng], 12);
      } else if (bounds.length > 1) {
        mapInstance.fitBounds(bounds, { padding: [26, 26], maxZoom: 12 });
      }

      window.zoomInMap = function() { if (mapInstance) mapInstance.zoomIn(); };
      window.zoomOutMap = function() { if (mapInstance) mapInstance.zoomOut(); };
      window.resetMapView = function() {
        if (!mapInstance) return;
        if (focusPoint) mapInstance.setView([focusPoint.lat, focusPoint.lng], 12);
        else if (bounds.length > 1) mapInstance.fitBounds(bounds, { padding: [26, 26], maxZoom: 12 });
        else mapInstance.setView([defaultLat, defaultLng], defaultZoom);
      };
    } else {
      renderFallbackMap();
    }
  </script>
</body>
</html>
    """.trimIndent()
}

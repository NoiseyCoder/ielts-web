package com.example.ui.center

import android.annotation.SuppressLint
import android.content.Context
import android.os.Handler
import android.os.Looper
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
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
import androidx.compose.material.icons.filled.Layers
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material.icons.filled.Map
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
import com.example.R
import com.example.data.models.PartnerCenter
import com.example.ui.util.openInGoogleMaps

private class MapboxJsBridge(
    private val onMarkerSelected: (String) -> Unit,
    private val onMapLoadFailed: () -> Unit
) {
    private val mainHandler = Handler(Looper.getMainLooper())

    @JavascriptInterface
    fun onCenterClicked(centerId: String) {
        mainHandler.post {
            onMarkerSelected(centerId)
        }
    }

    @JavascriptInterface
    fun onMapError() {
        mainHandler.post {
            onMapLoadFailed()
        }
    }
}

private enum class MapboxStyleOption(val label: String, val styleUrl: String) {
    STREETS("Streets", "mapbox://styles/mapbox/streets-v12"),
    OUTDOORS("Outdoors", "mapbox://styles/mapbox/outdoors-v12"),
    SATELLITE("Satellite", "mapbox://styles/mapbox/satellite-streets-v12")
}

@SuppressLint("SetJavaScriptEnabled")
@Composable
fun PartnerCentersMapboxMap(
    centers: List<PartnerCenter>,
    selectedCenterId: String?,
    geocodedFocus: Pair<Double, Double>?,
    onCenterMarkerClick: (PartnerCenter) -> Unit,
    modifier: Modifier = Modifier,
    geocodedLabel: String? = null,
    useOsmFallback: Boolean = false,
    onToggleMapProvider: (() -> Unit)? = null
) {
    val context = LocalContext.current
    val mapboxToken = remember(context) {
        runCatching { context.getString(R.string.mapbox_access_token).trim() }.getOrDefault("")
    }
    var hasMapboxRenderError by remember { mutableStateOf(false) }

    if (mapboxToken.isEmpty() || useOsmFallback || hasMapboxRenderError) {
        Column(modifier = modifier.fillMaxWidth()) {
            PartnerCentersOsmMap(
                centers = centers,
                selectedCenterId = selectedCenterId,
                onCenterMarkerClick = onCenterMarkerClick,
                geocodedFocus = geocodedFocus,
                geocodedLabel = geocodedLabel
            )
        }
        return
    }

    var webViewRef by remember { mutableStateOf<WebView?>(null) }
    var currentStyle by remember { mutableStateOf(MapboxStyleOption.STREETS) }
    val latestCenters by rememberUpdatedState(centers)
    val latestCallback by rememberUpdatedState(onCenterMarkerClick)

    val jsBridge = remember {
        MapboxJsBridge(
            onMarkerSelected = { clickedId ->
                latestCenters.find { it.id == clickedId }?.let { center ->
                    latestCallback(center)
                }
            },
            onMapLoadFailed = {
                hasMapboxRenderError = true
            }
        )
    }

    val validCenters = remember(centers) {
        centers.filter { it.latitude != 0.0 || it.longitude != 0.0 }
    }

    val htmlContent = remember(validCenters, selectedCenterId, geocodedFocus, geocodedLabel, mapboxToken, currentStyle) {
        buildMapboxHtml(
            accessToken = mapboxToken,
            styleUrl = currentStyle.styleUrl,
            centers = validCenters,
            selectedCenterId = selectedCenterId,
            defaultZoom = if (geocodedFocus != null || validCenters.size == 1) 13.0 else 6.8,
            geocodedFocus = geocodedFocus,
            geocodedLabel = geocodedLabel
        )
    }

    val renderKey = "${validCenters.joinToString(",") { it.id }}|$selectedCenterId|${geocodedFocus?.first},${geocodedFocus?.second}|${currentStyle.name}"

    Card(
        modifier = modifier
            .fillMaxWidth()
            .height(250.dp)
            .testTag("mapbox_map_container"),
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
                        webViewClient = object : WebViewClient() {
                            override fun onReceivedError(
                                view: WebView?,
                                request: WebResourceRequest?,
                                error: WebResourceError?
                            ) {
                                if (request?.isForMainFrame == true) {
                                    hasMapboxRenderError = true
                                }
                            }
                        }
                        addJavascriptInterface(jsBridge, "AndroidMapboxBridge")
                        tag = renderKey
                        loadDataWithBaseURL("https://api.mapbox.com", htmlContent, "text/html", "UTF-8", null)
                        webViewRef = this
                    }
                },
                update = { webView ->
                    webViewRef = webView
                    val previousTag = webView.tag as? String
                    if (previousTag != renderKey) {
                        webView.tag = renderKey
                        webView.loadDataWithBaseURL("https://api.mapbox.com", htmlContent, "text/html", "UTF-8", null)
                    }
                },
                modifier = Modifier
                    .fillMaxSize()
                    .testTag("mapbox_map_view")
            )

            // Top-left Mapbox live badge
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
                        text = "Mapbox (${currentStyle.label}) • ${validCenters.size} Pins",
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.Bold,
                        color = Color.White
                    )
                }
            }

            // Right-side Mapbox style + zoom + reset controls
            Column(
                modifier = Modifier
                    .align(Alignment.TopEnd)
                    .padding(10.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                SmallFloatingActionButton(
                    onClick = {
                        currentStyle = when (currentStyle) {
                            MapboxStyleOption.STREETS -> MapboxStyleOption.OUTDOORS
                            MapboxStyleOption.OUTDOORS -> MapboxStyleOption.SATELLITE
                            MapboxStyleOption.SATELLITE -> MapboxStyleOption.STREETS
                        }
                    },
                    modifier = Modifier
                        .size(36.dp)
                        .testTag("mapbox_style_button"),
                    containerColor = MaterialTheme.colorScheme.surface,
                    contentColor = MaterialTheme.colorScheme.primary,
                    shape = CircleShape
                ) {
                    Icon(Icons.Default.Layers, contentDescription = "Switch Mapbox style", modifier = Modifier.size(18.dp))
                }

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

            // Bottom-left Directions button
            val targetCenter = validCenters.find { it.id == selectedCenterId } ?: validCenters.firstOrNull()
            if (targetCenter != null) {
                Surface(
                    onClick = { openDirectionsUri(context, targetCenter) },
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

            if (onToggleMapProvider != null) {
                Surface(
                    onClick = onToggleMapProvider,
                    modifier = Modifier
                        .align(Alignment.BottomEnd)
                        .padding(10.dp)
                        .testTag("switch_to_osm_hint_button"),
                    shape = RoundedCornerShape(12.dp),
                    color = MaterialTheme.colorScheme.surface.copy(alpha = 0.92f),
                    shadowElevation = 2.dp
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(
                            imageVector = Icons.Default.Map,
                            contentDescription = "Switch to OSM",
                            tint = MaterialTheme.colorScheme.primary,
                            modifier = Modifier.size(14.dp)
                        )
                        Spacer(modifier = Modifier.width(4.dp))
                        Text(
                            text = "OSM View",
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.primary
                        )
                    }
                }
            }
        }
    }
}

@SuppressLint("SetJavaScriptEnabled")
@Composable
fun SingleCenterMapboxMap(
    center: PartnerCenter,
    modifier: Modifier = Modifier
) {
    val context = LocalContext.current
    val mapboxToken = remember(context) {
        runCatching { context.getString(R.string.mapbox_access_token).trim() }.getOrDefault("")
    }
    var useOsmForSingle by remember { mutableStateOf(mapboxToken.isEmpty()) }

    if (useOsmForSingle) {
        Column(modifier = modifier.fillMaxWidth()) {
            SingleCenterOsmMap(center = center)
            if (mapboxToken.isNotEmpty()) {
                TextButton(
                    onClick = { useOsmForSingle = false },
                    modifier = Modifier.align(Alignment.End)
                ) {
                    Text("Switch to Mapbox", style = MaterialTheme.typography.labelSmall)
                }
            }
        }
        return
    }

    val htmlContent = remember(center.id, center.latitude, center.longitude, mapboxToken) {
        buildMapboxHtml(
            accessToken = mapboxToken,
            styleUrl = MapboxStyleOption.STREETS.styleUrl,
            centers = listOf(center),
            selectedCenterId = center.id,
            defaultZoom = 14.5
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
                    .height(200.dp)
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
                            webViewClient = object : WebViewClient() {
                                override fun onReceivedError(
                                    view: WebView?,
                                    request: WebResourceRequest?,
                                    error: WebResourceError?
                                ) {
                                    if (request?.isForMainFrame == true) {
                                        useOsmForSingle = true
                                    }
                                }
                            }
                            tag = center.id
                            loadDataWithBaseURL("https://api.mapbox.com", htmlContent, "text/html", "UTF-8", null)
                        }
                    },
                    update = { webView ->
                        val prevId = webView.tag as? String
                        if (prevId != center.id) {
                            webView.tag = center.id
                            webView.loadDataWithBaseURL("https://api.mapbox.com", htmlContent, "text/html", "UTF-8", null)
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
                        text = "Mapbox • ${"%.4f".format(center.latitude)}, ${"%.4f".format(center.longitude)}",
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.Bold,
                        color = Color.White,
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                    )
                }

                Surface(
                    onClick = { useOsmForSingle = true },
                    modifier = Modifier
                        .align(Alignment.TopEnd)
                        .padding(10.dp),
                    shape = RoundedCornerShape(10.dp),
                    color = MaterialTheme.colorScheme.surface.copy(alpha = 0.92f)
                ) {
                    Text(
                        text = "OSM",
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.primary,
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
                        text = "Mapbox Location",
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
                    onClick = { openDirectionsUri(context, center) },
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

private fun openDirectionsUri(context: Context, center: PartnerCenter) {
    context.openInGoogleMaps(
        center.latitude,
        center.longitude,
        center.name,
        directions = true,
    )
}

private fun escapeJsString(value: String): String {
    return value
        .replace("\\", "\\\\")
        .replace("\"", "\\\"")
        .replace("'", "\\'")
        .replace("\n", " ")
}

private fun buildMapboxHtml(
    accessToken: String,
    styleUrl: String,
    centers: List<PartnerCenter>,
    selectedCenterId: String?,
    defaultZoom: Double,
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
  <link href="https://api.mapbox.com/mapbox-gl-js/v3.9.4/mapbox-gl.css" rel="stylesheet" />
  <style>
    html, body, #map { height: 100%; width: 100%; margin: 0; padding: 0; background: #E3F3EA; font-family: sans-serif; }
    .mapboxgl-ctrl-logo, .mapboxgl-ctrl-attrib { opacity: 0.7; font-size: 9px; }
    .mb-pin {
      width: 24px; height: 24px; border-radius: 50% 50% 50% 0;
      background: #0F6E4C; transform: rotate(-45deg);
      border: 2px solid #FFFFFF; box-shadow: 0 3px 8px rgba(0,0,0,0.35);
      cursor: pointer;
    }
    .mb-pin.selected { background: #D97706; transform: rotate(-45deg) scale(1.22); }
    .mb-focus-pin {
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
    }
  </style>
</head>
<body>
  <div id="map"></div>
  <script src="https://api.mapbox.com/mapbox-gl-js/v3.9.4/mapbox-gl.js"></script>
  <script>
    var centers = [$markersJs];
    var focusPoint = $focusJs;
    var defaultLat = $centerLat;
    var defaultLng = $centerLng;
    var defaultZoom = $defaultZoom;
    var map = null;

    function notifyAndroid(centerId) {
      if (window.AndroidMapboxBridge && window.AndroidMapboxBridge.onCenterClicked) {
        window.AndroidMapboxBridge.onCenterClicked(centerId);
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

    if (typeof mapboxgl !== 'undefined') {
      try {
        mapboxgl.accessToken = '${escapeJsString(accessToken)}';
        map = new mapboxgl.Map({
          container: 'map',
          style: '${escapeJsString(styleUrl)}',
          center: [defaultLng, defaultLat],
          zoom: defaultZoom
        });

        map.on('error', function(e) {
          if (e && e.error && e.error.status === 401 && window.AndroidMapboxBridge && window.AndroidMapboxBridge.onMapError) {
            window.AndroidMapboxBridge.onMapError();
          }
        });

        var bounds = new mapboxgl.LngLatBounds();
        var boundsCount = 0;

        if (focusPoint) {
          var focusEl = document.createElement('div');
          focusEl.className = 'mb-focus-pin';
          new mapboxgl.Marker(focusEl)
            .setLngLat([focusPoint.lng, focusPoint.lat])
            .setPopup(new mapboxgl.Popup({ offset: 14 }).setHTML('<b>Search Area</b><br/>' + focusPoint.label))
            .addTo(map);
          bounds.extend([focusPoint.lng, focusPoint.lat]);
          boundsCount++;
        }

        for (var i = 0; i < centers.length; i++) {
          (function(c) {
            var el = document.createElement('div');
            el.className = 'mb-pin' + (c.selected ? ' selected' : '');
            el.addEventListener('click', function() { notifyAndroid(c.id); });
            var popup = new mapboxgl.Popup({ offset: 22 }).setHTML(
              '<b>' + c.name + '</b><br/>' + c.address + '<br/><span style="color:#0F6E4C;font-weight:bold;">' + c.seats + ' seats open</span>'
            );
            new mapboxgl.Marker({ element: el, anchor: 'bottom' })
              .setLngLat([c.lng, c.lat])
              .setPopup(popup)
              .addTo(map);
            bounds.extend([c.lng, c.lat]);
            boundsCount++;
          })(centers[i]);
        }

        map.on('load', function() {
          if (focusPoint) {
            map.flyTo({ center: [focusPoint.lng, focusPoint.lat], zoom: 12.2 });
          } else if (boundsCount > 1) {
            map.fitBounds(bounds, { padding: 36, maxZoom: 12.5 });
          }
        });

        window.zoomInMap = function() { if (map) map.zoomIn(); };
        window.zoomOutMap = function() { if (map) map.zoomOut(); };
        window.resetMapView = function() {
          if (!map) return;
          if (focusPoint) map.flyTo({ center: [focusPoint.lng, focusPoint.lat], zoom: 12.2 });
          else if (boundsCount > 1) map.fitBounds(bounds, { padding: 36, maxZoom: 12.5 });
          else map.flyTo({ center: [defaultLng, defaultLat], zoom: defaultZoom });
        };
      } catch (err) {
        renderFallbackMap();
      }
    } else {
      renderFallbackMap();
    }
  </script>
</body>
</html>
    """.trimIndent()
}

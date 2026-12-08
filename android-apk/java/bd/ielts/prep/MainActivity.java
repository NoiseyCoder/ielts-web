package bd.ielts.prep;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.provider.MediaStore;
import android.text.InputType;
import android.util.Log;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowInsets;
import android.webkit.CookieManager;
import android.webkit.DownloadListener;
import android.webkit.GeolocationPermissions;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.URLUtil;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

import java.util.ArrayList;
import java.util.List;

/**
 * Thin, native shell around the IELTS Prep BD PWA.
 *
 * The product UI lives in the React app served by the laptop. This activity adds
 * the pieces a browser tab would otherwise provide: a file picker for uploads,
 * microphone/location permission prompts, cookie-aware downloads, and back
 * navigation. The server URL is stored in preferences so the demo survives a
 * DHCP change without rebuilding the APK.
 */
public class MainActivity extends Activity {
    private static final String DEFAULT_URL = "http://192.168.0.230:8788";
    private static final String PREFS = "ielts_prep";
    private static final String KEY_URL = "server_url";

    private static final int REQ_FILE = 1001;
    private static final int REQ_WEB_PERMISSION = 1002;
    private static final int REQ_LOCATION = 1004;

    private WebView webView;
    private FrameLayout root;
    private ProgressBar progress;
    private View splash;
    private LinearLayout errorView;
    private TextView errorMessage;

    private ValueCallback<Uri[]> fileCallback;
    private PermissionRequest pendingWebPermission;
    private GeolocationPermissions.Callback pendingGeoCallback;
    private String pendingGeoOrigin;
    private boolean pendingGeoRetain;

    private final Handler cookieHandler = new Handler(Looper.getMainLooper());
    private final Runnable cookieFlush = new Runnable() {
        @Override
        public void run() {
            CookieManager.getInstance().flush();
            cookieHandler.postDelayed(this, 5000);
        }
    };

    private static final int INDIGO = Color.parseColor("#22314A");
    private static final int PAPER = Color.parseColor("#F8F3E8");
    private static final int MUTED = Color.parseColor("#6B6257");
    private static final int MARIGOLD = Color.parseColor("#E0A33E");

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        if (savedInstanceState == null) {
            String incoming = getIntent().getStringExtra("server_url");
            if (incoming != null && incoming.startsWith("http")) {
                prefs().edit().putString(KEY_URL, incoming).apply();
            }
        }

        configureWindow();
        buildLayout();
        configureWebView();
        loadApp();
    }

    private SharedPreferences prefs() {
        return getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private String serverUrl() {
        String saved = prefs().getString(KEY_URL, DEFAULT_URL);
        if (saved == null || saved.isEmpty()) saved = DEFAULT_URL;
        while (saved.endsWith("/")) saved = saved.substring(0, saved.length() - 1);
        return saved;
    }

    private void configureWindow() {
        Window window = getWindow();
        window.setStatusBarColor(Color.TRANSPARENT);
        window.setNavigationBarColor(PAPER);

        int flags = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            flags |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
        }
        window.getDecorView().setSystemUiVisibility(flags);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            window.setDecorFitsSystemWindows(false);
        }
    }

    private int dp(float value) {
        return Math.round(TypedValue.applyDimension(
                TypedValue.COMPLEX_UNIT_DIP, value, getResources().getDisplayMetrics()));
    }

    private void buildLayout() {
        root = new FrameLayout(this);
        root.setBackgroundColor(PAPER);

        webView = new WebView(this);
        webView.setBackgroundColor(PAPER);
        root.addView(webView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progress.setMax(100);
        progress.setVisibility(View.GONE);
        FrameLayout.LayoutParams progressParams = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(3), Gravity.TOP);
        root.addView(progress, progressParams);

        splash = buildSplash();
        root.addView(splash, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        errorView = buildErrorView();
        errorView.setVisibility(View.GONE);
        root.addView(errorView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                android.graphics.Insets bars = insets.getInsets(
                        WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                int imeBottom = insets.getInsets(WindowInsets.Type.ime()).bottom;
                view.setPadding(0, bars.top, 0, Math.max(bars.bottom, imeBottom));
                return insets;
            });
        }

        setContentView(root);
    }

    private View buildSplash() {
        LinearLayout column = new LinearLayout(this);
        column.setOrientation(LinearLayout.VERTICAL);
        column.setGravity(Gravity.CENTER);
        column.setBackgroundColor(PAPER);
        column.setPadding(dp(28), dp(28), dp(28), dp(28));

        TextView title = new TextView(this);
        title.setText("IELTS Prep BD");
        title.setTextColor(INDIGO);
        title.setTextSize(TypedValue.COMPLEX_UNIT_SP, 30);
        title.setGravity(Gravity.CENTER);
        column.addView(title);

        TextView subtitle = new TextView(this);
        subtitle.setText("Loading your workbook…");
        subtitle.setTextColor(MUTED);
        subtitle.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        subtitle.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams subParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        subParams.topMargin = dp(8);
        column.addView(subtitle, subParams);

        ProgressBar spinner = new ProgressBar(this);
        LinearLayout.LayoutParams spinnerParams = new LinearLayout.LayoutParams(dp(32), dp(32));
        spinnerParams.topMargin = dp(24);
        column.addView(spinner, spinnerParams);

        // Long-press the wordmark to change the server URL without an error screen.
        title.setOnLongClickListener(v -> {
            showServerDialog();
            return true;
        });

        return column;
    }

    private LinearLayout buildErrorView() {
        LinearLayout column = new LinearLayout(this);
        column.setOrientation(LinearLayout.VERTICAL);
        column.setGravity(Gravity.CENTER);
        column.setBackgroundColor(PAPER);
        column.setPadding(dp(28), dp(28), dp(28), dp(28));

        TextView title = new TextView(this);
        title.setText("Can't reach the app server");
        title.setTextColor(INDIGO);
        title.setTextSize(TypedValue.COMPLEX_UNIT_SP, 22);
        title.setGravity(Gravity.CENTER);
        column.addView(title);

        errorMessage = new TextView(this);
        errorMessage.setTextColor(MUTED);
        errorMessage.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        errorMessage.setGravity(Gravity.CENTER);
        errorMessage.setPadding(0, dp(10), 0, dp(22));
        column.addView(errorMessage);

        Button retry = new Button(this);
        retry.setText("Retry");
        retry.setOnClickListener(v -> {
            hideError();
            loadApp();
        });
        column.addView(retry);

        Button change = new Button(this);
        change.setText("Change server address");
        change.setOnClickListener(v -> showServerDialog());
        column.addView(change);

        TextView hint = new TextView(this);
        hint.setText("Start the server with npm run start, then make sure the phone and laptop share a Wi-Fi network.");
        hint.setTextColor(MUTED);
        hint.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
        hint.setGravity(Gravity.CENTER);
        hint.setPadding(0, dp(22), 0, 0);
        column.addView(hint);

        return column;
    }

    private void configureWebView() {
        WebView.setWebContentsDebuggingEnabled(true);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setGeolocationEnabled(true);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        // Google sign-in refuses to render inside a WebView UA. Present a
        // Chrome-like UA so the account chooser works inside this shell.
        String userAgent = settings.getUserAgentString()
                .replace("; wv", "")
                .replace("Version/4.0 ", "");
        settings.setUserAgentString(userAgent + " IELTSApp/1.0");

        CookieManager cookies = CookieManager.getInstance();
        cookies.setAcceptCookie(true);
        cookies.setAcceptThirdPartyCookies(webView, true);

        webView.addJavascriptInterface(new DownloadBridge(), "AndroidDownload");

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return handleUrl(request.getUrl().toString());
            }

            @SuppressWarnings("deprecation")
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return handleUrl(url);
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                progress.setVisibility(View.GONE);
                CookieManager.getInstance().flush();
                showContent();
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) {
                    showError(String.valueOf(error.getDescription()) + "\n" + serverUrl());
                }
            }

            @SuppressWarnings("deprecation")
            @Override
            public void onReceivedError(WebView view, int errorCode, String description, String failingUrl) {
                showError(description + "\n" + failingUrl);
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView view, int newProgress) {
                if (newProgress < 100 && newProgress > 0) {
                    progress.setVisibility(View.VISIBLE);
                    progress.setProgress(newProgress);
                } else {
                    progress.setVisibility(View.GONE);
                }
            }

            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                                             FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;

                Intent pick = new Intent(Intent.ACTION_GET_CONTENT);
                pick.addCategory(Intent.CATEGORY_OPENABLE);
                pick.setType("*/*");
                try {
                    startActivityForResult(Intent.createChooser(pick, "Choose a file"), REQ_FILE);
                } catch (ActivityNotFoundException error) {
                    fileCallback = null;
                    Toast.makeText(MainActivity.this, "No file picker available", Toast.LENGTH_SHORT).show();
                    return false;
                }
                return true;
            }

            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                runOnUiThread(() -> handleWebPermission(request));
            }

            @Override
            public void onGeolocationPermissionsShowPrompt(String origin,
                                                           GeolocationPermissions.Callback callback) {
                handleGeolocation(origin, callback);
            }
        });

        webView.setDownloadListener(new DownloadListener() {
            @Override
            public void onDownloadStart(String url, String userAgent, String contentDisposition,
                                        String mimeType, long contentLength) {
                Log.e("IELTS_DL", "listener " + url + " (" + mimeType + ")");
                if (url.startsWith("blob:")) {
                    Toast.makeText(MainActivity.this,
                            "This file type cannot be saved from the app", Toast.LENGTH_LONG).show();
                    return;
                }
                downloadToDownloads(url, userAgent, contentDisposition, mimeType);
            }
        });
    }

    private boolean handleUrl(String url) {
        Uri uri = Uri.parse(url);
        String scheme = uri.getScheme() == null ? "" : uri.getScheme();

        if ("http".equals(scheme) || "https".equals(scheme)) {
            String appHost = Uri.parse(serverUrl()).getHost();
            String host = uri.getHost();
            // Firebase auth must stay inside the WebView: a popup handed to an
            // external browser cannot post its result back to this app.
            if (host != null && (host.equals(appHost)
                    || host.equals("localhost")
                    || host.equals("127.0.0.1")
                    || host.equals("accounts.google.com")
                    || host.endsWith(".google.com")
                    || host.endsWith(".gstatic.com")
                    || host.endsWith(".firebaseapp.com"))) {
                return false;
            }
            openExternally(uri);
            return true;
        }

        if ("tel".equals(scheme) || "mailto".equals(scheme) || "sms".equals(scheme)
                || "whatsapp".equals(scheme) || "geo".equals(scheme)) {
            openExternally(uri);
            return true;
        }

        return true;
    }

    private void openExternally(Uri uri) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, uri));
        } catch (ActivityNotFoundException error) {
            Toast.makeText(this, "No app can open this link", Toast.LENGTH_SHORT).show();
        }
    }

    private void loadApp() {
        String url = serverUrl();
        progress.setVisibility(View.VISIBLE);
        progress.setProgress(0);
        webView.loadUrl(url);
    }

    private void showContent() {
        splash.setVisibility(View.GONE);
        errorView.setVisibility(View.GONE);
        webView.setVisibility(View.VISIBLE);
    }

    private void showError(String message) {
        splash.setVisibility(View.GONE);
        webView.setVisibility(View.GONE);
        errorMessage.setText(message);
        errorView.setVisibility(View.VISIBLE);
        progress.setVisibility(View.GONE);
    }

    private void hideError() {
        errorView.setVisibility(View.GONE);
        webView.setVisibility(View.VISIBLE);
    }

    private void showServerDialog() {
        EditText input = new EditText(this);
        input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        input.setText(serverUrl());
        input.setSelectAllOnFocus(true);
        input.setPadding(dp(16), dp(12), dp(16), dp(12));

        new AlertDialog.Builder(this)
                .setTitle("App server")
                .setMessage("Use the laptop's LAN address, for example http://192.168.0.230:8788")
                .setView(input)
                .setPositiveButton("Save", (dialog, which) -> {
                    String value = input.getText().toString().trim();
                    if (!value.startsWith("http://") && !value.startsWith("https://")) {
                        Toast.makeText(this, "Address must start with http:// or https://",
                                Toast.LENGTH_LONG).show();
                        return;
                    }
                    prefs().edit().putString(KEY_URL, value).apply();
                    hideError();
                    loadApp();
                })
                .setNeutralButton("Reset", (dialog, which) -> {
                    prefs().edit().putString(KEY_URL, DEFAULT_URL).apply();
                    hideError();
                    loadApp();
                })
                .setNegativeButton("Cancel", null)
                .show();
    }

    // --- permissions -------------------------------------------------------

    private void handleWebPermission(PermissionRequest request) {
        String[] requested = request.getResources();
        List<String> granted = new ArrayList<>();
        boolean needsAudio = false;

        for (String resource : requested) {
            if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource)) {
                needsAudio = true;
                if (checkSelfPermission(Manifest.permission.RECORD_AUDIO)
                        == PackageManager.PERMISSION_GRANTED) {
                    granted.add(resource);
                }
            } else if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource)) {
                // Not used by the IELTS app; deny rather than silently opening the camera.
            }
        }

        if (needsAudio && granted.isEmpty()) {
            pendingWebPermission = request;
            requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, REQ_WEB_PERMISSION);
            return;
        }

        if (granted.isEmpty()) {
            request.deny();
        } else {
            request.grant(granted.toArray(new String[0]));
        }
    }

    private void handleGeolocation(String origin, GeolocationPermissions.Callback callback) {
        if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)
                == PackageManager.PERMISSION_GRANTED) {
            callback.invoke(origin, true, false);
            return;
        }
        pendingGeoCallback = callback;
        pendingGeoOrigin = origin;
        pendingGeoRetain = false;
        requestPermissions(
                new String[]{Manifest.permission.ACCESS_FINE_LOCATION,
                        Manifest.permission.ACCESS_COARSE_LOCATION},
                REQ_LOCATION);
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(requestCode, permissions, results);
        boolean granted = results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED;

        if (requestCode == REQ_WEB_PERMISSION) {
            PermissionRequest request = pendingWebPermission;
            pendingWebPermission = null;
            if (request != null) {
                if (granted) {
                    List<String> allowed = new ArrayList<>();
                    for (String resource : request.getResources()) {
                        if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource)) {
                            allowed.add(resource);
                        }
                    }
                    if (allowed.isEmpty()) request.deny();
                    else request.grant(allowed.toArray(new String[0]));
                } else {
                    request.deny();
                }
            }
        } else if (requestCode == REQ_LOCATION) {
            GeolocationPermissions.Callback callback = pendingGeoCallback;
            String origin = pendingGeoOrigin;
            pendingGeoCallback = null;
            pendingGeoOrigin = null;
            if (callback != null && origin != null) {
                callback.invoke(origin, granted, pendingGeoRetain);
            }
        }
    }

    // --- downloads ---------------------------------------------------------

    /**
     * Exposed as window.AndroidDownload. The report button calls this so the
     * file is fetched with the WebView session cookie even on ROMs without the
     * DownloadManager service.
     */
    private class DownloadBridge {
        @JavascriptInterface
        public void saveReport(String url) {
            runOnUiThread(() -> {
                if (!isAppUrl(url)) {
                    Toast.makeText(MainActivity.this, "Invalid download address", Toast.LENGTH_SHORT).show();
                    return;
                }
                downloadToDownloads(url, webView.getSettings().getUserAgentString(),
                        "", "application/pdf");
            });
        }
    }

    private boolean isAppUrl(String url) {
        if (url == null) return false;
        Uri parsed = Uri.parse(url);
        String host = parsed.getHost();
        String appHost = Uri.parse(serverUrl()).getHost();
        return host != null && (host.equals(appHost)
                || host.equals("localhost")
                || host.equals("127.0.0.1"));
    }

    private void downloadToDownloads(final String url, final String userAgent,
                                     final String contentDisposition, final String mimeType) {
        final String cookie = CookieManager.getInstance().getCookie(url);
        Log.e("IELTS_DL", "fetching " + url);
        Toast.makeText(this, "Downloading…", Toast.LENGTH_SHORT).show();

        new Thread(() -> {
            HttpURLConnection connection = null;
            try {
                connection = (HttpURLConnection) new URL(url).openConnection();
                connection.setConnectTimeout(15000);
                connection.setReadTimeout(30000);
                connection.setInstanceFollowRedirects(true);
                if (cookie != null) connection.setRequestProperty("Cookie", cookie);
                if (userAgent != null) connection.setRequestProperty("User-Agent", userAgent);

                int status = connection.getResponseCode();
                if (status < 200 || status >= 300) throw new IOException("HTTP " + status);

                String disposition = connection.getHeaderField("Content-Disposition");
                String type = connection.getContentType();
                if (type == null || type.isEmpty()) type = mimeType;
                if (type == null || type.isEmpty()) type = "application/pdf";

                String fileName = URLUtil.guessFileName(
                        url, disposition != null ? disposition : contentDisposition, type);
                if (fileName == null || fileName.isEmpty()) fileName = "ielts-report.pdf";
                fileName = fileName.replaceAll("[^A-Za-z0-9._-]", "_");

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.MediaColumns.DISPLAY_NAME, fileName);
                    values.put(MediaStore.MediaColumns.MIME_TYPE, type);
                    values.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                    Uri target = getContentResolver().insert(
                            MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                    if (target == null) throw new IOException("Could not create a Downloads entry");
                    try (InputStream in = connection.getInputStream();
                         OutputStream out = getContentResolver().openOutputStream(target)) {
                        if (out == null) throw new IOException("Could not open " + fileName);
                        copy(in, out);
                    }
                    Log.e("IELTS_DL", "saved to Downloads/" + fileName);
                } else {
                    File dir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                    if (dir == null) dir = getFilesDir();
                    if (!dir.exists() && !dir.mkdirs()) throw new IOException("No download folder");
                    File file = new File(dir, fileName);
                    try (InputStream in = connection.getInputStream();
                         OutputStream out = new FileOutputStream(file)) {
                        copy(in, out);
                    }
                    Log.e("IELTS_DL", "saved to " + file);
                }

                final String savedName = fileName;
                runOnUiThread(() -> Toast.makeText(MainActivity.this,
                        "Saved " + savedName + " to Downloads", Toast.LENGTH_LONG).show());
            } catch (Exception error) {
                Log.e("IELTS_DL", "failed", error);
                runOnUiThread(() -> Toast.makeText(MainActivity.this,
                        "Download failed: " + error.getMessage(), Toast.LENGTH_LONG).show());
            } finally {
                if (connection != null) connection.disconnect();
            }
        }).start();
    }

    private static void copy(InputStream in, OutputStream out) throws IOException {
        byte[] buffer = new byte[8192];
        int read;
        while ((read = in.read(buffer)) != -1) {
            out.write(buffer, 0, read);
        }
        out.flush();
    }

    // --- activity plumbing -------------------------------------------------

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != REQ_FILE) return;

        ValueCallback<Uri[]> callback = fileCallback;
        fileCallback = null;
        if (callback == null) return;

        if (resultCode != RESULT_OK || data == null) {
            callback.onReceiveValue(null);
            return;
        }

        Uri[] results;
        if (data.getClipData() != null) {
            int count = data.getClipData().getItemCount();
            results = new Uri[count];
            for (int i = 0; i < count; i++) {
                results[i] = data.getClipData().getItemAt(i).getUri();
            }
        } else if (data.getData() != null) {
            results = new Uri[]{data.getData()};
        } else {
            results = null;
        }
        callback.onReceiveValue(results);
    }

    @Override
    public void onBackPressed() {
        if (errorView.getVisibility() == View.VISIBLE) {
            super.onBackPressed();
            return;
        }
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) webView.onResume();
        cookieHandler.removeCallbacks(cookieFlush);
        cookieHandler.post(cookieFlush);
    }

    @Override
    protected void onPause() {
        cookieHandler.removeCallbacks(cookieFlush);
        CookieManager.getInstance().flush();
        if (webView != null) webView.onPause();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        cookieHandler.removeCallbacks(cookieFlush);
        if (webView != null) {
            webView.stopLoading();
            webView.setWebChromeClient(null);
            webView.setWebViewClient(null);
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}

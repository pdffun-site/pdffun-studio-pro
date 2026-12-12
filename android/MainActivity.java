package link.pdffun.offlinetest;

import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;

public final class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final int OPEN_DOCUMENT = 1;
    private static final int SAVE_DOCUMENT = 2;
    private static final int MAX_EXPORT_BYTES = 16 * 1024 * 1024;
    private WebView web;
    private ValueCallback<Uri[]> fileSelection;
    private byte[] pendingExport;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        setContentView(web);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setSupportMultipleWindows(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        web.addJavascriptInterface(new ExportBridge(), "PDFFunAndroid");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !isLocal(request.getUrl());
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (!isLocal(url) || !"GET".equals(request.getMethod())) return unavailable(403, "Forbidden");
                String path = url.getPath();
                if (path == null || !path.matches("/[a-zA-Z0-9_./-]*") || path.contains("..")) {
                    return unavailable(404, "Not Found");
                }
                path = path.substring(1);
                if (path.isEmpty()) path = "index.html";
                if (!path.substring(path.lastIndexOf('/') + 1).contains(".")) path += ".html";
                String type = mimeType(path);
                try {
                    return new WebResourceResponse(type, textEncoding(type), 200, "OK",
                        Collections.singletonMap("Content-Security-Policy", "frame-src 'none'; object-src 'none'; base-uri 'none'"),
                        getAssets().open("site/" + path));
                } catch (IOException missing) {
                    return unavailable(404, "Not Found");
                }
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> result,
                                             FileChooserParams params) {
                if (fileSelection != null) fileSelection.onReceiveValue(null);
                fileSelection = result;
                Intent picker = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                picker.addCategory(Intent.CATEGORY_OPENABLE);
                picker.setType("*/*");
                picker.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
                try {
                    startActivityForResult(picker, OPEN_DOCUMENT);
                } catch (android.content.ActivityNotFoundException unavailable) {
                    fileSelection = null;
                    result.onReceiveValue(null);
                }
                return true;
            }
        });
        web.loadUrl("https://" + HOST + "/");
    }

    private static boolean isLocal(Uri url) {
        return url != null && "https".equals(url.getScheme()) && HOST.equals(url.getHost())
            && url.getPort() == -1 && url.getUserInfo() == null;
    }

    private static WebResourceResponse unavailable(int status, String message) {
        return new WebResourceResponse("text/plain", "UTF-8", status, message, null,
            new ByteArrayInputStream(message.getBytes(StandardCharsets.UTF_8)));
    }

    private static String textEncoding(String type) {
        return type.startsWith("text/") || type.equals("application/json") ? "UTF-8" : null;
    }

    private static String mimeType(String path) {
        if (path.endsWith(".html")) return "text/html";
        if (path.endsWith(".js") || path.endsWith(".mjs")) return "text/javascript";
        if (path.endsWith(".css")) return "text/css";
        if (path.endsWith(".json")) return "application/json";
        if (path.endsWith(".svg")) return "image/svg+xml";
        if (path.endsWith(".png")) return "image/png";
        if (path.endsWith(".wasm")) return "application/wasm";
        return "application/octet-stream";
    }

    private final class ExportBridge {
        @JavascriptInterface
        public void save(String filename, String mime, String encoded) {
            if (encoded == null || encoded.length() > ((MAX_EXPORT_BYTES + 2) / 3) * 4) return;
            final byte[] bytes;
            try {
                bytes = Base64.decode(encoded, Base64.DEFAULT);
            } catch (IllegalArgumentException invalid) {
                return;
            }
            if (bytes.length > MAX_EXPORT_BYTES) return;
            String name = filename == null ? "output.pdf" : filename.replaceAll("[^A-Za-z0-9._ -]", "_");
            if (name.trim().isEmpty() || name.startsWith(".")) name = "output.pdf";
            final String title = name.substring(0, Math.min(name.length(), 120));
            final String type = mime != null && mime.matches("[a-zA-Z0-9.+-]+/[a-zA-Z0-9.+-]+")
                ? mime : "application/octet-stream";
            runOnUiThread(() -> {
                if (pendingExport != null || web.getUrl() == null || !isLocal(Uri.parse(web.getUrl()))) return;
                pendingExport = bytes;
                Intent save = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                save.addCategory(Intent.CATEGORY_OPENABLE);
                save.setType(type);
                save.putExtra(Intent.EXTRA_TITLE, title);
                try {
                    startActivityForResult(save, SAVE_DOCUMENT);
                } catch (android.content.ActivityNotFoundException unavailable) {
                    pendingExport = null;
                    notifyUser("No document picker is available.");
                }
            });
        }
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == OPEN_DOCUMENT && fileSelection != null) {
            ValueCallback<Uri[]> callback = fileSelection;
            fileSelection = null;
            callback.onReceiveValue(result == RESULT_OK ? selectedUris(data) : null);
        } else if (request == SAVE_DOCUMENT) {
            byte[] bytes = pendingExport;
            pendingExport = null;
            if (result == RESULT_OK && data != null && isDocument(data.getData()) && bytes != null) {
                Uri target = data.getData();
                new Thread(() -> saveDocument(target, bytes), "pdffun-export").start();
            }
        }
    }

    private static Uri[] selectedUris(Intent data) {
        if (data == null) return null;
        ClipData clip = data.getClipData();
        if (clip == null) return isDocument(data.getData()) ? new Uri[] { data.getData() } : null;
        Uri[] selected = new Uri[clip.getItemCount()];
        for (int i = 0; i < selected.length; i++) {
            selected[i] = clip.getItemAt(i).getUri();
            if (!isDocument(selected[i])) return null;
        }
        return selected;
    }

    private static boolean isDocument(Uri uri) {
        return uri != null && "content".equals(uri.getScheme());
    }

    private void saveDocument(Uri target, byte[] bytes) {
        try (OutputStream output = getContentResolver().openOutputStream(target, "w")) {
            if (output == null) throw new IOException("No document stream");
            output.write(bytes);
            runOnUiThread(() -> notifyUser("File saved."));
        } catch (IOException | SecurityException failed) {
            android.util.Log.w("PDFFunExport", "Document export failed: " + failed.getClass().getSimpleName());
            runOnUiThread(() -> notifyUser("Could not save the file."));
        }
    }

    private void notifyUser(String message) {
        Toast.makeText(this, message, Toast.LENGTH_SHORT).show();
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }
}

package link.pdffun.offlinetest.qa;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.Intent;
import android.graphics.Rect;
import android.os.Bundle;
import android.os.ParcelFileDescriptor;
import android.os.SystemClock;
import android.view.InputDevice;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.accessibility.AccessibilityNodeInfo;
import android.webkit.WebView;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import org.json.JSONArray;

public final class DocumentFlow extends Instrumentation {
    private static final String APP = "link.pdffun.offlinetest";
    private static final String FIXTURE = "pdffun-emulator-input.pdf";
    private WebView web;
    private Activity app;

    @Override
    public void onCreate(Bundle args) {
        super.onCreate(args);
        start();
    }

    @Override
    public void onStart() {
        Bundle result = new Bundle();
        try {
            String savedPath = runDocumentFlow();
            result.putString("stream", "\nPDF picked, rotated, and saved with Android document UI.\n");
            result.putString("pdffun_path", savedPath);
            finish(Activity.RESULT_OK, result);
        } catch (Exception | AssertionError failure) {
            result.putString("stream", "\nPDFFUN_EMULATOR_FAILURE: " + failure + "\n");
            finish(Activity.RESULT_CANCELED, result);
        }
    }

    private String runDocumentFlow() throws Exception {
        app = startActivitySync(new Intent(Intent.ACTION_MAIN)
            .setClassName(APP, APP + ".MainActivity").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        runOnMainSync(() -> web = findWebView(app.getWindow().getDecorView()));
        require(web != null, "Offline WebView missing");
        waitForPage("Boolean(window.PDFFun && document.readyState === 'complete')", "offline catalog");
        evaluate("location.replace('/?tool=rotate-pdf')");
        waitForPage("document.querySelector('#activeToolTitle')?.textContent.trim() === 'Rotate PDF'", "Rotate PDF workspace");

        tapWeb("#selectDocument");
        AccessibilityNodeInfo fixture = waitNode(FIXTURE, 5_000);
        if (fixture == null) {
            selectDownloads();
            fixture = waitNode(FIXTURE, 12_000);
        }
        require(fixture != null, "Android picker did not expose the PDF fixture");
        clickNode(fixture);
        waitForPage("document.querySelector('#uploadedFilesList')?.textContent.includes('"
            + FIXTURE + "')", "selected PDF");

        tapWeb("#processBtn");
        waitForPage("document.querySelector('#toolStatusText')?.textContent.includes('Ready: rotate-pdf.pdf')"
            + " && !document.querySelector('#downloadBtn')?.disabled", "rotated PDF output");
        tapWeb("#downloadBtn");
        require(waitNode("Save", 10_000) != null, "Android save dialog did not open");
        AccessibilityNodeInfo drawer = findNavigation();
        if (drawer != null && waitNode("Downloads", 500) == null) {
            clickNode(drawer);
            AccessibilityNodeInfo downloads = waitNode("Downloads", 5_000);
            require(downloads != null, "Downloads was not available in the save dialog");
            clickNode(downloads);
        }
        AccessibilityNodeInfo save = waitNode("Save", 8_000);
        require(save != null, "Save button not found");
        clickNode(save);
        long deadline = SystemClock.uptimeMillis() + 12_000;
        do {
            ParcelFileDescriptor output = getUiAutomation().executeShellCommand(
                "find /sdcard/. -maxdepth 4 -type f -name 'rotate-pdf*.pdf' -size +0c 2>/dev/null");
            try (BufferedReader reader = new BufferedReader(new InputStreamReader(
                    new ParcelFileDescriptor.AutoCloseInputStream(output), StandardCharsets.UTF_8))) {
                String path = reader.readLine();
                if (path != null && path.startsWith("/sdcard/") && path.endsWith(".pdf")) return path;
            }
            SystemClock.sleep(200);
        } while (SystemClock.uptimeMillis() < deadline);
        dumpWindow(getUiAutomation().getRootInActiveWindow(), 0);
        throw new AssertionError("Saved PDF did not appear in emulator shared storage.");
    }

    private static WebView findWebView(View view) {
        if (view instanceof WebView) return (WebView) view;
        if (view instanceof ViewGroup) {
            ViewGroup group = (ViewGroup) view;
            for (int i = 0; i < group.getChildCount(); i++) {
                WebView child = findWebView(group.getChildAt(i));
                if (child != null) return child;
            }
        }
        return null;
    }

    private String evaluate(String script) throws Exception {
        CountDownLatch complete = new CountDownLatch(1);
        AtomicReference<String> value = new AtomicReference<>();
        runOnMainSync(() -> web.evaluateJavascript(script, result -> {
            value.set(result);
            complete.countDown();
        }));
        require(complete.await(5, TimeUnit.SECONDS), "WebView did not answer");
        return value.get();
    }

    private void waitForPage(String condition, String label) throws Exception {
        long deadline = SystemClock.uptimeMillis() + 12_000;
        do {
            // Transient errors are expected while the requested tool is loading.
            if ("true".equals(evaluate(condition))) return;
            SystemClock.sleep(200);
        } while (SystemClock.uptimeMillis() < deadline);
        throw new AssertionError("Timed out waiting for " + label + ". State: "
            + evaluate("document.querySelector('#toolStatusText')?.textContent || document.title"));
    }

    private void tapWeb(String selector) throws Exception {
        evaluate("document.querySelector('" + selector + "')?.scrollIntoView({block:'center',behavior:'instant'})");
        SystemClock.sleep(300);
        JSONArray box = new JSONArray(evaluate("(() => {const r=document.querySelector('" + selector
            + "').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2,innerWidth,r.width,r.height];})()"));
        require(box.getDouble(3) > 0 && box.getDouble(4) > 0, "Target hidden: " + selector);
        int[] position = new int[2];
        int[] width = new int[1];
        runOnMainSync(() -> {
            web.getLocationOnScreen(position);
            width[0] = web.getWidth();
        });
        double scale = width[0] / box.getDouble(2);
        tap((float) (position[0] + box.getDouble(0) * scale),
            (float) (position[1] + box.getDouble(1) * scale));
    }

    private void selectDownloads() throws Exception {
        AccessibilityNodeInfo drawer = findNavigation();
        require(drawer != null, "The system picker navigation drawer was unavailable");
        clickNode(drawer);
        AccessibilityNodeInfo downloads = waitNode("Downloads", 6_000);
        require(downloads != null, "The system picker has no Downloads root");
        clickNode(downloads);
    }

    private AccessibilityNodeInfo findNavigation() {
        for (String label : new String[] {"Show roots", "Open navigation drawer"}) {
            AccessibilityNodeInfo found = findNode(getUiAutomation().getRootInActiveWindow(), label);
            if (found != null) return found;
        }
        return null;
    }

    private AccessibilityNodeInfo waitNode(String label, long timeout) {
        long deadline = SystemClock.uptimeMillis() + timeout;
        do {
            AccessibilityNodeInfo found = findNode(getUiAutomation().getRootInActiveWindow(), label);
            if (found != null) return found;
            SystemClock.sleep(200);
        } while (SystemClock.uptimeMillis() < deadline);
        return null;
    }

    private static AccessibilityNodeInfo findNode(AccessibilityNodeInfo node, String label) {
        if (node == null) return null;
        if (label.equalsIgnoreCase(String.valueOf(node.getText())) ||
            label.equalsIgnoreCase(String.valueOf(node.getContentDescription()))) return node;
        for (int i = 0; i < node.getChildCount(); i++) {
            AccessibilityNodeInfo found = findNode(node.getChild(i), label);
            if (found != null) return found;
        }
        return null;
    }

    private void clickNode(AccessibilityNodeInfo node) {
        AccessibilityNodeInfo current = node;
        while (current != null) {
            if (current.isClickable() && current.performAction(AccessibilityNodeInfo.ACTION_CLICK)) return;
            current = current.getParent();
        }
        Rect bounds = new Rect();
        node.getBoundsInScreen(bounds);
        tap(bounds.exactCenterX(), bounds.exactCenterY());
    }

    private void tap(float x, float y) {
        long time = SystemClock.uptimeMillis();
        for (int action : new int[] {MotionEvent.ACTION_DOWN, MotionEvent.ACTION_UP}) {
            MotionEvent event = MotionEvent.obtain(time, SystemClock.uptimeMillis(), action, x, y, 0);
            event.setSource(InputDevice.SOURCE_TOUCHSCREEN);
            try {
                require(getUiAutomation().injectInputEvent(event, true), "Touch event was not injected");
            } finally {
                event.recycle();
            }
        }
    }

    private void dumpWindow(AccessibilityNodeInfo node, int depth) {
        if (node == null || depth > 7) return;
        CharSequence text = node.getText();
        CharSequence label = node.getContentDescription();
        if (text != null || label != null) {
            android.util.Log.i("PDFFunEmulatorQA", "Visible control: " + text + " " + label);
        }
        for (int i = 0; i < node.getChildCount(); i++) dumpWindow(node.getChild(i), depth + 1);
    }

    private static void require(boolean condition, String message) {
        if (!condition) throw new AssertionError(message);
    }
}

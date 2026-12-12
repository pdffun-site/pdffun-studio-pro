package link.pdffun.offlinetest.qa;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.Intent;
import android.graphics.Rect;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.InputDevice;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.accessibility.AccessibilityNodeInfo;
import android.webkit.WebView;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import org.json.JSONArray;

public final class DocumentFlow extends Instrumentation {
    private static final String APP = "link.pdffun.offlinetest";
    private static final String FIXTURE = "input.pdf";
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
            runDocumentFlow();
            result.putString("stream", "\nPDF picked, rotated, and submitted to Android Save.\n");
            finish(Activity.RESULT_OK, result);
        } catch (Exception | AssertionError failure) {
            result.putString("stream", "\nPDFFUN_EMULATOR_FAILURE: " + failure + "\n");
            finish(Activity.RESULT_CANCELED, result);
        }
    }

    private void runDocumentFlow() throws Exception {
        app = startActivitySync(new Intent(Intent.ACTION_MAIN)
            .setClassName(APP, APP + ".MainActivity").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        runOnMainSync(() -> web = findWebView(app.getWindow().getDecorView()));
        require(web != null, "Offline WebView missing");
        waitForPage("Boolean(window.PDFFun && document.readyState === 'complete')", "offline catalog");
        evaluate("location.replace('/?tool=rotate-pdf')");
        waitForPage("document.querySelector('#activeToolTitle')?.textContent.trim() === 'Rotate PDF'", "Rotate PDF workspace");

        chooseFixture();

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
            AccessibilityNodeInfo active = getUiAutomation().getRootInActiveWindow();
            if (active != null && APP.contentEquals(active.getPackageName())) {
                // Let the app close its asynchronous output stream before finishing instrumentation.
                SystemClock.sleep(1000);
                return;
            }
            SystemClock.sleep(200);
        } while (SystemClock.uptimeMillis() < deadline);
        dumpWindow(getUiAutomation().getRootInActiveWindow(), 0);
        throw new AssertionError("Android did not return from the save picker.");
    }

    private void chooseFixture() throws Exception {
        String loaded = "document.querySelector('#uploadedFilesList')?.textContent.includes('" + FIXTURE + "')";
        for (int attempt = 0; attempt < 4; attempt++) {
            if (checkPage(loaded, 300)) return;
            if (!isDocumentPicker()) {
                tapWeb("#selectDocument");
                long deadline = SystemClock.uptimeMillis() + 6_000;
                while (!isDocumentPicker() && SystemClock.uptimeMillis() < deadline) {
                    SystemClock.sleep(200);
                }
                if (!isDocumentPicker()) continue;
            }
            AccessibilityNodeInfo fixture = waitNode(FIXTURE, 4_000);
            if (fixture == null) {
                AccessibilityNodeInfo drawer = findNavigation();
                if (drawer != null) {
                    tapNode(drawer);
                    AccessibilityNodeInfo downloads = waitNode("Downloads", 4_000);
                    if (downloads != null) tapNode(downloads);
                }
                fixture = waitNode(FIXTURE, 6_000);
            }
            if (fixture == null) {
                AccessibilityNodeInfo list = waitNode("Switch to list view", 500);
                if (list == null) list = waitNode("List view", 500);
                if (list != null) {
                    tapNode(list);
                    fixture = waitNode(FIXTURE, 3_000);
                }
            }
            if (fixture == null) continue;
            tapNode(fixture);
            if (checkPage(loaded, 7_000)) return;
            if (isDocumentPicker()) {
                AccessibilityNodeInfo open = waitNode("Open", 1_000);
                if (open != null) {
                    tapNode(open);
                    if (checkPage(loaded, 5_000)) return;
                }
            }
        }
        AccessibilityNodeInfo active = getUiAutomation().getRootInActiveWindow();
        android.util.Log.i("PDFFunEmulatorQA", "Picker retry exhausted. Active package: "
            + (active == null ? "none" : active.getPackageName()));
        dumpWindow(active, 0);
        throw new AssertionError("The selected PDF did not reach the app. State: "
            + evaluate("document.querySelector('#toolStatusText')?.textContent || document.title"));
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

    private boolean checkPage(String condition, long timeout) throws Exception {
        long deadline = SystemClock.uptimeMillis() + timeout;
        do {
            // Transient errors are expected while the requested tool is loading.
            if ("true".equals(evaluate(condition))) return true;
            SystemClock.sleep(200);
        } while (SystemClock.uptimeMillis() < deadline);
        return false;
    }

    private void waitForPage(String condition, String label) throws Exception {
        if (checkPage(condition, 16_000)) return;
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

    private boolean isDocumentPicker() {
        AccessibilityNodeInfo active = getUiAutomation().getRootInActiveWindow();
        return active != null && String.valueOf(active.getPackageName()).endsWith(".documentsui");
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
        String text = String.valueOf(node.getText());
        String description = String.valueOf(node.getContentDescription());
        if (label.equalsIgnoreCase(text) || label.equalsIgnoreCase(description)
            || (FIXTURE.equals(label) && description.startsWith(FIXTURE + ","))) return node;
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
        tapNode(node);
    }

    private void tapNode(AccessibilityNodeInfo node) {
        Rect bounds = new Rect();
        node.getBoundsInScreen(bounds);
        require(!bounds.isEmpty(), "Android picker control has no visible bounds");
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

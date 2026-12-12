#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
mkdir -p dist-android/emulator
report=dist-android/emulator
trap 'adb logcat -d -t 1600 > "$report/logcat.txt" || true; adb exec-out screencap -p > "$report/last-screen.png" || true' EXIT
source_pdf="$report/pdffun-emulator-input.pdf"
node --input-type=module - "$source_pdf" <<'NODE'
import { writeFile } from "node:fs/promises";
import { PDFDocument } from "pdf-lib";
const doc = await PDFDocument.create();
doc.addPage().drawText("PDFFun emulator fixture");
await writeFile(process.argv[2], await doc.save());
NODE

adb shell input keyevent KEYCODE_WAKEUP
adb shell wm dismiss-keyguard
adb shell mkdir -p /sdcard/Download
adb push "$source_pdf" /sdcard/Download/pdffun-emulator-input.pdf
adb shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file:///sdcard/Download/pdffun-emulator-input.pdf
adb install -t dist-android/pdffun-offline-test.apk
adb install -t dist-android/pdffun-emulator-qa.apk
adb shell am instrument -w link.pdffun.offlinetest.qa/.DocumentFlow | tee "$report/instrumentation.txt"
grep -F 'INSTRUMENTATION_CODE: -1' "$report/instrumentation.txt"
for i in $(seq 1 20); do
  if adb shell test -s /sdcard/Download/rotate-pdf.pdf; then break; fi
  sleep 1
done
adb pull /sdcard/Download/rotate-pdf.pdf "$report/rotate-pdf.pdf"
node --input-type=module - "$report/rotate-pdf.pdf" <<'NODE'
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PDFDocument } from "pdf-lib";
const saved = await PDFDocument.load(await readFile(process.argv[2]));
assert.equal(saved.getPageCount(), 1);
assert.equal(saved.getPage(0).getRotation().angle, 90);
console.log("Verified the saved emulator PDF: one page, rotated 90 degrees.");
NODE

#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
mkdir -p dist-android/emulator
report=dist-android/emulator
capture_evidence() {
  adb logcat -d -t 1800 > "$report/logcat.txt" || true
  adb logcat -d -s 'PDFFunEmulatorQA:I' 'PDFFunExport:W' | tail -55 || true
  adb shell 'find /sdcard/. -maxdepth 4 -type f -name "rotate-pdf*.pdf" 2>/dev/null' || true
  adb exec-out screencap -p > "$report/last-screen.png" || true
}
trap capture_evidence EXIT

source_pdf="$report/pdffun-emulator-input.pdf"
node --input-type=module - "$source_pdf" <<'NODE'
import { writeFile } from "node:fs/promises";
import { PDFDocument } from "pdf-lib";
const doc = await PDFDocument.create();
doc.addPage().drawText("PDFFun emulator fixture");
await writeFile(process.argv[2], await doc.save());
NODE

# Prevent the headless device from going to sleep while the system picker is open.
adb shell svc power stayon true
adb shell settings put system screen_off_timeout 2147483647
adb shell input keyevent KEYCODE_WAKEUP
adb shell wm dismiss-keyguard
adb shell mkdir -p /sdcard/Download
adb push "$source_pdf" /sdcard/Download/pdffun-emulator-input.pdf
adb shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file:///sdcard/Download/pdffun-emulator-input.pdf
adb install -t dist-android/pdffun-offline-test.apk
adb install -t dist-android/pdffun-emulator-qa.apk
adb shell am instrument -w link.pdffun.offlinetest.qa/.DocumentFlow | tee "$report/instrumentation.txt"
grep -F 'INSTRUMENTATION_CODE: -1' "$report/instrumentation.txt"
saved_path=
for i in $(seq 1 15); do
  saved_path=$(adb shell 'find /sdcard/. -maxdepth 4 -type f -name "rotate-pdf*.pdf" 2>/dev/null || true' |
    tr -d '\r' | sed -n '/^\/sdcard\/.*\.pdf$/p' | sed -n '1p')
  if [[ -n "$saved_path" ]]; then break; fi
  sleep 1
done
if [[ -z "$saved_path" ]]; then
  echo 'Android shared storage did not contain the saved PDF.' >&2
  exit 1
fi
adb pull "$saved_path" "$report/rotate-pdf.pdf"
node --input-type=module - "$report/rotate-pdf.pdf" <<'NODE'
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PDFDocument } from "pdf-lib";
const saved = await PDFDocument.load(await readFile(process.argv[2]));
assert.equal(saved.getPageCount(), 1);
assert.equal(saved.getPage(0).getRotation().angle, 90);
console.log("Verified the saved emulator PDF: one page, rotated 90 degrees.");
NODE

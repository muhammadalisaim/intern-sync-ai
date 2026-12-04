/**
 * Google Apps Script Bridge for InternSync AI (Private Server-Side Sync)
 *
 * Setup (takes ~30 seconds):
 * 1. Open your Google Spreadsheet -> Extensions -> Apps Script
 * 2. Paste this entire file into Code.gs and click Save
 * 3. Click Deploy -> New deployment -> Web app
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 4. Copy the Web App URL into server/.env as GOOGLE_APPS_SCRIPT_URL=...
 * 5. Restart the server. All Interns, Availability, Sections, Tasks, and Assignments
 *    will sync automatically in the background (completely hidden from the web UI).
 */

var TARGET_SPREADSHEET_ID = 'YOUR_SPREADSHEET_ID_HERE';

function doPost(e) {
  try {
    var data = JSON.parse(e.postData.contents);
    var ss = SpreadsheetApp.openById(TARGET_SPREADSHEET_ID);

    if (data.action === 'syncAll' && data.sheets) {
      var tabNames = Object.keys(data.sheets);
      for (var i = 0; i < tabNames.length; i++) {
        var name = tabNames[i];
        var rows = data.sheets[name];
        var sheet = ss.getSheetByName(name);
        if (!sheet) {
          sheet = ss.insertSheet(name);
        }
        sheet.clearContents();
        if (rows && rows.length > 0) {
          var numCols = rows[0].length;
          sheet.getRange(1, 1, rows.length, numCols).setValues(rows);
          sheet.getRange(1, 1, 1, numCols).setFontWeight('bold');
          sheet.setFrozenRows(1);
        }
      }
    }

    return ContentService.createTextOutput(
      JSON.stringify({ ok: true, updatedAt: new Date().toISOString() })
    ).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(
      JSON.stringify({ ok: false, error: err.message })
    ).setMimeType(ContentService.MimeType.JSON);
  }
}

function doGet() {
  return ContentService.createTextOutput(
    JSON.stringify({ ok: true, status: 'bridge-ready' })
  ).setMimeType(ContentService.MimeType.JSON);
}

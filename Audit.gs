// Audit.gs - Mutation logging utility

/**
 * Writes an entry to the Audit Log sheet.
 * Bypasses createRecord to prevent infinite recursion loop.
 */
function logAudit(action, recordType, recordId, prevSummary, newSummary) {
  try {
    var ss = getSpreadsheet();
    var sheet = ss.getSheetByName('Audit Log');
    if (!sheet) return; // Sheet might not exist yet during setup
    
    var timestamp = Utilities.formatDate(new Date(), "Europe/London", "yyyy-MM-dd'T'HH:mm:ssXXX");
    var userEmail = getActiveUserEmail();
    var logId = Utilities.getUuid();
    
    // Fields: log_id, timestamp, user, action, record_type, record_id, previous_value_summary, new_value_summary
    sheet.appendRow([
      logId,
      timestamp,
      userEmail,
      action,
      recordType,
      recordId,
      prevSummary || '',
      newSummary || ''
    ]);
  } catch (e) {
    console.error('Audit Log Error: ', e);
  }
}

/**
 * Reads logs from the Audit Log sheet for reporting.
 */
function getAuditLogs() {
  return readRecords('Audit Log', true);
}

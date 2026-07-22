// Db.gs - Reusable Data Access Layer (DAL) for Google Sheets database
var REQUEST_CACHE = {};

/**
 * Gets the spreadsheet instance using the configured SPREADSHEET_ID or fallback.
 */
function getSpreadsheet() {
  var properties = PropertiesService.getScriptProperties();
  var id = properties.getProperty('SPREADSHEET_ID');
  if (id) {
    return SpreadsheetApp.openById(id);
  }
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    if (ss) return ss;
  } catch (e) {}
  throw new Error('Spreadsheet ID is not configured. Please open Settings and set the Spreadsheet ID.');
}

/**
 * Helper to get user email for audit logs
 */
function getActiveUserEmail() {
  try {
    var email = Session.getActiveUser().getEmail();
    return email || 'unknown_user';
  } catch (e) {
    return 'anonymous_user';
  }
}

/**
 * Reads all active records from a sheet and maps them to objects based on header names.
 */
function readRecords(sheetName, includeInactive) {
  if (REQUEST_CACHE[sheetName]) {
    return REQUEST_CACHE[sheetName];
  }
  
  var ss = getSpreadsheet();
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    throw new Error('Sheet "' + sheetName + '" not found. Please run database setup.');
  }
  
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow < 2) {
    return []; // No data rows
  }
  
  var range = sheet.getRange(1, 1, lastRow, lastCol);
  var values = range.getValues();
  var headers = values[0].map(function(h) { return h.toString().trim().toLowerCase(); });
  
  var records = [];
  var idField = getIdField(sheetName);
  
  for (var i = 1; i < values.length; i++) {
    var row = values[i];
    var obj = {};
    for (var j = 0; j < headers.length; j++) {
      var header = headers[j];
      if (header) {
        var val = row[j];
        // Convert Date objects to ISO string representation to avoid timezone shifts in JSON transfer
        if (val instanceof Date) {
          obj[header] = Utilities.formatDate(val, "GMT", "yyyy-MM-dd");
        } else {
          obj[header] = val;
        }
      }
    }
    
    // Check active status
    if (includeInactive || obj.active === true || obj.active === 'TRUE' || obj.active === 1 || obj.active === '1' || sheetName === 'Audit Log' || sheetName === 'Settings' || sheetName === 'Household Members') {
      records.push(obj);
    }
  }
  
  REQUEST_CACHE[sheetName] = records;
  return records;
}

/**
 * Creates a new record in a sheet, handling columns dynamically.
 */
function createRecord(sheetName, record) {
  var lock = LockService.getScriptLock();
  try {
    // Acquire lock for up to 10 seconds
    if (!lock.tryLock(10000)) {
      throw new Error('Could not acquire database lock. Please try again.');
    }
    
    var ss = getSpreadsheet();
    var sheet = ss.getSheetByName(sheetName);
    if (!sheet) {
      throw new Error('Sheet "' + sheetName + '" not found.');
    }
    
    var lastRow = sheet.getLastRow();
    var lastCol = sheet.getLastColumn();
    var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function(h) { 
      return h.toString().trim().toLowerCase(); 
    });
    
    // Set standard fields
    var idField = getIdField(sheetName);
    if (!record[idField]) {
      record[idField] = Utilities.getUuid();
    }
    
    var timestamp = Utilities.formatDate(new Date(), "Europe/London", "yyyy-MM-dd'T'HH:mm:ssXXX");
    var userEmail = getActiveUserEmail();
    
    if (headers.indexOf('date_created') !== -1) record.date_created = timestamp;
    if (headers.indexOf('date_updated') !== -1) record.date_updated = timestamp;
    if (headers.indexOf('created_by') !== -1) record.created_by = userEmail;
    if (headers.indexOf('updated_by') !== -1) record.updated_by = userEmail;
    if (headers.indexOf('active') !== -1) record.active = true;
    
    // Build row values
    var newRow = headers.map(function(header) {
      if (header === '') return '';
      var val = record[header];
      return val === undefined ? '' : val;
    });
    
    sheet.appendRow(newRow);
    
    // Clear cache
    delete REQUEST_CACHE[sheetName];
    
    // Audit Log entry (avoid infinite loop)
    if (sheetName !== 'Audit Log') {
      logAudit('CREATE', sheetName, record[idField], null, JSON.stringify(record));
    }
    
    return record;
  } finally {
    lock.releaseLock();
  }
}

/**
 * Updates a record in a sheet, matching by record ID.
 */
function updateRecord(sheetName, recordId, updatedFields) {
  var lock = LockService.getScriptLock();
  try {
    if (!lock.tryLock(10000)) {
      throw new Error('Could not acquire database lock. Please try again.');
    }
    
    var ss = getSpreadsheet();
    var sheet = ss.getSheetByName(sheetName);
    if (!sheet) {
      throw new Error('Sheet "' + sheetName + '" not found.');
    }
    
    var lastRow = sheet.getLastRow();
    var lastCol = sheet.getLastColumn();
    var values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
    var headers = values[0].map(function(h) { return h.toString().trim().toLowerCase(); });
    
    var idField = getIdField(sheetName);
    var idIndex = headers.indexOf(idField);
    if (idIndex === -1) {
      throw new Error('ID field "' + idField + '" not found in sheet headers.');
    }
    
    var rowIndex = -1;
    for (var i = 1; i < values.length; i++) {
      if (values[i][idIndex] === recordId) {
        rowIndex = i + 1; // 1-indexed row number
        break;
      }
    }
    
    if (rowIndex === -1) {
      throw new Error('Record with ID "' + recordId + '" not found in ' + sheetName);
    }
    
    var oldRecord = {};
    for (var j = 0; j < headers.length; j++) {
      oldRecord[headers[j]] = values[rowIndex - 1][j];
    }
    
    // Merge updates
    var timestamp = Utilities.formatDate(new Date(), "Europe/London", "yyyy-MM-dd'T'HH:mm:ssXXX");
    var userEmail = getActiveUserEmail();
    
    updatedFields[idField] = recordId;
    if (headers.indexOf('date_updated') !== -1) updatedFields.date_updated = timestamp;
    if (headers.indexOf('updated_by') !== -1) updatedFields.updated_by = userEmail;
    
    // Update cells
    for (var key in updatedFields) {
      var colIdx = headers.indexOf(key);
      if (colIdx !== -1) {
        sheet.getRange(rowIndex, colIdx + 1).setValue(updatedFields[key]);
      }
    }
    
    // Clear cache
    delete REQUEST_CACHE[sheetName];
    
    // Audit Log entry
    if (sheetName !== 'Audit Log') {
      logAudit('UPDATE', sheetName, recordId, JSON.stringify(oldRecord), JSON.stringify(updatedFields));
    }
    
    return true;
  } finally {
    lock.releaseLock();
  }
}

/**
 * Soft deletes a record by setting active column to false, or removes if audit log/transient.
 */
function deleteRecord(sheetName, recordId) {
  var lock = LockService.getScriptLock();
  try {
    if (!lock.tryLock(10000)) {
      throw new Error('Could not acquire database lock.');
    }
    
    var ss = getSpreadsheet();
    var sheet = ss.getSheetByName(sheetName);
    if (!sheet) {
      throw new Error('Sheet "' + sheetName + '" not found.');
    }
    
    var lastRow = sheet.getLastRow();
    var lastCol = sheet.getLastColumn();
    var values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
    var headers = values[0].map(function(h) { return h.toString().trim().toLowerCase(); });
    
    var idField = getIdField(sheetName);
    var idIndex = headers.indexOf(idField);
    var activeIdx = headers.indexOf('active');
    
    var rowIndex = -1;
    for (var i = 1; i < values.length; i++) {
      if (values[i][idIndex] === recordId) {
        rowIndex = i + 1;
        break;
      }
    }
    
    if (rowIndex === -1) {
      throw new Error('Record with ID "' + recordId + '" not found.');
    }
    
    var oldRecord = {};
    for (var j = 0; j < headers.length; j++) {
      oldRecord[headers[j]] = values[rowIndex - 1][j];
    }
    
    if (activeIdx !== -1 && sheetName !== 'Audit Log') {
      // Soft delete
      sheet.getRange(rowIndex, activeIdx + 1).setValue(false);
      var timestamp = Utilities.formatDate(new Date(), "Europe/London", "yyyy-MM-dd'T'HH:mm:ssXXX");
      var userEmail = getActiveUserEmail();
      var updateIdx = headers.indexOf('date_updated');
      var userIdx = headers.indexOf('updated_by');
      if (updateIdx !== -1) sheet.getRange(rowIndex, updateIdx + 1).setValue(timestamp);
      if (userIdx !== -1) sheet.getRange(rowIndex, userIdx + 1).setValue(userEmail);
      
      logAudit('ARCHIVE', sheetName, recordId, JSON.stringify(oldRecord), JSON.stringify({ active: false }));
    } else {
      // Hard delete (for Audit logs or tables without active status)
      sheet.deleteRow(rowIndex);
      logAudit('DELETE', sheetName, recordId, JSON.stringify(oldRecord), null);
    }
    
    // Clear cache
    delete REQUEST_CACHE[sheetName];
    return true;
  } finally {
    lock.releaseLock();
  }
}

/**
 * Returns the matching ID field name for a given sheet.
 */
function getIdField(sheetName) {
  switch (sheetName) {
    case 'Settings': return 'key';
    case 'Household Members': return 'member_id';
    case 'Categories': return 'category_id';
    case 'Accounts': return 'account_id';
    case 'Income': return 'income_id';
    case 'Bills': return 'bill_id';
    case 'Budgets': return 'budget_id';
    case 'Expenses': return 'expense_id';
    case 'Grocery Master': return 'grocery_item_id';
    case 'Grocery Purchases': return 'purchase_id';
    case 'Savings': return 'savings_transaction_id';
    case 'Debts': return 'debt_id';
    case 'Month-End Reviews': return 'review_id';
    case 'Audit Log': return 'log_id';
    default: throw new Error('Unknown sheet: ' + sheetName);
  }
}

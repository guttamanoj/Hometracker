// Recurring.gs - Recurring Transactions Engine & Apps Script Trigger Setup

/**
 * Main routine to generate future instances of recurring transactions for the next 30 days.
 * Can be run manually or triggered daily by a time-driven trigger.
 */
function generateUpcomingOccurrences() {
  var today = new Date();
  var endPeriod = new Date(today);
  endPeriod.setDate(today.getDate() + 30); // Project 30 days out
  
  var todayStr = Utilities.formatDate(today, "Europe/London", "yyyy-MM-dd");
  var endPeriodStr = Utilities.formatDate(endPeriod, "Europe/London", "yyyy-MM-dd");
  
  var generatedCount = 0;
  
  // 1. Process Income
  generatedCount += processRecurringTable('Income', 'income_id', 'expected_date', todayStr, endPeriodStr);
  
  // 2. Process Bills
  generatedCount += processRecurringTable('Bills', 'bill_id', 'due_date', todayStr, endPeriodStr);
  
  // 3. Process Savings
  generatedCount += processRecurringTable('Savings', 'savings_transaction_id', 'date', todayStr, endPeriodStr);
  
  return { success: true, count: generatedCount, message: 'Recurring transaction generation completed. Created ' + generatedCount + ' items.' };
}

/**
 * Projects recurring instances for a specific sheet.
 */
function processRecurringTable(sheetName, idField, dateField, startDateStr, endDateStr) {
  var allRecords = readRecords(sheetName, true); // Include inactive to check history
  
  // Parent templates are active records where recurring is true and parent_recurring_id is empty/falsy
  var parents = allRecords.filter(function(r) {
    var isActive = r.active === true || r.active === 'TRUE' || r.active === 1 || r.active === '1';
    var isRecurring = r.recurring === true || r.recurring === 'TRUE' || r.recurring === 1 || r.recurring === '1';
    return isActive && isRecurring && !r.parent_recurring_id;
  });
  
  var createdCount = 0;
  
  parents.forEach(function(parent) {
    var parentId = parent[idField];
    var baseDateStr = parent[dateField];
    if (!baseDateStr) return;
    
    var freq = parent.frequency;
    var nextDates = calculateRecurrences(baseDateStr, freq, startDateStr, endDateStr);
    
    nextDates.forEach(function(projectedDateStr) {
      // Check if this child occurrence already exists (active or inactive)
      var exists = allRecords.some(function(r) {
        return r.parent_recurring_id === parentId && r[dateField] === projectedDateStr;
      });
      
      if (!exists) {
        // Create new child record cloned from parent template
        var child = Object.assign({}, parent);
        
        // Setup identity and reset transaction specific fields
        delete child[idField];
        child.parent_recurring_id = parentId;
        child[dateField] = projectedDateStr;
        
        // Reset status for children
        if (sheetName === 'Income') {
          child.status = 'Expected';
          delete child.actual_amount;
          delete child.actual_received_date;
        } else if (sheetName === 'Bills') {
          child.status = 'Planned';
          delete child.actual_amount;
          delete child.paid_date;
          delete child.google_calendar_event_id;
        } else if (sheetName === 'Savings') {
          child.status = 'Planned';
          delete child.actual_amount;
        }
        
        createRecord(sheetName, child);
        createdCount++;
      }
    });
  });
  
  return createdCount;
}

/**
 * Calculates recurrence dates for different UK frequencies within a date window.
 */
function calculateRecurrences(baseDateStr, frequency, startWindowStr, endWindowStr) {
  var baseDate = parseISODate(baseDateStr);
  var startWindow = parseISODate(startWindowStr);
  var endWindow = parseISODate(endWindowStr);
  
  var occurrences = [];
  var current = new Date(baseDate);
  
  // If the base template date is inside the window, include it if it's in the future
  // But wait, the parent record is already the first transaction, so we start projecting after the base date!
  
  var incrementDate = function(date, freq) {
    var next = new Date(date);
    switch (freq) {
      case 'Weekly':
        next.setDate(date.getDate() + 7);
        break;
      case 'Fortnightly':
        next.setDate(date.getDate() + 14);
        break;
      case 'Four-weekly':
        next.setDate(date.getDate() + 28);
        break;
      case 'Monthly':
        next.setMonth(date.getMonth() + 1);
        break;
      case 'Quarterly':
        next.setMonth(date.getMonth() + 3);
        break;
      case 'Annual':
        next.setFullYear(date.getFullYear() + 1);
        break;
      default:
        return null; // One-off or unknown
    }
    return next;
  };
  
  // Loop to generate future dates up to 1 year ahead or end of window
  var safetyLimit = 100;
  var iter = 0;
  
  while (iter < safetyLimit) {
    current = incrementDate(current, frequency);
    if (!current) break;
    
    var currentStr = Utilities.formatDate(current, "Europe/London", "yyyy-MM-dd");
    
    if (current > endWindow) {
      break;
    }
    
    if (currentStr >= startWindowStr && currentStr <= endWindowStr) {
      occurrences.push(currentStr);
    }
    
    iter++;
  }
  
  return occurrences;
}

/**
 * Parses YYYY-MM-DD safely into a local Date object.
 */
function parseISODate(dateStr) {
  var parts = dateStr.split('-');
  return new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
}

/**
 * Sets up the daily time-driven trigger for automated recurrence generation.
 */
function setupRecurringTrigger() {
  var triggerName = 'generateUpcomingOccurrences';
  
  // Remove existing triggers first
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === triggerName) {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
  
  // Create daily trigger at 2:00 AM Europe/London
  ScriptApp.newTrigger(triggerName)
           .timeBased()
           .everyDays(1)
           .atHour(2)
           .inTimezone("Europe/London")
           .create();
           
  return { success: true, message: 'Daily cron trigger installed successfully.' };
}

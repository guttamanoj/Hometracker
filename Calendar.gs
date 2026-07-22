// Calendar.gs - Optional Google Calendar Synchronisation Service

/**
 * Synchronises a single transaction event (Income, Bill, etc.) to Google Calendar.
 */
function syncEventToGoogleCalendar(sheetName, recordId) {
  var settings = readRecords('Settings', true);
  var settingsMap = {};
  settings.forEach(function(s) { settingsMap[s.key] = s.value; });
  
  var syncEnabled = settingsMap['gcal_sync_enabled'] === 'true' || settingsMap['gcal_sync_enabled'] === true;
  if (!syncEnabled) {
    return { success: false, message: 'Google Calendar sync is disabled in Settings.' };
  }
  
  var calId = settingsMap['gcal_id'] || 'primary';
  
  var record = null;
  var records = readRecords(sheetName);
  var idField = getIdField(sheetName);
  
  for (var i = 0; i < records.length; i++) {
    if (records[i][idField] === recordId) {
      record = records[i];
      break;
    }
  }
  
  if (!record) {
    throw new Error('Record not found.');
  }
  
  // Exclude cancelled items from calendar
  if (record.status === 'Cancelled') {
    removeGoogleCalendarEvent(calId, record.google_calendar_event_id);
    updateRecord(sheetName, recordId, { google_calendar_event_id: '' });
    return { success: true, message: 'Cancelled record removed from calendar.' };
  }
  
  // Format event details
  var eventTitle = '';
  var dateStr = '';
  var desc = 'Sync from Household Money Planner\n';
  
  if (sheetName === 'Bills') {
    eventTitle = '💸 Bill: ' + record.bill_name + ' (' + formatGBP(record.expected_amount) + ')';
    dateStr = record.due_date;
    desc += 'Category: ' + record.category + '\nResponsibility: ' + record.responsibility_type + '\nStatus: ' + record.status;
  } else if (sheetName === 'Income') {
    eventTitle = '💰 Income: ' + record.income_source + ' (' + formatGBP(record.expected_amount) + ')';
    dateStr = record.expected_date;
    desc += 'Status: ' + record.status + '\nReceiving Account ID: ' + record.receiving_account;
  } else {
    return { success: false, message: 'Calendar sync not configured for sheet: ' + sheetName };
  }
  
  if (!dateStr) return { success: false, message: 'Record has no date field.' };
  
  var eventDate = parseISODate(dateStr);
  
  try {
    var cal = CalendarApp.getCalendarById(calId);
    if (!cal) {
      throw new Error('Calendar with ID "' + calId + '" not found.');
    }
    
    var eventId = record.google_calendar_event_id;
    var event = null;
    
    if (eventId) {
      try {
        event = cal.getEventById(eventId);
      } catch (err) {}
    }
    
    if (event) {
      // Update existing event
      event.setTitle(eventTitle);
      event.setDescription(desc);
      // All-day event
      // Apps Script calendar update doesn't have a direct shift, so setting date:
      event.setAllDayDate(eventDate);
    } else {
      // Create new event
      event = cal.createAllDayEvent(eventTitle, eventDate, { description: desc });
      // Update record with event ID
      updateRecord(sheetName, recordId, { google_calendar_event_id: event.getId() });
    }
    
    return { success: true, message: 'Calendar event synced successfully.' };
  } catch (err) {
    console.error('GCal Sync Failed: ', err);
    throw new Error('Google Calendar access failed. Please ensure the app has authorized the Google Calendar scope. Detail: ' + err.message);
  }
}

/**
 * Removes a synced event from Google Calendar.
 */
function removeGoogleCalendarEvent(calId, eventId) {
  if (!eventId) return;
  try {
    var cal = CalendarApp.getCalendarById(calId);
    if (!cal) return;
    var event = cal.getEventById(eventId);
    if (event) {
      event.deleteEvent();
    }
  } catch (err) {
    console.error('Failed to remove event ' + eventId + ': ' + err.message);
  }
}

/**
 * Syncs all upcoming Bills and Incomes due within 30 days.
 */
function syncAllUpcomingEvents() {
  var today = new Date();
  var endPeriod = new Date(today);
  endPeriod.setDate(today.getDate() + 30);
  
  var todayStr = Utilities.formatDate(today, "Europe/London", "yyyy-MM-dd");
  var endPeriodStr = Utilities.formatDate(endPeriod, "Europe/London", "yyyy-MM-dd");
  
  var count = 0;
  
  // Sync Bills
  var bills = readRecords('Bills');
  bills.forEach(function(r) {
    if (r.due_date >= todayStr && r.due_date <= endPeriodStr && r.status !== 'Cancelled') {
      try {
        var res = syncEventToGoogleCalendar('Bills', r.bill_id);
        if (res.success) count++;
      } catch (e) {}
    }
  });
  
  // Sync Incomes
  var incomes = readRecords('Income');
  incomes.forEach(function(r) {
    if (r.expected_date >= todayStr && r.expected_date <= endPeriodStr && r.status !== 'Cancelled') {
      try {
        var res = syncEventToGoogleCalendar('Income', r.income_id);
        if (res.success) count++;
      } catch (e) {}
    }
  });
  
  return { success: true, count: count, message: 'Synced ' + count + ' events to Google Calendar.' };
}

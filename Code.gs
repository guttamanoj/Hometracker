// Code.gs - Web App Entrypoints and Request Router

/**
 * Handles Web App GET requests (when hosted natively inside Google Sheets).
 */
function doGet(e) {
  var template = HtmlService.createTemplateFromFile('index');
  return template.evaluate()
      .setTitle('Household Money Planner')
      .addMetaTag('viewport', 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover');
}

/**
 * Server-side include helper for combining HTML templates.
 */
function include(filename) {
  try {
    return HtmlService.createHtmlOutputFromFile(filename).getContent();
  } catch (err) {
    console.error('Include error for ' + filename + ': ' + err.message);
    return '<!-- Error loading ' + filename + ' -->';
  }
}

/**
 * Handles HTTP POST requests (from the Vercel RPC proxy or direct API calls).
 */
function doPost(e) {
  var response = {};
  try {
    var payload;
    if (e.postData && e.postData.contents) {
      payload = JSON.parse(e.postData.contents);
    } else {
      payload = e.parameter;
    }
    
    var action = payload.action;
    var args = payload.args || [];
    
    // Whitelist check: only allow calling functions defined in global scope
    if (typeof this[action] === 'function' && action !== 'doGet' && action !== 'doPost' && action !== 'include') {
      var result = this[action].apply(null, args);
      response = { success: true, data: result };
    } else {
      response = { success: false, error: 'RPC method "' + action + '" not found or restricted.' };
    }
  } catch (err) {
    response = { success: false, error: err.toString() };
  }
  
  return ContentService.createTextOutput(JSON.stringify(response))
                       .setMimeType(ContentService.MimeType.JSON);
}

/**
 * Batch update settings.
 */
function saveSettings(settingsObj) {
  for (var key in settingsObj) {
    updateSettingValue(key, settingsObj[key]);
  }
  return { success: true, message: 'Settings saved.' };
}

/**
 * Update single setting key.
 */
function updateSettingValue(key, value) {
  var settings = readRecords('Settings', true);
  var exists = settings.some(function(s) { return s.key === key; });
  
  if (exists) {
    updateRecord('Settings', key, { value: value });
  } else {
    createRecord('Settings', { key: key, value: value, description: 'User setting' });
  }
}

/**
 * Analyzes a month for Month-End Review.
 * Identifies unresolved items (unreceived income, unpaid bills, committed expenses).
 */
function getMonthEndReviewStatus(monthStr) {
  var incomes = readRecords('Income');
  var bills = readRecords('Bills');
  var expenses = readRecords('Expenses');
  var groceries = readRecords('Grocery Purchases');
  var budgets = readRecords('Budgets');
  
  var isCurrentMonth = function(dateStr) {
    return dateStr && dateStr.substring(0, 7) === monthStr;
  };
  
  var unresolvedIncome = incomes.filter(function(r) {
    return isCurrentMonth(r.expected_date) && r.status !== 'Received' && r.status !== 'Cancelled';
  });
  
  var unresolvedBills = bills.filter(function(r) {
    return isCurrentMonth(r.due_date) && r.status !== 'Paid' && r.status !== 'Cancelled';
  });
  
  var unresolvedExpenses = expenses.filter(function(r) {
    return isCurrentMonth(r.date) && r.status !== 'Paid' && r.status !== 'Cancelled';
  });
  
  var unresolvedGroceries = groceries.filter(function(r) {
    var d = r.actual_purchase_date || r.planned_shopping_date;
    return isCurrentMonth(d) && r.status !== 'Purchased' && r.status !== 'Skipped';
  });
  
  // Calculate budget summaries
  var totalBudgeted = 0;
  var totalActual = 0;
  var totalCommitted = 0;
  
  budgets.forEach(function(b) {
    if (b.month === monthStr) totalBudgeted += parseFloat(b.budgeted_amount || 0);
  });
  
  // Sum outgoings
  bills.forEach(function(r) {
    if (!isCurrentMonth(r.due_date) || r.status === 'Cancelled') return;
    if (r.status === 'Paid') totalActual += parseFloat(r.actual_amount || 0);
    else totalCommitted += parseFloat(r.expected_amount || 0);
  });
  
  expenses.forEach(function(r) {
    if (!isCurrentMonth(r.date) || r.status === 'Cancelled') return;
    if (r.status === 'Paid') totalActual += parseFloat(r.amount || 0);
    else totalCommitted += parseFloat(r.amount || 0);
  });
  
  groceries.forEach(function(r) {
    var d = r.actual_purchase_date || r.planned_shopping_date;
    if (!isCurrentMonth(d) || r.status === 'Skipped') return;
    
    var exp = parseFloat(r.expected_price || 0) * parseFloat(r.quantity || 1);
    var act = parseFloat(r.actual_price || 0) * parseFloat(r.quantity || 1);
    if (r.status === 'Purchased') totalActual += act;
    else totalCommitted += exp;
  });
  
  return {
    month: monthStr,
    unresolvedIncomeCount: unresolvedIncome.length,
    unresolvedBillsCount: unresolvedBills.length,
    unresolvedExpensesCount: unresolvedExpenses.length,
    unresolvedGroceriesCount: unresolvedGroceries.length,
    totalBudgeted: totalBudgeted,
    totalActualSpending: totalActual,
    totalCommitted: totalCommitted
  };
}

/**
 * Saves month-end review snapshot and rolls forward budgets.
 */
function closeMonthEnd(reviewData) {
  // Save Review Snapshot
  createRecord('Month-End Reviews', reviewData);
  
  var currentMonth = reviewData.month;
  var parts = currentMonth.split('-');
  var year = parseInt(parts[0], 10);
  var month = parseInt(parts[1], 10);
  
  // Calculate next month YYYY-MM
  var nextDate = new Date(year, month, 1); // JS Date Month is 0-indexed, so passing month sets it to next month
  var nextMonth = Utilities.formatDate(nextDate, "GMT", "yyyy-MM");
  
  // Rollover budgets if enabled
  var budgets = readRecords('Budgets');
  var currentMonthBudgets = budgets.filter(function(b) { return b.month === currentMonth; });
  
  var expenses = readRecords('Expenses');
  var bills = readRecords('Bills');
  var groceries = readRecords('Grocery Purchases');
  
  var isCurrentMonth = function(dateStr) {
    return dateStr && dateStr.substring(0, 7) === currentMonth;
  };
  
  // Calculate actual spending per category for rollover math
  var spendingMap = {};
  
  bills.forEach(function(r) {
    if (isCurrentMonth(r.due_date) && r.status === 'Paid') {
      spendingMap[r.category] = (spendingMap[r.category] || 0) + parseFloat(r.actual_amount || 0);
    }
  });
  expenses.forEach(function(r) {
    if (isCurrentMonth(r.date) && r.status === 'Paid') {
      spendingMap[r.category] = (spendingMap[r.category] || 0) + parseFloat(r.amount || 0);
    }
  });
  groceries.forEach(function(r) {
    var d = r.actual_purchase_date || r.planned_shopping_date;
    if (isCurrentMonth(d) && r.status === 'Purchased') {
      var act = parseFloat(r.actual_price || 0) * parseFloat(r.quantity || 1);
      spendingMap['Groceries'] = (spendingMap['Groceries'] || 0) + act;
    }
  });
  
  // Apply rollovers
  currentMonthBudgets.forEach(function(b) {
    var isRollover = b.rollover_enabled === true || b.rollover_enabled === 'TRUE' || b.rollover_enabled === 1 || b.rollover_enabled === '1';
    if (!isRollover) return;
    
    var budgeted = parseFloat(b.budgeted_amount || 0);
    var actual = spendingMap[b.category] || 0;
    var rolloverAmt = budgeted - actual;
    
    if (rolloverAmt > 0) {
      // Find or create next month budget
      var nextBudgets = budgets.filter(function(nb) { return nb.month === nextMonth && nb.category === b.category; });
      if (nextBudgets.length > 0) {
        updateRecord('Budgets', nextBudgets[0].budget_id, { rollover_amount: rolloverAmt });
      } else {
        createRecord('Budgets', {
          month: nextMonth,
          category: b.category,
          responsibility_type: b.responsibility_type,
          member: b.member,
          budgeted_amount: budgeted, // Clone default budgeted amount
          rollover_enabled: true,
          rollover_amount: rolloverAmt
        });
      }
    }
  });
  
  return { success: true, message: 'Month closed and budgets rolled forward successfully.' };
}

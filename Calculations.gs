// Calculations.gs - Core Financial Calculation Engine

/**
 * Main function to fetch all dashboard metrics for the current month.
 */
function getDashboardData(monthStr) {
  if (!monthStr) {
    monthStr = Utilities.formatDate(new Date(), "Europe/London", "yyyy-MM");
  }
  
  var incomes = readRecords('Income');
  var bills = readRecords('Bills');
  var expenses = readRecords('Expenses');
  var groceries = readRecords('Grocery Purchases');
  var savings = readRecords('Savings');
  var debts = readRecords('Debts');
  var accounts = readRecords('Accounts');
  var settings = readRecords('Settings');
  
  // Extract Settings
  var settingsMap = {};
  settings.forEach(function(s) { settingsMap[s.key] = s.value; });
  var calcMode = settingsMap['calculation_mode'] || 'ledger';
  var safetyBuffer = parseFloat(settingsMap['safety_buffer'] || '100');
  
  // Current month bounds
  var startOfMonth = monthStr + '-01';
  var endOfMonth = getEndOfMonth(monthStr);
  
  // Filter helper functions
  var isCurrentMonth = function(dateStr) {
    return dateStr && dateStr.substring(0, 7) === monthStr;
  };
  
  // 1. Income calculations
  var incomeExpected = 0;
  var incomeReceived = 0;
  incomes.forEach(function(r) {
    if (!isCurrentMonth(r.expected_date)) return;
    if (r.status === 'Cancelled' || r.status === 'Missed') return;
    
    var expected = parseFloat(r.expected_amount || 0);
    var actual = parseFloat(r.actual_amount || 0);
    
    if (r.status === 'Received') {
      incomeReceived += actual;
      incomeExpected += actual;
    } else {
      incomeExpected += expected;
    }
  });
  
  // 2. Budget calculations
  var budgets = readRecords('Budgets');
  var totalBudgeted = 0;
  budgets.forEach(function(r) {
    if (r.month === monthStr) {
      totalBudgeted += parseFloat(r.budgeted_amount || 0);
    }
  });
  
  // 3. Outgoings categorised calculations (Committed & Already Paid)
  var totalCommitted = 0;
  var totalPaid = 0;
  
  // A. Bills
  var billsCommitted = 0;
  var billsPaid = 0;
  bills.forEach(function(r) {
    if (!isCurrentMonth(r.due_date)) return;
    if (r.status === 'Cancelled') return;
    
    var expected = parseFloat(r.expected_amount || 0);
    var actual = parseFloat(r.actual_amount || 0);
    
    if (r.status === 'Paid') {
      billsPaid += actual;
      totalPaid += actual;
    } else if (r.status === 'Committed' || r.status === 'Planned' || r.status === 'Overdue') {
      billsCommitted += expected;
      totalCommitted += expected;
    }
  });
  
  // B. Expenses
  var expensesCommitted = 0;
  var expensesPaid = 0;
  var personalSpendingAlice = 0;
  var personalSpendingBob = 0;
  var sharedSpendingTotal = 0;
  
  expenses.forEach(function(r) {
    if (!isCurrentMonth(r.date)) return;
    if (r.status === 'Cancelled') return;
    
    var amt = parseFloat(r.amount || 0);
    
    if (r.status === 'Paid') {
      expensesPaid += amt;
      totalPaid += amt;
      
      // Calculate member splits for paid items
      var resp = r.responsibility_type;
      if (resp === 'Personal: Member 1') {
        personalSpendingAlice += amt;
      } else if (resp === 'Personal: Member 2') {
        personalSpendingBob += amt;
      } else if (resp === 'Shared') {
        sharedSpendingTotal += amt;
      }
    } else if (r.status === 'Committed' || r.status === 'Planned') {
      expensesCommitted += amt;
      totalCommitted += amt;
    }
  });
  
  // C. Grocery Purchases
  var groceryBudget = 0;
  budgets.forEach(function(r) {
    if (r.month === monthStr && r.category === 'Groceries') {
      groceryBudget += parseFloat(r.budgeted_amount || 0);
    }
  });
  
  var groceryCommitted = 0;
  var groceryActual = 0;
  groceries.forEach(function(r) {
    var dateToCheck = r.actual_purchase_date || r.planned_shopping_date;
    if (!isCurrentMonth(dateToCheck)) return;
    if (r.status === 'Skipped') return;
    
    var expected = parseFloat(r.expected_price || 0) * parseFloat(r.quantity || 1);
    var actual = parseFloat(r.actual_price || 0) * parseFloat(r.quantity || 1);
    
    if (r.status === 'Purchased') {
      groceryActual += actual;
      totalPaid += actual;
    } else if (r.status === 'Needed' || r.status === 'Added to list' || r.status === 'Committed') {
      groceryCommitted += expected;
      totalCommitted += expected;
    }
  });
  
  // D. Savings
  var savingsCommitted = 0;
  var savingsPaid = 0;
  savings.forEach(function(r) {
    if (!isCurrentMonth(r.date)) return;
    if (r.status === 'Cancelled') return;
    
    var expected = parseFloat(r.planned_amount || 0);
    var actual = parseFloat(r.actual_amount || 0);
    
    if (r.status === 'Paid') {
      savingsPaid += actual;
      totalPaid += actual;
    } else if (r.status === 'Committed' || r.status === 'Planned') {
      savingsCommitted += expected;
      totalCommitted += expected;
    }
  });
  
  // E. Debts
  var debtCommitted = 0;
  var debtPaid = 0;
  debts.forEach(function(r) {
    // Debts are tracked by active statuses and their monthly payments
    if (r.status === 'Paid Off') return;
    var planned = parseFloat(r.planned_payment || 0);
    var actual = parseFloat(r.actual_payment || 0);
    
    // Check if payment date is this month
    if (r.payment_due_date && isCurrentMonth(r.payment_due_date)) {
      if (actual > 0) {
        debtPaid += actual;
        totalPaid += actual;
      } else {
        debtCommitted += planned;
        totalCommitted += planned;
      }
    }
  });
  
  // 4. Current Available Cash & Payday Calculations
  var currentAvailableCash = 0;
  accounts.forEach(function(acc) {
    if (acc.include_in_available === true || acc.include_in_available === 'TRUE' || acc.include_in_available === 1 || acc.include_in_available === '1') {
      currentAvailableCash += parseFloat(acc.current_balance || 0);
    }
  });
  
  var initialAvailableCash = currentAvailableCash;
  if (calcMode === 'ledger') {
    // Ledger mode: opening balance + received income - paid transactions (bills, expenses, groceries, savings, debts)
    // Note: accounts.current_balance is treated as the starting point.
    // For simplicity, ledger cash = current cash (if user maintains accounts current balances) or calculated:
    currentAvailableCash = initialAvailableCash; // Fallback or direct mapping
  }
  
  // Next Payday Lookup
  var todayStr = Utilities.formatDate(new Date(), "Europe/London", "yyyy-MM-dd");
  var nextPaydayDate = '';
  var sortedIncomes = incomes.filter(function(r) {
    return (r.status === 'Expected' || r.status === 'Delayed') && r.expected_date >= todayStr;
  }).sort(function(a, b) {
    return a.expected_date.localeCompare(b.expected_date);
  });
  
  if (sortedIncomes.length > 0) {
    nextPaydayDate = sortedIncomes[0].expected_date;
  }
  
  // Committed Outgoing Due Before Next Payday
  var committedBeforePayday = 0;
  var maxDate = nextPaydayDate || endOfMonth;
  
  // Helper to sum committed outgoings due between [today, nextPayday]
  var isDueBeforePayday = function(dateStr) {
    return dateStr && dateStr >= todayStr && dateStr < maxDate;
  };
  
  bills.forEach(function(r) {
    if (r.status !== 'Paid' && r.status !== 'Cancelled' && isDueBeforePayday(r.due_date)) {
      committedBeforePayday += parseFloat(r.expected_amount || 0);
    }
  });
  
  expenses.forEach(function(r) {
    if (r.status !== 'Paid' && r.status !== 'Cancelled' && isDueBeforePayday(r.date)) {
      committedBeforePayday += parseFloat(r.amount || 0);
    }
  });
  
  groceries.forEach(function(r) {
    var d = r.planned_shopping_date;
    if (r.status !== 'Purchased' && r.status !== 'Skipped' && isDueBeforePayday(d)) {
      committedBeforePayday += parseFloat(r.expected_price || 0) * parseFloat(r.quantity || 1);
    }
  });
  
  savings.forEach(function(r) {
    if (r.status !== 'Paid' && r.status !== 'Cancelled' && isDueBeforePayday(r.date)) {
      committedBeforePayday += parseFloat(r.planned_amount || 0);
    }
  });
  
  debts.forEach(function(r) {
    if (r.status !== 'Paid Off' && r.actual_payment === 0 && r.payment_due_date && isDueBeforePayday(r.payment_due_date)) {
      committedBeforePayday += parseFloat(r.planned_payment || 0);
    }
  });
  
  var moneyAvailableUntilPayday = currentAvailableCash - committedBeforePayday - safetyBuffer;
  
  // 5. Shared Expense Settlement Summaries
  var settlement = getSharedExpenseSettlement(monthStr);
  
  // 6. Budget Progress Bars
  var budgetProgress = getBudgetProgressData(monthStr);
  
  return {
    month: monthStr,
    incomeExpected: incomeExpected,
    incomeReceived: incomeReceived,
    totalBudgeted: totalBudgeted,
    totalCommitted: totalCommitted,
    totalAlreadyPaid: totalPaid,
    upcomingBills: billsCommitted,
    groceryBudget: groceryBudget,
    groceryActual: groceryActual,
    groceryCommitted: groceryCommitted,
    remainingMonthlyBalance: incomeExpected - totalPaid - totalCommitted,
    currentAvailableCash: currentAvailableCash,
    nextPaydayDate: nextPaydayDate || 'N/A',
    moneyAvailableUntilPayday: moneyAvailableUntilPayday,
    safetyBuffer: safetyBuffer,
    calculationMode: calcMode,
    savingsPaid: savingsPaid,
    savingsCommitted: savingsCommitted,
    debtPaid: debtPaid,
    debtCommitted: debtCommitted,
    personalAlice: personalSpendingAlice,
    personalBob: personalSpendingBob,
    sharedSpendingTotal: sharedSpendingTotal,
    settlement: settlement,
    budgetProgress: budgetProgress
  };
}

/**
 * Calculates how much members owe each other for shared expenses.
 */
function getSharedExpenseSettlement(monthStr) {
  var expenses = readRecords('Expenses');
  var bills = readRecords('Bills');
  var groceries = readRecords('Grocery Purchases');
  
  var aliceOwed = 0; // Alice paid, Bob owes Alice Bob's share
  var bobOwed = 0;   // Bob paid, Alice owes Bob Alice's share
  
  var isCurrentMonth = function(dateStr) {
    return dateStr && dateStr.substring(0, 7) === monthStr;
  };
  
  // 1. Process Expenses
  expenses.forEach(function(r) {
    if (!isCurrentMonth(r.date) || r.status !== 'Paid' || r.responsibility_type !== 'Shared') return;
    
    var total = parseFloat(r.amount || 0);
    var aliceShare = parseFloat(r.member_1_share || 0);
    var bobShare = parseFloat(r.member_2_share || 0);
    var paidBy = r.paid_by;
    
    if (paidBy === 'mem_alice') {
      aliceOwed += bobShare;
    } else if (paidBy === 'mem_bob') {
      bobOwed += aliceShare;
    }
  });
  
  // 2. Process Bills
  bills.forEach(function(r) {
    if (!isCurrentMonth(r.due_date) || r.status !== 'Paid' || r.responsibility_type !== 'Shared') return;
    
    var total = parseFloat(r.actual_amount || 0);
    var aliceShare = parseFloat(r.member_1_share || 0);
    var bobShare = parseFloat(r.member_2_share || 0);
    var paidBy = r.paid_by;
    
    if (paidBy === 'mem_alice') {
      aliceOwed += bobShare;
    } else if (paidBy === 'mem_bob') {
      bobOwed += aliceShare;
    }
  });
  
  // 3. Process Groceries
  groceries.forEach(function(r) {
    var dateToCheck = r.actual_purchase_date;
    if (!dateToCheck || !isCurrentMonth(dateToCheck) || r.status !== 'Purchased' || r.responsibility_type !== 'Shared') return;
    
    var total = parseFloat(r.actual_price || 0) * parseFloat(r.quantity || 1);
    var paidBy = r.paid_by;
    
    // For groceries, default to 50/50 split unless specified otherwise
    var aliceShare = total / 2;
    var bobShare = total / 2;
    
    if (paidBy === 'mem_alice') {
      aliceOwed += bobShare;
    } else if (paidBy === 'mem_bob') {
      bobOwed += aliceShare;
    }
  });
  
  var difference = aliceOwed - bobOwed;
  var whoOwesWho = 'Settled';
  var amountOwed = 0;
  
  if (difference > 0.01) {
    whoOwesWho = 'Bob owes Alice';
    amountOwed = difference;
  } else if (difference < -0.01) {
    whoOwesWho = 'Alice owes Bob';
    amountOwed = Math.abs(difference);
  }
  
  return {
    aliceOwed: aliceOwed,
    bobOwed: bobOwed,
    difference: amountOwed,
    statusText: whoOwesWho
  };
}

/**
 * Returns list of category budgets, actual spending, and committed spending.
 */
function getBudgetProgressData(monthStr) {
  var budgets = readRecords('Budgets');
  var expenses = readRecords('Expenses');
  var bills = readRecords('Bills');
  var groceries = readRecords('Grocery Purchases');
  var savings = readRecords('Savings');
  var debts = readRecords('Debts');
  
  var isCurrentMonth = function(dateStr) {
    return dateStr && dateStr.substring(0, 7) === monthStr;
  };
  
  // Map category -> { budgeted, actual, committed }
  var map = {};
  
  budgets.forEach(function(b) {
    if (b.month !== monthStr) return;
    var cat = b.category;
    if (!map[cat]) map[cat] = { budgeted: 0, actual: 0, committed: 0 };
    map[cat].budgeted += parseFloat(b.budgeted_amount || 0);
  });
  
  // Bills spending
  bills.forEach(function(r) {
    if (!isCurrentMonth(r.due_date) || r.status === 'Cancelled') return;
    var cat = r.category;
    if (!map[cat]) map[cat] = { budgeted: 0, actual: 0, committed: 0 };
    
    if (r.status === 'Paid') {
      map[cat].actual += parseFloat(r.actual_amount || 0);
    } else {
      map[cat].committed += parseFloat(r.expected_amount || 0);
    }
  });
  
  // Expenses spending
  expenses.forEach(function(r) {
    if (!isCurrentMonth(r.date) || r.status === 'Cancelled') return;
    var cat = r.category;
    if (!map[cat]) map[cat] = { budgeted: 0, actual: 0, committed: 0 };
    
    if (r.status === 'Paid') {
      map[cat].actual += parseFloat(r.amount || 0);
    } else {
      map[cat].committed += parseFloat(r.amount || 0);
    }
  });
  
  // Groceries spending
  groceries.forEach(function(r) {
    var dateToCheck = r.actual_purchase_date || r.planned_shopping_date;
    if (!isCurrentMonth(dateToCheck) || r.status === 'Skipped') return;
    
    var cat = 'Groceries';
    if (!map[cat]) map[cat] = { budgeted: 0, actual: 0, committed: 0 };
    
    var exp = parseFloat(r.expected_price || 0) * parseFloat(r.quantity || 1);
    var act = parseFloat(r.actual_price || 0) * parseFloat(r.quantity || 1);
    
    if (r.status === 'Purchased') {
      map[cat].actual += act;
    } else {
      map[cat].committed += exp;
    }
  });
  
  // Convert map to list
  var list = [];
  for (var cat in map) {
    list.push({
      category: cat,
      budgeted: map[cat].budgeted,
      actual: map[cat].actual,
      committed: map[cat].committed,
      remaining: map[cat].budgeted - map[cat].actual - map[cat].committed
    });
  }
  
  return list;
}

/**
 * Returns date of the last day of a month (YYYY-MM).
 */
function getEndOfMonth(monthStr) {
  var parts = monthStr.split('-');
  var year = parseInt(parts[0], 10);
  var month = parseInt(parts[1], 10);
  var lastDay = new Date(year, month, 0).getDate();
  return monthStr + '-' + (lastDay < 10 ? '0' + lastDay : lastDay);
}

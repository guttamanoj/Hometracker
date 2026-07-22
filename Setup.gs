// Setup.gs - Database Schema, Setup and Mock Data Seeding

var SCHEMAS = {
  'Settings': ['key', 'value', 'description'],
  'Household Members': ['member_id', 'name', 'email', 'colour', 'active', 'default_member'],
  'Categories': ['category_id', 'name', 'group', 'active'],
  'Accounts': ['account_id', 'account_name', 'account_type', 'owner', 'current_balance', 'include_in_available', 'active', 'notes'],
  'Income': ['income_id', 'person', 'income_source', 'expected_date', 'expected_amount', 'actual_received_date', 'actual_amount', 'frequency', 'status', 'receiving_account', 'recurring', 'recurrence_rule', 'parent_recurring_id', 'date_created', 'date_updated', 'created_by', 'updated_by', 'active', 'notes'],
  'Bills': ['bill_id', 'bill_name', 'category', 'due_date', 'expected_amount', 'actual_amount', 'payment_account', 'responsibility_type', 'paid_by', 'split_method', 'member_1_share', 'member_2_share', 'payment_method', 'automatic', 'frequency', 'status', 'paid_date', 'recurring', 'recurrence_rule', 'parent_recurring_id', 'google_calendar_event_id', 'date_created', 'date_updated', 'created_by', 'updated_by', 'active', 'notes'],
  'Budgets': ['budget_id', 'month', 'category', 'responsibility_type', 'member', 'budgeted_amount', 'rollover_enabled', 'rollover_amount', 'date_created', 'date_updated', 'active', 'notes'],
  'Expenses': ['expense_id', 'date', 'description', 'category', 'amount', 'paid_by', 'responsibility_type', 'split_method', 'member_1_share', 'member_2_share', 'account', 'payment_method', 'essential', 'status', 'receipt_url', 'date_created', 'date_updated', 'created_by', 'updated_by', 'active', 'notes'],
  'Grocery Master': ['grocery_item_id', 'item_name', 'category', 'default_quantity', 'unit', 'expected_unit_price', 'preferred_store', 'essential', 'personal_or_shared', 'repeat_frequency', 'active', 'last_purchased_date', 'last_actual_price', 'date_created', 'date_updated', 'notes'],
  'Grocery Purchases': ['purchase_id', 'grocery_item_id', 'shopping_list_id', 'planned_shopping_date', 'actual_purchase_date', 'quantity', 'unit', 'expected_price', 'actual_price', 'store', 'paid_by', 'responsibility_type', 'account', 'status', 'essential', 'date_created', 'date_updated', 'active', 'notes'],
  'Savings': ['savings_transaction_id', 'date', 'goal_or_fund', 'planned_amount', 'actual_amount', 'paid_by', 'account', 'status', 'date_created', 'date_updated', 'active', 'notes'],
  'Debts': ['debt_id', 'debt_name', 'debt_type', 'owner', 'opening_balance', 'current_balance', 'minimum_payment', 'interest_rate', 'payment_due_date', 'planned_payment', 'actual_payment', 'status', 'payment_account', 'date_created', 'date_updated', 'active', 'notes'],
  'Month-End Reviews': ['review_id', 'month', 'review_date', 'total_income', 'total_actual_spending', 'total_committed', 'total_savings', 'total_debt_payments', 'closing_balance', 'overspending_categories', 'missing_items_resolved', 'notes', 'month_status', 'date_created', 'date_updated', 'active'],
  'Audit Log': ['log_id', 'timestamp', 'user', 'action', 'record_type', 'record_id', 'previous_value_summary', 'new_value_summary']
};

/**
 * Main Setup function. Creates all sheets, formats them, and seeds default tables.
 */
function initializeDatabase() {
  var ss = getSpreadsheet();
  
  for (var sheetName in SCHEMAS) {
    var sheet = ss.getSheetByName(sheetName);
    if (!sheet) {
      sheet = ss.insertSheet(sheetName);
    }
    
    // Clear and set headers
    sheet.clear();
    var headers = SCHEMAS[sheetName];
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    
    // Apply styling to header
    var headerRange = sheet.getRange(1, 1, 1, headers.length);
    headerRange.setBackground('#1e293b') // Slate-800
               .setFontColor('#ffffff')
               .setFontWeight('bold')
               .setHorizontalAlignment('left');
    
    // Freeze header row
    sheet.setFrozenRows(1);
    
    // Apply column formatting based on headers
    applyColumnFormatting(sheet, headers);
  }
  
  // Seed basic defaults
  seedDefaults(ss);
  
  return { success: true, message: 'Database initialized successfully.' };
}

/**
 * Format columns dynamically based on column names.
 */
function applyColumnFormatting(sheet, headers) {
  var lastRow = 1000; // Apply formatting to first 1000 rows
  
  for (var i = 0; i < headers.length; i++) {
    var colName = headers[i];
    var colRange = sheet.getRange(2, i + 1, lastRow, 1);
    
    if (colName.indexOf('amount') !== -1 || colName.indexOf('price') !== -1 || colName.indexOf('balance') !== -1 || colName.indexOf('payment') !== -1 || colName.indexOf('share') !== -1) {
      colRange.setNumberFormat('£#,##0.00');
    } else if (colName.indexOf('date') !== -1 && colName !== 'date_created' && colName !== 'date_updated') {
      colRange.setNumberFormat('yyyy-mm-dd');
    } else if (colName === 'interest_rate') {
      colRange.setNumberFormat('0.00%');
    } else if (colName === 'active' || colName === 'default_member' || colName === 'include_in_available' || colName === 'recurring' || colName === 'automatic' || colName === 'essential' || colName === 'rollover_enabled' || colName === 'missing_items_resolved') {
      // Checkboxes for boolean fields in newer rows can be set, but formatting range is safe
      colRange.setHorizontalAlignment('center');
    }
  }
}

/**
 * Seeds default data for Settings, Household Members, and Categories.
 */
function seedDefaults(ss) {
  // 1. Settings Seeding
  var settingsSheet = ss.getSheetByName('Settings');
  var settings = [
    ['calculation_mode', 'ledger', 'Calculation mode for available cash. Options: ledger, account'],
    ['safety_buffer', '100', 'Safety buffer for money available calculation (£)'],
    ['gcal_sync_enabled', 'false', 'Enable Google Calendar synchronization (true/false)'],
    ['gcal_id', '', 'Google Calendar ID for syncing events']
  ];
  for (var i = 0; i < settings.length; i++) {
    settingsSheet.appendRow(settings[i]);
  }
  
  // 2. Household Members Seeding
  var membersSheet = ss.getSheetByName('Household Members');
  var member1Id = 'mem_alice';
  var member2Id = 'mem_bob';
  var sharedId = 'mem_shared';
  var members = [
    [member1Id, 'Alice', 'alice@example.com', '#3b82f6', true, true],
    [member2Id, 'Bob', 'bob@example.com', '#ec4899', true, false],
    [sharedId, 'Shared Household', 'household@example.com', '#10b981', true, false]
  ];
  for (var i = 0; i < members.length; i++) {
    membersSheet.appendRow(members[i]);
  }
  
  // 3. Categories Seeding
  var catSheet = ss.getSheetByName('Categories');
  var categories = [
    // Income Categories
    ['cat_inc_salary', 'Salary', 'Income', true],
    ['cat_inc_bonus', 'Bonus', 'Income', true],
    ['cat_inc_dividends', 'Dividends', 'Income', true],
    ['cat_inc_other', 'Other Income', 'Income', true],
    // Bills Categories
    ['cat_bill_rent', 'Rent/Mortgage', 'Bills', true],
    ['cat_bill_council', 'Council Tax', 'Bills', true],
    ['cat_bill_energy', 'Electricity & Gas', 'Bills', true],
    ['cat_bill_water', 'Water', 'Bills', true],
    ['cat_bill_broadband', 'Broadband & Phone', 'Bills', true],
    ['cat_bill_insurance', 'Insurance', 'Bills', true],
    // Expenses Categories
    ['cat_exp_eatingout', 'Eating Out', 'Expenses', true],
    ['cat_exp_transport', 'Transport/Petrol', 'Expenses', true],
    ['cat_exp_entertainment', 'Entertainment', 'Expenses', true],
    ['cat_exp_clothing', 'Clothing', 'Expenses', true],
    ['cat_exp_medical', 'Medical', 'Expenses', true],
    ['cat_exp_gifts', 'Gifts & Charity', 'Expenses', true],
    ['cat_exp_other', 'Miscellaneous', 'Expenses', true],
    // Grocery Categories
    ['cat_groc_veg', 'Vegetables', 'Groceries', true],
    ['cat_groc_fruit', 'Fruit', 'Groceries', true],
    ['cat_groc_grains', 'Rice, flour and grains', 'Groceries', true],
    ['cat_groc_pulses', 'Pulses and lentils', 'Groceries', true],
    ['cat_groc_meat', 'Meat, fish and eggs', 'Groceries', true],
    ['cat_groc_dairy', 'Milk and dairy', 'Groceries', true],
    ['cat_groc_spices', 'Indian spices and cooking essentials', 'Groceries', true],
    ['cat_groc_breakfast', 'Breakfast', 'Groceries', true],
    ['cat_groc_snacks', 'Snacks and drinks', 'Groceries', true],
    ['cat_groc_cleaning', 'Cleaning supplies', 'Groceries', true],
    ['cat_groc_toiletries', 'Toiletries', 'Groceries', true],
    ['cat_groc_house', 'Household supplies', 'Groceries', true],
    ['cat_groc_other', 'Other', 'Groceries', true]
  ];
  for (var i = 0; i < categories.length; i++) {
    catSheet.appendRow(categories[i]);
  }
}

/**
 * Loads realistic sample data for verification purposes.
 */
function loadSampleData() {
  var ss = getSpreadsheet();
  
  // Clean transactional sheets first
  clearSampleData();
  
  var today = new Date();
  var formatOffsetDate = function(days) {
    var d = new Date(today);
    d.setDate(today.getDate() + days);
    return Utilities.formatDate(d, "GMT", "yyyy-MM-dd");
  };
  
  var currentMonth = Utilities.formatDate(today, "GMT", "yyyy-MM");
  var prevMonthDate = new Date(today.getFullYear(), today.getMonth() - 1, 1);
  var prevMonth = Utilities.formatDate(prevMonthDate, "GMT", "yyyy-MM");
  
  // 1. Accounts
  var accs = [
    { account_id: 'acc_current_alice', account_name: "Alice's Current Account", account_type: 'Current account', owner: 'mem_alice', current_balance: 1500.00, include_in_available: true },
    { account_id: 'acc_current_bob', account_name: "Bob's Current Account", account_type: 'Current account', owner: 'mem_bob', current_balance: 850.00, include_in_available: true },
    { account_id: 'acc_joint', account_name: 'Joint Current Account', account_type: 'Current account', owner: 'mem_shared', current_balance: 2450.00, include_in_available: true },
    { account_id: 'acc_savings_alice', account_name: "Alice's ISA", account_type: 'Savings account', owner: 'mem_alice', current_balance: 5000.00, include_in_available: false },
    { account_id: 'acc_cc_bob', account_name: "Bob's Credit Card", account_type: 'Credit card', owner: 'mem_bob', current_balance: -420.00, include_in_available: false }
  ];
  accs.forEach(function(r) { createRecord('Accounts', r); });
  
  // 2. Budgets
  var budgets = [
    // Current Month Budgets
    { budget_id: 'bud_rent', month: currentMonth, category: 'Rent/Mortgage', responsibility_type: 'Shared', budgeted_amount: 1200.00 },
    { budget_id: 'bud_energy', month: currentMonth, category: 'Electricity & Gas', responsibility_type: 'Shared', budgeted_amount: 150.00 },
    { budget_id: 'bud_ council', month: currentMonth, category: 'Council Tax', responsibility_type: 'Shared', budgeted_amount: 160.00 },
    { budget_id: 'bud_groceries', month: currentMonth, category: 'Groceries', responsibility_type: 'Shared', budgeted_amount: 400.00 },
    { budget_id: 'bud_eatingout', month: currentMonth, category: 'Eating Out', responsibility_type: 'Shared', budgeted_amount: 150.00 },
    { budget_id: 'bud_alice_personal', month: currentMonth, category: 'Entertainment', responsibility_type: 'Personal: Member 1', member: 'mem_alice', budgeted_amount: 100.00 },
    { budget_id: 'bud_bob_personal', month: currentMonth, category: 'Entertainment', responsibility_type: 'Personal: Member 2', member: 'mem_bob', budgeted_amount: 100.00 },
    // Previous Month Budgets
    { budget_id: 'bud_rent_prev', month: prevMonth, category: 'Rent/Mortgage', responsibility_type: 'Shared', budgeted_amount: 1200.00 },
    { budget_id: 'bud_energy_prev', month: prevMonth, category: 'Electricity & Gas', responsibility_type: 'Shared', budgeted_amount: 150.00 },
    { budget_id: 'bud_groceries_prev', month: prevMonth, category: 'Groceries', responsibility_type: 'Shared', budgeted_amount: 400.00 },
    { budget_id: 'bud_eatingout_prev', month: prevMonth, category: 'Eating Out', responsibility_type: 'Shared', budgeted_amount: 150.00 }
  ];
  budgets.forEach(function(r) { createRecord('Budgets', r); });
  
  // 3. Income
  var incomes = [
    // Previous month (Received)
    { person: 'mem_alice', income_source: 'Alice Tech Corp Salary', expected_date: prevMonth + '-25', expected_amount: 2500.00, actual_received_date: prevMonth + '-25', actual_amount: 2500.00, frequency: 'Monthly', status: 'Received', receiving_account: 'acc_current_alice', recurring: true, recurrence_rule: '{"frequency":"Monthly","day":25}' },
    { person: 'mem_bob', income_source: 'Bob Design Studios Salary', expected_date: prevMonth + '-28', expected_amount: 1800.00, actual_received_date: prevMonth + '-28', actual_amount: 1800.00, frequency: 'Monthly', status: 'Received', receiving_account: 'acc_current_bob', recurring: true, recurrence_rule: '{"frequency":"Monthly","day":28}' },
    
    // Current month (Received)
    { person: 'mem_alice', income_source: 'Alice Tech Corp Salary', expected_date: formatOffsetDate(-5), expected_amount: 2500.00, actual_received_date: formatOffsetDate(-5), actual_amount: 2500.00, frequency: 'Monthly', status: 'Received', receiving_account: 'acc_current_alice', recurring: true, recurrence_rule: '{"frequency":"Monthly","day":25}' },
    
    // Current month (Expected - future)
    { person: 'mem_bob', income_source: 'Bob Design Studios Salary', expected_date: formatOffsetDate(10), expected_amount: 1800.00, frequency: 'Monthly', status: 'Expected', receiving_account: 'acc_current_bob', recurring: true, recurrence_rule: '{"frequency":"Monthly","day":28}' },
    { person: 'mem_alice', income_source: 'Freelance Design Project', expected_date: formatOffsetDate(15), expected_amount: 450.00, frequency: 'One-off', status: 'Expected', receiving_account: 'acc_current_alice', recurring: false }
  ];
  incomes.forEach(function(r) { createRecord('Income', r); });
  
  // 4. Bills
  var bills = [
    // Previous Month (Paid)
    { bill_name: 'Mortgage/Rent', category: 'Rent/Mortgage', due_date: prevMonth + '-01', expected_amount: 1200.00, actual_amount: 1200.00, payment_account: 'acc_joint', responsibility_type: 'Shared', paid_by: 'mem_shared', split_method: '50/50', member_1_share: 600.00, member_2_share: 600.00, payment_method: 'Standing order', automatic: true, frequency: 'Monthly', status: 'Paid', paid_date: prevMonth + '-01', recurring: true },
    { bill_name: 'Octopus Energy', category: 'Electricity & Gas', due_date: prevMonth + '-10', expected_amount: 135.50, actual_amount: 135.50, payment_account: 'acc_joint', responsibility_type: 'Shared', paid_by: 'mem_shared', split_method: '50/50', member_1_share: 67.75, member_2_share: 67.75, payment_method: 'Direct debit', automatic: true, frequency: 'Monthly', status: 'Paid', paid_date: prevMonth + '-10', recurring: true },
    
    // Current Month (Paid)
    { bill_name: 'Mortgage/Rent', category: 'Rent/Mortgage', due_date: formatOffsetDate(-15), expected_amount: 1200.00, actual_amount: 1200.00, payment_account: 'acc_joint', responsibility_type: 'Shared', paid_by: 'mem_shared', split_method: '50/50', member_1_share: 600.00, member_2_share: 600.00, payment_method: 'Standing order', automatic: true, frequency: 'Monthly', status: 'Paid', paid_date: formatOffsetDate(-15), recurring: true },
    
    // Current Month (Committed/Unpaid)
    { bill_name: 'Octopus Energy', category: 'Electricity & Gas', due_date: formatOffsetDate(3), expected_amount: 142.00, payment_account: 'acc_joint', responsibility_type: 'Shared', split_method: '50/50', member_1_share: 71.00, member_2_share: 71.00, payment_method: 'Direct debit', automatic: true, frequency: 'Monthly', status: 'Committed', recurring: true },
    { bill_name: 'Council Tax', category: 'Council Tax', due_date: formatOffsetDate(7), expected_amount: 160.00, payment_account: 'acc_joint', responsibility_type: 'Shared', split_method: '50/50', member_1_share: 80.00, member_2_share: 80.00, payment_method: 'Direct debit', automatic: true, frequency: 'Monthly', status: 'Committed', recurring: true },
    { bill_name: 'Broadband/Wifi', category: 'Broadband & Phone', due_date: formatOffsetDate(12), expected_amount: 38.00, payment_account: 'acc_joint', responsibility_type: 'Shared', split_method: '50/50', member_1_share: 19.00, member_2_share: 19.00, payment_method: 'Direct debit', automatic: true, frequency: 'Monthly', status: 'Planned', recurring: true }
  ];
  bills.forEach(function(r) { createRecord('Bills', r); });
  
  // 5. Expenses
  var expenses = [
    // Previous Month
    { date: prevMonth + '-12', description: 'Nandos Meal', category: 'Eating Out', amount: 35.50, paid_by: 'mem_alice', responsibility_type: 'Shared', split_method: '50/50', member_1_share: 17.75, member_2_share: 17.75, account: 'acc_current_alice', payment_method: 'Card', essential: false, status: 'Paid' },
    { date: prevMonth + '-18', description: 'Train Tickets to London', category: 'Transport/Petrol', amount: 62.00, paid_by: 'mem_bob', responsibility_type: 'Shared', split_method: '50/50', member_1_share: 31.00, member_2_share: 31.00, account: 'acc_current_bob', payment_method: 'Card', essential: true, status: 'Paid' },
    
    // Current Month (Paid)
    { date: formatOffsetDate(-8), description: 'Weekly Petrol Fill-up', category: 'Transport/Petrol', amount: 55.00, paid_by: 'mem_alice', responsibility_type: 'Shared', split_method: '50/50', member_1_share: 27.50, member_2_share: 27.50, account: 'acc_current_alice', payment_method: 'Card', essential: true, status: 'Paid' },
    { date: formatOffsetDate(-3), description: 'Cinema Tickets', category: 'Entertainment', amount: 24.00, paid_by: 'mem_bob', responsibility_type: 'Personal: Member 2', split_method: 'Paid entirely by one member', member_1_share: 0, member_2_share: 24.00, account: 'acc_current_bob', payment_method: 'Card', essential: false, status: 'Paid' },
    
    // Current Month (Committed/Planned)
    { date: formatOffsetDate(2), description: 'Dinner Reservation (Anniversary)', category: 'Eating Out', amount: 90.00, paid_by: 'mem_alice', responsibility_type: 'Shared', split_method: '50/50', member_1_share: 45.00, member_2_share: 45.00, account: 'acc_current_alice', payment_method: 'Card', essential: false, status: 'Committed' }
  ];
  expenses.forEach(function(r) { createRecord('Expenses', r); });
  
  // 6. Grocery Master List
  var groceryMaster = [
    { grocery_item_id: 'groc_m_tomato', item_name: 'Organic Vine Tomatoes', category: 'Vegetables', default_quantity: 1, unit: 'pack', expected_unit_price: 1.50, preferred_store: 'Tesco', essential: true, personal_or_shared: 'Shared', repeat_frequency: 'Weekly', active: true },
    { grocery_item_id: 'groc_m_spinach', item_name: 'Baby Spinach Leaves', category: 'Vegetables', default_quantity: 1, unit: 'bag', expected_unit_price: 1.20, preferred_store: 'Sainsburys', essential: true, personal_or_shared: 'Shared', repeat_frequency: 'Weekly', active: true },
    { grocery_item_id: 'groc_m_milk', item_name: 'Semi-Skimmed Milk 4 Pints', category: 'Milk and dairy', default_quantity: 2, unit: 'bottle', expected_unit_price: 1.65, preferred_store: 'Tesco', essential: true, personal_or_shared: 'Shared', repeat_frequency: 'Weekly', active: true },
    { grocery_item_id: 'groc_m_rice', item_name: 'Basmati Rice 5kg', category: 'Rice, flour and grains', default_quantity: 1, unit: 'bag', expected_unit_price: 7.50, preferred_store: 'Asda', essential: true, personal_or_shared: 'Shared', repeat_frequency: 'None', active: true },
    { grocery_item_id: 'groc_m_eggs', item_name: 'Free Range Eggs Large (12)', category: 'Meat, fish and eggs', default_quantity: 1, unit: 'box', expected_unit_price: 3.20, preferred_store: 'Tesco', essential: true, personal_or_shared: 'Shared', repeat_frequency: 'Weekly', active: true },
    { grocery_item_id: 'groc_m_chips', item_name: 'Doritos Tangy Cheese XL', category: 'Snacks and drinks', default_quantity: 2, unit: 'bag', expected_unit_price: 2.25, preferred_store: 'Tesco', essential: false, personal_or_shared: 'Shared', repeat_frequency: 'Weekly', active: true },
    { grocery_item_id: 'groc_m_coke', item_name: 'Coca Cola Cans 12 Pack', category: 'Snacks and drinks', default_quantity: 1, unit: 'pack', expected_unit_price: 5.50, preferred_store: 'Sainsburys', essential: false, personal_or_shared: 'Personal: Member 2', repeat_frequency: 'Monthly', active: true }
  ];
  groceryMaster.forEach(function(r) { createRecord('Grocery Master', r); });
  
  // 7. Grocery Purchases (Trip records)
  var groceryPurchases = [
    // Previous Month Trip (Purchased)
    { grocery_item_id: 'groc_m_tomato', shopping_list_id: 'trip_prev_1', planned_shopping_date: prevMonth + '-05', actual_purchase_date: prevMonth + '-05', quantity: 1, unit: 'pack', expected_price: 1.50, actual_price: 1.50, store: 'Tesco', paid_by: 'mem_alice', responsibility_type: 'Shared', account: 'acc_current_alice', status: 'Purchased', essential: true },
    { grocery_item_id: 'groc_m_milk', shopping_list_id: 'trip_prev_1', planned_shopping_date: prevMonth + '-05', actual_purchase_date: prevMonth + '-05', quantity: 2, unit: 'bottle', expected_price: 3.30, actual_price: 3.40, store: 'Tesco', paid_by: 'mem_alice', responsibility_type: 'Shared', account: 'acc_current_alice', status: 'Purchased', essential: true },
    { grocery_item_id: 'groc_m_eggs', shopping_list_id: 'trip_prev_1', planned_shopping_date: prevMonth + '-05', actual_purchase_date: prevMonth + '-05', quantity: 1, unit: 'box', expected_price: 3.20, actual_price: 3.20, store: 'Tesco', paid_by: 'mem_alice', responsibility_type: 'Shared', account: 'acc_current_alice', status: 'Purchased', essential: true },
    
    // Current Month Trip 1 (Purchased)
    { grocery_item_id: 'groc_m_tomato', shopping_list_id: 'trip_curr_1', planned_shopping_date: formatOffsetDate(-4), actual_purchase_date: formatOffsetDate(-4), quantity: 2, unit: 'pack', expected_price: 3.00, actual_price: 3.00, store: 'Tesco', paid_by: 'mem_bob', responsibility_type: 'Shared', account: 'acc_current_bob', status: 'Purchased', essential: true },
    { grocery_item_id: 'groc_m_milk', shopping_list_id: 'trip_curr_1', planned_shopping_date: formatOffsetDate(-4), actual_purchase_date: formatOffsetDate(-4), quantity: 1, unit: 'bottle', expected_price: 1.65, actual_price: 1.65, store: 'Tesco', paid_by: 'mem_bob', responsibility_type: 'Shared', account: 'acc_current_bob', status: 'Purchased', essential: true },
    
    // Current Month Trip 2 (Committed / Needed)
    { grocery_item_id: 'groc_m_spinach', shopping_list_id: 'trip_curr_2', planned_shopping_date: formatOffsetDate(2), quantity: 1, unit: 'bag', expected_price: 1.20, status: 'Added to list', essential: true },
    { grocery_item_id: 'groc_m_eggs', shopping_list_id: 'trip_curr_2', planned_shopping_date: formatOffsetDate(2), quantity: 1, unit: 'box', expected_price: 3.20, status: 'Added to list', essential: true },
    { grocery_item_id: 'groc_m_chips', shopping_list_id: 'trip_curr_2', planned_shopping_date: formatOffsetDate(2), quantity: 2, unit: 'bag', expected_price: 4.50, status: 'Needed', essential: false }
  ];
  groceryPurchases.forEach(function(r) { createRecord('Grocery Purchases', r); });
  
  // 8. Savings
  var savings = [
    { date: prevMonth + '-26', goal_or_fund: 'Emergency fund', planned_amount: 150.00, actual_amount: 150.00, paid_by: 'mem_alice', account: 'acc_savings_alice', status: 'Paid' },
    { date: formatOffsetDate(-2), goal_or_fund: 'Travel', planned_amount: 200.00, actual_amount: 200.00, paid_by: 'mem_alice', account: 'acc_savings_alice', status: 'Paid' },
    { date: formatOffsetDate(5), goal_or_fund: 'Car', planned_amount: 50.00, status: 'Committed' }
  ];
  savings.forEach(function(r) { createRecord('Savings', r); });
  
  // 9. Debts
  var debts = [
    { debt_name: 'Bob Credit Card Debt', debt_type: 'Credit card', owner: 'mem_bob', opening_balance: 1200.00, current_balance: 420.00, minimum_payment: 25.00, interest_rate: 0.189, payment_due_date: formatOffsetDate(18), planned_payment: 100.00, actual_payment: 0.00, status: 'Active', payment_account: 'acc_current_bob' }
  ];
  debts.forEach(function(r) { createRecord('Debts', r); });
  
  // 10. Month End Review (Previous Month - Reviewed)
  var reviews = [
    { review_id: 'rev_prev_month', month: prevMonth, review_date: prevMonth + '-29', total_income: 4300.00, total_actual_spending: 2533.00, total_committed: 0.00, total_savings: 150.00, total_debt_payments: 0.00, closing_balance: 1617.00, overspending_categories: '{"Electricity & Gas":-15.50}', missing_items_resolved: true, notes: 'Previous month review completed. Electricity was slightly higher due to winter heating.', month_status: 'Reviewed' }
  ];
  reviews.forEach(function(r) { createRecord('Month-End Reviews', r); });
  
  return { success: true, message: 'Sample data loaded successfully.' };
}

/**
 * Wipes out all transactional record data while keeping Members, Categories, and Settings.
 */
function clearSampleData() {
  var ss = getSpreadsheet();
  var tables = ['Accounts', 'Income', 'Bills', 'Budgets', 'Expenses', 'Grocery Master', 'Grocery Purchases', 'Savings', 'Debts', 'Month-End Reviews', 'Audit Log'];
  
  tables.forEach(function(tbl) {
    var sheet = ss.getSheetByName(tbl);
    if (sheet && sheet.getLastRow() > 1) {
      sheet.deleteRows(2, sheet.getLastRow() - 1);
    }
  });
  
  return { success: true, message: 'Transactional tables cleared successfully.' };
}

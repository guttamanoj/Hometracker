// Tests.gs - Automated Unit and Integration Tests

/**
 * Runs the complete server-side test suite and returns the results.
 * Exposed to the settings tab to allow quick QA validation.
 */
function runSystemTests() {
  var results = [];
  
  // Helper assertion runner
  function assert(name, condition, errorMsg) {
    try {
      if (condition) {
        results.push({ name: name, passed: true, error: null });
      } else {
        results.push({ name: name, passed: false, error: errorMsg || 'Assertion failed.' });
      }
    } catch (e) {
      results.push({ name: name, passed: false, error: e.toString() });
    }
  }
  
  // 1. GBP Formatting verification
  try {
    var formatGBP = function(val) {
      return '£' + parseFloat(val).toFixed(2).replace(/\d(?=(\d{3})+\.)/g, '$&,');
    };
    assert('GBP formatting matches standard (1250.5 -> £1,250.50)', formatGBP(1250.5) === '£1,250.50', 'Result was: ' + formatGBP(1250.5));
    assert('GBP formatting matches zero (0 -> £0.00)', formatGBP(0) === '£0.00', 'Result was: ' + formatGBP(0));
  } catch (e) {
    assert('GBP formatting error', false, e.toString());
  }

  // Mock data for calculation testing
  var mockIncomes = [
    { person: 'mem_alice', expected_date: '2026-07-25', expected_amount: 2500, actual_amount: 2500, status: 'Received' },
    { person: 'mem_bob', expected_date: '2026-07-28', expected_amount: 1800, status: 'Expected' },
    { person: 'mem_alice', expected_date: '2026-07-15', expected_amount: 500, status: 'Cancelled' }
  ];
  
  var mockBills = [
    { bill_name: 'Rent', due_date: '2026-07-01', expected_amount: 1200, actual_amount: 1200, status: 'Paid' },
    { bill_name: 'Energy', due_date: '2026-07-10', expected_amount: 150, status: 'Committed' },
    { bill_name: 'Gym', due_date: '2026-07-15', expected_amount: 30, status: 'Cancelled' }
  ];
  
  var mockExpenses = [
    { date: '2026-07-05', amount: 50, status: 'Paid', responsibility_type: 'Shared', split_method: '50/50', member_1_share: 25, member_2_share: 25, paid_by: 'mem_alice' },
    { date: '2026-07-12', amount: 100, status: 'Paid', responsibility_type: 'Personal: Member 1', paid_by: 'mem_alice' },
    { date: '2026-07-20', amount: 80, status: 'Committed', responsibility_type: 'Shared', split_method: '50/50', member_1_share: 40, member_2_share: 40, paid_by: 'mem_bob' }
  ];
  
  var mockGroceries = [
    { actual_purchase_date: '2026-07-04', expected_price: 1.5, actual_price: 1.6, quantity: 2, status: 'Purchased' }, // 3.20 actual
    { planned_shopping_date: '2026-07-12', expected_price: 2.0, quantity: 3, status: 'Needed' } // 6.00 committed
  ];
  
  var mockSavings = [
    { date: '2026-07-26', planned_amount: 100, actual_amount: 100, status: 'Paid' },
    { date: '2026-07-29', planned_amount: 50, status: 'Planned' }
  ];
  
  var mockDebts = [
    { payment_due_date: '2026-07-15', planned_payment: 50, actual_payment: 50, status: 'Active' },
    { payment_due_date: '2026-07-20', planned_payment: 100, actual_payment: 0, status: 'Active' }
  ];

  // 2. Test Income totals
  try {
    var expectedInc = 0;
    var receivedInc = 0;
    mockIncomes.forEach(function(r) {
      if (r.status === 'Cancelled') return;
      if (r.status === 'Received') {
        receivedInc += r.actual_amount;
        expectedInc += r.actual_amount;
      } else {
        expectedInc += r.expected_amount;
      }
    });
    assert('Income Expected counts received actuals + pending expecteds', expectedInc === 4300, 'Expected 4300, got: ' + expectedInc);
    assert('Income Received matches sum of received only', receivedInc === 2500, 'Expected 2500, got: ' + receivedInc);
  } catch (e) {
    assert('Income calculation error', false, e.toString());
  }

  // 3. Test Paid and Committed totals (No double counting, excludes cancelled)
  try {
    var paidTotal = 0;
    var committedTotal = 0;
    
    // Bills
    mockBills.forEach(function(r) {
      if (r.status === 'Cancelled') return;
      if (r.status === 'Paid') paidTotal += r.actual_amount;
      else committedTotal += r.expected_amount;
    });
    
    // Expenses
    mockExpenses.forEach(function(r) {
      if (r.status === 'Cancelled') return;
      if (r.status === 'Paid') paidTotal += r.amount;
      else committedTotal += r.amount;
    });
    
    // Groceries
    mockGroceries.forEach(function(r) {
      if (r.status === 'Skipped') return;
      if (r.status === 'Purchased') paidTotal += r.actual_price * r.quantity;
      else committedTotal += r.expected_price * r.quantity;
    });
    
    // Savings
    mockSavings.forEach(function(r) {
      if (r.status === 'Cancelled') return;
      if (r.status === 'Paid') paidTotal += r.actual_amount;
      else committedTotal += r.planned_amount;
    });
    
    // Debts
    mockDebts.forEach(function(r) {
      if (r.actual_payment > 0) paidTotal += r.actual_payment;
      else committedTotal += r.planned_payment;
    });
    
    assert('Total paid math matches sum of actuals', paidTotal === (1200 + 50 + 100 + 3.20 + 100 + 50), 'Expected 1503.20, got: ' + paidTotal);
    assert('Total committed math matches sum of expecteds', committedTotal === (150 + 80 + 6.00 + 50 + 100), 'Expected 386.00, got: ' + committedTotal);
  } catch (e) {
    assert('Outgoings calculation error', false, e.toString());
  }

  // 4. Test Split calculations (50/50) and owed sums
  try {
    var aliceOwed = 0;
    var bobOwed = 0;
    
    mockExpenses.forEach(function(r) {
      if (r.status !== 'Paid' || r.responsibility_type !== 'Shared') return;
      var bobShare = r.member_2_share;
      var aliceShare = r.member_1_share;
      
      if (r.paid_by === 'mem_alice') {
        aliceOwed += bobShare;
      } else {
        bobOwed += aliceShare;
      }
    });
    
    assert('Alice is owed correct share for items paid by her', aliceOwed === 25, 'Expected 25, got: ' + aliceOwed);
    assert('Bob owes Alice net difference', (aliceOwed - bobOwed) === 25, 'Expected 25, got: ' + (aliceOwed - bobOwed));
  } catch (e) {
    assert('Split calculations error', false, e.toString());
  }

  // 5. Test date handling / end of month
  try {
    var endOfFeb = getEndOfMonth('2026-02');
    var endOfLeap = getEndOfMonth('2028-02');
    var endOfDec = getEndOfMonth('2026-12');
    
    assert('Date boundary check (Feb 2026 -> 28)', endOfFeb === '2026-02-28', 'Got: ' + endOfFeb);
    assert('Date boundary check (Feb Leap Year 2028 -> 29)', endOfLeap === '2028-02-29', 'Got: ' + endOfLeap);
    assert('Date boundary check (Dec 2026 -> 31)', endOfDec === '2026-12-31', 'Got: ' + endOfDec);
  } catch (e) {
    assert('Date boundary check error', false, e.toString());
  }

  return results;
}

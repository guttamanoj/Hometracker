// src/app.js - SPA Router, State Management, and Dual-Mode RPC Connection

// Global Application State
window.GLOBAL_STATE = {
  currentMonth: new Date().toISOString().substring(0, 7), // YYYY-MM
  members: [],
  accounts: [],
  categories: [],
  settings: {},
  dashboard: null
};

// Unified RPC Client supporting Apps Script and Vercel Proxy
window.callServer = function(action, args, successCallback, errorCallback) {
  showSpinner();
  args = args || [];
  
  // 1. Native Google Apps Script execution
  if (typeof google !== 'undefined' && google.script && google.script.run) {
    var runner = google.script.run
      .withSuccessHandler(function(res) {
        hideSpinner();
        if (res && res.success) {
          if (successCallback) successCallback(res.data);
        } else {
          var errMsg = res ? res.error : 'Unknown server error';
          showToast(errMsg, 'error');
          if (errorCallback) errorCallback(errMsg);
        }
      })
      .withFailureHandler(function(err) {
        hideSpinner();
        showToast(err.toString(), 'error');
        if (errorCallback) errorCallback(err.toString());
      });
      
    if (typeof runner[action] === 'function') {
      runner[action].apply(runner, args);
    } else {
      hideSpinner();
      showToast('Action ' + action + ' not found on server runner.', 'error');
    }
    return;
  }
  
  // 2. Vercel Serverless Proxy / Local execution fallback
  fetch('/api/rpc', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ action: action, args: args })
  })
  .then(function(res) {
    if (!res.ok) {
      throw new Error('Network response error: ' + res.statusText);
    }
    return res.json();
  })
  .then(function(res) {
    hideSpinner();
    if (res && res.success) {
      if (successCallback) successCallback(res.data);
    } else {
      var errMsg = res ? res.error : 'Unknown server error';
      showToast(errMsg, 'error');
      if (errorCallback) errorCallback(errMsg);
    }
  })
  .catch(function(err) {
    hideSpinner();
    showToast(err.message, 'error');
    if (errorCallback) errorCallback(err.message);
  });
};

// UI Spinner helpers
function showSpinner() {
  var spinner = document.getElementById('spinner-overlay');
  if (spinner) spinner.style.display = 'flex';
}

function hideSpinner() {
  var spinner = document.getElementById('spinner-overlay');
  if (spinner) spinner.style.display = 'none';
}

// Toast Notifications System
window.showToast = function(message, type) {
  type = type || 'success'; // success, error, warning, info
  var container = document.getElementById('toast-container');
  if (!container) return;
  
  var toast = document.createElement('div');
  toast.style.padding = '12px 20px';
  toast.style.borderRadius = '8px';
  toast.style.color = '#ffffff';
  toast.style.fontWeight = '600';
  toast.style.fontSize = '0.9rem';
  toast.style.boxShadow = '0 10px 15px -3px rgba(0,0,0,0.1)';
  toast.style.display = 'flex';
  toast.style.alignItems = 'center';
  toast.style.gap = '8px';
  toast.style.minWidth = '250px';
  toast.style.animation = 'slideIn 0.2s cubic-bezier(0.4, 0, 0.2, 1)';
  
  if (type === 'success') toast.style.backgroundColor = '#10b981';
  else if (type === 'error') toast.style.backgroundColor = '#f43f5e';
  else if (type === 'warning') toast.style.backgroundColor = '#f59e0b';
  else toast.style.backgroundColor = '#3b82f6';
  
  toast.innerHTML = '<span>' + message + '</span>';
  container.appendChild(toast);
  
  setTimeout(function() {
    toast.style.animation = 'fadeOut 0.2s ease';
    setTimeout(function() {
      toast.remove();
    }, 200);
  }, 3500);
};

// Inject animations dynamically
var style = document.createElement('style');
style.innerHTML = `
  @keyframes slideIn {
    from { transform: translateY(-20px); opacity: 0; }
    to { transform: translateY(0); opacity: 1; }
  }
  @keyframes fadeOut {
    from { opacity: 1; }
    to { opacity: 0; }
  }
`;
document.head.appendChild(style);

// Client-side SPA Router
window.navigateTo = function(route) {
  var viewName = route.replace('#', '');
  if (!viewName) viewName = 'dashboard';
  
  var template = document.getElementById('temp-' + viewName);
  if (!template) {
    showToast('Page not found: ' + viewName, 'error');
    return;
  }
  
  // Clone template content and inject
  var container = document.getElementById('view-container');
  container.innerHTML = '';
  container.appendChild(template.content.cloneNode(true));
  
  // Update sidebar active states
  var items = document.querySelectorAll('.nav-item');
  items.forEach(function(item) {
    item.classList.remove('active');
  });
  var activeItem = document.getElementById('nav-' + viewName);
  if (activeItem) activeItem.classList.add('active');
  
  // Update mobile nav active states
  var mobileBtns = document.querySelectorAll('.mobile-nav-btn');
  mobileBtns.forEach(function(btn) {
    btn.classList.remove('active');
  });
  var activeMobileBtn = document.getElementById('m-nav-' + viewName);
  if (activeMobileBtn) activeMobileBtn.classList.add('active');
  
  // Scroll to top
  window.scrollTo(0, 0);
  
  // Call view initializer if exists
  var initFn = 'init' + viewName.charAt(0).toUpperCase() + viewName.slice(1).replace('-', '') + 'View';
  if (typeof window[initFn] === 'function') {
    window[initFn]();
  }
};

// Form Helpers & Validation
window.validateForm = function(formId) {
  var form = document.getElementById(formId);
  if (!form) return false;
  
  var isValid = true;
  var inputs = form.querySelectorAll('[required]');
  
  inputs.forEach(function(input) {
    var feedback = input.nextElementSibling;
    if (!input.value.trim()) {
      input.classList.add('is-invalid');
      if (feedback && feedback.classList.contains('invalid-feedback')) {
        feedback.style.display = 'block';
      }
      isValid = false;
    } else {
      input.classList.remove('is-invalid');
      if (feedback && feedback.classList.contains('invalid-feedback')) {
        feedback.style.display = 'none';
      }
    }
  });
  
  return isValid;
};

// Currency and Date Formatter utilities
window.formatGBP = function(val) {
  if (val === undefined || val === null || isNaN(val)) return '£0.00';
  return '£' + parseFloat(val).toFixed(2).replace(/\d(?=(\d{3})+\.)/g, '$&,');
};

window.formatDisplayDate = function(isoDateStr) {
  if (!isoDateStr) return '';
  var parts = isoDateStr.split('-');
  if (parts.length !== 3) return isoDateStr;
  return parts[2] + '/' + parts[1] + '/' + parts[0];
};

// Bootstrap/Initialization
window.addEventListener('DOMContentLoaded', function() {
  // Listen for hash changes
  window.addEventListener('hashchange', function() {
    window.navigateTo(window.location.hash);
  });
  
  // Fetch initial configuration & seed dependencies
  showSpinner();
  
  // Call setup values
  loadBootstrapData(function() {
    // Navigate to default view
    if (!window.location.hash || window.location.hash === '#') {
      window.location.hash = '#dashboard';
    } else {
      window.navigateTo(window.location.hash);
    }
  });
});

function loadBootstrapData(callback) {
  callServer('readRecords', ['Household Members'], function(members) {
    window.GLOBAL_STATE.members = members;
    
    callServer('readRecords', ['Accounts'], function(accounts) {
      window.GLOBAL_STATE.accounts = accounts;
      
      callServer('readRecords', ['Categories'], function(categories) {
        window.GLOBAL_STATE.categories = categories;
        
        callServer('readRecords', ['Settings'], function(settings) {
          var smap = {};
          settings.forEach(function(s) { smap[s.key] = s.value; });
          window.GLOBAL_STATE.settings = smap;
          
          if (callback) callback();
        });
      }, function() { if (callback) callback(); });
    }, function() { if (callback) callback(); });
  }, function() { if (callback) callback(); });
}

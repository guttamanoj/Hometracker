# Household Money Planner

A complete, production-quality, mobile-friendly web application for household finance, groceries, bills, income, and calendar management. Built using Google Sheets as a secure, private database, Google Apps Script as the backend API layer, and Vercel for fast, modern static hosting.

---

## Architecture Overview

```mermaid
graph TD
    Client[Browser Frontend / Vercel Web App] -->|RPC JSON POST| Proxy[Vercel Serverless Function: /api/rpc]
    Proxy -->|HTTPS POST| GAS[Google Apps Script Web App: doPost]
    GAS -->|SpreadsheetApp API| Sheets[(Private Google Sheet Database)]
    GAS -->|CalendarApp API| GCal[(Google Calendar)]
```

The application is structured into two main parts:
1. **Backend (Google Apps Script)**: Exposes a JSON RPC API to interact with Google Sheets and Google Calendar.
2. **Frontend (SPA HTML/CSS/JS)**: Fully responsive dashboard, calendar, reports, grocery checklists, and forms. Runs natively within the Google Apps Script container or is hosted on Vercel with a Node.js proxy to bypass CORS.

---

## Setup Instructions

### 1. Create the Google Sheet
1. Open Google Drive and create a new, blank Google Sheet.
2. Note the **Spreadsheet ID** from the URL:
   `https://docs.google.com/spreadsheets/d/SPREADSHEET_ID/edit`
3. Leave it empty; the setup script will initialize all headers and formats.

### 2. Connect the Google Apps Script Project
1. In your Google Sheet, go to **Extensions > Apps Script**.
2. Delete any default code in `Code.gs`.
3. Create the following files in the Apps Script editor:
   - `Code.gs` (paste contents of [Code.gs](file:///Code.gs))
   - `Db.gs` (paste contents of [Db.gs](file:///Db.gs))
   - `Setup.gs` (paste contents of [Setup.gs](file:///Setup.gs))
   - `Calculations.gs` (paste contents of [Calculations.gs](file:///Calculations.gs))
   - `Recurring.gs` (paste contents of [Recurring.gs](file:///Recurring.gs))
   - `Calendar.gs` (paste contents of [Calendar.gs](file:///Calendar.gs))
   - `Audit.gs` (paste contents of [Audit.gs](file:///Audit.gs))
   - `Tests.gs` (paste contents of [Tests.gs](file:///Tests.gs))
   - `index.html` (paste contents of compiled [index.html](file:///index.html))
4. Open the project settings gear in the Apps Script editor and check "Show 'appsscript.json' manifest file in editor". Replace its contents with [appsscript.json](file:///appsscript.json).

### 3. Set the Spreadsheet ID Securely
1. In the Apps Script editor, go to **Project Settings** (gear icon).
2. Under **Script Properties**, add a property:
   - **Property**: `SPREADSHEET_ID`
   - **Value**: *[Your Google Spreadsheet ID]*
3. Click **Save script properties**.

### 4. Run the Initial Setup
1. In the Apps Script code editor, select `Setup.gs` and select the function `initializeDatabase`.
2. Click **Run**.
3. Authorize permissions when prompted (it will ask to read/write spreadsheet data).
4. Verify your spreadsheet: all 14 sheets, frozen headers, and dropdown validations are created.

### 5. Create the Recurrence Trigger
1. In the Apps Script editor, select `Recurring.gs` and run the function `setupRecurringTrigger`.
2. This creates a daily time-driven trigger that automatically scans and generates upcoming recurring incomes, bills, and savings transfers every morning.

### 6. Deploy the Google Apps Script Web App
1. Click **Deploy > New deployment**.
2. Select type: **Web app**.
3. Configure:
   - **Description**: Household Planner API
   - **Execute as**: Me (your email)
   - **Who has access**: Anyone (necessary for Vercel/proxies to call it).
4. Click **Deploy** and copy the **Web app URL**.

### 7. Deploy to Vercel (Optional - For Premium Web Experience)
1. Push this project folder to your GitHub account.
2. Import the repository into your Vercel Dashboard.
3. Configure the following **Environment Variable**:
   - **Key**: `APPS_SCRIPT_URL`
   - **Value**: *[The copied Web App URL from step 6]*
4. Click **Deploy**. Vercel will serve the static files and use `/api/rpc` to securely proxy your commands to Google Sheets!

---

## User & Operations Guide

### Configuring Household Members
- Open the sheet **Household Members** directly in Google Sheets.
- Update names, emails, and color codes (Hex) to match your household. By default, it seeds Alice and Bob.

### Opening Balances
- Navigate to the **Accounts** sheet in Google Sheets or use the app settings.
- Enter current opening balances. In ledger mode, this acts as the baseline for remaining cash calculations.

### Removing Sample Data
- Go to the **Settings** view in the web app.
- Under **Database Operations**, click **Wipe Transaction Data** to clear mock transactions and start fresh.

### Enabling Google Calendar Sync
1. In the **Settings** view, toggle Google Calendar Sync to **On**.
2. Provide your Calendar ID (use `primary` to sync with your default Google Calendar).
3. Click **Save Settings**.
4. In **Bills**, click **Edit > Save** or **Sync Now** to push events to your Google Calendar.



## Web app: https://script.google.com/macros/s/AKfycbz2UqDISCHn5wT7dRvQ78UKgWOM20yhLe3SuuazutdYZXJHrktGzjBzq04xhwSLCKsb/exec


## Deployment ID: AKfycbz2UqDISCHn5wT7dRvQ78UKgWOM20yhLe3SuuazutdYZXJHrktGzjBzq04xhwSLCKsb

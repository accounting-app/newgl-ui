# RightTool features in the code: web app (quickslike)

Every place in the code that comes from a RightTool feature has a comment in this exact form:

```
// RIGHTTOOL #<number> <feature name>
```

(In CSS: `/* RIGHTTOOL #... */`; in JSX: `{/* RIGHTTOOL #... */}`.) The number and name come from the RightTool settings list. To find everything inspired by RightTool, search the code for `RIGHTTOOL #`. To find one feature, search for its number, for example `RIGHTTOOL #159`.

Where a comment says "closest implementation" or "covered by", our app reaches the same goal with its own screen, not a copy of the RightTool one.
Line numbers below were generated from the markers and shift as the code changes; the markers themselves are the source of truth.

Features marked in this repo: **157**.

| # | RightTool feature | Where in the code |
|---|---|---|
| 2 | Copy Excel To Transactions | `src/components/accounting/expense-paste-modal.tsx:62` |
| 4 | Auto-Close Left Nav | `src/components/layout/all-apps-shell.tsx:171`<br>`src/lib/display-options.ts:13` |
| 6 | RT Font Size Modifier | `src/lib/display-options.ts:3` |
| 9 | Show/Hide Undeposited Funds | `src/components/accounting/deposit-undeposited-panel.tsx:20` |
| 11 | Hide Sub-Rows Button | `src/components/reports/reports-page.tsx:1228` |
| 16 | More Details in Bank Feeds | `src/components/accounting/bank-transactions-page.tsx:1406` |
| 17 | Journal Balance Visual | `src/components/accounting/journal-form-page.tsx:595` |
| 19 | Larger Account/Memo Boxes | `src/components/accounting/bank-txn-detail-form.tsx:232`<br>`src/lib/display-options.ts:35` |
| 21 | RT Sidebar Size | `src/lib/display-options.ts:20` |
| 23 | Export Journal to CSV | `src/components/accounting/journal-form-page.tsx:373` |
| 24 | Keyboard Shortcuts | `src/components/settings/options-page.tsx:15` |
| 29 | Preset Red Negatives (Supported Financial Reports) | `src/lib/display-options.ts:50` |
| 30 | Hide Sub-Columns Button (Summary Reports) | `src/components/reports/reports-page.tsx:1235` |
| 33 | Preset Cash Basis (Reports with Cash/Accrual) | `src/lib/display-options.ts:48` |
| 34 | Preset Non-Zero Rows & Columns (Supported Summary Reports) | `src/lib/display-options.ts:54` |
| 36 | Jump to Location Buttons | `src/components/settings/chart-of-accounts-page.tsx:326` |
| 38 | New Transactions Button in Banking/Reconciliation | `src/components/accounting/bank-transactions-page.tsx:1032` |
| 41 | Delete & Unreconcile Shortcuts | `src/components/bank-register/register-table.tsx:664` |
| 42 | Batch Delete In Register | `src/components/bank-register/register-table.tsx:212` |
| 43 | Transaction Item Lock | `src/components/sales/estimate-form-page.tsx:176`<br>`src/components/sales/invoice-form-page.tsx:256` |
| 44 | RightTool Custom Prints | `src/lib/display-options.ts:37`<br>`src/lib/print/transaction-print.ts:212` |
| 45 | Preset Report Date (Reports with a Report Period) | `src/lib/display-options.ts:65` |
| 46 | Untransfer Button in Bank Feeds | `src/components/accounting/bank-transactions-page.tsx:1498` |
| 47 | Report Preset Button | `src/components/reports/reports-page.tsx:776`<br>`src/lib/display-options.ts:45` |
| 49 | Preset Internal Footnote (Not Modern Reports) | `src/components/reports/reports-page.tsx:1147`<br>`src/lib/display-options.ts:87` |
| 50 | Preset Collapse Rows (Grouped Reports) | `src/lib/display-options.ts:58` |
| 51 | Preset Sort Total Descending (Summary Reports with Total) | `src/components/reports/report-account-rows.tsx:18`<br>`src/lib/accounting/account-hierarchy.ts:250`<br>`src/lib/display-options.ts:60` |
| 52 | Preset Prior Period (Profit & Loss Only) | `src/lib/display-options.ts:68` |
| 53 | Preset Prior Period (Balance Sheet Only) | `src/lib/display-options.ts:69` |
| 54 | Add Debit/Credit Columns (Modern Balance Sheet; Classic Detail Reports) | `src/lib/display-options.ts:83` |
| 55 | Export Reports to CSV | `src/components/reports/reports-page.tsx:1226` |
| 56 | Black/White Color Scheme | `src/lib/display-options.ts:24` |
| 61 | Custom Default Year | `src/components/ui/date-field.tsx:13`<br>`src/lib/display-options.ts:26` |
| 62 | Auto-Update Bank Feeds | `src/components/accounting/bank-transactions-page.tsx:789` |
| 63 | Color Blind Negatives | `src/lib/display-options.ts:5`<br>`src/styles/tailwind-overrides.css:721` |
| 65 | Register/Reconcile Useful Links | `src/components/accounting/reconcile-page.tsx:58` |
| 69 | Export to Reconcile Table CSV | `src/components/accounting/reconciliation-session-page.tsx:687` |
| 71 | Delete From Reconcile Button | `src/components/accounting/reconciliation-session-page.tsx:410` |
| 72 | Delete & Void From Reconcile Shortcuts | `src/components/accounting/reconciliation-session-page.tsx:411` |
| 73 | Void From Reconcile Button | `src/components/accounting/reconciliation-session-page.tsx:412` |
| 74 | Payee History Link | `src/components/accounting/bank-transactions-page.tsx:558` |
| 77 | Preset Printable Note (Reports with Notes) | `src/lib/display-options.ts:75` |
| 81 | Shift-Click In All Lists | `src/components/accounting/bank-transactions-page.tsx:1219`<br>`src/components/accounting/deposit-undeposited-panel.tsx:82`<br>`src/components/expenses-bills/bills-page.tsx:404`<br>`src/lib/range-select.ts:3` |
| 83 | COA Filter Enhancement | `src/components/settings/chart-of-accounts-page.tsx:56` |
| 85 | Bank Rule Page Enhancements | `src/components/settings/bank-rules-page.tsx:440` |
| 86 | Preset Year-to-Date (Profit & Loss Only) | `src/lib/display-options.ts:66` |
| 87 | Filter Payments By Start Date | `src/components/accounting/deposit-undeposited-panel.tsx:25` |
| 88 | Improved Rule Creation Workflow | `src/components/settings/bank-rules-page.tsx:298` |
| 89 | Link To Payee History | `src/components/accounting/bank-transactions-page.tsx:559` |
| 90 | Larger Drawers | `src/app/globals.css:62`<br>`src/lib/display-options.ts:16` |
| 91 | Show Journal Normal Balances In New JE's | `src/components/accounting/journal-form-page.tsx:100` |
| 92 | Bank Categorization AI | `src/components/accounting/bank-txn-detail-form.tsx:140` |
| 96 | Copy Info to Memo In Transactions | `src/lib/accounting/find-replace.ts:68` |
| 97 | Inventory Quantity Adjustment Enhancements | `src/components/sales/item-dialogs.tsx:64` |
| 99 | Copy Down & Copy Rows | `src/components/accounting/expense-form-page.tsx:394`<br>`src/lib/accounting/multiply-lines.ts:5` |
| 100 | Batch Edit In Register | `src/components/bank-register/register-table.tsx:211` |
| 101 | Highlight Edited Transactions | `src/components/accounting/reconciliation-session-page.tsx:154`<br>`src/lib/accounting/reconcile-tools.ts:146` |
| 102 | Default Print Reports in Landscape | `src/lib/display-options.ts:123`<br>`src/lib/display-options.ts:18` |
| 104 | Find And Replace in Transactions | `src/components/accounting/find-replace-page.tsx:18`<br>`src/lib/accounting/find-replace.ts:3` |
| 105 | Copy Deposit Button | `src/components/accounting/deposit-form-page.tsx:404` |
| 107 | Transaction Payee Detail Link | `src/components/accounting/expense-form-page.tsx:738` |
| 113 | Enable Save Button in All Transactions | `src/components/accounting/expense-form-page.tsx:690` |
| 114 | Clear Zero Lines Button | `src/components/accounting/deposit-form-page.tsx:342`<br>`src/components/sales/invoice-form-page.tsx:268` |
| 116 | Custom Void Memo Automation Name | `src/lib/display-options.ts:32`<br>`src/lib/services/http-service-container.ts:255` |
| 124 | Search For Amount | `src/components/accounting/reconciliation-session-page.tsx:155` |
| 125 | Copy To Different Transaction Types | `src/components/accounting/expense-form-page.tsx:460` |
| 126 | Chart of Accounts Header with New Button | `src/components/settings/chart-of-accounts-page.tsx:582` |
| 127 | Google Memo link in Bank Feeds | `src/components/accounting/bank-transactions-page.tsx:1775` |
| 129 | Batch Delete Recurring Transactions | `src/components/accounting/recurring-transactions-page.tsx:31` |
| 130 | Rolling Months | `src/lib/display-options.ts:63` |
| 131 | Preset Display Columns (Supported Summary Reports) | `src/lib/display-options.ts:53` |
| 132 | Quick Create Payees From Memo | `src/components/shared/unlisted-payees-banner.tsx:41` |
| 133 | Copy Transactions In Register | `src/components/bank-register/register-table.tsx:648` |
| 134 | Preset Filter In Register | `src/components/bank-register/bank-register-layout.tsx:76` |
| 135 | Reconcile Progress Button | `src/components/accounting/reconciliation-session-page.tsx:156` |
| 137 | Audit Log Transaction Date Filter | `src/components/accounting/accountant-tools-page.tsx:352` |
| 141 | Copy Bill Memo to Bill Payments | `src/components/accounting/bill-payment-form-page.tsx:450` |
| 146 | Bulk Create In Register | `src/components/bank-register/bulk-create-modal.tsx:29`<br>`src/lib/accounting/register-bulk.ts:4` |
| 147 | Find Product For Inactivating Accounts | `src/components/settings/chart-of-accounts-page.tsx:413` |
| 148 | Copy Payee Into A New Customer/Vendor | `src/components/shared/unlisted-payees-banner.tsx:29` |
| 150 | Clean Category Names | `src/components/accounting/bank-transactions-page.tsx:660`<br>`src/lib/accounting/clean-category.ts:1`<br>`src/lib/display-options.ts:40` |
| 151 | Totals in Sales Tax Liability Reports | `src/components/reports/sales-tax-report-page.tsx:144` |
| 155 | Copy Pagination Buttons To The Top | `src/components/bank-register/table-pagination.tsx:8` |
| 157 | Right Click on Classic Reports to go to Register/Reclassify | `src/components/reports/reports-page.tsx:815` |
| 159 | Batch Delete In Search | `src/components/accounting/transaction-search-page.tsx:78` |
| 161 | Batch Net Balance Indicator | `src/components/accounting/bank-transactions-page.tsx:1700` |
| 165 | Preset Sort Date Ascending (Classic & Modern Detail Reports) | `src/lib/display-options.ts:80` |
| 166 | Bank Deposit Selected Totals on Sticky Header | `src/components/accounting/deposit-undeposited-panel.tsx:30` |
| 167 | Export Undeposited Payments | `src/components/accounting/deposit-undeposited-panel.tsx:43` |
| 168 | Balance Sheet Adjustment Tool | `src/components/accounting/adjustment-tools-page.tsx:27`<br>`src/lib/accounting/adjustments.ts:1` |
| 169 | Reallocate from Reports via Journal Entry | `src/components/accounting/adjustment-tools-page.tsx:28`<br>`src/lib/accounting/adjustments.ts:2` |
| 172 | Journal Entry Save and Reverse | `src/components/accounting/journal-form-page.tsx:282` |
| 175 | Change Parent/Sub-Accounts & Merge Accounts | `src/components/settings/chart-of-accounts-page.tsx:371` |
| 176 | Reallocate in Expense Pages | `src/components/accounting/adjustment-tools-page.tsx:40` |
| 177 | Copy Bill Number To Memo | `src/components/accounting/bill-payment-form-page.tsx:214` |
| 184 | Batch Change Products/Service Accounts | `src/components/sales/products-services-page.tsx:383` |
| 185 | Check Matching Payments And Deposits | `src/components/accounting/reconcile-tools-modals.tsx:15` |
| 187 | Skip Confirmation when Saving Transactions | `src/lib/display-options.ts:10`<br>`src/lib/services/http-service-container.ts:141` |
| 188 | Batch Edit Inside Reports | `src/components/reports/reports-page.tsx:666` |
| 189 | Reconciliation Dashboard | `src/components/accounting/reconciliation-dashboard-panel.tsx:95` |
| 191 | Match Transactions from Ref Numbers | `src/components/accounting/reconcile-tools-modals.tsx:37` |
| 197 | Cost Allocation Tools | `src/components/accounting/expense-form-page.tsx:401`<br>`src/lib/accounting/adjustments.ts:64` |
| 198 | Batch Edit COA | `src/components/settings/chart-of-accounts-page.tsx:176` |
| 202 | Reconciliation Helper | `src/components/accounting/reconcile-tools-modals.tsx:59` |
| 204 | Merge Customer/Vendors | `src/components/accounting/batch-merge-modal.tsx:9` |
| 206 | Re-Reconcile | `src/components/accounting/reconcile-page.tsx:297` |
| 209 | Open accompanying P&L or Balance Sheet | `src/components/reports/reports-page.tsx:1237` |
| 210 | Report Actions in Modern Reports | `src/components/reports/reports-page.tsx:1225` |
| 212 | Memo and Description Updating Tool | `src/components/reports/reports-page.tsx:667`<br>`src/lib/accounting/find-replace.ts:67` |
| 213 | Batch Edit Customer/Vendors | `src/components/customer-hub/customers-page.tsx:246`<br>`src/components/expenses-bills/vendors-page.tsx:270` |
| 214 | See Reconcile Dates in Balance Sheet | `src/components/reports/reports-page.tsx:1061` |
| 215 | Move To/From Categories and Items | `src/components/accounting/adjustment-tools-page.tsx:41` |
| 216 | Batch Edit/Import Classes & Locations | `src/components/accounting/tracking-list-page.tsx:23` |
| 217 | Trial Balance Injector | `src/components/accounting/accountant-tools-page.tsx:307`<br>`src/lib/accounting/adjustments.ts:102` |
| 219 | Pay Bills Screen Enhancements | `src/components/accounting/pay-bills-form-page.tsx:78` |
| 221 | Receive Payment Screen Enhancements | `src/components/accounting/payment-form-parts.tsx:207` |
| 223 | Reallocate Location in Expense Pages | `src/components/accounting/adjustment-tools-page.tsx:42` |
| 224 | Last Invoices Link | `src/components/sales/invoice-form-page.tsx:619` |
| 225 | PO Status Manager | `src/components/documents/documents-page.tsx:138` |
| 227 | Show Last Reconciled Date in Banking | `src/components/accounting/bank-transactions-page.tsx:216` |
| 228 | Fetch Class, Location & Customer/Project in Categorization History | `src/components/accounting/bank-transactions-page.tsx:1756` |
| 229 | Accruals Manager | `src/components/accounting/accountant-tools-page.tsx:30` |
| 231 | COI Manager | `src/components/accounting/coi-page.tsx:19` |
| 232 | Business Debt Schedule Manager | `src/components/accounting/accountant-tools-page.tsx:31`<br>`src/lib/accounting/debt-schedule.ts:19` |
| 233 | Collections Manager | `src/components/accounting/accountant-tools-page.tsx:32` |
| 234 | Customer Manager | `src/components/customer-hub/customers-page.tsx:62` |
| 236 | SuperBatch Transactions | `src/components/accounting/accountant-tools-page.tsx:235` |
| 237 | Backup & Restore (Early Alpha) | `src/components/accounting/backup-page.tsx:13` |
| 238 | Transaction Browser | `src/components/accounting/transaction-search-page.tsx:44` |
| 239 | COA Account Manager | `src/components/settings/chart-of-accounts-page.tsx:118` |
| 240 | JE Num Editor | `src/components/accounting/accountant-tools-page.tsx:33` |
| 242 | Report Allocation Journal | `src/components/accounting/adjustment-tools-page.tsx:237` |
| 243 | Edit Vendors Status | `src/components/accounting/accountant-tools-page.tsx:198` |
| 244 | Edit Customers Status | `src/components/accounting/accountant-tools-page.tsx:199` |
| 245 | Custom Color for RT Features | `src/lib/display-options.ts:22` |
| 246 | Pick Your RT Color | `src/lib/display-options.ts:118` |
| 247 | Right Click Menu in Modern Reports | `src/components/reports/report-account-rows.tsx:15`<br>`src/components/reports/reports-page.tsx:816` |
| 255 | Show Favorites in Right Click Menu | `src/components/layout/favorites-menu.tsx:10`<br>`src/lib/display-options.ts:42` |
| 258 | Manage Custom/Saved Reports (Modern Only) | `src/components/reports/manage-saved-reports-page.tsx:14` |
| 260 | Chart of Accounts Frozen Header Row | `src/components/settings/chart-of-accounts-page.tsx:731` |
| 261 | Customer Credits & Notes Link | `src/components/sales/invoice-form-page.tsx:629` |
| 262 | Transaction Line Batcher | `src/components/accounting/accountant-tools-page.tsx:236`<br>`src/lib/accounting/line-batch.ts:3` |
| 263 | Batch Edit Rules | `src/components/settings/bank-rules-page.tsx:148` |
| 264 | Period Stepper (\xAB \xBB Previous / Next Period) | `src/components/reports/reports-page.tsx:736`<br>`src/lib/accounting/report-period.ts:1` |
| 265 | Batch Edit Items/Categories/Cost Groups | `src/components/sales/products-services-page.tsx:392` |
| 270 | Super Register | `src/components/bank-register/bank-register-layout.tsx:21` |
| 271 | SuperReports | `src/components/reports/report-builder-page.tsx:80` |
| 290 | Drilldown Preset | `src/lib/display-options.ts:78` |
| 291 | SuperCustomReports | `src/components/reports/report-builder-page.tsx:81` |
| 298 | Bank Rules Manager | `src/components/settings/bank-rules-page.tsx:129` |
| 300 | Force Debit/Credit Totals in New Detail Reports | `src/components/reports/reports-page.tsx:654` |
| 301 | Quick Match for Bank Transactions | `src/components/accounting/bank-transactions-page.tsx:657` |
| 304 | Create Vendor Credit from Receipts | `src/components/accounting/receipts-page.tsx:293` |
| 412 | Preset View (Modern Summary & Detail) | `src/lib/display-options.ts:71` |
| 413 | Preset Zoom (Modern Summary & Detail) | `src/lib/display-options.ts:73` |
| 416 | Vendor Detail Column Presets | `src/components/accounting/vendor-detail-page.tsx:125` |
| 418 | Exclude From Drilldown | `src/lib/display-options.ts:85` |



## RightTool features with no marker, and why

| # | Feature | Status | Why there is no marker |
|---|---|---|---|
| 1 | Sidebar Visible | Not applicable | Chrome-extension feature; cannot exist in a web app. |
| 7 | RT Shortcuts Open New Tab | Not applicable | Chrome-extension feature; cannot exist in a web app. |
| 12 | Close Tabs On Company Change | Not applicable | Chrome-extension feature; cannot exist in a web app. |
| 13 | Audit Log New Tab | Not applicable | Chrome-extension feature; cannot exist in a web app. |
| 18 | Reports Enhanced Drilldown | Not applicable | Chrome-extension feature; cannot exist in a web app. |
| 20 | Match Tab Names | Not applicable | Chrome-extension feature; cannot exist in a web app. |
| 22 | Enable COMPANY SWITCH | Not applicable | Chrome-extension feature; cannot exist in a web app. |
| 25 | Enable MANAGE TABS | Not applicable | Chrome-extension feature; cannot exist in a web app. |
| 31 | Deposits New Tabs | Not applicable | Chrome-extension feature; cannot exist in a web app. |
| 32 | Auto-Close Popups | Not applicable | Chrome-extension feature; cannot exist in a web app. |
| 58 | Enable Speech-To-Text Dictation | Outside service | Switched off (needs an outside service), no code written for it yet. Speech to text sends audio to an outside service. |
| 60 | Enable GROUP FAVORITES | Not applicable | Chrome-extension feature; cannot exist in a web app. |
| 64 | Reconciled Transaction Indicator | Built? (no code found 12/23) | Listed as built earlier, but no matching code was found when the markers were added; treat as not built until checked. |
| 68 | Enable the Right Toolbar | Not applicable | Chrome-extension feature; cannot exist in a web app. |
| 78 | Books Review 'Mark Done' Button | Not built | Not built. No Books Review screen exists in the app. |
| 95 | Enable SCRIPTS | Not applicable | Chrome-extension feature; cannot exist in a web app. |
| 98 | Auto-Print Reconciliation Reports | Built? (no code found 12/23) | Listed as built earlier, but no matching code was found when the markers were added; treat as not built until checked. |
| 106 | Customer P&L Link | Built? (no code found 12/23) | Listed as built earlier, but no matching code was found when the markers were added; treat as not built until checked. |
| 112 | Transaction Journal New Tab | Not applicable | Chrome-extension feature; cannot exist in a web app. |
| 122 | Reclassify Page Extra Filters | Not built | Not built. The app has no Reclassify page. Find and replace and the Line batcher cover similar ground. |
| 139 | Close Sidebar After Clicking A Favorite | Not applicable | Chrome-extension feature; cannot exist in a web app. |
| 145 | Clickable Recurring Transaction Names | Not applicable | Chrome-extension feature; cannot exist in a web app. |
| 156 | 1099 Account Mapping Enhancements | Not built | Not built. The 1099 page has no account-to-box mapping. |
| 158 | Enhanced Visibility in Bank Feeds | Built? (no code found 12/23) | Listed as built earlier, but no matching code was found when the markers were added; treat as not built until checked. |
| 170 | Batch Edit Projects | Not built | Not built. No Projects screen exists in the app. |
| 174 | Short-term QBO Enhancements | Not applicable | Chrome-extension feature; cannot exist in a web app. |
| 178 | Hide transactions w/ attachments | Not built | Not built. Depends on the Reclassify page, which does not exist. |
| 182 | Auto Open Bank Feed When Switching Files | Not applicable | Chrome-extension feature; cannot exist in a web app. |
| 186 | Search With Perplexity In Bank Feeds | Outside service | Switched off (needs an outside service), no code written for it yet. Search with Perplexity (outside service). |
| 190 | Auto Open Client Notes on Client Switch | Not applicable | Chrome-extension feature; cannot exist in a web app. |
| 192 | Lockdown settings menu | Not applicable | Chrome-extension feature; cannot exist in a web app. |
| 196 | Batch Enter Time Sheets | Not built | Not built. No time sheet screen exists in the app. |
| 208 | Advanced Search Enhanced Drilldown | Not applicable | Chrome-extension feature; cannot exist in a web app. |
| 222 | Edit Online Payment Toggle in Invoice List | Outside service | Switched off (needs an outside service), no code written for it yet. Online payment toggle needs card payments (switched off for now). |
| 226 | Script Runner | Not applicable | Chrome-extension feature; cannot exist in a web app. |
| 230 | Super Importer | Not built | Not built. The CSV import wizards already exist; a separate Super Importer was not built. |
| 235 | Project Manager | Not built | Not built. No Projects screen exists in the app. |
| 241 | Super Journal Entry | Not built | Not built. The journal form already has Paste from Excel; a separate Super Journal Entry was not built. |
| 257 | Show Created and Last Modified Info on Custom Reports Screen | Not applicable | Chrome-extension feature; cannot exist in a web app. |
| 266 | CODE PATCH | Not applicable | Chrome-extension feature; cannot exist in a web app. |
| 292 | SuperZeroNet | Not built | Not built. ZeroNet tool was not built. |
| 293 | Allow Claude/Codex to Control QBO | Outside service | Switched off (needs an outside service), no code written for it yet. Lets an AI tool control the app (outside service). |
| 294 | SuperSampleData | Not built | Not built. Sample data tool was not built. |
| 295 | Enable Local QBO Time Logs | Not applicable | Chrome-extension feature; cannot exist in a web app. |
| 296 | Keep QBO Logged In (BETA) | Not applicable | Chrome-extension feature; cannot exist in a web app. |
| 297 | Super Timesheets | Not built | Not built. No time sheet screen exists in the app. |
| 299 | Split View & Linked Drilldown from Summary Reports | Not applicable | Chrome-extension feature; cannot exist in a web app. |
| 302 | Highlight Selected Cash / Accrual Option | Not applicable | Chrome-extension feature; cannot exist in a web app. |
| 303 | Last Viewed Button on Invoices List | Outside service | Switched off (needs an outside service), no code written for it yet. Needs a public invoice page that customers open. |
| 414 | Audit Log Auto Refresh | Not applicable | Chrome-extension feature; cannot exist in a web app. |

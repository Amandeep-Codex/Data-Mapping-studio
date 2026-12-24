# User guide

## Try the customer migration

1. Sign in as analyst. Select Customer Data Migration. The two cards show Oracle CRM_CUSTOMER and PostgreSQL DIM_CUSTOMER. Hover over fields to see a sample or status. Click a connection label for properties.
2. Open Concat, then Sample Data. Run the test. The first record should return **Mia Chen**. Missing first names should produce a trimmed surname. The Transformation tab lets you insert functions, reuse templates or type expressions. Use single quotes for strings. Choose the source fields referenced in the expression.
3. Choose Preview data. The 60 synthetic customers include 10 invalid ZZZ country codes. Inspect a failing record and compare the inputs, rule and result. Save additional tests with Add sample. The optional expected object maps target column names to expected results. Run all and export JSON results.
4. See Lookup Tables for Country and Status. Edit the comma-separated values, keeping one translation per line. Optional dates use YYYY-MM-DD. Mark inactive rows with No. The editor checks key ranges before saving.
5. Open the credit limit conditional and check the boundaries. The expression syntax supports nested functions, comparisons, arithmetic, IF and searched CASE with ELSE. A validation expression can refer to VALUE, for example VALUE >= 0. Use Business Rules for descriptive requirements. Under Validation, document why a warning can be accepted.
6. Saving a change to an approved definition creates a draft. Compare the versions in Version History. Restore copies the left definition to another draft subject to workflow and current field checks.

## Create a mapping

1. As admin create a project, include analyst and reviewer, then register one Source System and one Target System. Do not enter connection secrets. Choose Schema Repository → Import schema. Pick each system and the corresponding Source or Target CSV or XLSX file from samples/. Check column assignments and edit the JSON preview. The optional replace checkbox removes every omitted field on that system. Leave it off for additive imports. A change to a field's type or metadata flags dependent mappings until reviewed and resaved.
2. In Visual mapping drag a source to a target or activate the source and target buttons in sequence. Check the selected fields, type and expression, then press Map. Use Ctrl or Command to select multiple input or output fields. A multiple-output definition uses the same expression for each destination. For distinct outputs create separate definitions.
3. To combine names, select FNAME and LNAME, type Many-to-one, then Transformation → Combine names. For a lookup use a named lookup and the Use lookup button. For a constant leave the source blank and enter a quoted literal. Use one shared join such as LEFT CUSTOMERS.ID = ORDERS.CUSTOMER_ID and an optional expression filter such as CREDIT_LIMIT > 0 for SQL generation.
4. Switch to Spreadsheet. Change an editable cell and leave it to save. Paste tab-separated values into editable columns on the current page. Confirm the batch. Click a header to sort or drag it to reorder. Use Columns to hide fields. Target-centric includes unassigned targets. Auto-map proposes matches, and only checked rows are created after confirmation. Adjust abbreviation rules in Settings.
5. For a short demonstration start with Product Master Migration. Map NAME and CODE or accept both suggestions. Validate the project and submit. Using a separate reviewer account, open Review and Approvals, start review, then approve or reject with a reason. Owners can move returned work back to draft. Self-approval and approval with project errors are blocked. Publish is available after approval.
6. Reports and Exports offers XLSX, JSON, CSV, PDF and SQL. Reimport the original workbook in the same project with the same schema IDs. The fourth sheet contains definitions. Keep IDs, versions, inputs and outputs intact. Review the comparison. A conflict requires refreshing the export before saving. Use lineage search or select a field label to narrow dependencies and download SVG.

## Administrator guide

Development mode generates a local demo password on first startup. Keep the demo on loopback. For an isolated private evaluation, set a **new DB path**, DEMO=0, NODE_ENV=production and a unique ADMIN_PASSWORD of at least ten characters before first startup. Set SECURE_COOKIE=1 only when serving over HTTPS. Read .env.example for configuration. Keep secrets and database files outside the source tree or in ignored locations. A development installation is rejected in production mode. Use a separate database for each environment.

Create users under Administration and assign their role. Assign membership through Projects → Edit current. Administrators have global access. Other roles are restricted to projects where they are members. Role and active-state changes revoke that user's sessions. A disabled account cannot sign in. Session records expire after eight hours. Password reset and customizable permission policies are outside this build.

Stop the service before copying the complete data directory, including any SQLite journal files. Restrict filesystem access to the service account. Restore a backup into a new directory and point DB to the copied file. Run SQLite integrity and foreign key checks before use. Audit entries, snapshots, notifications and samples are retained locally. Export JSON and XLSX for interchange, not as substitutes for a complete database backup.

A 409 response means another edit advanced the project revision. Copy unsaved text, reload and reconcile. On an upload error confirm that the file is under 3 MB, has headers on the first row and contains values without spreadsheet formulas. SQL imports support simple CREATE TABLE statements. JSON schemas use title and properties. Complex dialects and nested JSON schemas should be flattened first.

## Map business objects for SAP S/4HANA

The SAP S/4HANA Migration demo contains Customer, Supplier, Product, Inventory, Open Sales Order, Open Purchase Order and G/L Account. Their example structures are illustrative. Confirm fields, types and required keys against your own SAP migration templates. This tool does not connect to an SAP system or post transactions.

1. Select Source Systems → Add source object. Pick a preset or Custom. Choose a new table with editable fields or select existing tables from the same source system. For a new table the first field is the required key.
2. Select Target Systems → Add target object. New projects created in the portal include SAP S/4HANA. In an older project the form can add the target system if missing. Existing warehouse mappings remain available.
3. Choose Map objects. Select the source and target, enter an object-level business rule and save. The object link is saved independently of field rules.
4. In Mapping Studio, open a pair to maintain its own field mappings. Use the selector above the workspace to switch pairs. For example, with Supplier open, the source and target selectors list only the tables assigned to the two Supplier objects. Validate and review inside that scope.
5. In the live application, open Reports and Exports with a pair selected for its specification. The Object Mappings worksheet lists pairs, including pairs with no field rules. For the whole project, return to All object mappings before exporting.

Dashboard.html supports local demo objects, links and draft field edits in browser storage. Use the same browser and file location to revisit them. The offline demo can export object definitions as JSON. Its edits do not sync to the database. Use Start Studio.command for shared database changes, approvals and version history.

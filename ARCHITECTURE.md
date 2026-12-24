# API

Same-origin HTTP. Send X-Studio with value 1 on every POST. JSON bodies are UTF-8 except raw file uploads. The login endpoint sets an HttpOnly SameSite=Strict session cookie. All other data endpoints require that cookie. Error bodies have an error string. Typical codes include 400 for invalid data, 401 for missing authentication, 403 for denied actions, 409 for stale revisions and 429 for login throttling.

| Method and path | Purpose |
|---|---|
| POST /login | JSON name and password. Returns true and sets cookie |
| POST /logout | Revoke current session |
| GET /state?p=1&page=0&search= | User, projects, current project, systems, fields, mappings, resources, notifications, samples and activity. Omit p for first authorized project. Large projects use zero-based windows of 150 fields per side with associated endpoints |
| GET /api/dashboard | Authorized project coverage counts |
| POST /save | Atomic project action. Returns project ID. Refresh state for the next revision |
| POST /parse?ext=xlsx&mode=schema | Raw file. Returns header row followed by value rows. Extensions csv, xlsx, sql, json. Use mode map for sheet four of a mapping workbook |
| GET /history?p=1&id=2 | Descending immutable mapping versions including schema and lookup snapshots |
| GET /snapshots?p=1 | Project metadata revision index. Add rev for snapshot contents |
| GET /export?p=1&ext=xlsx | Download xlsx, csv, json, pdf or sql |

Example save request. Use the current project revision, valid field IDs and the existing id and version for an edit.

```json
{"p":1,"rev":14,"action":"map","data":[{"type":"Many-to-one","inputs":[2,3],"outputs":[12],"expression":"TRIM(CONCAT(TRIM(FNAME), ' ', TRIM(LNAME)))","owner":"analyst"}]}
```

| Action | Data |
|---|---|
| create | name, description, environment, members as user IDs. No p or rev required |
| project | Complete project settings including members |
| user | name, role, password for creation or id, role, active to update |
| system | side Source or Target, name, type, database, schema, description, owner, environment |
| schema | sid, rows with tbl, name, type and optional attributes, replace boolean |
| map | Array of definitions. Status is assigned by the server |
| workflow | Array of id, version, status, optional reason |
| comment | Mapping id and note |
| resource | kind lookup, dictionary or template, name and values, dict or expression |
| samples | Array of synthetic records with optional expected object |

## Storage

```mermaid
erDiagram
 roles ||--o{ users : grants
 users ||--o{ sessions : owns
 users ||--o{ members : joins
 projects ||--o{ members : includes
 projects ||--o{ systems : registers
 systems ||--o{ tableset : contains
 tableset ||--o{ fields : defines
 projects ||--o{ mappings : scopes
 mappings ||--|{ versions : retains
 versions ||--o{ endpoints : connects
 fields ||--o{ endpoints : identifies
 users ||--o{ versions : authors
 versions ||--o{ comments : receives
 users ||--o{ comments : writes
 projects ||--o{ resources : scopes
 projects ||--o{ samples : tests
 projects ||--o{ audit : logs
 projects ||--o{ snapshots : preserves
 users ||--o{ snapshots : records
 users ||--o{ notifications : receives
 versions ||--o{ notifications : triggers
 projects ||--o{ notifications : scopes
 users ||--o{ audit : performs
```

migration.sql is an idempotent SQLite bootstrap. The project is the mapping set. Direction is identified by a field's system side. Endpoint position preserves order. Versions store a JSON body and the referenced fields and lookup content at edit time. Approval steps append versions. The current mapping pointer advances only in the write transaction. Project revisions provide optimistic concurrency across the entire project. Column IDs survive changes at the same system/table/column key. Rename is removal and addition when using replace mode. Templates, lookup values, business rules, join parameters and permissions use JSON or role configuration rather than separate normalized tables. Validation and test results are computed on demand.

## Object mapping API

POST /save accepts action object with sid, name, description and either tables (existing names) or table and columns (one name and type per line). Action pair accepts source and target object IDs plus rule. For action map include pairId in the field definition. Existing mappings retain their original pair. GET /state includes objects and pairs. GET /export accepts an optional pair query parameter. The server checks project access, system direction, SAP S/4HANA platform and membership of each endpoint in its object's tables.

```mermaid
erDiagram
 systems ||--o{ business_objects : groups
 business_objects ||--|{ object_tables : includes
 tableset ||--o{ object_tables : participates
 projects ||--o{ object_pairs : owns
 business_objects ||--o{ object_pairs : source
 business_objects ||--o{ object_pairs : target
 object_pairs ||--o{ mapping_scope : contains
 mappings ||--o| mapping_scope : belongs
```

# Phonebook Application (Backend Engineering Test)

A TypeScript CLI phonebook application implementing:
- Add contacts
- Update contact details
- Delete contacts
- View and search saved contacts

This solution follows the test constraints:
- No backend framework
- No REST API
- CLI/in-memory/local-file based

## Tech Stack
- Node.js + TypeScript
- Vitest (testing)
- ESLint + Prettier

## Project Structure

```text
src/
  application/
    ports/
      contact-repository.ts
    services/
      phonebook-service.ts
  cli/
    index.ts
  domain/
    contact.ts
    errors.ts
    validation.ts
  infrastructure/
    repositories/
      in-memory-contact-repository.ts
      json-file-contact-repository.ts
    utils/
      atomic-file.ts
tests/
  phonebook-service.test.ts
  json-file-contact-repository.test.ts
data/
  .gitkeep
```

## Setup

```bash
npm install
```

## Run

### Interactive mode

```bash
npm run dev
```

### Command mode examples

```bash
npm run dev -- add --firstName Jane --lastName Doe --phone "+1 555 1200" --email jane@example.com --tags friend,work
npm run dev -- update --id <CONTACT_ID> --phone 555-7777 --tags family
npm run dev -- delete --id <CONTACT_ID>
npm run dev -- list --page 1 --limit 10 --sortBy firstName --order asc
npm run dev -- search --query jane --field name
npm run dev -- help
```

## Storage Modes

Default: JSON file storage (`data/contacts.json`)

- JSON file mode (default)
  - `PHONEBOOK_STORAGE=json`
  - `PHONEBOOK_DATA_FILE=<custom-file-path>` (optional)

- In-memory mode
  - `PHONEBOOK_STORAGE=in-memory`

PowerShell examples:

```powershell
$env:PHONEBOOK_STORAGE="in-memory"; npm run dev
$env:PHONEBOOK_STORAGE="json"; $env:PHONEBOOK_DATA_FILE="D:/tmp/contacts.json"; npm run dev
```

Additional safety controls:

- `PHONEBOOK_MAX_CONTACTS=<number>`: optional hard limit to cap total contacts
- `PHONEBOOK_MAX_FILE_BYTES=<number>`: optional max JSON file size (default `26214400` = 25MB)

## Validation Rules
- `firstName`, `lastName`, `phone` are required
- Phone format: numbers, spaces, hyphens, optional `+`
- Email is optional but validated when provided
- Duplicate phone numbers are rejected
- Pagination requires positive integers (`limit <= 100`)
- Field length limits are enforced (`firstName`, `lastName`, `address`, `tags`, search query)
- Malformed/corrupted JSON storage is detected and reported as a storage error

## Scripts

```bash
npm run dev       # run CLI from TypeScript
npm run build     # compile to dist/
npm run start     # run compiled CLI
npm run test      # run tests
npm run lint      # lint TypeScript files
npm run format    # format code
```

## Engineering Decisions
- **Layered architecture**: domain, application, infrastructure, and CLI adapter are separated.
- **Repository interface**: switching between in-memory and file storage needs no service changes.
- **Atomic JSON writes**: reduces risk of partial file corruption.
- **Serialized writes**: write operations are queued in-process to reduce race-condition risk.
- **File safety checks**: JSON shape validation and file-size limits guard against bad data and abuse.
- **In-memory indexing**: ID/phone maps improve lookup performance for larger datasets.
- **Focused error types**: validation, conflict, and not-found errors provide clear feedback.
- **Unit + integration tests**: validates both business rules and file persistence behavior.

## Assumptions
- This is a CLI submission and intentionally does not expose REST APIs.
- Storage remains local (`in-memory` or local `JSON`) to match test constraints.
- For very large multi-user production systems (lakhs of users), a database-backed, stateless service would be required; this project demonstrates the best possible hardening within the provided scope.


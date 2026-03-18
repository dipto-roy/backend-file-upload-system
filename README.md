# Mini Cloud Storage System

A backend system simulating cloud file storage where users can upload, delete, and view files under a **500 MB storage quota** per user.

Built with **NestJS + TypeORM + PostgreSQL**.

## Setup

### Prerequisites

- Node.js 20+
- Docker & Docker Compose

### 1. Clone & Install

```bash
git clone <repo-url>
cd backend-file-upload-system
npm install
```

### 2. Start PostgreSQL (Docker)

```bash
docker compose up -d postgres
```

### 3. Configure Environment

```bash
cp .env.example .env
```

Default `.env`:

```
DB_HOST=localhost
DB_PORT=5433
DB_USERNAME=postgres
DB_PASSWORD=postgres
DB_NAME=file_upload
```

### 4. Run the App

```bash
npm run start:dev
```

App runs at `http://localhost:3000`. Swagger UI at `http://localhost:3000/api`.

### 5. Seed Sample Users

```bash
npm run seed
```

Creates 3 users: `user_1`, `user_2`, `user_3`.

### Run with Docker (full stack)

```bash
docker compose up --build
```

This starts both PostgreSQL and the NestJS app.

---

## API Endpoints

| Method | Path                             | Description               |
| ------ | -------------------------------- | ------------------------- |
| POST   | `/users`                         | Create a user             |
| GET    | `/users/:id`                     | Get user by ID            |
| POST   | `/users/:userId/files`           | Upload a file (multipart) |
| GET    | `/users/:userId/files`           | List active files         |
| DELETE | `/users/:userId/files/:fileId`   | Soft-delete a file        |
| GET    | `/users/:userId/storage-summary` | Storage usage summary     |

---

## Sample curl Commands

### Create a user

```bash
curl -X POST http://localhost:3000/users \
  -H "Content-Type: application/json" \
  -d '{"username": "john_doe"}'
```

### Upload a file

```bash
curl -X POST http://localhost:3000/users/1/files \
  -F "file=@./myfile.pdf"
```

### List user files

```bash
curl http://localhost:3000/users/1/files
```

### Get storage summary

```bash
curl http://localhost:3000/users/1/storage-summary
```

Response:

```json
{
  "user_id": 1,
  "username": "john_doe",
  "storage_used": 204800,
  "remaining_storage": 524083200,
  "storage_limit": 524288000,
  "file_count": 2
}
```

### Delete a file

```bash
curl -X DELETE http://localhost:3000/users/1/files/5
```

---

## Database Design

Two tables with integer auto-increment primary keys:

### `users`

| Column       | Type         | Notes                   |
| ------------ | ------------ | ----------------------- |
| id           | SERIAL PK    | Auto-generated          |
| username     | VARCHAR(255) | UNIQUE                  |
| storage_used | BIGINT       | Denormalized, default 0 |
| created_at   | TIMESTAMPTZ  | Auto                    |
| updated_at   | TIMESTAMPTZ  | Auto                    |

### `files`

| Column      | Type          | Notes                       |
| ----------- | ------------- | --------------------------- |
| id          | SERIAL PK     | Auto-generated              |
| user_id     | INTEGER FK    | References users.id         |
| file_name   | VARCHAR(255)  | User-facing name            |
| file_size   | BIGINT        | Bytes                       |
| file_hash   | VARCHAR(64)   | SHA-256                     |
| file_path   | VARCHAR(1024) | Disk path                   |
| upload_time | TIMESTAMPTZ   | Default NOW()               |
| deleted_at  | TIMESTAMPTZ   | NULL = active (soft delete) |
| created_at  | TIMESTAMPTZ   | Auto                        |
| updated_at  | TIMESTAMPTZ   | Auto                        |

**Key index:** `UNIQUE(user_id, file_name) WHERE deleted_at IS NULL` — prevents duplicate active file names per user at the DB level.

### Why `storage_used` is denormalized

Instead of running `SUM(file_size)` across all active files on every request, `storage_used` is maintained on the `users` row. This gives O(1) reads for quota checks and storage summaries. The value is updated transactionally during upload/delete, so it's always consistent.

---

## Concurrency Control

All upload and delete operations run inside a PostgreSQL transaction using **`SELECT ... FOR UPDATE`** (pessimistic row locking):

```
BEGIN
  SELECT * FROM users WHERE id = $1 FOR UPDATE   -- exclusive row lock
  -- Check storage limit / duplicate file name
  -- INSERT file record, UPDATE storage_used
COMMIT                                             -- lock released
```

**How it works:**

- Two simultaneous uploads for the **same user** serialize at the `SELECT FOR UPDATE` step — the second request waits until the first commits or rolls back.
- Two uploads for **different users** proceed in parallel with zero contention (different rows locked).
- This ensures the 500 MB quota is never violated, even under concurrent requests.

**E2E test proof:** The concurrency test creates a user with 100 bytes of remaining storage, fires two 200-byte uploads simultaneously via `Promise.all`, and asserts exactly one gets `201` and the other gets `400`.

---

## Scaling to 100K Users

The current design already handles multiple users well since the row-level lock means zero contention between different users. For 100K+ users:

1. **Connection pooling** — Use PgBouncer in front of PostgreSQL to handle thousands of concurrent connections efficiently.

2. **Horizontal scaling** — Run multiple NestJS instances behind a load balancer. The pessimistic lock is database-level, so it works correctly across multiple app instances.

3. **Read replicas** — Route `GET /files` and `GET /storage-summary` to read replicas. Only writes (upload/delete) hit the primary.

4. **File storage** — Move from local disk to object storage (S3/MinIO). The `file_path` column already stores relative paths, so the switch is a storage-layer change only.

5. **Database partitioning** — Partition the `files` table by `user_id` range if it grows very large, keeping queries fast per-user.

6. **Caching** — Cache storage summaries in Redis with TTL, invalidated on upload/delete.

---

## Design Decisions

- **Soft delete** — Files are marked with `deleted_at` instead of being removed. This preserves audit history and makes undelete possible.
- **Hash-based disk storage** — Files are saved to `uploads/{first-2-chars-of-hash}/{full-hash}`. This avoids filesystem issues with millions of files in one directory.
- **No authentication** — Per assignment spec, auth is not required.
- **Real file upload** — The system actually stores files on disk (not just metadata), though the assignment allows metadata-only.

---

## Performance Optimizations

### Streaming File Upload

Files are streamed directly to disk using multer disk storage, avoiding loading the entire file into memory. The hash is computed via streaming read after the file is saved to a temp location, then renamed to its final hash-based path.

**Benefits:**

- Large files (up to 500 MB) don't exhaust server memory
- Supports high concurrency without memory pressure

### Database Indexes

- `IDX_file_hash` on `files.file_hash` — Speeds up deduplication lookups
- `UQ_user_file_active` partial unique index — Enforces unique filenames at DB level

### Rate Limiting

Built-in rate limiting protects against API abuse:

| Limit      | Threshold    |
| ---------- | ------------ |
| Per second | 10 requests  |
| Per minute | 100 requests |

Returns `429 Too Many Requests` when exceeded.

---

## Running Tests

```bash
# Unit tests (10 tests)
npm run test

# E2E tests (requires running PostgreSQL)
npm run test:e2e
```

---

## Tech Stack

- **NestJS** — Framework
- **TypeORM** — ORM
- **PostgreSQL 16** — Database
- **Docker** — Containerization
- **Swagger/OpenAPI** — API documentation (`/api`)

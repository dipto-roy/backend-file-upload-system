# Backend File Upload System - Skills & Capabilities

## Overview

A full-stack cloud storage backend system built with NestJS + TypeORM + PostgreSQL. Implements concurrent file uploads with quota management (500 MB per user) and soft-delete functionality.

## Core Modules

### 1. **Users Module** (`src/users/`)

- **Purpose:** User management and account handling
- **Key Files:**
  - `users.entity.ts` - User model with denormalized `storage_used` field
  - `users.service.ts` - User CRUD operations
  - `users.controller.ts` - REST endpoints for user operations
  - `create-user.dto.ts`, `user-response.dto.ts` - Data transfer objects
- **Database:** `users` table (id, username, storage_used, created_at, updated_at)

### 2. **Files Module** (`src/files/`)

- **Purpose:** File upload, deletion, storage management
- **Key Files:**
  - `files.service.ts` - Core file management logic (streaming, hashing, quota checks)
  - `files.controller.ts` - File upload/download endpoints
  - `storage.controller.ts` - Storage summary GET endpoint
  - `user-file.entity.ts` - File model with soft-delete support
  - `virus-scanner.service.ts` - ClamAV virus scanning integration
  - `file-validators.ts` - File type/extension validation (MIME type, extension)
  - `file-cleanup.interceptor.ts` - Cleanup temp files on upload failure
  - `storage-config.service.ts` - Storage configuration management
- **Database:** `files` table (id, user_id, file_name, file_size, file_hash, file_path, deleted_at, etc.)

### 3. **Configuration & Utilities**

- **database.config.ts** - TypeORM/PostgreSQL configuration (env-based)
- **constants.ts** - Global constants (storage limit, rate limits, temp dirs, allowed file types)
- **seed.ts** - Database seeding (creates 3 test users)

## API Endpoints

| Method | Endpoint                         | Description             | Auth |
| ------ | -------------------------------- | ----------------------- | ---- |
| POST   | `/users`                         | Create a new user       | None |
| GET    | `/users/:id`                     | Fetch user details      | None |
| POST   | `/users/:userId/files`           | Upload a file           | None |
| GET    | `/users/:userId/files`           | List active files       | None |
| DELETE | `/users/:userId/files/:fileId`   | Soft-delete a file      | None |
| GET    | `/users/:userId/storage-summary` | Get storage usage stats | None |

## Key Capabilities

### 1. **Concurrent Upload Handling**

- **Mechanism:** PostgreSQL pessimistic row locking (`SELECT ... FOR UPDATE`)
- **Behavior:** Multiple uploads serialize per user; different users run parallel
- **Guarantee:** 500 MB quota never exceeded, even under concurrent requests
- **Test Coverage:** E2E concurrency test validates enforcement

### 2. **File Storage Strategy**

- **Hash-based naming:** SHA-256 used for deduplication and unique naming
- **Disk structure:** `uploads/{hash-prefix}/{full-hash}` (avoids filesystem limits)
- **Streaming:** Files streamed directly to disk via Multer (memory-efficient)
- **Temp handling:** Files saved to temp location, renamed after hash computed

### 3. **Quota Management**

- **Limit:** 500 MB per user
- **Storage tracking:** Denormalized `storage_used` on user row (O(1) reads)
- **Transactional updates:** Storage incremented on upload, decremented on delete
- **Enforcement:** Quota checked before INSERT in transaction

### 4. **Soft Delete Pattern**

- **Implementation:** `deleted_at` timestamp (NULL = active)
- **Benefits:** Audit trail, undelete support, can use partial unique index
- **Index:** `UNIQUE(user_id, file_name) WHERE deleted_at IS NULL`

### 5. **Security Features**

- **Virus scanning:** ClamAV integration via `clamscan` package
- **File validation:** MIME type and extension validation
- **Rate limiting:** 10 req/sec, 100 req/min thresholds via @nestjs/throttler
- **Temp file cleanup:** Automatic cleanup on upload failure

### 6. **Performance Optimizations**

- **Streaming upload:** No in-memory buffering (handles 500 MB files)
- **Connection pooling:** Ready for PgBouncer addition
- **Database indexes:** Hash index + partial unique filename index
- **Rate limiting:** Built-in DDoS protection
- **Caching-ready:** Architecture supports Redis integration

## Technology Stack

- **Framework:** NestJS 11 (Node.js backend framework)
- **ORM:** TypeORM 0.3 (database abstraction)
- **Database:** PostgreSQL 16 (with Docker support)
- **File upload:** Multer 2.1 (streaming file handling)
- **Validation:** class-validator, class-transformer
- **Security:** ClamAV (virus scanning), @nestjs/throttler (rate limiting)
- **API docs:** Swagger/OpenAPI (available at `/api`)
- **Testing:** Jest (unit + E2E)
- **Build:** NestJS CLI, TypeScript 5.7

## Environment Variables

```
DB_HOST=localhost
DB_PORT=5433
DB_USERNAME=postgres
DB_PASSWORD=postgres
DB_NAME=file_upload
```

## NPM Scripts

- `npm run start:dev` - Dev mode with watch
- `npm run build` - Production build
- `npm run test` - Unit tests
- `npm run test:e2e` - E2E tests
- `npm run format` - Prettier formatting
- `npm run lint` - ESLint fixing
- `npm run seed` - Seed database with test users

## Scalability Features (Already Implemented or Ready)

1. ✅ **Row-level locking** - No contention between different users
2. ✅ **Hash-based storage** - Avoids filesystem directory limits
3. ✅ **Streaming uploads** - Memory-efficient for large files
4. ✅ **Denormalized quota** - O(1) quota check instead of aggregation
5. ⚠️ **Connection pooling** - Ready (PgBouncer can be added)
6. ⚠️ **Read replicas** - Architecture supports (route reads to standby)
7. ⚠️ **S3/object storage** - Easy layer swap (file_path abstraction)
8. ⚠️ **Redis caching** - For storage summaries

## File Structure

```
backend-file-upload-system/
├── src/
│   ├── app.module.ts                    # Root module
│   ├── main.ts                          # Entry point
│   ├── seed.ts                          # DB seeding
│   ├── common/
│   │   └── constants.ts                 # Global constants
│   ├── config/
│   │   └── database.config.ts           # TypeORM config
│   ├── users/
│   │   ├── entities/user.entity.ts
│   │   ├── dto/                         # DTOs
│   │   ├── users.service.ts
│   │   ├── users.controller.ts
│   │   └── users.module.ts
│   ├── files/
│   │   ├── entities/user-file.entity.ts
│   │   ├── dto/                         # Response DTOs
│   │   ├── files.service.ts
│   │   ├── files.controller.ts
│   │   ├── storage.controller.ts
│   │   ├── virus-scanner.service.ts     # ClamAV integration
│   │   ├── file-validators.ts           # Validators
│   │   ├── file-cleanup.interceptor.ts  # Cleanup on failure
│   │   ├── storage-config.service.ts
│   │   └── files.module.ts
│   └── types/
│       └── clamscan.d.ts                # Type definitions
├── test/
│   ├── files.e2e-spec.ts                # E2E tests
│   └── jest-e2e.json
├── docker-compose.yml                   # PostgreSQL + app
├── Dockerfile
├── package.json
└── tsconfig.json
```

## Testing

- **Unit tests:** Jest configuration in `package.json`
- **E2E tests:** Located in `test/files.e2e-spec.ts` with concurrency validation
- **Coverage:** Can be run with `npm run test:cov`

## Docker Deployment

```bash
docker compose up --build  # Starts PostgreSQL + NestJS app
# or
docker compose up -d postgres  # Just database
npm run start:dev              # Local dev
```

## Common Development Tasks

1. **Add new endpoint** - Add method to controller, implement in service
2. **Add validation** - Use class-validator decorators on DTOs
3. **Add rate limit** - Use `@Throttle()` decorator on controller methods
4. **Modify storage limit** - Update `STORAGE_LIMIT_BYTES` in constants.ts
5. **Change file types** - Update `ALLOWED_MIMETYPES`/`ALLOWED_EXTENSIONS` in constants.ts

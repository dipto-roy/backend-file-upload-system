import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { DataSource } from 'typeorm';
import { ThrottlerGuard } from '@nestjs/throttler';
import { STORAGE_LIMIT_BYTES } from '../src/common/constants';

describe('Files (e2e)', () => {
  let app: INestApplication;
  let dataSource: DataSource;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideGuard(ThrottlerGuard)
      .useValue({ canActivate: () => true }) // Disable rate limiting in tests
      .compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();

    dataSource = app.get(DataSource);
  });

  afterAll(async () => {
    await dataSource.dropDatabase();
    await app.close();
  });

  let userId: number;

  describe('POST /users', () => {
    it('should create a user', async () => {
      const res = await request(app.getHttpServer())
        .post('/users')
        .send({ username: 'e2e_user' })
        .expect(201);

      userId = res.body.id;
      expect(res.body.username).toBe('e2e_user');
      expect(res.body.storage_used).toBe(0);
    });

    it('should reject duplicate username', async () => {
      await request(app.getHttpServer())
        .post('/users')
        .send({ username: 'e2e_user' })
        .expect(409);
    });

    it('should reject username shorter than 3 characters', async () => {
      await request(app.getHttpServer())
        .post('/users')
        .send({ username: 'ab' })
        .expect(400);
    });

    it('should reject username with invalid characters', async () => {
      await request(app.getHttpServer())
        .post('/users')
        .send({ username: 'bad user!' })
        .expect(400);
    });

    it('should reject extra unknown fields', async () => {
      await request(app.getHttpServer())
        .post('/users')
        .send({ username: 'valid_user', extra: 'disallowed' })
        .expect(400);
    });
  });

  describe('POST /users/:userId/files', () => {
    it('should upload a file and return a clean DTO', async () => {
      const res = await request(app.getHttpServer())
        .post(`/users/${userId}/files`)
        .attach('file', Buffer.from('hello world'), 'hello.txt')
        .expect(201);

      expect(res.body.file_name).toBe('hello.txt');
      expect(res.body.file_size).toBe(11);
      expect(res.body.id).toBeDefined();
      expect(res.body.upload_time).toBeDefined();
      // Internal fields must not be exposed
      expect(res.body.file_path).toBeUndefined();
      expect(res.body.deleted_at).toBeUndefined();
      expect(res.body.user_id).toBeUndefined();
    });

    it('should reject upload with no file attached', async () => {
      await request(app.getHttpServer())
        .post(`/users/${userId}/files`)
        .expect(400);
    });

    it('should reject duplicate file name', async () => {
      await request(app.getHttpServer())
        .post(`/users/${userId}/files`)
        .attach('file', Buffer.from('hello world'), 'hello.txt')
        .expect(409);
    });

    it('should reject when user not found', async () => {
      await request(app.getHttpServer())
        .post('/users/99999/files')
        .attach('file', Buffer.from('data'), 'test.txt')
        .expect(404);
    });
  });

  describe('GET /users/:userId/files', () => {
    it('should list active files with clean DTO', async () => {
      const res = await request(app.getHttpServer())
        .get(`/users/${userId}/files`)
        .expect(200);

      expect(res.body).toHaveLength(1);
      expect(res.body[0].file_name).toBe('hello.txt');
      expect(res.body[0].file_path).toBeUndefined();
      expect(res.body[0].user_id).toBeUndefined();
    });

    it('should return 404 for non-existent user', async () => {
      await request(app.getHttpServer()).get('/users/99999/files').expect(404);
    });
  });

  describe('GET /users/:userId/storage-summary', () => {
    it('should return storage summary', async () => {
      const res = await request(app.getHttpServer())
        .get(`/users/${userId}/storage-summary`)
        .expect(200);

      expect(res.body.file_count).toBe(1);
      expect(res.body.storage_used).toBe(11);
      expect(res.body.remaining_storage).toBe(STORAGE_LIMIT_BYTES - 11);
      expect(res.body.storage_limit).toBe(STORAGE_LIMIT_BYTES);
    });
  });

  describe('DELETE /users/:userId/files/:fileId', () => {
    it('should soft-delete a file and free storage', async () => {
      const listRes = await request(app.getHttpServer())
        .get(`/users/${userId}/files`)
        .expect(200);
      const fileId = listRes.body[0].id;

      await request(app.getHttpServer())
        .delete(`/users/${userId}/files/${fileId}`)
        .expect(200);

      // File no longer listed
      const afterList = await request(app.getHttpServer())
        .get(`/users/${userId}/files`)
        .expect(200);
      expect(afterList.body).toHaveLength(0);

      // Storage freed
      const summary = await request(app.getHttpServer())
        .get(`/users/${userId}/storage-summary`)
        .expect(200);
      expect(summary.body.storage_used).toBe(0);
    });

    it('should return 404 for already-deleted file', async () => {
      const listRes = await request(app.getHttpServer())
        .get(`/users/${userId}/files`)
        .expect(200);
      // No active files remain after previous test
      expect(listRes.body).toHaveLength(0);

      await request(app.getHttpServer())
        .delete(`/users/${userId}/files/99999`)
        .expect(404);
    });
  });

  describe('Concurrency', () => {
    it('should handle two simultaneous uploads near the limit — only one succeeds', async () => {
      const userRes = await request(app.getHttpServer())
        .post('/users')
        .send({ username: 'concurrency_user' })
        .expect(201);
      const cUserId = userRes.body.id;

      // Set storage to nearly full (500 MB - 250 bytes remaining)
      // This leaves room for exactly one 200-byte file, but not two
      await dataSource.query(
        `UPDATE users SET storage_used = $1 WHERE id = $2`,
        [STORAGE_LIMIT_BYTES - 250, cUserId],
      );

      // Two 200-byte uploads simultaneously — only one should succeed
      const bigBuffer = Buffer.alloc(200, 'a');

      const [res1, res2] = await Promise.all([
        request(app.getHttpServer())
          .post(`/users/${cUserId}/files`)
          .attach('file', bigBuffer, 'file1.txt'),
        request(app.getHttpServer())
          .post(`/users/${cUserId}/files`)
          .attach('file', bigBuffer, 'file2.txt'),
      ]);

      const statuses = [res1.status, res2.status].sort();
      expect(statuses).toEqual([201, 400]);
    });
  });
});

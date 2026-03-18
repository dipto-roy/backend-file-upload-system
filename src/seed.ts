import { DataSource } from 'typeorm';
import { config } from 'dotenv';

config();

const dataSource = new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT ?? '5433', 10),
  username: process.env.DB_USERNAME || 'postgres',
  password: process.env.DB_PASSWORD || 'postgres',
  database: process.env.DB_NAME || 'file_upload',
});

async function seed() {
  await dataSource.initialize();

  const users = (process.env.SEED_USERS || 'user_1,user_2,user_3')
    .split(',')
    .map((u) => u.trim())
    .filter(Boolean);

  for (const username of users) {
    const exists: Array<{ id: number }> = await dataSource.query(
      'SELECT id FROM users WHERE username = $1',
      [username],
    );

    if (exists.length === 0) {
      await dataSource.query(
        'INSERT INTO users (username, storage_used) VALUES ($1, 0)',
        [username],
      );
      console.log(`Created user: ${username}`);
    } else {
      console.log(`User already exists: ${username}`);
    }
  }

  await dataSource.destroy();
  console.log('Seed completed.');
}

void seed().catch((err: unknown) => {
  console.error('Seed failed:', err);
  process.exit(1);
});

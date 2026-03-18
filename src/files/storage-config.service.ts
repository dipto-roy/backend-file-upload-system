import { Injectable, OnModuleInit, Logger } from '@nestjs/common';
import { join } from 'path';
import { mkdir } from 'fs/promises';
import { UPLOADS_DIR, TEMP_DIR } from '../common/constants';

@Injectable()
export class StorageConfigService implements OnModuleInit {
  private readonly logger = new Logger(StorageConfigService.name);
  readonly uploadsDir: string;
  readonly tempDir: string;

  constructor() {
    this.uploadsDir = join(process.cwd(), UPLOADS_DIR);
    this.tempDir = join(this.uploadsDir, TEMP_DIR);
  }

  async onModuleInit() {
    await this.ensureDirectories();
  }

  private async ensureDirectories(): Promise<void> {
    try {
      await mkdir(this.tempDir, { recursive: true });
      this.logger.log(`Storage directories initialized: ${this.uploadsDir}`);
    } catch (error) {
      this.logger.error('Failed to create storage directories', error);
      throw error;
    }
  }
}

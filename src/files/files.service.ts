import {
  Injectable,
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, EntityManager, IsNull } from 'typeorm';
import { createHash } from 'crypto';
import { createReadStream } from 'fs';
import { basename, join } from 'path';
import { mkdir, rename, unlink, stat, copyFile, writeFile } from 'fs/promises';
import { User } from '../users/entities/user.entity';
import { UserFile } from './entities/user-file.entity';
import {
  STORAGE_LIMIT_BYTES,
  HASH_PREFIX_LENGTH,
  UPLOADS_DIR,
} from '../common/constants';
import { StorageSummaryDto } from './dto/storage-summary.dto';
import { FileResponseDto } from './dto/file-response.dto';
import { VirusScannerService } from './virus-scanner.service';

interface PreparedFile {
  fileName: string;
  fileHash: string;
  fileSize: number;
  tempFilePath: string | undefined;
}

@Injectable()
export class FilesService {
  private readonly uploadsDir = join(process.cwd(), UPLOADS_DIR);

  constructor(
    private readonly dataSource: DataSource,
    private readonly virusScanner: VirusScannerService,
  ) {}

  private toFileDto(f: UserFile): FileResponseDto {
    return {
      id: f.id,
      file_name: f.file_name,
      file_size: f.file_size,
      file_hash: f.file_hash,
      upload_time: f.upload_time,
    };
  }

  private sanitizeFilename(raw: string): string {
    const name = basename(raw.replace(/\0/g, '')).trim();
    return name || 'unnamed';
  }

  private hashPrefix(hash: string): string {
    return hash.substring(0, HASH_PREFIX_LENGTH);
  }

  private buildFilePath(hash: string): string {
    return `${this.hashPrefix(hash)}/${hash}`;
  }

  private async hashFileStream(filePath: string): Promise<string> {
    return new Promise((resolve, reject) => {
      const hash = createHash('sha256');
      const stream = createReadStream(filePath);
      stream.on('data', (chunk) => hash.update(chunk));
      stream.on('end', () => resolve(hash.digest('hex')));
      stream.on('error', reject);
    });
  }

  /**
   * Prepare file metadata: sanitize name, compute hash, get size
   */
  private async prepareFile(file: Express.Multer.File): Promise<PreparedFile> {
    const fileName = this.sanitizeFilename(file.originalname);

    if (file.path) {
      const stats = await stat(file.path);
      return {
        fileName,
        fileHash: await this.hashFileStream(file.path),
        fileSize: stats.size,
        tempFilePath: file.path,
      };
    }

    return {
      fileName,
      fileHash: createHash('sha256').update(file.buffer).digest('hex'),
      fileSize: file.size,
      tempFilePath: undefined,
    };
  }

  /**
   * Scan file for viruses, delete if infected
   */
  private async scanForVirus(tempFilePath: string): Promise<void> {
    const scanResult = await this.virusScanner.scanFile(tempFilePath);
    if (scanResult.isInfected) {
      await unlink(tempFilePath).catch(() => {});
      throw new BadRequestException(
        `Malware detected: ${scanResult.viruses?.join(', ') || 'Unknown threat'}`,
      );
    }
  }

  /**
   * Move or copy temp file to final hash-based location
   */
  private async persistFileToDisk(
    tempFilePath: string | undefined,
    fileHash: string,
    buffer?: Buffer,
  ): Promise<void> {
    const subDir = join(this.uploadsDir, this.hashPrefix(fileHash));
    const finalPath = join(subDir, fileHash);
    await mkdir(subDir, { recursive: true });

    try {
      if (tempFilePath) {
        await this.moveFile(tempFilePath, finalPath);
      } else if (buffer) {
        await writeFile(finalPath, buffer, { flag: 'wx' });
      }
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw err;
      // Deduplication: same hash already exists
    }
  }

  /**
   * Move file with cross-device fallback
   */
  private async moveFile(source: string, dest: string): Promise<void> {
    try {
      await rename(source, dest);
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      if (code === 'EEXIST') {
        await unlink(source);
      } else if (code === 'EXDEV') {
        await copyFile(source, dest);
        await unlink(source);
      } else {
        throw err;
      }
    }
  }

  /**
   * Validate user quota and duplicate filename within transaction
   */
  private async validateUpload(
    manager: EntityManager,
    userId: number,
    fileName: string,
    fileSize: number,
  ): Promise<User> {
    const user = await manager
      .createQueryBuilder(User, 'u')
      .setLock('pessimistic_write')
      .where('u.id = :id', { id: userId })
      .getOne();

    if (!user) {
      throw new NotFoundException(`User with id ${userId} not found`);
    }

    if (user.storage_used + fileSize > STORAGE_LIMIT_BYTES) {
      throw new BadRequestException(
        `Storage limit exceeded. Used: ${user.storage_used}, ` +
          `File: ${fileSize}, Limit: ${STORAGE_LIMIT_BYTES}`,
      );
    }

    const duplicate = await manager.findOne(UserFile, {
      where: { user_id: userId, file_name: fileName, deleted_at: IsNull() },
    });
    if (duplicate) {
      throw new ConflictException(`A file named "${fileName}" already exists`);
    }

    return user;
  }

  async uploadFile(
    userId: number,
    file: Express.Multer.File,
  ): Promise<FileResponseDto> {
    const prepared = await this.prepareFile(file);
    let { tempFilePath } = prepared;
    const { fileName, fileHash, fileSize } = prepared;

    if (tempFilePath) {
      await this.scanForVirus(tempFilePath);
    }

    try {
      const userFile = await this.dataSource.transaction(
        async (manager: EntityManager) => {
          const user = await this.validateUpload(
            manager,
            userId,
            fileName,
            fileSize,
          );

          await this.persistFileToDisk(tempFilePath, fileHash, file.buffer);
          tempFilePath = undefined;

          const newFile = manager.create(UserFile, {
            user_id: userId,
            file_name: fileName,
            file_size: fileSize,
            file_hash: fileHash,
            file_path: this.buildFilePath(fileHash),
          });
          await manager.save(newFile);

          user.storage_used = user.storage_used + fileSize;
          await manager.save(user);

          return newFile;
        },
      );

      return this.toFileDto(userFile);
    } finally {
      if (tempFilePath) {
        await unlink(tempFilePath).catch(() => {});
      }
    }
  }

  async deleteFile(userId: number, fileId: number): Promise<void> {
    return this.dataSource.transaction(async (manager: EntityManager) => {
      const user = await manager
        .createQueryBuilder(User, 'u')
        .setLock('pessimistic_write')
        .where('u.id = :id', { id: userId })
        .getOne();

      if (!user) {
        throw new NotFoundException(`User with id ${userId} not found`);
      }

      const file = await manager.findOne(UserFile, {
        where: { id: fileId, user_id: userId, deleted_at: IsNull() },
      });

      if (!file) {
        throw new NotFoundException(`File with id ${fileId} not found`);
      }

      file.deleted_at = new Date();
      await manager.save(file);

      user.storage_used = Math.max(0, user.storage_used - file.file_size);
      await manager.save(user);
    });
  }

  async listFiles(userId: number): Promise<FileResponseDto[]> {
    const user = await this.dataSource
      .getRepository(User)
      .findOne({ where: { id: userId } });

    if (!user) {
      throw new NotFoundException(`User with id ${userId} not found`);
    }

    const files = await this.dataSource.getRepository(UserFile).find({
      where: { user_id: userId, deleted_at: IsNull() },
      order: { upload_time: 'DESC' },
    });

    return files.map((f) => this.toFileDto(f));
  }

  async getStorageSummary(userId: number): Promise<StorageSummaryDto> {
    const user = await this.dataSource
      .getRepository(User)
      .findOne({ where: { id: userId } });

    if (!user) {
      throw new NotFoundException(`User with id ${userId} not found`);
    }

    const fileCount = await this.dataSource.getRepository(UserFile).count({
      where: { user_id: userId, deleted_at: IsNull() },
    });

    return {
      user_id: user.id,
      username: user.username,
      storage_used: user.storage_used,
      remaining_storage: Math.max(0, STORAGE_LIMIT_BYTES - user.storage_used),
      storage_limit: STORAGE_LIMIT_BYTES,
      file_count: fileCount,
    };
  }
}

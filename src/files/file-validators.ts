import { FileValidator } from '@nestjs/common';
import { extname } from 'path';

/**
 * Validates file extension against a whitelist
 */
export class ExtensionValidator extends FileValidator<{
  allowedExtensions: string[];
}> {
  buildErrorMessage(): string {
    const allowed = this.validationOptions.allowedExtensions.join(', ');
    return `File extension not allowed. Allowed: ${allowed}`;
  }

  isValid(file: Express.Multer.File): boolean {
    const ext = extname(file.originalname).toLowerCase();
    return this.validationOptions.allowedExtensions.includes(ext);
  }
}

/**
 * Validates MIME type by reading file magic bytes using file-type package.
 * This prevents MIME spoofing (e.g., .exe renamed to .jpg)
 */
export class MimeTypeValidator extends FileValidator<{
  allowedMimeTypes: string[];
}> {
  buildErrorMessage(): string {
    return 'File type not allowed or file is corrupted';
  }

  async isValid(file: Express.Multer.File): Promise<boolean> {
    try {
      // Dynamic import for ESM package
      const { fileTypeFromBuffer, fileTypeFromFile } =
        await import('file-type');

      let detectedType: { mime: string } | undefined;

      if (file.path) {
        // File is on disk (disk storage)
        detectedType = await fileTypeFromFile(file.path);
      } else if (file.buffer) {
        // File is in memory (memory storage)
        detectedType = await fileTypeFromBuffer(file.buffer);
      }

      // Some text files (txt, csv, json, xml) don't have magic bytes
      // file-type returns undefined for these, so we check extension + declared MIME
      if (!detectedType) {
        const ext = extname(file.originalname).toLowerCase();
        const textExtensions = ['.txt', '.csv', '.json', '.xml'];
        if (textExtensions.includes(ext)) {
          // For text files, trust the declared MIME type
          return this.validationOptions.allowedMimeTypes.includes(
            file.mimetype,
          );
        }
        // Unknown file type - reject
        return false;
      }

      return this.validationOptions.allowedMimeTypes.includes(
        detectedType.mime,
      );
    } catch {
      // If file-type fails to read, reject the file
      return false;
    }
  }
}

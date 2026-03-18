import {
  Controller,
  Post,
  Get,
  Delete,
  Param,
  ParseIntPipe,
  ParseFilePipe,
  UseInterceptors,
  UploadedFile,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { randomUUID } from 'crypto';
import { join } from 'path';
import 'multer';
import {
  ApiTags,
  ApiOperation,
  ApiConsumes,
  ApiBody,
  ApiResponse,
  ApiParam,
} from '@nestjs/swagger';
import { FilesService } from './files.service';
import { FileResponseDto } from './dto/file-response.dto';
import {
  STORAGE_LIMIT_BYTES,
  ALLOWED_EXTENSIONS,
  ALLOWED_MIMETYPES,
  UPLOADS_DIR,
  TEMP_DIR,
} from '../common/constants';
import { ExtensionValidator, MimeTypeValidator } from './file-validators';
import { FileCleanupInterceptor } from './file-cleanup.interceptor';

const tempDir = join(process.cwd(), UPLOADS_DIR, TEMP_DIR);

@ApiTags('files')
@Controller('users/:userId/files')
export class FilesController {
  constructor(private readonly filesService: FilesService) {}

  @Post()
  @ApiOperation({
    summary: 'Upload a file',
    description:
      'Upload a file for a user. The file is streamed to disk and stored with SHA-256 hash-based naming. ' +
      'Storage quota (500 MB) is enforced. Duplicate active file names are rejected.',
  })
  @ApiParam({ name: 'userId', description: 'User ID', example: 1 })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    description: 'File to upload',
    schema: {
      type: 'object',
      required: ['file'],
      properties: {
        file: {
          type: 'string',
          format: 'binary',
          description: 'The file to upload (max 500 MB cumulative per user)',
        },
      },
    },
  })
  @ApiResponse({
    status: 201,
    description: 'File uploaded successfully',
    type: FileResponseDto,
  })
  @ApiResponse({
    status: 400,
    description:
      'No file attached, storage limit exceeded, or invalid file type',
  })
  @ApiResponse({ status: 404, description: 'User not found' })
  @ApiResponse({
    status: 409,
    description: 'Duplicate file name (active file with same name exists)',
  })
  @ApiResponse({
    status: 429,
    description: 'Rate limit exceeded',
  })
  @UseInterceptors(
    FileCleanupInterceptor,
    FileInterceptor('file', {
      limits: { fileSize: STORAGE_LIMIT_BYTES },
      storage: diskStorage({
        destination: tempDir,
        filename: (_req, _file, cb) => {
          cb(null, `${randomUUID()}.tmp`);
        },
      }),
    }),
  )
  upload(
    @Param('userId', ParseIntPipe) userId: number,
    @UploadedFile(
      new ParseFilePipe({
        fileIsRequired: true,
        validators: [
          new ExtensionValidator({ allowedExtensions: ALLOWED_EXTENSIONS }),
          new MimeTypeValidator({ allowedMimeTypes: ALLOWED_MIMETYPES }),
        ],
        errorHttpStatusCode: 400,
      }),
    )
    file: Express.Multer.File,
  ) {
    return this.filesService.uploadFile(userId, file);
  }

  @Get()
  @ApiOperation({
    summary: 'List active files for a user',
    description:
      'Returns all non-deleted files for the given user, ordered by upload time (newest first).',
  })
  @ApiParam({ name: 'userId', description: 'User ID', example: 1 })
  @ApiResponse({
    status: 200,
    description: 'List of active files',
    type: [FileResponseDto],
  })
  list(@Param('userId', ParseIntPipe) userId: number) {
    return this.filesService.listFiles(userId);
  }

  @Delete(':fileId')
  @ApiOperation({
    summary: 'Soft-delete a file',
    description:
      'Marks a file as deleted (sets deleted_at timestamp). ' +
      'Frees the storage quota. The file will no longer appear in listings.',
  })
  @ApiParam({ name: 'userId', description: 'User ID', example: 1 })
  @ApiParam({ name: 'fileId', description: 'File ID to delete', example: 5 })
  @ApiResponse({ status: 200, description: 'File deleted successfully' })
  @ApiResponse({ status: 404, description: 'User or file not found' })
  delete(
    @Param('userId', ParseIntPipe) userId: number,
    @Param('fileId', ParseIntPipe) fileId: number,
  ) {
    return this.filesService.deleteFile(userId, fileId);
  }
}

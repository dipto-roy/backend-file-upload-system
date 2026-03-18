import { ApiProperty } from '@nestjs/swagger';
import { IsNumber, IsString, IsDate } from 'class-validator';

export class FileResponseDto {
  @ApiProperty({ description: 'File ID', example: 1 })
  @IsNumber()
  id!: number;

  @ApiProperty({ description: 'User-facing file name', example: 'report.pdf' })
  @IsString()
  file_name!: string;

  @ApiProperty({ description: 'File size in bytes', example: 204800 })
  @IsNumber()
  file_size!: number;

  @ApiProperty({
    description: 'SHA-256 hash of file content',
    example: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
  })
  @IsString()
  file_hash!: string;

  @ApiProperty({
    description: 'Upload timestamp',
    example: '2026-03-16T10:30:00.000Z',
  })
  @IsDate()
  upload_time!: Date;
}

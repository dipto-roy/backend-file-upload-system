import { ApiProperty } from '@nestjs/swagger';
import { IsNumber, IsString } from 'class-validator';

export class StorageSummaryDto {
  @ApiProperty({ description: 'User ID', example: 1 })
  @IsNumber()
  user_id!: number;

  @ApiProperty({ description: 'Username', example: 'john_doe' })
  @IsString()
  username!: string;

  @ApiProperty({ description: 'Storage used in bytes', example: 104857600 })
  @IsNumber()
  storage_used!: number;

  @ApiProperty({
    description: 'Remaining storage in bytes',
    example: 419430400,
  })
  @IsNumber()
  remaining_storage!: number;

  @ApiProperty({
    description: 'Storage limit in bytes (500 MB)',
    example: 524288000,
  })
  @IsNumber()
  storage_limit!: number;

  @ApiProperty({
    description: 'Number of active (non-deleted) files',
    example: 5,
  })
  @IsNumber()
  file_count!: number;
}

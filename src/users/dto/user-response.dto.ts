import { ApiProperty } from '@nestjs/swagger';
import { IsNumber, IsString, IsDate } from 'class-validator';

export class UserResponseDto {
  @ApiProperty({ description: 'User ID', example: 1 })
  @IsNumber()
  id!: number;

  @ApiProperty({ description: 'Username', example: 'john_doe' })
  @IsString()
  username!: string;

  @ApiProperty({ description: 'Storage used in bytes', example: 104857600 })
  @IsNumber()
  storage_used!: number;

  @ApiProperty({
    description: 'Account creation timestamp',
    example: '2026-03-16T10:30:00.000Z',
  })
  @IsDate()
  created_at!: Date;

  @ApiProperty({
    description: 'Last update timestamp',
    example: '2026-03-16T10:30:00.000Z',
  })
  @IsDate()
  updated_at!: Date;
}

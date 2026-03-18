import { Controller, Get, Param, ParseIntPipe } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiParam } from '@nestjs/swagger';
import { FilesService } from './files.service';
import { StorageSummaryDto } from './dto/storage-summary.dto';

@ApiTags('storage')
@Controller('users/:userId/storage-summary')
export class StorageController {
  constructor(private readonly filesService: FilesService) {}

  @Get()
  @ApiOperation({
    summary: 'Get storage summary for a user',
    description:
      'Returns the storage usage summary including bytes used, 500 MB limit, and active file count.',
  })
  @ApiParam({ name: 'userId', description: 'User ID', example: 1 })
  @ApiResponse({
    status: 200,
    description: 'Storage summary',
    type: StorageSummaryDto,
  })
  @ApiResponse({ status: 404, description: 'User not found' })
  getSummary(@Param('userId', ParseIntPipe) userId: number) {
    return this.filesService.getStorageSummary(userId);
  }
}

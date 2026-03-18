import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UserFile } from './entities/user-file.entity';
import { FilesService } from './files.service';
import { FilesController } from './files.controller';
import { StorageController } from './storage.controller';
import { VirusScannerService } from './virus-scanner.service';
import { StorageConfigService } from './storage-config.service';

@Module({
  imports: [TypeOrmModule.forFeature([UserFile])],
  controllers: [FilesController, StorageController],
  providers: [FilesService, VirusScannerService, StorageConfigService],
})
export class FilesModule {}

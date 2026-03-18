import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { CLAMAV_HOST, CLAMAV_PORT, CLAMAV_TIMEOUT } from '../common/constants';

export interface ScanResult {
  isInfected: boolean;
  viruses?: string[];
  error?: string;
}

interface ClamScanInstance {
  isInfected(filePath: string): Promise<{
    isInfected: boolean;
    viruses: string[] | null;
  }>;
}

@Injectable()
export class VirusScannerService implements OnModuleInit {
  private readonly logger = new Logger(VirusScannerService.name);
  private clamscan: ClamScanInstance | null = null;
  private isAvailable = false;

  async onModuleInit() {
    try {
      const NodeClam = (await import('clamscan')).default;
      this.clamscan = await new NodeClam().init({
        clamdscan: {
          host: CLAMAV_HOST,
          port: CLAMAV_PORT,
          timeout: CLAMAV_TIMEOUT,
          localFallback: false,
          active: true,
        },
        preference: 'clamdscan',
      });
      this.isAvailable = true;
      this.logger.log(`ClamAV connected at ${CLAMAV_HOST}:${CLAMAV_PORT}`);
    } catch (error) {
      this.isAvailable = false;
      this.logger.warn(
        `ClamAV not available (${CLAMAV_HOST}:${CLAMAV_PORT}). ` +
          `Virus scanning disabled. Error: ${(error as Error).message}`,
      );
    }
  }

  /**
   * Scan a file for viruses using ClamAV
   * @param filePath Path to the file to scan
   * @returns Scan result with infection status
   */
  async scanFile(filePath: string): Promise<ScanResult> {
    if (!this.isAvailable || !this.clamscan) {
      this.logger.debug('ClamAV not available, skipping scan');
      return { isInfected: false };
    }

    try {
      const { isInfected, viruses } = await this.clamscan.isInfected(filePath);

      if (isInfected) {
        this.logger.warn(`Malware detected in file: ${filePath}`, {
          viruses,
        });
      }

      return {
        isInfected: !!isInfected,
        viruses: viruses || [],
      };
    } catch (error) {
      this.logger.error(`Virus scan failed for ${filePath}`, error);
      // Fail-closed: on scan error, treat as infected to prevent malicious files
      return {
        isInfected: true,
        error: (error as Error).message,
      };
    }
  }

  /**
   * Check if ClamAV is available and connected
   */
  isConnected(): boolean {
    return this.isAvailable;
  }
}

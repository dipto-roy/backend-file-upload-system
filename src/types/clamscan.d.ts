declare module 'clamscan' {
  interface ClamScanConfig {
    clamdscan?: {
      host?: string;
      port?: number;
      timeout?: number;
      localFallback?: boolean;
      active?: boolean;
    };
    preference?: string;
  }

  interface ClamScanResult {
    isInfected: boolean;
    viruses: string[] | null;
  }

  interface ClamScanInstance {
    isInfected(filePath: string): Promise<ClamScanResult>;
  }

  class NodeClam {
    init(config: ClamScanConfig): Promise<ClamScanInstance>;
  }

  export default NodeClam;
}

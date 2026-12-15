import { StorageProvider } from './StorageProvider';

// Stub for future S3/MinIO integration
// Implement using @aws-sdk/client-s3 when ready
export class S3StorageProvider implements StorageProvider {
  async upload(_file: Buffer, _path: string, _mimeType: string): Promise<string> {
    throw new Error('S3 storage not yet implemented');
  }

  async download(_path: string): Promise<Buffer> {
    throw new Error('S3 storage not yet implemented');
  }

  getUrl(_path: string): string {
    throw new Error('S3 storage not yet implemented');
  }

  async delete(_path: string): Promise<void> {
    throw new Error('S3 storage not yet implemented');
  }

  async exists(_path: string): Promise<boolean> {
    throw new Error('S3 storage not yet implemented');
  }
}

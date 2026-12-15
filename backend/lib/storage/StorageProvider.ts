export interface StorageProvider {
  upload(file: Buffer, path: string, mimeType: string): Promise<string>;
  download(path: string): Promise<Buffer>;
  getUrl(path: string): string;
  delete(path: string): Promise<void>;
  exists(path: string): Promise<boolean>;
}

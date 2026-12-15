import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { StorageProvider } from './StorageProvider';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
// UPLOADS_DIR lets production keep client documents OUTSIDE the deployed app folder,
// so a redeploy (which replaces the app files) never deletes uploaded documents.
const UPLOADS_ROOT = process.env.UPLOADS_DIR
  ? path.resolve(process.env.UPLOADS_DIR)
  : path.resolve(__dirname, '../../uploads');

/** Resolve a stored relative path inside UPLOADS_ROOT, refusing anything that escapes it. */
function resolveInside(filePath: string): string {
  const fullPath = path.resolve(UPLOADS_ROOT, filePath);
  if (fullPath !== UPLOADS_ROOT && !fullPath.startsWith(UPLOADS_ROOT + path.sep)) {
    throw new Error('Invalid storage path');
  }
  return fullPath;
}

export class LocalStorageProvider implements StorageProvider {
  async upload(file: Buffer, filePath: string, _mimeType: string): Promise<string> {
    const fullPath = resolveInside(filePath);
    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    await fs.writeFile(fullPath, file);
    return filePath;
  }

  async download(filePath: string): Promise<Buffer> {
    const fullPath = resolveInside(filePath);
    return fs.readFile(fullPath);
  }

  getUrl(filePath: string): string {
    return `/api/documents/file/${encodeURIComponent(filePath)}`;
  }

  async delete(filePath: string): Promise<void> {
    const fullPath = resolveInside(filePath);
    await fs.unlink(fullPath).catch(() => {});
  }

  async exists(filePath: string): Promise<boolean> {
    const fullPath = resolveInside(filePath);
    try {
      await fs.access(fullPath);
      return true;
    } catch {
      return false;
    }
  }
}

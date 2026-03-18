// Storage
export const STORAGE_LIMIT_BYTES =
  (parseInt(process.env.STORAGE_LIMIT_MB || '500', 10)) * 1024 * 1024;
export const HASH_PREFIX_LENGTH = 2;
export const UPLOADS_DIR = process.env.UPLOADS_DIR || 'uploads';
export const TEMP_DIR = 'temp';

// Allowed file extensions (whitelist)
export const ALLOWED_EXTENSIONS = [
  // Images
  '.jpg',
  '.jpeg',
  '.png',
  '.gif',
  '.webp',
  // Documents
  '.pdf',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  // Text
  '.txt',
  '.csv',
  '.json',
  '.xml',
  // Archives
  '.zip',
  '.tar',
  '.gz',
];

// Allowed MIME types (must match magic bytes)
export const ALLOWED_MIMETYPES = [
  // Images
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  // Documents
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  // Text (note: file-type cannot detect plain text)
  'text/plain',
  'text/csv',
  'application/json',
  'application/xml',
  'text/xml',
  // Archives
  'application/zip',
  'application/x-tar',
  'application/gzip',
];

// ClamAV configuration
export const CLAMAV_HOST = process.env.CLAMAV_HOST || 'localhost';
export const CLAMAV_PORT = parseInt(process.env.CLAMAV_PORT || '3310', 10);
export const CLAMAV_TIMEOUT = parseInt(process.env.CLAMAV_TIMEOUT || '60000', 10);

// Rate limiting
export const THROTTLE_SHORT_TTL = parseInt(process.env.THROTTLE_SHORT_TTL || '1000', 10);
export const THROTTLE_SHORT_LIMIT = parseInt(process.env.THROTTLE_SHORT_LIMIT || '10', 10);
export const THROTTLE_MEDIUM_TTL = parseInt(process.env.THROTTLE_MEDIUM_TTL || '60000', 10);
export const THROTTLE_MEDIUM_LIMIT = parseInt(process.env.THROTTLE_MEDIUM_LIMIT || '100', 10);

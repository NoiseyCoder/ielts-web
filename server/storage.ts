import multer from 'multer';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { extname, resolve } from 'node:path';
import { writeFileSync } from 'node:fs';
import { UPLOAD_DIR, uuid } from './db';

const MAX_BYTES = 8 * 1024 * 1024;
const ALLOWED_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'application/pdf',
]);
const IMAGE_OR_PDF = (mime: string) => ALLOWED_TYPES.has(mime);

export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_BYTES },
  fileFilter: (_req, file, callback) => {
    if (!IMAGE_OR_PDF(file.mimetype)) {
      callback(new Error('UNSUPPORTED_FILE'));
      return;
    }
    callback(null, true);
  },
});

export interface StoredFile {
  url: string;
  provider: 'local' | 'cloudinary' | 's3';
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

const EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'application/pdf': '.pdf',
};

async function uploadToCloudinary(file: Express.Multer.File): Promise<StoredFile> {
  const cloud = process.env.CLOUDINARY_CLOUD_NAME;
  const preset = process.env.CLOUDINARY_UPLOAD_PRESET;
  if (!cloud || !preset) throw new Error('CLOUDINARY_NOT_CONFIGURED');
  const form = new FormData();
  form.append('file', new Blob([new Uint8Array(file.buffer)], { type: file.mimetype }), file.originalname);
  form.append('upload_preset', preset);
  const response = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/auto/upload`, { method: 'POST', body: form });
  if (!response.ok) throw new Error('CLOUDINARY_UPLOAD_FAILED');
  const data = (await response.json()) as { secure_url?: string; public_id?: string };
  if (!data.secure_url) throw new Error('CLOUDINARY_UPLOAD_FAILED');
  return {
    url: data.secure_url,
    provider: 'cloudinary',
    fileName: file.originalname,
    mimeType: file.mimetype,
    sizeBytes: file.size,
  };
}

function extensionFor(file: Express.Multer.File) {
  return extname(file.originalname).toLowerCase() || EXT[file.mimetype] || '';
}

async function uploadToS3(file: Express.Multer.File): Promise<StoredFile> {
  const endpoint = process.env.S3_ENDPOINT;
  const bucket = process.env.S3_BUCKET;
  const accessKeyId = process.env.S3_ACCESS_KEY_ID;
  const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY;
  if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) throw new Error('S3_NOT_CONFIGURED');
  const client = new S3Client({
    region: process.env.S3_REGION || 'us-east-1',
    endpoint,
    forcePathStyle: true,
    credentials: { accessKeyId, secretAccessKey },
  });
  const key = `${uuid()}${extensionFor(file)}`;
  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: file.buffer,
      ContentType: file.mimetype,
    }),
  );
  const base = (process.env.S3_PUBLIC_URL || `${endpoint.replace(/\/$/, '')}/${bucket}`).replace(/\/$/, '');
  return {
    url: `${base}/${key}`,
    provider: 's3',
    fileName: file.originalname,
    mimeType: file.mimetype,
    sizeBytes: file.size,
  };
}

export async function putFile(file: Express.Multer.File): Promise<StoredFile> {
  if (process.env.S3_ENDPOINT && process.env.S3_BUCKET && process.env.S3_ACCESS_KEY_ID && process.env.S3_SECRET_ACCESS_KEY) {
    return uploadToS3(file);
  }
  if (process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_UPLOAD_PRESET) {
    return uploadToCloudinary(file);
  }
  const name = `${uuid()}${extensionFor(file)}`;
  writeFileSync(resolve(UPLOAD_DIR, name), file.buffer);
  return {
    url: `/uploads/${name}`,
    provider: 'local',
    fileName: file.originalname,
    mimeType: file.mimetype,
    sizeBytes: file.size,
  };
}

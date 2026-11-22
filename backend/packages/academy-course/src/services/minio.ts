// ============================================================================
// Topnet Solutions Academy — MinIO Object Storage Service
// Manages: video uploads, thumbnails, documents, certificates
// ============================================================================
import { Client as MinioClient } from 'minio';

// ---------------------------------------------------------------------------
// Buckets
// ---------------------------------------------------------------------------
export const BUCKETS = {
  VIDEOS: 'academy-videos',
  THUMBNAILS: 'academy-thumbnails',
  DOCUMENTS: 'academy-documents',
} as const;

type BucketName = (typeof BUCKETS)[keyof typeof BUCKETS];

// ---------------------------------------------------------------------------
// Singleton client
// ---------------------------------------------------------------------------
let client: MinioClient | null = null;

function getClient(): MinioClient {
  if (!client) {
    client = new MinioClient({
      endPoint: process.env.MINIO_ENDPOINT || 'localhost',
      port: parseInt(process.env.MINIO_PORT || '9000', 10),
      useSSL: process.env.MINIO_USE_SSL === 'true',
      accessKey: process.env.MINIO_ACCESS_KEY || 'academy_minio',
      secretKey: process.env.MINIO_SECRET_KEY || 'academy_minio_secret',
    });
  }
  return client;
}

// ---------------------------------------------------------------------------
// Ensure buckets exist on startup
// ---------------------------------------------------------------------------
export async function initBuckets(): Promise<void> {
  const mc = getClient();
  for (const bucket of Object.values(BUCKETS)) {
    const exists = await mc.bucketExists(bucket);
    if (!exists) {
      await mc.makeBucket(bucket, '');
      console.log(`[MinIO] Created bucket: ${bucket}`);
    }
    // Objects are served to browsers through Traefik (/storage) — anonymous
    // GetObject only, no listing. Keys are random UUIDs.
    await mc.setBucketPolicy(bucket, JSON.stringify({
      Version: '2012-10-17',
      Statement: [{
        Effect: 'Allow',
        Principal: { AWS: ['*'] },
        Action: ['s3:GetObject'],
        Resource: [`arn:aws:s3:::${bucket}/*`],
      }],
    }));
  }
}

// ---------------------------------------------------------------------------
// Upload a file buffer
// ---------------------------------------------------------------------------
export async function uploadFile(
  bucket: BucketName,
  key: string,
  buffer: Buffer,
  contentType: string,
): Promise<string> {
  const mc = getClient();
  await mc.putObject(bucket, key, buffer, buffer.length, {
    'Content-Type': contentType,
  });
  return publicUrl(bucket, key);
}

// ---------------------------------------------------------------------------
// Browser-facing URL (Traefik routes /storage/<bucket>/<key> to MinIO)
// ---------------------------------------------------------------------------
export function publicUrl(bucket: string, key: string): string {
  const base = (process.env.STORAGE_PUBLIC_URL || '/storage').replace(/\/$/, '');
  return `${base}/${bucket}/${key}`;
}

// ---------------------------------------------------------------------------
// Get a pre-signed download URL
// ---------------------------------------------------------------------------
export async function getSignedUrl(
  bucket: BucketName,
  key: string,
  expirySeconds = 3600,
): Promise<string> {
  const mc = getClient();
  return mc.presignedGetObject(bucket, key, expirySeconds);
}

// ---------------------------------------------------------------------------
// Delete a file
// ---------------------------------------------------------------------------
export async function deleteFile(
  bucket: BucketName,
  key: string,
): Promise<void> {
  const mc = getClient();
  await mc.removeObject(bucket, key);
}

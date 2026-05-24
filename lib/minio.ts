import * as Minio from 'minio';

const minioEndpoint = process.env.MINIO_ENDPOINT || '149.102.155.247';
const minioPort = parseInt(process.env.MINIO_PORT || '9000');
const minioUseSSL = process.env.MINIO_USE_SSL === 'true';
const minioAccessKey = process.env.MINIO_ACCESS_KEY || 'admin';
const minioSecretKey = process.env.MINIO_SECRET_KEY || 'G1veMePass2026';

const BUCKET_NAME = 'sckuppa-notes';

console.log(`📦 Connecting to MinIO Client at ${minioEndpoint}:${minioPort} (SSL: ${minioUseSSL})...`);

export const minioClient = new Minio.Client({
  endPoint: minioEndpoint,
  port: minioPort,
  useSSL: minioUseSSL,
  accessKey: minioAccessKey,
  secretKey: minioSecretKey,
});

// Automatically ensure the script notes bucket is provisioned
let isBucketVerified = false;

async function ensureBucketExists() {
  if (isBucketVerified) return;
  try {
    const exists = await minioClient.bucketExists(BUCKET_NAME);
    if (!exists) {
      await minioClient.makeBucket(BUCKET_NAME, 'us-east-1');
      console.log(`✅ Created new MinIO Bucket: "${BUCKET_NAME}"`);
    } else {
      console.log(`✅ Verified MinIO Bucket exists: "${BUCKET_NAME}"`);
    }
    isBucketVerified = true;
  } catch (error) {
    console.error(`❌ Failed to verify/create MinIO Bucket "${BUCKET_NAME}":`, error);
  }
}

/**
 * Uploads a compiled transcript string to Sckuppa's MinIO storage server.
 * @returns The presigned secure download URL for the text file.
 */
export async function uploadTranscriptToMinio(roomName: string, transcriptText: string): Promise<string | null> {
  try {
    await ensureBucketExists();

    const fileName = `${roomName}.txt`;
    const buffer = Buffer.from(transcriptText, 'utf-8');

    console.log(`📤 Uploading transcript file "${fileName}" to MinIO...`);
    
    await minioClient.putObject(BUCKET_NAME, fileName, buffer, buffer.length, {
      'Content-Type': 'text/plain',
    });

    console.log(`✅ Upload complete. Generating presigned download link...`);

    // Generate a secure download link valid for 7 days (604800 seconds)
    const downloadUrl = await minioClient.presignedGetObject(BUCKET_NAME, fileName, 604800);
    return downloadUrl;
  } catch (error) {
    console.error('❌ MinIO upload operation failed:', error);
    return null;
  }
}

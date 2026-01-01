const { S3Client } = require("@aws-sdk/client-s3");

function createS3Client() {
  const endpoint = process.env.S3_ENDPOINT;
  if (!endpoint) throw new Error("Missing S3_ENDPOINT (S3-compatible endpoint: R2/GCS/S3/MinIO)");

  const accessKeyId = process.env.S3_ACCESS_KEY_ID;
  const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY;
  if (!accessKeyId || !secretAccessKey) throw new Error("Missing S3_ACCESS_KEY_ID / S3_SECRET_ACCESS_KEY");

  return new S3Client({
    region: process.env.S3_REGION || "auto",
    endpoint,
    forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true", // true for MinIO, usually false for R2
    credentials: { accessKeyId, secretAccessKey },
  });
}

module.exports = { createS3Client };

const { GoogleAuth } = require("google-auth-library");
const { Storage } = require("@google-cloud/storage");
const { getConfig } = require("./config");

const EXCEL_MIME_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

async function getAccessToken() {
  const auth = new GoogleAuth({
    scopes: [
      "https://www.googleapis.com/auth/drive.readonly",
      "https://www.googleapis.com/auth/devstorage.read_write",
    ],
  });
  const client = await auth.getClient();
  const response = await client.getAccessToken();
  const token = typeof response === "string" ? response : response && response.token;
  if (!token) throw new Error("Failed to obtain Google access token.");
  return token;
}

async function exportSpreadsheetAsExcel({ spreadsheetId, accessToken }) {
  const exportUrl = new URL(`https://www.googleapis.com/drive/v3/files/${spreadsheetId}/export`);
  exportUrl.searchParams.set("mimeType", EXCEL_MIME_TYPE);

  const response = await fetch(exportUrl, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Drive export failed: ${response.status} ${body}`);
  }

  return Buffer.from(await response.arrayBuffer());
}

async function uploadToGcs({ bucketName, objectName, content }) {
  const storage = new Storage();
  const file = storage.bucket(bucketName).file(objectName);
  await file.save(content, {
    resumable: false,
    contentType: EXCEL_MIME_TYPE,
    metadata: {
      cacheControl: "no-cache",
    },
  });
}

async function main() {
  const config = getConfig();
  if (!config.spreadsheetId) throw new Error("SPREADSHEET_ID is required.");
  if (!config.gcsBucket) throw new Error("GCS_BUCKET is required.");
  if (!config.gcsObject) throw new Error("GCS_OBJECT is required.");

  const accessToken = await getAccessToken();
  const content = await exportSpreadsheetAsExcel({
    spreadsheetId: config.spreadsheetId,
    accessToken,
  });
  await uploadToGcs({
    bucketName: config.gcsBucket,
    objectName: config.gcsObject,
    content,
  });

  console.log(`Exported spreadsheet ${config.spreadsheetId} to gs://${config.gcsBucket}/${config.gcsObject} (${content.length} bytes)`);
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}

module.exports = {
  exportSpreadsheetAsExcel,
  uploadToGcs,
};

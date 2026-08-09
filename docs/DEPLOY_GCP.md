# GCP Deploy

## Intended Flow

```text
Google Sheets
  管理者が登板予定を更新

Cloud Scheduler
  毎朝Cloud Run Job exporterを起動

Cloud Run Job exporter
  Google SheetsをExcel形式でexportしてGCSへ保存

Cloud Storage
  lineup/lineup.xlsx

Cloud Scheduler
  毎週火曜・土曜の指定時刻にCloud Run Jobを起動

Cloud Run Job
  Excelを読む
  対象日のレコードを探す
  Discordへ投稿
```

## Environment Variables

Cloud Run Jobに設定します。

```text
DISCORD_TOKEN=<bot-token>
DISCORD_CHANNEL_ID=<channel-id>
TIMEZONE=Asia/Tokyo
LINEUP_SOURCE=gcs
GCS_BUCKET=<bucket-name>
GCS_OBJECT=lineup/lineup.xlsx
SCHEDULE_SHEET=schedule
MASTER_SHEET=master
DRY_RUN=false
```

`TARGET_DATE` は通常設定しません。Cloud Run Job実行日のAsia/Tokyo日付を使います。
テスト時だけ `TARGET_DATE=YYYY-MM-DD` を指定します。

## Build and Deploy

```powershell
gcloud run jobs deploy mahjong-lineup-notifier `
  --source . `
  --region <region> `
  --set-env-vars "TIMEZONE=Asia/Tokyo,LINEUP_SOURCE=gcs,GCS_BUCKET=<bucket-name>,GCS_OBJECT=lineup/lineup.xlsx,SCHEDULE_SHEET=schedule,MASTER_SHEET=master,DRY_RUN=false" `
  --set-secrets "DISCORD_TOKEN=<discord-token-secret>:latest" `
  --set-env-vars "DISCORD_CHANNEL_ID=<channel-id>"
```

実行テスト:

```powershell
gcloud run jobs execute mahjong-lineup-notifier `
  --region <region> `
  --wait
```

## Cloud Scheduler

毎週火曜・土曜の指定時刻に起動します。

例: 毎週火曜・土曜の18:00 JST

```text
0 18 * * 2,6
```

Cloud SchedulerからCloud Run Jobを起動する場合、HTTPターゲットでCloud Run Jobs APIを呼びます。

```text
POST https://<region>-run.googleapis.com/apis/run.googleapis.com/v1/namespaces/<project-id>/jobs/mahjong-lineup-notifier:run
```

認証はOAuthを使い、Cloud SchedulerのサービスアカウントにCloud Run Job実行権限を付与します。

## Google Sheets to GCS

Google Sheetsを毎日GCSへコピーする処理は、Apps ScriptではなくCloud Run Jobとして運用することを推奨します。
これにより、個人GoogleアカウントのOAuth再認可に依存しない構成にできます。

Exporter job environment variables:

```text
SPREADSHEET_ID=<spreadsheet-id>
GCS_BUCKET=<bucket-name>
GCS_OBJECT=lineup/lineup.xlsx
```

Deploy:

```powershell
gcloud run jobs deploy mahjong-lineup-exporter `
  --source . `
  --region <region> `
  --command node `
  --args src/export-lineup.js `
  --set-env-vars "SPREADSHEET_ID=<spreadsheet-id>,GCS_BUCKET=<bucket-name>,GCS_OBJECT=lineup/lineup.xlsx"
```

Manual test:

```powershell
gcloud run jobs execute mahjong-lineup-exporter `
  --region <region> `
  --wait
```

Daily scheduler example:

```powershell
gcloud scheduler jobs create http mahjong-lineup-exporter-schedule `
  --location <region> `
  --schedule "0 8 * * *" `
  --time-zone "Asia/Tokyo" `
  --uri "https://<region>-run.googleapis.com/apis/run.googleapis.com/v1/namespaces/<project-id>/jobs/mahjong-lineup-exporter:run" `
  --http-method POST `
  --headers "Content-Type=application/json" `
  --message-body "{}" `
  --oauth-service-account-email "<scheduler-service-account>" `
  --oauth-token-scope "https://www.googleapis.com/auth/cloud-platform"
```

Share the source Google Sheet with the Cloud Run Job service account as a viewer.

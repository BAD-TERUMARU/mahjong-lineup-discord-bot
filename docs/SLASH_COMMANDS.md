# Slash Commands

`/touban` コマンドで登板予定を確認するCloud Run Serviceです。

## Commands

```text
/touban today
/touban next
/touban date date:2026-07-21
/touban player user:@Player
/touban me
/touban week
/touban reload
/touban missing-id
/touban validate
/touban help
```

通常は自分だけに表示されます。チャンネルに公開したい場合は `share:true` を付けます。

```text
/touban today share:true
/touban next share:true
/touban date date:2026-07-21 share:true
/touban player user:@Player share:true
/touban me share:true
/touban week share:true
```

## Architecture

```text
Discord Slash Command
  ↓ HTTPS POST
Cloud Run Service /interactions
  ↓
GCS lineup.xlsx
  ↓
Discord response
```

定時通知はCloud Run Job、コマンド応答はCloud Run Serviceで分けます。

## Required Discord Settings

Developer Portalで以下を確認します。

### Public Key

```text
General Information -> Public Key
```

Cloud Run Serviceの環境変数に設定します。

```text
DISCORD_PUBLIC_KEY=<public-key>
DISCORD_APPLICATION_ID=<application-id>
```

### Interaction Endpoint URL

Cloud Run Serviceをデプロイした後、Developer Portalに設定します。

```text
https://<cloud-run-service-url>/interactions
```

### Install Scope

Slash Commandをサーバーで使うには、Bot招待URLに以下のscopeが必要です。

```text
bot
applications.commands
```

既に `bot` のみで招待済みの場合、`applications.commands` を含むURLで管理者に再認可してもらいます。

## Deploy Cloud Run Service

`lineup-notifier-bot` ディレクトリで実行します。

```cmd
gcloud run deploy mahjong-lineup-commands --source . --region <region> --allow-unauthenticated --command node --args src/interactions-server.js --set-env-vars "TIMEZONE=Asia/Tokyo,LINEUP_SOURCE=gcs,GCS_BUCKET=<bucket-name>,GCS_OBJECT=touban/lineup.xlsx,SCHEDULE_SHEET=schedule,MASTER_SHEET=master,DISCORD_APPLICATION_ID=<application-id>,DISCORD_PUBLIC_KEY=<public-key>"
```

デプロイ後、URLを確認します。

```cmd
gcloud run services describe mahjong-lineup-commands --region <region> --format="value(status.url)"
```

Developer PortalのInteraction Endpoint URLに以下を設定します。

```text
<service-url>/interactions
```

## Register Commands

まず `.env` または環境変数に以下を設定します。

```text
DISCORD_TOKEN=<bot-token>
DISCORD_APPLICATION_ID=<application-id>
DISCORD_GUILD_ID=<server-id>
```

ローカルから登録します。

```cmd
npm run register-commands
```

`DISCORD_GUILD_ID` を指定すると、そのサーバーだけに即時反映されます。
本番ではまずGuild commandとして登録するのが安全です。

## Service Environment Variables

```text
TIMEZONE=Asia/Tokyo
LINEUP_SOURCE=gcs
GCS_BUCKET=<bucket-name>
GCS_OBJECT=touban/lineup.xlsx
SCHEDULE_SHEET=schedule
MASTER_SHEET=master
DISCORD_APPLICATION_ID=<application-id>
DISCORD_PUBLIC_KEY=<public-key>
```

Cloud Run ServiceはDiscordから呼ばれるため、`DISCORD_TOKEN` は不要です。
コマンド登録時だけローカルで `DISCORD_TOKEN` を使います。

## Notes

- `/touban today`: 今日の予定。対象日の行がなければ抜け番と表示。
- `/touban next`: 今日以降で最も近い予定。
- `/touban date`: 指定日の予定。
- `/touban player`: 指定ユーザーの今日以降の登板予定。
- `/touban me`: 自分の今日以降の登板予定。
- `/touban week`: 今後7日間の登板予定。
- `/touban reload`: lineup.xlsxの読み込み状況。
- `/touban missing-id`: Discord ID未設定の登板者。
- `/touban validate`: schedule/masterの検証。
- `/touban help`: コマンドの使い方。
- `share:true`: 結果をチャンネルに公開。
- コマンド応答では抜け番でも `@channel` は付けません。

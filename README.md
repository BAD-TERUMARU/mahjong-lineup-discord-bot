# Mahjong Lineup Discord Bot

Discord bot for announcing mahjong team lineups from a Google Sheets schedule.

The project is designed for low-maintenance operation on Google Cloud:

```text
Google Sheets
  -> Cloud Run Job exporter
  -> Cloud Storage lineup.xlsx
  -> Cloud Run Job notifier
  -> Discord channel
```

It also provides Discord slash commands for checking upcoming lineups.

## Features

- Scheduled Discord lineup announcements
- Google Sheets to Cloud Storage Excel export
- Slash commands for lineup lookup
- Support for multiple rounds on the same day
- Shared opponent display when opponents are the same across rounds
- Dry-run mode for local verification
- Validation commands for missing Discord IDs and schedule data issues

## Slash Commands

The bot registers one root command: `/touban`.

Available subcommands:

- `/touban today`
- `/touban next`
- `/touban date date:YYYY-MM-DD`
- `/touban player user:@user`
- `/touban me`
- `/touban week`
- `/touban reload`
- `/touban missing-id`
- `/touban validate`
- `/touban help`

Commands that return lineup information support `share:true`.
Without `share:true`, responses are shown only to the user who ran the command.

## Workbook Format

The workbook must contain two sheets.

### `schedule`

| Column | Required | Description |
| --- | --- | --- |
| `date` | yes | Match date, for example `2026-08-11` |
| `weekday` | no | Weekday label, for example `Tue` or `火` |
| `round` | no | Round number |
| `opponent_1` | no | Opponent team |
| `opponent_2` | no | Opponent team |
| `opponent_3` | no | Opponent team |
| `player` | yes | Player name. Must match `master.player` |
| `note` | no | Optional note shown under the round |

### `master`

| Column | Required | Description |
| --- | --- | --- |
| `player` | yes | Player name |
| `discord_user_id` | yes | Discord user ID used for mentions |

## Example Notification

```text
【登板予定】2026-08-11(火)

対戦相手: Team A / Team B / Team C

■ 第1試合
登板者: <@111111111111111111>
Opening match. Have fun!

■ 第2試合
登板者: <@222222222222222222>
Good luck!
```

If there is no schedule row for the target date, the notifier sends a bye message.

## Local Setup

```powershell
npm install
copy .env.example .env
```

Edit `.env` for your environment.

For local dry-run with a local workbook:

```text
DRY_RUN=true
LINEUP_SOURCE=local
LINEUP_LOCAL_PATH=./samples/lineup.sample.xlsx
TARGET_DATE=2026-08-11
```

Run:

```powershell
npm run notify
```

## Environment Variables

### Discord

- `DISCORD_TOKEN`
- `DISCORD_CHANNEL_ID`
- `DISCORD_APPLICATION_ID`
- `DISCORD_GUILD_ID`
- `DISCORD_PUBLIC_KEY`
- `COMMAND_CHANNEL_IDS`

### Schedule and workbook

- `TIMEZONE`
- `TARGET_DATE`
- `LINEUP_SOURCE`
- `LINEUP_LOCAL_PATH`
- `GCS_BUCKET`
- `GCS_OBJECT`
- `SPREADSHEET_ID`
- `SCHEDULE_SHEET`
- `MASTER_SHEET`
- `DRY_RUN`

## Scripts

```powershell
npm run notify
npm run export-lineup
npm run serve
npm run register-commands
npm run check
```

## Google Cloud Deployment

This project usually runs as three Google Cloud components:

- Cloud Run Job for exporting Google Sheets to Cloud Storage
- Cloud Run Job for posting scheduled Discord notifications
- Cloud Run Service for Discord slash-command interactions

Recommended schedules:

- Exporter: every day before the notification job
- Notifier: match days only

Use a Google Cloud service account for production operation. Share the source Google Sheet with that service account as a viewer. This avoids Google Apps Script personal OAuth reauthorization issues.

## Security Notes

Do not commit:

- `.env`
- Discord bot tokens
- Real Discord server, channel, or user IDs
- Real Google Cloud project IDs
- Real Google Spreadsheet IDs
- Real Cloud Storage bucket names
- Production handoff notes

Use `.env.example` and sample data for public repositories.


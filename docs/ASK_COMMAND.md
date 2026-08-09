# /ask command

`/ask` searches recent messages in explicitly allowed Discord channels. It uses no generative AI API and does not persist message contents.

## Environment variables

```text
ASK_CHANNEL_IDS=123456789012345678,234567890123456789
ASK_MESSAGES_PER_CHANNEL=50
ASK_RESULT_LIMIT=3
```

The Cloud Run service also needs `DISCORD_TOKEN` from Secret Manager. The bot needs `View Channel` and `Read Message History` in every allowed channel.

Keep private channels out of `ASK_CHANNEL_IDS` unless every `/ask` user may search them. Results are ephemeral and always link to original messages.

Run `npm run register-commands` after deployment configuration is ready. This keeps `/touban` and adds `/ask`.

Current limitations: recent text messages only; no attachments, images, voice content, or generated answers.

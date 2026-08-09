async function postDiscordMessage(config, content) {
  if (config.dryRun) {
    console.log(content);
    return { dryRun: true };
  }

  if (!config.discordToken || !config.discordChannelId) {
    throw new Error("DISCORD_TOKEN and DISCORD_CHANNEL_ID are required when DRY_RUN is not true.");
  }

  const response = await fetch(`https://discord.com/api/v10/channels/${config.discordChannelId}/messages`, {
    method: "POST",
    headers: {
      authorization: `Bot ${config.discordToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      content,
      allowed_mentions: {
        parse: ["users", "everyone"],
      },
    }),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Discord post failed: ${response.status} ${response.statusText} ${text}`);
  }

  return response.json();
}

module.exports = {
  postDiscordMessage,
};


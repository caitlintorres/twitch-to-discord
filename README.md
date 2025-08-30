# Twitch to Discord Stream Alerts

A small Node.js app that listens for Twitch `stream.online` /
`stream.offline` events and posts alerts into a Discord channel via
webhook.

## Features

-   Subscribes to Twitch EventSub webhooks (`stream.online`,
    `stream.offline`)
-   Verifies Twitch signatures (HMAC-SHA256)
-   Posts formatted messages into your Discord server via webhook
-   Built with **Node.js + Express**

## Prerequisites

-   [Twitch Developer Application](https://dev.twitch.tv/console/apps)
    (get Client ID + Secret)
-   [Discord
    Webhook](https://support.discord.com/hc/en-us/articles/228383668-Intro-to-Webhooks)
-   Node.js 18+
-   A way to expose your local server to the internet
    (e.g. [ngrok](https://ngrok.com))

## Setup

1.  Clone this repository and install dependencies:

    ``` bash
    npm install
    ```

2.  Create a `.env` file:

        PORT=3000
        PUBLIC_URL=https://YOUR-PUBLIC-URL/twitch/eventsub

        # Twitch
        TWITCH_CLIENT_ID=xxxxxxxxxxxx
        TWITCH_CLIENT_SECRET=xxxxxxxxxxxx
        TWITCH_WEBHOOK_SECRET=a-long-random-string
        TWITCH_STREAMER_LOGIN=friend_twitch_username

        # Discord
        DISCORD_WEBHOOK_URL=https://discord.com/api/webhooks/XXXXXXXX/XXXXXXXX

3.  Run the server:

    ``` bash
    node index.js
    ```

4.  Use ngrok (or another tunneling service) to expose your local port:

    ``` bash
    ngrok http 3000
    ```

    Update `PUBLIC_URL` in `.env` with the HTTPS ngrok URL +
    `/twitch/eventsub`, then restart the app.

5.  Check logs --- you should see EventSub subscription success.

## How it Works

-   On startup, the server registers Twitch EventSub subscriptions for
    your friend's channel.
-   Twitch sends a **verification challenge** --- server responds with
    the token.
-   When your friend goes live/offline, Twitch sends signed POSTs ---
    verified and relayed to Discord webhook.

## Deploy

-   Deploy to any HTTPS host (Railway, Render, Fly.io, VPS with SSL).
-   Ensure environment variables are set.

## References

-   [Twitch EventSub Docs](https://dev.twitch.tv/docs/eventsub/)
-   [Twitch API Reference](https://dev.twitch.tv/docs/api/reference)
-   [Discord Webhook
    Docs](https://discord.com/developers/docs/resources/webhook)

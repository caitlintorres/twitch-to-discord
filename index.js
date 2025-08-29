import express from "express";
import crypto from "crypto";
import axios from "axios";
import dotenv from "dotenv";

dotenv.config();
const app = express();

// We need the raw body to verify Twitch's HMAC
app.use("/twitch/eventsub", express.raw({ type: "*/*" }));

const {
  PORT = 3000,
  PUBLIC_URL,
  TWITCH_CLIENT_ID,
  TWITCH_CLIENT_SECRET,
  TWITCH_WEBHOOK_SECRET,
  TWITCH_STREAMER_LOGIN,
  DISCORD_WEBHOOK_URL,
} = process.env;

let appAccessToken = null;
let appAccessTokenExpiresAt = 0;

// -------- Twitch helpers --------
async function getAppToken() {
  const now = Date.now() / 1000;
  if (appAccessToken && now < appAccessTokenExpiresAt - 60) return appAccessToken;

  const { data } = await axios.post(
    "https://id.twitch.tv/oauth2/token",
    null,
    {
      params: {
        client_id: TWITCH_CLIENT_ID,
        client_secret: TWITCH_CLIENT_SECRET,
        grant_type: "client_credentials",
      },
    }
  );
  appAccessToken = data.access_token;
  appAccessTokenExpiresAt = (Date.now() / 1000) + data.expires_in;
  return appAccessToken;
}

async function twitchRequest(method, url, body) {
  const token = await getAppToken();
  return axios({
    method,
    url,
    data: body,
    headers: {
      "Client-ID": TWITCH_CLIENT_ID,
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
  });
}

async function getUser(login) {
  const { data } = await twitchRequest(
    "GET",
    `https://api.twitch.tv/helix/users?login=${encodeURIComponent(login)}`
  );
  return data.data[0]; // { id, login, display_name, ... }
}

async function subscribeToEventSub(broadcasterUserId) {
  const transports = {
    method: "webhook",
    callback: PUBLIC_URL,
    secret: TWITCH_WEBHOOK_SECRET,
  };

  const types = [
    { type: "stream.online", version: "1" },
    { type: "stream.offline", version: "1" },
  ];

  for (const t of types) {
    await twitchRequest(
      "POST",
      "https://api.twitch.tv/helix/eventsub/subscriptions",
      {
        type: t.type,
        version: t.version,
        condition: { broadcaster_user_id: broadcasterUserId },
        transport: transports,
      }
    );
  }
}

// -------- Discord helper --------
async function sendDiscord(message, embed) {
  await axios.post(DISCORD_WEBHOOK_URL, {
    content: message,
    embeds: embed ? [embed] : undefined,
  });
}

// -------- Verify Twitch signature --------
function verifySignature(req) {
  const msgId = req.header("Twitch-Eventsub-Message-Id");
  const timestamp = req.header("Twitch-Eventsub-Message-Timestamp");
  const theirSig = req.header("Twitch-Eventsub-Message-Signature"); // e.g. "sha256=abcd..."
  const body = req.body; // Buffer (raw)

  const hmac = crypto.createHmac("sha256", TWITCH_WEBHOOK_SECRET);
  hmac.update(msgId + timestamp + body);
  const expected = "sha256=" + hmac.digest("hex");

  // time-safe compare
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(theirSig));
}

// -------- EventSub webhook endpoint --------
app.post("/twitch/eventsub", async (req, res) => {
  // Handle verification (challenge)
  const msgType = req.header("Twitch-Eventsub-Message-Type");
  const json = JSON.parse(req.body.toString("utf8"));

  if (msgType === "webhook_callback_verification") {
    // Respond with the challenge as plain text
    return res.status(200).send(json.challenge);
  }

  // Verify signatures for notifications
  try {
    if (!verifySignature(req)) {
      return res.status(403).send("Invalid signature");
    }
  } catch {
    return res.status(400).send("Bad signature handling");
  }

  if (msgType === "notification") {
    const { subscription, event } = json;

    if (subscription.type === "stream.online") {
      const url = `https://twitch.tv/${event.broadcaster_user_login}`;
      const started = new Date(event.started_at).toLocaleString();
      await sendDiscord(
        `🔴 **${event.broadcaster_user_name}** is **LIVE**! Come hang out → ${url}`,
        {
          title: `${event.broadcaster_user_name} is live`,
          url,
          description: `Started at: ${started}`,
        }
      );
    } else if (subscription.type === "stream.offline") {
      await sendDiscord(`⚫ ${event.broadcaster_user_name} just went offline.`);
    }

    return res.sendStatus(200);
  }

  // Revocations, pings, etc.
  return res.sendStatus(200);
});

// -------- Boot --------
app.listen(PORT, async () => {
  console.log(`Listening on :${PORT}`);

  try {
    const user = await getUser(TWITCH_STREAMER_LOGIN);
    if (!user) {
      console.error("Streamer not found. Check TWITCH_STREAMER_LOGIN.");
      return;
    }
    await subscribeToEventSub(user.id);
    console.log("EventSub subscriptions created for", user.login);
    console.log("Callback:", PUBLIC_URL);
  } catch (e) {
    console.error("Startup error:", e?.response?.data ?? e.message);
  }
});

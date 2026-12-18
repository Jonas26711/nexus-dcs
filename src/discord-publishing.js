/* NEXUS DCS — Discord publishing API routes
 *
 * Integrate into the existing Express API on the gaming PC:
 *   const registerDiscordPublishingRoutes = require("./discord-publishing");
 *   registerDiscordPublishingRoutes(app, discordClient, process.env.NEXUS_ADMIN_KEY);
 *
 * Required environment variable: NEXUS_ADMIN_KEY (keep it in .env; never commit it).
 * Requires discord.js v14 and an already logged-in Discord client.
 */
const crypto = require("node:crypto");
const { EmbedBuilder } = require("discord.js");

const CHANNELS = Object.freeze({
  frequencies: "1583204101880160347",
  missionInfo: "1583203742239555746",
  registration: "1583201352828588132",
  status: "1583201933571915888"
});

function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || !a || !b) return false;
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function clean(value, max = 3900) {
  return String(value ?? "").replace(/\u0000/g, "").slice(0, max);
}

function buildMissionEmbed(payload) {
  const mission = payload.mission || {};
  const sheet = payload.sheet || {};
  const title = clean(sheet.title || mission.title || "Mission Information", 240);
  const embed = new EmbedBuilder()
    .setColor(0xa4b99e)
    .setTitle(title)
    .setDescription(clean(sheet.briefingText || "No mission briefing supplied.", 3900))
    .addFields(
      { name: "Theatre", value: clean(sheet.theatre || mission.theatre || "—", 200), inline: true },
      { name: "Date", value: clean(sheet.scheduledDate || "—", 100), inline: true },
      { name: "Mission time", value: clean(sheet.scheduledTime || "—", 100), inline: true }
    )
    .setFooter({ text: "NEXUS DCS · MISSION INFORMATION" });
  const forces = sheet.forceSummary;
  if (forces) embed.addFields({ name: "Force overview", value: clean(forces, 1000), inline: false });
  return embed;
}

function buildFrequencyEmbed(frequencies, mission) {
  const rows = Array.isArray(frequencies) ? frequencies : [];
  const description = rows.length
    ? rows.slice(0, 40).map(row => {
        const name = clean(row.callsign || row.groupName || "Unassigned", 70);
        const freq = clean(row.frequency || "—", 30);
        const unit = clean(row.unit || "MHz", 10);
        const mode = clean(row.mode || "—", 20);
        const tacan = row.tacan ? " · TACAN " + clean(row.tacan, 30) : "";
        const link = row.connectedTo ? " · " + clean(row.connectedTo, 60) : "";
        return "**" + name + "** — " + freq + " " + unit + " · " + mode + tacan + link;
      }).join("\n")
    : "No frequencies have been added to this mission.";
  return new EmbedBuilder()
    .setColor(0xa4b99e)
    .setTitle("Frequency List")
    .setDescription(clean(description, 3900))
    .addFields({ name: "Operation", value: clean(mission.title || "NEXUS DCS Operation", 200) })
    .setFooter({ text: "NEXUS DCS · FREQUENCY LIST" });
}

async function publishStatus(client, status, missionTitle) {
  const channel = await client.channels.fetch(CHANNELS.status);
  if (!channel || !channel.isTextBased()) throw new Error("Operation Status channel is unavailable.");
  const embed = new EmbedBuilder()
    .setColor(status === "ACTIVE" ? 0x7aa77b : 0xa4b99e)
    .setTitle("OPERATION STATUS")
    .setDescription("**" + status + "**")
    .addFields({ name: "Mission", value: clean(missionTitle || "NEXUS DCS Operation", 200) })
    .setFooter({ text: "NEXUS_OPERATION_STATUS" })
    .setTimestamp();
  const recent = await channel.messages.fetch({ limit: 25 });
  const previous = recent.find(message =>
    message.author?.id === client.user.id &&
    message.embeds?.some(item => item.footer?.text === "NEXUS_OPERATION_STATUS")
  );
  if (previous) return previous.edit({ embeds: [embed] });
  return channel.send({ embeds: [embed] });
}

module.exports = function registerDiscordPublishingRoutes(app, client, adminKey) {
  if (!app || typeof app.post !== "function") throw new Error("An Express app is required.");
  if (!client || !adminKey) throw new Error("A Discord client and NEXUS_ADMIN_KEY are required.");

  const authorize = (req, res, next) => {
    if (!safeEqual(req.get("X-NEXUS-Admin-Key"), adminKey)) {
      return res.status(401).json({ error: "Unauthorized." });
    }
    next();
  };

  app.post("/api/discord/publish-info-sheet", authorize, async (req, res) => {
    try {
      const payload = req.body || {};
      if (!payload.sheet || !payload.mission) {
        return res.status(400).json({ error: "Mission and information sheet data are required." });
      }
      const missionChannel = await client.channels.fetch(CHANNELS.missionInfo);
      const frequencyChannel = await client.channels.fetch(CHANNELS.frequencies);
      if (!missionChannel?.isTextBased() || !frequencyChannel?.isTextBased()) {
        throw new Error("One or more configured Discord channels are unavailable.");
      }
      await missionChannel.send({ embeds: [buildMissionEmbed(payload)] });
      await frequencyChannel.send({ embeds: [buildFrequencyEmbed(payload.frequencies, payload.mission)] });
      await publishStatus(client, "REGISTRATION", payload.mission.title);
      return res.json({ ok: true, message: "Mission sheet and frequencies published. Operation status is REGISTRATION." });
    } catch (error) {
      console.error("[NEXUS Discord publish]", error);
      return res.status(502).json({ error: error.message || "Discord publishing failed." });
    }
  });

  app.post("/api/discord/operation-status", authorize, async (req, res) => {
    try {
      const status = clean(req.body?.status || "", 30).toUpperCase();
      const allowed = ["PLANNED", "REGISTRATION", "ACTIVE", "COMPLETE"];
      if (!allowed.includes(status)) return res.status(400).json({ error: "Invalid operation status." });
      await publishStatus(client, status, req.body?.missionTitle);
      return res.json({ ok: true, message: "Operation status updated to " + status + "." });
    } catch (error) {
      console.error("[NEXUS Discord status]", error);
      return res.status(502).json({ error: error.message || "Status update failed." });
    }
  });

  console.log("[NEXUS] Discord publishing routes registered.");
};

module.exports.CHANNELS = CHANNELS;

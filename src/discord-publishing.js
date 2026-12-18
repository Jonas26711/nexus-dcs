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
const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require("discord.js");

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


function ensureRegistrationTable(db) {
  if (!db || typeof db.exec !== "function") throw new Error("SQLite database handle is required for pilot registration.");
  db.exec(`
    CREATE TABLE IF NOT EXISTS discord_signups (
      mission_key TEXT NOT NULL,
      user_id TEXT NOT NULL,
      username TEXT NOT NULL,
      team TEXT NOT NULL CHECK(team IN ('BLUEFOR','REDFOR')),
      seat TEXT NOT NULL CHECK(seat IN ('PILOT','COPILOT')),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (mission_key, user_id)
    )
  `);
}

function registrationEmbed(db, missionKey, missionTitle) {
  const rows = db.prepare(
    "SELECT user_id, username, team, seat FROM discord_signups WHERE mission_key = ? ORDER BY created_at ASC"
  ).all(missionKey);
  const format = (team, seat) => {
    const people = rows.filter(row => row.team === team && row.seat === seat);
    return people.length ? people.map(row => "<@" + row.user_id + ">").join("\\n").slice(0, 1000) : "—";
  };
  return new EmbedBuilder()
    .setColor(0xa4b99e)
    .setTitle("PILOT REGISTRATION")
    .setDescription("Select your team and crew position below. You can change your registration by selecting another position.")
    .addFields(
      { name: "Operation", value: clean(missionTitle || missionKey, 200), inline: false },
      { name: "BLUEFOR · PILOT", value: format("BLUEFOR","PILOT"), inline: true },
      { name: "BLUEFOR · COPILOT", value: format("BLUEFOR","COPILOT"), inline: true },
      { name: "REDFOR · PILOT", value: format("REDFOR","PILOT"), inline: true },
      { name: "REDFOR · COPILOT", value: format("REDFOR","COPILOT"), inline: true }
    )
    .setFooter({ text: "NEXUS_REGISTRATION:" + missionKey })
    .setTimestamp();
}

function registrationComponents(missionKey) {
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId("nexus_signup:" + missionKey + ":BLUEFOR:PILOT").setLabel("BLUEFOR · Pilot").setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId("nexus_signup:" + missionKey + ":BLUEFOR:COPILOT").setLabel("BLUEFOR · Copilot").setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId("nexus_signup:" + missionKey + ":REDFOR:PILOT").setLabel("REDFOR · Pilot").setStyle(ButtonStyle.Danger),
    new ButtonBuilder().setCustomId("nexus_signup:" + missionKey + ":REDFOR:COPILOT").setLabel("REDFOR · Copilot").setStyle(ButtonStyle.Danger),
    new ButtonBuilder().setCustomId("nexus_signup:" + missionKey + ":LEAVE").setLabel("Withdraw").setStyle(ButtonStyle.Secondary)
  );
  return [row];
}

async function publishRegistrationPanel(client, db, missionKey, missionTitle) {
  const channel = await client.channels.fetch(CHANNELS.registration);
  if (!channel || !channel.isTextBased()) throw new Error("Pilot Registration channel is unavailable.");
  const payload = {
    embeds: [registrationEmbed(db, missionKey, missionTitle)],
    components: registrationComponents(missionKey)
  };
  const recent = await channel.messages.fetch({ limit: 50 });
  const previous = recent.find(message =>
    message.author?.id === client.user.id &&
    message.embeds?.some(embed => embed.footer?.text === "NEXUS_REGISTRATION:" + missionKey)
  );
  if (previous) return previous.edit(payload);
  return channel.send(payload);
}

module.exports = function registerDiscordPublishingRoutes(app, client, adminKey, db) {
  if (!app || typeof app.post !== "function") throw new Error("An Express app is required.");
  if (!client || !adminKey) throw new Error("A Discord client and NEXUS_ADMIN_KEY are required.");\n  ensureRegistrationTable(db);\n\n  client.on("interactionCreate", async interaction => {\n    if (!interaction.isButton() || !interaction.customId.startsWith("nexus_signup:")) return;\n    const [, missionKey, team, seat] = interaction.customId.split(":");\n    try {\n      if (team === "LEAVE") {\n        db.prepare("DELETE FROM discord_signups WHERE mission_key = ? AND user_id = ?").run(missionKey, interaction.user.id);\n      } else {\n        if (!["BLUEFOR","REDFOR"].includes(team) || !["PILOT","COPILOT"].includes(seat)) {\n          return interaction.reply({ content: "Invalid registration selection.", ephemeral: true });\n        }\n        db.prepare("INSERT INTO discord_signups (mission_key,user_id,username,team,seat) VALUES (?,?,?,?,?) ON CONFLICT(mission_key,user_id) DO UPDATE SET username=excluded.username, team=excluded.team, seat=excluded.seat, created_at=CURRENT_TIMESTAMP")\n          .run(missionKey, interaction.user.id, interaction.user.username, team, seat);\n      }\n      const current = interaction.message.embeds[0];\n      const missionTitle = current?.fields?.find(field => field.name === "Operation")?.value || missionKey;\n      await interaction.update({ embeds: [registrationEmbed(db, missionKey, missionTitle)], components: registrationComponents(missionKey) });\n    } catch (error) {\n      console.error("[NEXUS registration]", error);\n      if (interaction.deferred || interaction.replied) return;\n      await interaction.reply({ content: "Registration could not be saved. Please try again or contact staff.", ephemeral: true });\n    }\n  });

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
      await publishStatus(client, "REGISTRATION", payload.mission.title);\n      const missionIdentity = clean(payload.mission.filename || payload.mission.title || Date.now().toString(), 500);\n      const missionKey = crypto.createHash("sha256").update(missionIdentity).digest("hex").slice(0, 16);\n      await publishRegistrationPanel(client, db, missionKey, payload.mission.title);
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

module.exports.CHANNELS = CHANNELS;\nmodule.exports.ensureRegistrationTable = ensureRegistrationTable;\nmodule.exports.publishRegistrationPanel = publishRegistrationPanel;

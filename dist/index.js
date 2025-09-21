// server/index.ts
import express2 from "express";

// server/routes.ts
import { createServer } from "http";
import { WebSocketServer, WebSocket } from "ws";

// server/storage.ts
import { randomUUID } from "crypto";
var MemStorage = class {
  devices;
  messages;
  dailyMoods;
  gratitudeNotes;
  sharedSettings;
  constructor() {
    this.devices = /* @__PURE__ */ new Map();
    this.messages = /* @__PURE__ */ new Map();
    this.dailyMoods = /* @__PURE__ */ new Map();
    this.gratitudeNotes = /* @__PURE__ */ new Map();
    this.sharedSettings = /* @__PURE__ */ new Map();
  }
  async registerDevice(insertDevice) {
    const device = {
      ...insertDevice,
      isActive: true,
      lastSeen: /* @__PURE__ */ new Date(),
      pushSubscription: insertDevice.pushSubscription || null
    };
    this.devices.set(device.id, device);
    return device;
  }
  async getDevice(deviceId) {
    return this.devices.get(deviceId);
  }
  async getDevicesByUser(userName) {
    return Array.from(this.devices.values()).filter(
      (device) => device.userName === userName && device.isActive
    );
  }
  async getAllDevices() {
    return Array.from(this.devices.values());
  }
  async updateDeviceActivity(deviceId) {
    const device = this.devices.get(deviceId);
    if (device) {
      device.lastSeen = /* @__PURE__ */ new Date();
      this.devices.set(deviceId, device);
    }
  }
  async updatePushSubscription(deviceId, subscription) {
    const device = this.devices.get(deviceId);
    if (device) {
      device.pushSubscription = subscription;
      this.devices.set(deviceId, device);
    }
  }
  async createMessage(insertMessage) {
    const id = randomUUID();
    const message = {
      ...insertMessage,
      toDeviceId: insertMessage.toDeviceId || null,
      messageType: insertMessage.messageType || "miss_you",
      note: insertMessage.note || null,
      isRead: false,
      id,
      timestamp: /* @__PURE__ */ new Date(),
      delivered: false
    };
    this.messages.set(id, message);
    return message;
  }
  async getMessages(deviceId, limit = 50) {
    const device = await this.getDevice(deviceId);
    if (!device) return [];
    return Array.from(this.messages.values()).filter(
      (message) => message.toUser === device.userName || message.fromUser === device.userName
    ).sort((a, b) => (b.timestamp?.getTime() || 0) - (a.timestamp?.getTime() || 0)).slice(0, limit);
  }
  async markMessageDelivered(messageId) {
    const message = this.messages.get(messageId);
    if (message) {
      message.delivered = true;
      this.messages.set(messageId, message);
    }
  }
  async getTodayMessagesSummary(userId) {
    const today = (/* @__PURE__ */ new Date()).toDateString();
    const todayMessages = Array.from(this.messages.values()).filter(
      (message) => (message.toUser === userId || message.fromUser === userId) && message.timestamp?.toDateString() === today
    ).sort((a, b) => (b.timestamp?.getTime() || 0) - (a.timestamp?.getTime() || 0));
    const breakdown = todayMessages.reduce((acc, msg) => {
      acc[msg.messageType] = (acc[msg.messageType] || 0) + 1;
      return acc;
    }, {});
    return {
      totalCount: todayMessages.length,
      breakdown,
      hasNotes: todayMessages.some((m) => m.note),
      messages: todayMessages
    };
  }
  async markMessagesAsRead(userId, date2) {
    const targetDate = new Date(date2).toDateString();
    Array.from(this.messages.values()).filter(
      (message) => message.toUser === userId && message.timestamp?.toDateString() === targetDate
    ).forEach((message) => {
      message.isRead = true;
      this.messages.set(message.id, message);
    });
  }
  // Daily mood management
  async setDailyMood(userId, mood) {
    const today = (/* @__PURE__ */ new Date()).toISOString().split("T")[0];
    const moodKey = `${userId}-${today}`;
    const existingMood = this.dailyMoods.get(moodKey);
    if (existingMood) {
      existingMood.mood = mood;
      this.dailyMoods.set(moodKey, existingMood);
      return existingMood;
    }
    const streak = await this.calculateUserStreak(userId);
    const id = randomUUID();
    const moodRecord = {
      id,
      userId,
      mood,
      date: today,
      streak: streak + 1,
      createdAt: /* @__PURE__ */ new Date()
    };
    this.dailyMoods.set(moodKey, moodRecord);
    return moodRecord;
  }
  async getDailyMood(userId, date2) {
    const targetDate = date2 || (/* @__PURE__ */ new Date()).toISOString().split("T")[0];
    const moodKey = `${userId}-${targetDate}`;
    return this.dailyMoods.get(moodKey) || null;
  }
  async getUserStreaks() {
    const faisalStreak = await this.calculateUserStreak("Faisal");
    const atoolStreak = await this.calculateUserStreak("Atool");
    return {
      faisal: faisalStreak,
      atool: atoolStreak
    };
  }
  async calculateUserStreak(userId) {
    const today = /* @__PURE__ */ new Date();
    let streak = 0;
    let currentDate = new Date(today);
    while (true) {
      const dateString = currentDate.toISOString().split("T")[0];
      const moodKey = `${userId}-${dateString}`;
      const mood = this.dailyMoods.get(moodKey);
      if (mood) {
        streak++;
        currentDate.setDate(currentDate.getDate() - 1);
      } else {
        break;
      }
    }
    return streak;
  }
  // Gratitude jar management
  async addGratitudeNote(fromUser, text2) {
    const id = randomUUID();
    const note = {
      id,
      fromUser,
      text: text2,
      isRevealed: false,
      revealedBy: null,
      revealedAt: null,
      createdAt: /* @__PURE__ */ new Date()
    };
    this.gratitudeNotes.set(id, note);
    return note;
  }
  async getRandomUnrevealedNote(revealedBy) {
    const unrevealedNotes = Array.from(this.gratitudeNotes.values()).filter((note) => !note.isRevealed && note.fromUser !== revealedBy);
    if (unrevealedNotes.length === 0) {
      return null;
    }
    const randomIndex = Math.floor(Math.random() * unrevealedNotes.length);
    return unrevealedNotes[randomIndex];
  }
  async markNoteAsRevealed(noteId, revealedBy) {
    const note = this.gratitudeNotes.get(noteId);
    if (note) {
      note.isRevealed = true;
      note.revealedBy = revealedBy;
      note.revealedAt = /* @__PURE__ */ new Date();
      this.gratitudeNotes.set(noteId, note);
    }
  }
  async getAllGratitudeNotes() {
    return Array.from(this.gratitudeNotes.values()).sort((a, b) => (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0));
  }
  // Shared settings management
  async getSetting(key) {
    const setting = this.sharedSettings.get(key);
    return setting?.settingValue || null;
  }
  async setSetting(key, value) {
    const existingSetting = this.sharedSettings.get(key);
    if (existingSetting) {
      existingSetting.settingValue = value;
      existingSetting.updatedAt = /* @__PURE__ */ new Date();
      this.sharedSettings.set(key, existingSetting);
    } else {
      const id = randomUUID();
      const setting = {
        id,
        settingKey: key,
        settingValue: value,
        updatedAt: /* @__PURE__ */ new Date()
      };
      this.sharedSettings.set(key, setting);
    }
  }
};
var storage = new MemStorage();

// shared/schema.ts
import { sql } from "drizzle-orm";
import { pgTable, text, varchar, timestamp, boolean, integer, date } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";
var devices = pgTable("devices", {
  id: varchar("id").primaryKey(),
  userName: text("user_name").notNull(),
  isActive: boolean("is_active").default(true),
  lastSeen: timestamp("last_seen").defaultNow(),
  pushSubscription: text("push_subscription")
});
var messages = pgTable("messages", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  fromUser: text("from_user").notNull(),
  toUser: text("to_user").notNull(),
  fromDeviceId: varchar("from_device_id").notNull(),
  toDeviceId: varchar("to_device_id"),
  messageType: text("message_type", {
    enum: ["miss_you", "hug", "call_me", "thinking_of_you", "love_you"]
  }).notNull().default("miss_you"),
  note: text("note"),
  // Optional note up to 140 chars
  isRead: boolean("is_read").default(false),
  timestamp: timestamp("timestamp").defaultNow(),
  delivered: boolean("delivered").default(false)
});
var dailyMoods = pgTable("daily_moods", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: text("user_id").notNull(),
  mood: text("mood", {
    enum: ["heart", "happy", "sad", "tired", "thinking"]
  }).notNull(),
  date: date("date").notNull(),
  // YYYY-MM-DD format
  streak: integer("streak").default(1),
  createdAt: timestamp("created_at").defaultNow().notNull()
});
var gratitudeNotes = pgTable("gratitude_notes", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  fromUser: text("from_user").notNull(),
  text: text("text").notNull(),
  isRevealed: boolean("is_revealed").default(false),
  revealedBy: text("revealed_by"),
  revealedAt: timestamp("revealed_at"),
  createdAt: timestamp("created_at").defaultNow().notNull()
});
var sharedSettings = pgTable("shared_settings", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  settingKey: text("setting_key").notNull().unique(),
  settingValue: text("setting_value"),
  updatedAt: timestamp("updated_at").defaultNow().notNull()
});
var insertDeviceSchema = createInsertSchema(devices).pick({
  id: true,
  userName: true,
  pushSubscription: true
});
var insertMessageSchema = createInsertSchema(messages).pick({
  fromUser: true,
  toUser: true,
  fromDeviceId: true,
  toDeviceId: true,
  messageType: true,
  note: true
}).extend({
  note: z.string().max(140).optional()
  // 140 character limit
});
var insertDailyMoodSchema = createInsertSchema(dailyMoods).pick({
  userId: true,
  mood: true,
  date: true
});
var insertGratitudeNoteSchema = createInsertSchema(gratitudeNotes).pick({
  fromUser: true,
  text: true
}).extend({
  text: z.string().min(1).max(200)
  // Reasonable limit for gratitude notes
});
var insertSharedSettingSchema = createInsertSchema(sharedSettings).pick({
  settingKey: true,
  settingValue: true
});

// server/routes.ts
async function registerRoutes(app2) {
  const httpServer = createServer(app2);
  const wss = new WebSocketServer({ server: httpServer, path: "/ws" });
  const activeConnections = /* @__PURE__ */ new Map();
  wss.on("connection", (ws, request) => {
    console.log("New WebSocket connection");
    ws.on("message", async (data) => {
      try {
        const message = JSON.parse(data.toString());
        switch (message.type) {
          case "register":
            await handleDeviceRegistration(ws, message);
            break;
          case "miss_you":
          case "enhanced_message":
            await handleEnhancedMessage(ws, message);
            break;
          case "mood_update":
            await handleMoodUpdate(ws, message);
            break;
          case "ping":
            ws.send(JSON.stringify({ type: "pong" }));
            break;
        }
      } catch (error) {
        console.error("WebSocket message error:", error);
        ws.send(JSON.stringify({ type: "error", message: "Invalid message format" }));
      }
    });
    ws.on("close", () => {
      if (ws.deviceId) {
        activeConnections.delete(ws.deviceId);
        console.log(`Device ${ws.deviceId} disconnected`);
      }
    });
    ws.on("error", (error) => {
      console.error("WebSocket error:", error);
    });
  });
  async function handleDeviceRegistration(ws, message) {
    try {
      const deviceData = insertDeviceSchema.parse(message.data);
      if (!["Faisal", "Atool"].includes(deviceData.userName)) {
        ws.send(JSON.stringify({ type: "error", message: "Unauthorized user" }));
        return;
      }
      const device = await storage.registerDevice(deviceData);
      ws.deviceId = deviceData.id;
      ws.userName = device.userName;
      activeConnections.set(deviceData.id, ws);
      console.log(`Device registered and connection stored: ${deviceData.id} (${device.userName})`);
      await storage.updateDeviceActivity(device.id);
      ws.send(JSON.stringify({
        type: "registered",
        deviceId: device.id,
        userName: device.userName
      }));
      console.log(`Device registered: ${device.userName} (${device.id})`);
    } catch (error) {
      ws.send(JSON.stringify({ type: "error", message: "Registration failed" }));
    }
  }
  async function handleEnhancedMessage(ws, message) {
    try {
      if (!ws.deviceId || !ws.userName) {
        ws.send(JSON.stringify({ type: "error", message: "Device not registered" }));
        return;
      }
      const targetUser = ws.userName === "Faisal" ? "Atool" : "Faisal";
      const targetDevices = await storage.getDevicesByUser(targetUser);
      if (targetDevices.length === 0) {
        ws.send(JSON.stringify({ type: "error", message: "Partner not connected" }));
        return;
      }
      const messageData = {
        fromUser: ws.userName,
        toUser: targetUser,
        fromDeviceId: ws.deviceId,
        toDeviceId: targetDevices[0].id,
        messageType: message.messageType || "miss_you",
        note: message.note || void 0
      };
      const validatedData = insertMessageSchema.parse(messageData);
      const messageRecord = await storage.createMessage(validatedData);
      let delivered = false;
      console.log(`Attempting to deliver message to ${targetUser}, found ${targetDevices.length} devices`);
      console.log(`Active connections keys:`, Array.from(activeConnections.keys()));
      for (const targetDevice of targetDevices) {
        const targetWs = activeConnections.get(targetDevice.id);
        console.log(`Device ${targetDevice.id}: connection exists=${!!targetWs}, ready=${targetWs?.readyState === WebSocket.OPEN}`);
        if (targetWs && targetWs.readyState === WebSocket.OPEN) {
          const messageToSend = {
            type: "message_received",
            from: ws.userName,
            messageType: messageRecord.messageType,
            note: messageRecord.note,
            messageId: messageRecord.id,
            timestamp: messageRecord.timestamp
          };
          console.log(`Sending message to ${targetDevice.id}:`, messageToSend);
          targetWs.send(JSON.stringify(messageToSend));
          delivered = true;
        }
      }
      if (delivered) {
        await storage.markMessageDelivered(messageRecord.id);
      }
      ws.send(JSON.stringify({
        type: "message_sent",
        messageId: messageRecord.id,
        messageType: messageRecord.messageType,
        delivered
      }));
      await storage.updateDeviceActivity(ws.deviceId);
    } catch (error) {
      console.error("Enhanced message error:", error);
      ws.send(JSON.stringify({ type: "error", message: "Failed to send message" }));
    }
  }
  async function handleMoodUpdate(ws, message) {
    try {
      if (!ws.deviceId || !ws.userName) {
        ws.send(JSON.stringify({ type: "error", message: "Device not registered" }));
        return;
      }
      const { mood } = message;
      if (!mood) {
        ws.send(JSON.stringify({ type: "error", message: "Mood is required" }));
        return;
      }
      const moodRecord = await storage.setDailyMood(ws.userName, mood);
      const targetUser = ws.userName === "Faisal" ? "Atool" : "Faisal";
      const targetDevices = await storage.getDevicesByUser(targetUser);
      for (const targetDevice of targetDevices) {
        const targetWs = activeConnections.get(targetDevice.id);
        if (targetWs && targetWs.readyState === WebSocket.OPEN) {
          targetWs.send(JSON.stringify({
            type: "partner_mood_update",
            fromUser: ws.userName,
            mood,
            streak: moodRecord.streak,
            timestamp: moodRecord.createdAt
          }));
        }
      }
      ws.send(JSON.stringify({
        type: "mood_updated",
        mood,
        streak: moodRecord.streak
      }));
    } catch (error) {
      console.error("Mood update error:", error);
      ws.send(JSON.stringify({ type: "error", message: "Failed to update mood" }));
    }
  }
  function broadcastToUser(userName, message) {
    const targetDevices = storage.getDevicesByUser(userName);
    targetDevices.then((devices2) => {
      for (const device of devices2) {
        const ws = activeConnections.get(device.id);
        if (ws && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify(message));
        }
      }
    });
  }
  app2.post("/api/devices/register", async (req, res) => {
    try {
      const deviceData = insertDeviceSchema.parse(req.body);
      if (!["Faisal", "Atool"].includes(deviceData.userName)) {
        return res.status(403).json({ error: "Unauthorized user" });
      }
      const device = await storage.registerDevice(deviceData);
      res.json(device);
    } catch (error) {
      res.status(400).json({ error: "Invalid device data" });
    }
  });
  app2.post("/api/devices/:deviceId/push-subscription", async (req, res) => {
    try {
      const { deviceId } = req.params;
      const { subscription } = req.body;
      await storage.updatePushSubscription(deviceId, JSON.stringify(subscription));
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: "Failed to update push subscription" });
    }
  });
  app2.get("/api/devices/:deviceId/messages", async (req, res) => {
    try {
      const { deviceId } = req.params;
      const messages2 = await storage.getMessages(deviceId);
      res.json(messages2);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch messages" });
    }
  });
  app2.post("/api/messages", async (req, res) => {
    try {
      const messageData = insertMessageSchema.parse(req.body);
      const message = await storage.createMessage(messageData);
      const targetUser = messageData.toUser;
      broadcastToUser(targetUser, {
        type: "message_received",
        from: messageData.fromUser,
        messageType: message.messageType,
        note: message.note,
        messageId: message.id,
        timestamp: message.timestamp
      });
      res.json(message);
    } catch (error) {
      res.status(400).json({ error: "Invalid message data" });
    }
  });
  app2.get("/api/messages/summary/:userId", async (req, res) => {
    try {
      const { userId } = req.params;
      const summary = await storage.getTodayMessagesSummary(userId);
      res.json(summary);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch message summary" });
    }
  });
  app2.post("/api/messages/mark-read", async (req, res) => {
    try {
      const { userId, date: date2 } = req.body;
      if (!userId || !date2) {
        return res.status(400).json({ error: "userId and date are required" });
      }
      await storage.markMessagesAsRead(userId, date2);
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: "Failed to mark messages as read" });
    }
  });
  app2.post("/api/mood", async (req, res) => {
    try {
      const moodData = insertDailyMoodSchema.parse(req.body);
      const mood = await storage.setDailyMood(moodData.userId, moodData.mood);
      const targetUser = moodData.userId === "Faisal" ? "Atool" : "Faisal";
      broadcastToUser(targetUser, {
        type: "partner_mood_update",
        fromUser: moodData.userId,
        mood: moodData.mood,
        streak: mood.streak,
        timestamp: mood.createdAt
      });
      res.json(mood);
    } catch (error) {
      res.status(400).json({ error: "Invalid mood data" });
    }
  });
  app2.get("/api/mood/:userId", async (req, res) => {
    try {
      const { userId } = req.params;
      const { date: date2 } = req.query;
      const mood = await storage.getDailyMood(userId, date2);
      res.json(mood);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch mood" });
    }
  });
  app2.get("/api/mood/streaks/all", async (req, res) => {
    try {
      const streaks = await storage.getUserStreaks();
      res.json(streaks);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch streaks" });
    }
  });
  app2.post("/api/gratitude", async (req, res) => {
    try {
      const gratitudeData = insertGratitudeNoteSchema.parse(req.body);
      const note = await storage.addGratitudeNote(gratitudeData.fromUser, gratitudeData.text);
      const allDevices = await storage.getAllDevices();
      for (const device of allDevices) {
        const ws = activeConnections.get(device.id);
        if (ws && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({
            type: "gratitude_added",
            fromUser: gratitudeData.fromUser,
            note,
            timestamp: note.createdAt
          }));
        }
      }
      res.json(note);
    } catch (error) {
      res.status(400).json({ error: "Invalid gratitude note data" });
    }
  });
  app2.get("/api/gratitude/random/:userId", async (req, res) => {
    try {
      const { userId } = req.params;
      const note = await storage.getRandomUnrevealedNote(userId);
      if (note) {
        await storage.markNoteAsRevealed(note.id, userId);
      }
      res.json(note);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch gratitude note" });
    }
  });
  app2.get("/api/gratitude/all", async (req, res) => {
    try {
      const notes = await storage.getAllGratitudeNotes();
      res.json(notes);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch all gratitude notes" });
    }
  });
  app2.get("/api/settings/:key", async (req, res) => {
    try {
      const { key } = req.params;
      const value = await storage.getSetting(key);
      res.json({ key, value });
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch setting" });
    }
  });
  app2.put("/api/settings/:key", async (req, res) => {
    try {
      const { key } = req.params;
      const { value } = req.body;
      if (!value) {
        return res.status(400).json({ error: "Value is required" });
      }
      await storage.setSetting(key, value);
      broadcastToUser("Faisal", {
        type: "setting_update",
        key,
        value,
        timestamp: /* @__PURE__ */ new Date()
      });
      broadcastToUser("Atool", {
        type: "setting_update",
        key,
        value,
        timestamp: /* @__PURE__ */ new Date()
      });
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: "Failed to update setting" });
    }
  });
  return httpServer;
}

// server/vite.ts
import express from "express";
import fs from "fs";
import path2 from "path";
import { createServer as createViteServer, createLogger } from "vite";

// vite.config.ts
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
import runtimeErrorOverlay from "@replit/vite-plugin-runtime-error-modal";
var vite_config_default = defineConfig({
  plugins: [
    react(),
    runtimeErrorOverlay(),
    ...process.env.NODE_ENV !== "production" && process.env.REPL_ID !== void 0 ? [
      await import("@replit/vite-plugin-cartographer").then(
        (m) => m.cartographer()
      ),
      await import("@replit/vite-plugin-dev-banner").then(
        (m) => m.devBanner()
      )
    ] : []
  ],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "client", "src"),
      "@shared": path.resolve(import.meta.dirname, "shared"),
      "@assets": path.resolve(import.meta.dirname, "attached_assets")
    }
  },
  root: path.resolve(import.meta.dirname, "client"),
  build: {
    outDir: path.resolve(import.meta.dirname, "dist/public"),
    emptyOutDir: true
  },
  server: {
    fs: {
      strict: true,
      deny: ["**/.*"]
    }
  }
});

// server/vite.ts
import { nanoid } from "nanoid";
var viteLogger = createLogger();
function log(message, source = "express") {
  const formattedTime = (/* @__PURE__ */ new Date()).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true
  });
  console.log(`${formattedTime} [${source}] ${message}`);
}
async function setupVite(app2, server) {
  const serverOptions = {
    middlewareMode: true,
    hmr: { server },
    allowedHosts: true
  };
  const vite = await createViteServer({
    ...vite_config_default,
    configFile: false,
    customLogger: {
      ...viteLogger,
      error: (msg, options) => {
        viteLogger.error(msg, options);
        process.exit(1);
      }
    },
    server: serverOptions,
    appType: "custom"
  });
  app2.use(vite.middlewares);
  app2.use("*", async (req, res, next) => {
    const url = req.originalUrl;
    try {
      const clientTemplate = path2.resolve(
        import.meta.dirname,
        "..",
        "client",
        "index.html"
      );
      let template = await fs.promises.readFile(clientTemplate, "utf-8");
      template = template.replace(
        `src="/src/main.tsx"`,
        `src="/src/main.tsx?v=${nanoid()}"`
      );
      const page = await vite.transformIndexHtml(url, template);
      res.status(200).set({ "Content-Type": "text/html" }).end(page);
    } catch (e) {
      vite.ssrFixStacktrace(e);
      next(e);
    }
  });
}

// server/index.ts
import fs2 from "fs";
import path3 from "path";
import { fileURLToPath } from "url";
var app = express2();
app.use(express2.json());
app.use(express2.urlencoded({ extended: false }));
app.use((req, res, next) => {
  const start = Date.now();
  const path4 = req.path;
  let capturedJsonResponse = void 0;
  const originalResJson = res.json;
  res.json = function(bodyJson, ...args) {
    capturedJsonResponse = bodyJson;
    return originalResJson.apply(res, [bodyJson, ...args]);
  };
  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path4.startsWith("/api")) {
      let logLine = `${req.method} ${path4} ${res.statusCode} in ${duration}ms`;
      if (capturedJsonResponse) {
        logLine += ` :: ${JSON.stringify(capturedJsonResponse)}`;
      }
      if (logLine.length > 80) {
        logLine = logLine.slice(0, 79) + "\u2026";
      }
      log(logLine);
    }
  });
  next();
});
(async () => {
  try {
    const server = await registerRoutes(app);
    app.use("/api", (req, res) => {
      res.status(404).json({
        error: {
          message: "Not Found",
          status: 404,
          timestamp: (/* @__PURE__ */ new Date()).toISOString()
        }
      });
    });
    const isDevelopment = process.env.NODE_ENV === "development";
    if (isDevelopment) {
      await setupVite(app, server);
    } else {
      const runtimeDir = import.meta.dirname ?? path3.dirname(fileURLToPath(import.meta.url));
      const staticCandidates = [];
      staticCandidates.push(path3.resolve(process.cwd(), "dist/public"));
      if (runtimeDir) {
        staticCandidates.push(path3.resolve(runtimeDir, "public"));
      }
      staticCandidates.push(path3.resolve(process.cwd(), "server/public"));
      let staticRoot = null;
      for (const candidate of staticCandidates) {
        try {
          if (fs2.existsSync(candidate) && fs2.existsSync(path3.join(candidate, "index.html"))) {
            staticRoot = candidate;
            log(`Using static files from: ${staticRoot}`);
            break;
          }
        } catch (pathError) {
          continue;
        }
      }
      if (!staticRoot) {
        const error = `Client build not found. Searched paths:
${staticCandidates.map((p) => `  - ${p}`).join("\n")}

To fix this, run:
  npm run build
  npm start`;
        log(error, "error");
        process.exit(1);
      }
      app.use(express2.static(staticRoot));
      app.get("*", (req, res, next) => {
        if (req.path.startsWith("/api")) {
          return next();
        }
        res.sendFile("index.html", { root: staticRoot });
      });
    }
    app.use((err, req, res, next) => {
      const status = err.status || err.statusCode || 500;
      const message = err.message || "Internal Server Error";
      const errorDetails = {
        method: req.method,
        url: req.url,
        status,
        message,
        stack: err.stack
      };
      if (status >= 500) {
        log(`Server Error: ${JSON.stringify(errorDetails)}`, "error");
      } else {
        log(`Client Error: ${req.method} ${req.url} - ${status} ${message}`, "warning");
      }
      if (!res.headersSent) {
        res.status(status).json({
          error: {
            message,
            status,
            timestamp: (/* @__PURE__ */ new Date()).toISOString()
          }
        });
      } else {
        return next(err);
      }
    });
    const port = parseInt(process.env.PORT || "5000", 10);
    let finalPort = port;
    if (isNaN(port) || port < 1 || port > 65535) {
      log(`Invalid PORT environment variable: ${process.env.PORT}. Using default port 5000.`, "warning");
      finalPort = 5e3;
    }
    server.listen({
      port: finalPort,
      host: "0.0.0.0",
      reusePort: true
    }, () => {
      log(`serving on port ${finalPort} (NODE_ENV: ${process.env.NODE_ENV || "undefined"})`);
      if (!isDevelopment) {
        log("Production mode: serving static files");
      } else {
        log("Development mode: using Vite dev server");
      }
    });
  } catch (startupError) {
    const errorMsg = startupError instanceof Error ? startupError.message : String(startupError);
    log(`Server startup failed: ${errorMsg}`, "error");
    console.error(startupError);
    process.exit(1);
  }
})();

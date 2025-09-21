import { sql } from "drizzle-orm";
import { pgTable, text, varchar, timestamp, boolean, integer, date } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const devices = pgTable("devices", {
  id: varchar("id").primaryKey(),
  userName: text("user_name").notNull(),
  isActive: boolean("is_active").default(true),
  lastSeen: timestamp("last_seen").defaultNow(),
  pushSubscription: text("push_subscription"),
});

export const messages = pgTable("messages", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  fromUser: text("from_user").notNull(),
  toUser: text("to_user").notNull(),
  fromDeviceId: varchar("from_device_id").notNull(),
  toDeviceId: varchar("to_device_id"),
  messageType: text("message_type", { 
    enum: ["miss_you", "hug", "call_me", "thinking_of_you", "love_you"] 
  }).notNull().default("miss_you"),
  note: text("note"), // Optional note up to 140 chars
  isRead: boolean("is_read").default(false),
  timestamp: timestamp("timestamp").defaultNow(),
  delivered: boolean("delivered").default(false),
});

// Daily mood tracking
export const dailyMoods = pgTable("daily_moods", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: text("user_id").notNull(),
  mood: text("mood", { 
    enum: ["heart", "happy", "sad", "tired", "thinking"] 
  }).notNull(),
  date: date("date").notNull(), // YYYY-MM-DD format
  streak: integer("streak").default(1),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Gratitude jar
export const gratitudeNotes = pgTable("gratitude_notes", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  fromUser: text("from_user").notNull(),
  text: text("text").notNull(),
  isRevealed: boolean("is_revealed").default(false),
  revealedBy: text("revealed_by"),
  revealedAt: timestamp("revealed_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Shared settings
export const sharedSettings = pgTable("shared_settings", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  settingKey: text("setting_key").notNull().unique(),
  settingValue: text("setting_value"),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const insertDeviceSchema = createInsertSchema(devices).pick({
  id: true,
  userName: true,
  pushSubscription: true,
});

export const insertMessageSchema = createInsertSchema(messages).pick({
  fromUser: true,
  toUser: true,
  fromDeviceId: true,
  toDeviceId: true,
  messageType: true,
  note: true,
}).extend({
  note: z.string().max(140).optional(), // 140 character limit
});

export const insertDailyMoodSchema = createInsertSchema(dailyMoods).pick({
  userId: true,
  mood: true,
  date: true,
});

export const insertGratitudeNoteSchema = createInsertSchema(gratitudeNotes).pick({
  fromUser: true,
  text: true,
}).extend({
  text: z.string().min(1).max(200), // Reasonable limit for gratitude notes
});

export const insertSharedSettingSchema = createInsertSchema(sharedSettings).pick({
  settingKey: true,
  settingValue: true,
});

export type InsertDevice = z.infer<typeof insertDeviceSchema>;
export type Device = typeof devices.$inferSelect;
export type InsertMessage = z.infer<typeof insertMessageSchema>;
export type Message = typeof messages.$inferSelect;

export type InsertDailyMood = z.infer<typeof insertDailyMoodSchema>;
export type DailyMood = typeof dailyMoods.$inferSelect;
export type InsertGratitudeNote = z.infer<typeof insertGratitudeNoteSchema>;
export type GratitudeNote = typeof gratitudeNotes.$inferSelect;
export type InsertSharedSetting = z.infer<typeof insertSharedSettingSchema>;
export type SharedSetting = typeof sharedSettings.$inferSelect;

// Helper types for frontend
export type MessageSummary = {
  totalCount: number;
  breakdown: Record<string, number>;
  hasNotes: boolean;
  messages: Message[];
};

export type UserStreaks = {
  faisal: number;
  atool: number;
};

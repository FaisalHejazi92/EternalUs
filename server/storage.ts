import { 
  type Device, type InsertDevice, type Message, type InsertMessage,
  type DailyMood, type InsertDailyMood, type GratitudeNote, type InsertGratitudeNote,
  type SharedSetting, type InsertSharedSetting, type MessageSummary, type UserStreaks
} from "@shared/schema";
import { randomUUID } from "crypto";

export interface IStorage {
  // Device management
  registerDevice(device: InsertDevice): Promise<Device>;
  getDevice(deviceId: string): Promise<Device | undefined>;
  getDevicesByUser(userName: string): Promise<Device[]>;
  updateDeviceActivity(deviceId: string): Promise<void>;
  updatePushSubscription(deviceId: string, subscription: string): Promise<void>;
  
  // Enhanced message management
  createMessage(message: InsertMessage): Promise<Message>;
  getMessages(deviceId: string, limit?: number): Promise<Message[]>;
  getTodayMessagesSummary(userId: string): Promise<MessageSummary>;
  markMessagesAsRead(userId: string, date: string): Promise<void>;
  markMessageDelivered(messageId: string): Promise<void>;
  
  // Daily mood management
  setDailyMood(userId: string, mood: string): Promise<DailyMood>;
  getDailyMood(userId: string, date?: string): Promise<DailyMood | null>;
  getUserStreaks(): Promise<UserStreaks>;
  
  // Gratitude jar management
  addGratitudeNote(fromUser: string, text: string): Promise<GratitudeNote>;
  getRandomUnrevealedNote(revealedBy: string): Promise<GratitudeNote | null>;
  markNoteAsRevealed(noteId: string, revealedBy: string): Promise<void>;
  getAllGratitudeNotes(): Promise<GratitudeNote[]>;
  
  // Shared settings management
  getSetting(key: string): Promise<string | null>;
  setSetting(key: string, value: string): Promise<void>;
}

export class MemStorage implements IStorage {
  private devices: Map<string, Device>;
  private messages: Map<string, Message>;
  private dailyMoods: Map<string, DailyMood>;
  private gratitudeNotes: Map<string, GratitudeNote>;
  private sharedSettings: Map<string, SharedSetting>;

  constructor() {
    this.devices = new Map();
    this.messages = new Map();
    this.dailyMoods = new Map();
    this.gratitudeNotes = new Map();
    this.sharedSettings = new Map();
  }

  async registerDevice(insertDevice: InsertDevice): Promise<Device> {
    const device: Device = {
      ...insertDevice,
      isActive: true,
      lastSeen: new Date(),
      pushSubscription: insertDevice.pushSubscription || null,
    };
    this.devices.set(device.id, device);
    return device;
  }

  async getDevice(deviceId: string): Promise<Device | undefined> {
    return this.devices.get(deviceId);
  }

  async getDevicesByUser(userName: string): Promise<Device[]> {
    return Array.from(this.devices.values()).filter(
      (device) => device.userName === userName && device.isActive
    );
  }

  async getAllDevices(): Promise<Device[]> {
    return Array.from(this.devices.values());
  }

  async updateDeviceActivity(deviceId: string): Promise<void> {
    const device = this.devices.get(deviceId);
    if (device) {
      device.lastSeen = new Date();
      this.devices.set(deviceId, device);
    }
  }

  async updatePushSubscription(deviceId: string, subscription: string): Promise<void> {
    const device = this.devices.get(deviceId);
    if (device) {
      device.pushSubscription = subscription;
      this.devices.set(deviceId, device);
    }
  }

  async createMessage(insertMessage: InsertMessage): Promise<Message> {
    const id = randomUUID();
    const message: Message = {
      ...insertMessage,
      toDeviceId: insertMessage.toDeviceId || null,
      messageType: insertMessage.messageType || 'miss_you',
      note: insertMessage.note || null,
      isRead: false,
      id,
      timestamp: new Date(),
      delivered: false,
    };
    this.messages.set(id, message);
    return message;
  }

  async getMessages(deviceId: string, limit: number = 50): Promise<Message[]> {
    const device = await this.getDevice(deviceId);
    if (!device) return [];

    return Array.from(this.messages.values())
      .filter((message) => 
        message.toUser === device.userName || message.fromUser === device.userName
      )
      .sort((a, b) => (b.timestamp?.getTime() || 0) - (a.timestamp?.getTime() || 0))
      .slice(0, limit);
  }

  async markMessageDelivered(messageId: string): Promise<void> {
    const message = this.messages.get(messageId);
    if (message) {
      message.delivered = true;
      this.messages.set(messageId, message);
    }
  }

  async getTodayMessagesSummary(userId: string): Promise<MessageSummary> {
    const today = new Date().toDateString();
    const todayMessages = Array.from(this.messages.values())
      .filter(message => 
        (message.toUser === userId || message.fromUser === userId) && 
        message.timestamp?.toDateString() === today
      )
      .sort((a, b) => (b.timestamp?.getTime() || 0) - (a.timestamp?.getTime() || 0));

    const breakdown = todayMessages.reduce((acc, msg) => {
      acc[msg.messageType] = (acc[msg.messageType] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    return {
      totalCount: todayMessages.length,
      breakdown,
      hasNotes: todayMessages.some(m => m.note),
      messages: todayMessages
    };
  }

  async markMessagesAsRead(userId: string, date: string): Promise<void> {
    const targetDate = new Date(date).toDateString();
    Array.from(this.messages.values())
      .filter(message => 
        message.toUser === userId && 
        message.timestamp?.toDateString() === targetDate
      )
      .forEach(message => {
        message.isRead = true;
        this.messages.set(message.id, message);
      });
  }

  // Daily mood management
  async setDailyMood(userId: string, mood: string): Promise<DailyMood> {
    const today = new Date().toISOString().split('T')[0]; // YYYY-MM-DD
    const moodKey = `${userId}-${today}`;
    
    // Check if mood already exists for today
    const existingMood = this.dailyMoods.get(moodKey);
    if (existingMood) {
      existingMood.mood = mood as any;
      this.dailyMoods.set(moodKey, existingMood);
      return existingMood;
    }

    // Calculate streak
    const streak = await this.calculateUserStreak(userId);
    
    const id = randomUUID();
    const moodRecord: DailyMood = {
      id,
      userId,
      mood: mood as any,
      date: today,
      streak: streak + 1,
      createdAt: new Date(),
    };
    
    this.dailyMoods.set(moodKey, moodRecord);
    return moodRecord;
  }

  async getDailyMood(userId: string, date?: string): Promise<DailyMood | null> {
    const targetDate = date || new Date().toISOString().split('T')[0];
    const moodKey = `${userId}-${targetDate}`;
    return this.dailyMoods.get(moodKey) || null;
  }

  async getUserStreaks(): Promise<UserStreaks> {
    const faisalStreak = await this.calculateUserStreak('Faisal');
    const atoolStreak = await this.calculateUserStreak('Atool');
    
    return {
      faisal: faisalStreak,
      atool: atoolStreak
    };
  }

  private async calculateUserStreak(userId: string): Promise<number> {
    const today = new Date();
    let streak = 0;
    let currentDate = new Date(today);

    // Look backwards from today to find consecutive days
    while (true) {
      const dateString = currentDate.toISOString().split('T')[0];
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
  async addGratitudeNote(fromUser: string, text: string): Promise<GratitudeNote> {
    const id = randomUUID();
    const note: GratitudeNote = {
      id,
      fromUser,
      text,
      isRevealed: false,
      revealedBy: null,
      revealedAt: null,
      createdAt: new Date(),
    };
    
    this.gratitudeNotes.set(id, note);
    return note;
  }

  async getRandomUnrevealedNote(revealedBy: string): Promise<GratitudeNote | null> {
    const unrevealedNotes = Array.from(this.gratitudeNotes.values())
      .filter(note => !note.isRevealed && note.fromUser !== revealedBy);
    
    if (unrevealedNotes.length === 0) {
      return null;
    }
    
    const randomIndex = Math.floor(Math.random() * unrevealedNotes.length);
    return unrevealedNotes[randomIndex];
  }

  async markNoteAsRevealed(noteId: string, revealedBy: string): Promise<void> {
    const note = this.gratitudeNotes.get(noteId);
    if (note) {
      note.isRevealed = true;
      note.revealedBy = revealedBy;
      note.revealedAt = new Date();
      this.gratitudeNotes.set(noteId, note);
    }
  }

  async getAllGratitudeNotes(): Promise<GratitudeNote[]> {
    return Array.from(this.gratitudeNotes.values())
      .sort((a, b) => (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0));
  }

  // Shared settings management
  async getSetting(key: string): Promise<string | null> {
    const setting = this.sharedSettings.get(key);
    return setting?.settingValue || null;
  }

  async setSetting(key: string, value: string): Promise<void> {
    const existingSetting = this.sharedSettings.get(key);
    
    if (existingSetting) {
      existingSetting.settingValue = value;
      existingSetting.updatedAt = new Date();
      this.sharedSettings.set(key, existingSetting);
    } else {
      const id = randomUUID();
      const setting: SharedSetting = {
        id,
        settingKey: key,
        settingValue: value,
        updatedAt: new Date(),
      };
      this.sharedSettings.set(key, setting);
    }
  }
}

export const storage = new MemStorage();

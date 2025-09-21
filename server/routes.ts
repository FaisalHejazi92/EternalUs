import type { Express } from "express";
import { createServer, type Server } from "http";
import { WebSocketServer, WebSocket } from "ws";
import { storage } from "./storage";
import { 
  insertDeviceSchema, insertMessageSchema, insertDailyMoodSchema, 
  insertGratitudeNoteSchema, insertSharedSettingSchema 
} from "@shared/schema";
import { z } from "zod";

interface WebSocketWithDevice extends WebSocket {
  deviceId?: string;
  userName?: string;
}

export async function registerRoutes(app: Express): Promise<Server> {
  const httpServer = createServer(app);
  
  // WebSocket server for real-time messaging
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });
  
  // Store active WebSocket connections
  const activeConnections = new Map<string, WebSocketWithDevice>();
  
  wss.on('connection', (ws: WebSocketWithDevice, request) => {
    console.log('New WebSocket connection');
    
    ws.on('message', async (data) => {
      try {
        const message = JSON.parse(data.toString());
        
        switch (message.type) {
          case 'register':
            await handleDeviceRegistration(ws, message);
            break;
          case 'miss_you':
          case 'enhanced_message':
            await handleEnhancedMessage(ws, message);
            break;
          case 'mood_update':
            await handleMoodUpdate(ws, message);
            break;
          case 'ping':
            ws.send(JSON.stringify({ type: 'pong' }));
            break;
        }
      } catch (error) {
        console.error('WebSocket message error:', error);
        ws.send(JSON.stringify({ type: 'error', message: 'Invalid message format' }));
      }
    });
    
    ws.on('close', () => {
      if (ws.deviceId) {
        activeConnections.delete(ws.deviceId);
        console.log(`Device ${ws.deviceId} disconnected`);
      }
    });
    
    ws.on('error', (error) => {
      console.error('WebSocket error:', error);
    });
  });
  
  async function handleDeviceRegistration(ws: WebSocketWithDevice, message: any) {
    try {
      const deviceData = insertDeviceSchema.parse(message.data);
      
      // Validate that only Faisal and Atool can register
      if (!['Faisal', 'Atool'].includes(deviceData.userName)) {
        ws.send(JSON.stringify({ type: 'error', message: 'Unauthorized user' }));
        return;
      }
      
      const device = await storage.registerDevice(deviceData);
      
      ws.deviceId = deviceData.id; // Use client-provided ID
      ws.userName = device.userName;
      activeConnections.set(deviceData.id, ws); // Key by client-provided ID
      console.log(`Device registered and connection stored: ${deviceData.id} (${device.userName})`);
      
      await storage.updateDeviceActivity(device.id);
      
      ws.send(JSON.stringify({ 
        type: 'registered', 
        deviceId: device.id,
        userName: device.userName
      }));
      
      console.log(`Device registered: ${device.userName} (${device.id})`);
    } catch (error) {
      ws.send(JSON.stringify({ type: 'error', message: 'Registration failed' }));
    }
  }
  
  // Enhanced message handler (replaces miss you with support for all message types)
  async function handleEnhancedMessage(ws: WebSocketWithDevice, message: any) {
    try {
      if (!ws.deviceId || !ws.userName) {
        ws.send(JSON.stringify({ type: 'error', message: 'Device not registered' }));
        return;
      }
      
      const targetUser = ws.userName === 'Faisal' ? 'Atool' : 'Faisal';
      const targetDevices = await storage.getDevicesByUser(targetUser);
      
      if (targetDevices.length === 0) {
        ws.send(JSON.stringify({ type: 'error', message: 'Partner not connected' }));
        return;
      }
      
      // Create message record with enhanced data
      const messageData = {
        fromUser: ws.userName,
        toUser: targetUser,
        fromDeviceId: ws.deviceId,
        toDeviceId: targetDevices[0].id,
        messageType: message.messageType || 'miss_you',
        note: message.note || undefined
      };
      
      const validatedData = insertMessageSchema.parse(messageData);
      const messageRecord = await storage.createMessage(validatedData);
      
      // Send to all active devices of target user
      let delivered = false;
      console.log(`Attempting to deliver message to ${targetUser}, found ${targetDevices.length} devices`);
      console.log(`Active connections keys:`, Array.from(activeConnections.keys()));
      for (const targetDevice of targetDevices) {
        const targetWs = activeConnections.get(targetDevice.id);
        console.log(`Device ${targetDevice.id}: connection exists=${!!targetWs}, ready=${targetWs?.readyState === WebSocket.OPEN}`);
        if (targetWs && targetWs.readyState === WebSocket.OPEN) {
          const messageToSend = {
            type: 'message_received',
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
      
      // Confirm to sender
      ws.send(JSON.stringify({ 
        type: 'message_sent', 
        messageId: messageRecord.id,
        messageType: messageRecord.messageType,
        delivered
      }));
      
      await storage.updateDeviceActivity(ws.deviceId);
      
    } catch (error) {
      console.error('Enhanced message error:', error);
      ws.send(JSON.stringify({ type: 'error', message: 'Failed to send message' }));
    }
  }
  
  async function handleMoodUpdate(ws: WebSocketWithDevice, message: any) {
    try {
      if (!ws.deviceId || !ws.userName) {
        ws.send(JSON.stringify({ type: 'error', message: 'Device not registered' }));
        return;
      }
      
      const { mood } = message;
      if (!mood) {
        ws.send(JSON.stringify({ type: 'error', message: 'Mood is required' }));
        return;
      }
      
      // Save mood to storage
      const moodRecord = await storage.setDailyMood(ws.userName, mood);
      
      // Broadcast mood update to partner
      const targetUser = ws.userName === 'Faisal' ? 'Atool' : 'Faisal';
      const targetDevices = await storage.getDevicesByUser(targetUser);
      
      for (const targetDevice of targetDevices) {
        const targetWs = activeConnections.get(targetDevice.id);
        if (targetWs && targetWs.readyState === WebSocket.OPEN) {
          targetWs.send(JSON.stringify({
            type: 'partner_mood_update',
            fromUser: ws.userName,
            mood: mood,
            streak: moodRecord.streak,
            timestamp: moodRecord.createdAt
          }));
        }
      }
      
      // Confirm to sender
      ws.send(JSON.stringify({ 
        type: 'mood_updated', 
        mood: mood,
        streak: moodRecord.streak
      }));
      
    } catch (error) {
      console.error('Mood update error:', error);
      ws.send(JSON.stringify({ type: 'error', message: 'Failed to update mood' }));
    }
  }
  
  // Broadcast helper function
  function broadcastToUser(userName: string, message: any) {
    const targetDevices = storage.getDevicesByUser(userName);
    targetDevices.then(devices => {
      for (const device of devices) {
        const ws = activeConnections.get(device.id);
        if (ws && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify(message));
        }
      }
    });
  }
  
  // REST API routes
  app.post('/api/devices/register', async (req, res) => {
    try {
      const deviceData = insertDeviceSchema.parse(req.body);
      
      if (!['Faisal', 'Atool'].includes(deviceData.userName)) {
        return res.status(403).json({ error: 'Unauthorized user' });
      }
      
      const device = await storage.registerDevice(deviceData);
      res.json(device);
    } catch (error) {
      res.status(400).json({ error: 'Invalid device data' });
    }
  });
  
  app.post('/api/devices/:deviceId/push-subscription', async (req, res) => {
    try {
      const { deviceId } = req.params;
      const { subscription } = req.body;
      
      await storage.updatePushSubscription(deviceId, JSON.stringify(subscription));
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: 'Failed to update push subscription' });
    }
  });
  
  app.get('/api/devices/:deviceId/messages', async (req, res) => {
    try {
      const { deviceId } = req.params;
      const messages = await storage.getMessages(deviceId);
      res.json(messages);
    } catch (error) {
      res.status(500).json({ error: 'Failed to fetch messages' });
    }
  });
  
  // Enhanced Messages API
  app.post('/api/messages', async (req, res) => {
    try {
      const messageData = insertMessageSchema.parse(req.body);
      const message = await storage.createMessage(messageData);
      
      // Broadcast to partner via WebSocket
      const targetUser = messageData.toUser;
      broadcastToUser(targetUser, {
        type: 'message_received',
        from: messageData.fromUser,
        messageType: message.messageType,
        note: message.note,
        messageId: message.id,
        timestamp: message.timestamp
      });
      
      res.json(message);
    } catch (error) {
      res.status(400).json({ error: 'Invalid message data' });
    }
  });
  
  app.get('/api/messages/summary/:userId', async (req, res) => {
    try {
      const { userId } = req.params;
      const summary = await storage.getTodayMessagesSummary(userId);
      res.json(summary);
    } catch (error) {
      res.status(500).json({ error: 'Failed to fetch message summary' });
    }
  });
  
  app.post('/api/messages/mark-read', async (req, res) => {
    try {
      const { userId, date } = req.body;
      if (!userId || !date) {
        return res.status(400).json({ error: 'userId and date are required' });
      }
      
      await storage.markMessagesAsRead(userId, date);
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: 'Failed to mark messages as read' });
    }
  });
  
  // Daily Mood API
  app.post('/api/mood', async (req, res) => {
    try {
      const moodData = insertDailyMoodSchema.parse(req.body);
      const mood = await storage.setDailyMood(moodData.userId, moodData.mood);
      
      // Broadcast mood update
      const targetUser = moodData.userId === 'Faisal' ? 'Atool' : 'Faisal';
      broadcastToUser(targetUser, {
        type: 'partner_mood_update',
        fromUser: moodData.userId,
        mood: moodData.mood,
        streak: mood.streak,
        timestamp: mood.createdAt
      });
      
      res.json(mood);
    } catch (error) {
      res.status(400).json({ error: 'Invalid mood data' });
    }
  });
  
  app.get('/api/mood/:userId', async (req, res) => {
    try {
      const { userId } = req.params;
      const { date } = req.query;
      const mood = await storage.getDailyMood(userId, date as string);
      res.json(mood);
    } catch (error) {
      res.status(500).json({ error: 'Failed to fetch mood' });
    }
  });
  
  app.get('/api/mood/streaks/all', async (req, res) => {
    try {
      const streaks = await storage.getUserStreaks();
      res.json(streaks);
    } catch (error) {
      res.status(500).json({ error: 'Failed to fetch streaks' });
    }
  });
  
  // Gratitude Jar API
  app.post('/api/gratitude', async (req, res) => {
    try {
      const gratitudeData = insertGratitudeNoteSchema.parse(req.body);
      const note = await storage.addGratitudeNote(gratitudeData.fromUser, gratitudeData.text);
      
      // Broadcast gratitude note to both users so they can see it immediately
      const allDevices = await storage.getAllDevices();
      
      for (const device of allDevices) {
        const ws = activeConnections.get(device.id);
        if (ws && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({
            type: 'gratitude_added',
            fromUser: gratitudeData.fromUser,
            note: note,
            timestamp: note.createdAt
          }));
        }
      }
      
      res.json(note);
    } catch (error) {
      res.status(400).json({ error: 'Invalid gratitude note data' });
    }
  });
  
  app.get('/api/gratitude/random/:userId', async (req, res) => {
    try {
      const { userId } = req.params;
      const note = await storage.getRandomUnrevealedNote(userId);
      
      if (note) {
        await storage.markNoteAsRevealed(note.id, userId);
      }
      
      res.json(note);
    } catch (error) {
      res.status(500).json({ error: 'Failed to fetch gratitude note' });
    }
  });

  app.get('/api/gratitude/all', async (req, res) => {
    try {
      const notes = await storage.getAllGratitudeNotes();
      res.json(notes);
    } catch (error) {
      res.status(500).json({ error: 'Failed to fetch all gratitude notes' });
    }
  });
  
  // Shared Settings API
  app.get('/api/settings/:key', async (req, res) => {
    try {
      const { key } = req.params;
      const value = await storage.getSetting(key);
      res.json({ key, value });
    } catch (error) {
      res.status(500).json({ error: 'Failed to fetch setting' });
    }
  });
  
  app.put('/api/settings/:key', async (req, res) => {
    try {
      const { key } = req.params;
      const { value } = req.body;
      
      if (!value) {
        return res.status(400).json({ error: 'Value is required' });
      }
      
      await storage.setSetting(key, value);
      
      // Broadcast setting change to both users
      broadcastToUser('Faisal', {
        type: 'setting_update',
        key,
        value,
        timestamp: new Date()
      });
      
      broadcastToUser('Atool', {
        type: 'setting_update',
        key,
        value,
        timestamp: new Date()
      });
      
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: 'Failed to update setting' });
    }
  });

  return httpServer;
}

export class WebSocketManager {
  private ws: WebSocket | null = null;
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 5;
  private reconnectDelay = 1000;
  
  public onConnectionChange: (connected: boolean) => void = () => {};
  public onMessage: (message: any) => void = () => {};

  async connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      try {
        const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
        const wsUrl = `${protocol}//${window.location.host}/ws`;
        
        this.ws = new WebSocket(wsUrl);
        
        this.ws.onopen = () => {
          console.log('WebSocket connected');
          this.reconnectAttempts = 0;
          this.onConnectionChange(true);
          resolve();
        };
        
        this.ws.onmessage = (event) => {
          try {
            const message = JSON.parse(event.data);
            this.onMessage(message);
          } catch (error) {
            console.error('Failed to parse WebSocket message:', error);
          }
        };
        
        this.ws.onclose = () => {
          console.log('WebSocket disconnected');
          this.onConnectionChange(false);
          this.attemptReconnect();
        };
        
        this.ws.onerror = (error) => {
          console.error('WebSocket error:', error);
          reject(error);
        };
        
      } catch (error) {
        reject(error);
      }
    });
  }

  async register(deviceId: string, userName: string): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
        reject(new Error('WebSocket not connected'));
        return;
      }

      const registrationHandler = (event: MessageEvent) => {
        try {
          const message = JSON.parse(event.data);
          if (message.type === 'registered') {
            this.ws?.removeEventListener('message', registrationHandler);
            resolve();
          } else if (message.type === 'error') {
            this.ws?.removeEventListener('message', registrationHandler);
            reject(new Error(message.message));
          }
        } catch (error) {
          reject(error);
        }
      };

      this.ws.addEventListener('message', registrationHandler);
      
      this.ws.send(JSON.stringify({
        type: 'register',
        data: { id: deviceId, userName }
      }));
    });
  }

  async sendMissYouMessage(): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
        reject(new Error('WebSocket not connected'));
        return;
      }

      const messageHandler = (event: MessageEvent) => {
        try {
          const message = JSON.parse(event.data);
          if (message.type === 'miss_you_sent') {
            this.ws?.removeEventListener('message', messageHandler);
            resolve();
          } else if (message.type === 'error') {
            this.ws?.removeEventListener('message', messageHandler);
            reject(new Error(message.message));
          }
        } catch (error) {
          reject(error);
        }
      };

      this.ws.addEventListener('message', messageHandler);
      
      this.ws.send(JSON.stringify({
        type: 'miss_you',
        timestamp: Date.now()
      }));
    });
  }

  private attemptReconnect(): void {
    if (this.reconnectAttempts < this.maxReconnectAttempts) {
      this.reconnectAttempts++;
      console.log(`Attempting to reconnect... (${this.reconnectAttempts}/${this.maxReconnectAttempts})`);
      
      setTimeout(() => {
        this.connect().catch(console.error);
      }, this.reconnectDelay * this.reconnectAttempts);
    } else {
      console.log('Max reconnection attempts reached');
    }
  }

  disconnect(): void {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }

  isConnected(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }
}

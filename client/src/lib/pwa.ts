export class PWAManager {
  private static installPrompt: any = null;

  static init(): void {
    // Register service worker
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js')
        .then(registration => {
          console.log('Service Worker registered successfully');
        })
        .catch(error => {
          console.log('Service Worker registration failed:', error);
        });
    }

    // Listen for install prompt
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      PWAManager.installPrompt = e;
    });
  }

  static async requestNotificationPermission(): Promise<boolean> {
    if ('Notification' in window) {
      const permission = await Notification.requestPermission();
      return permission === 'granted';
    }
    return false;
  }

  static showNotification(title: string, body: string): void {
    if ('Notification' in window && Notification.permission === 'granted') {
      const notification = new Notification(title, {
        body,
        icon: '/icon-192.png',
        badge: '/icon-192.png',
        tag: 'eternalus-message'
      });
      
      // Use navigator.vibrate if available
      if ('vibrate' in navigator) {
        navigator.vibrate([200, 100, 200]);
      }
    }
  }

  static async showInstallPrompt(): Promise<void> {
    if (PWAManager.installPrompt) {
      PWAManager.installPrompt.prompt();
      const result = await PWAManager.installPrompt.userChoice;
      if (result.outcome === 'accepted') {
        console.log('User accepted the install prompt');
      }
      PWAManager.installPrompt = null;
    } else {
      // Show manual install instructions for iOS
      const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
      if (isIOS) {
        alert('To install Thinking of you:\n1. Tap the Share button\n2. Select "Add to Home Screen"\n3. Tap "Add"');
      } else {
        alert('To install Thinking of you, look for the "Install" option in your browser menu.');
      }
    }
  }

  static async registerPushSubscription(deviceId: string): Promise<void> {
    if ('serviceWorker' in navigator && 'PushManager' in window) {
      try {
        const registration = await navigator.serviceWorker.ready;
        const subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: this.urlBase64ToUint8Array(
            'BEl62iUYgUivxIkv69yViEuiBIa40HI8PUsuwbxe8Q6yGHF5SwzQtQdL7FS2l9-g2FV6L5LrA6cjTf0vE1v8JFU' // Replace with your VAPID public key
          )
        });

        // Send subscription to server
        await fetch(`/api/devices/${deviceId}/push-subscription`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ subscription })
        });
      } catch (error) {
        console.error('Push subscription failed:', error);
      }
    }
  }

  private static urlBase64ToUint8Array(base64String: string): Uint8Array {
    const padding = '='.repeat((4 - base64String.length % 4) % 4);
    const base64 = (base64String + padding)
      .replace(/-/g, '+')
      .replace(/_/g, '/');

    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);

    for (let i = 0; i < rawData.length; ++i) {
      outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
  }
}

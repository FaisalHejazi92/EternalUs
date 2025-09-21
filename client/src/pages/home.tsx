import { useState, useEffect } from "react";
import { FloatingHearts } from "@/components/floating-hearts";
import { NameSelection } from "@/components/name-selection";
import { MainInterface } from "@/components/main-interface";
import { WebSocketManager } from "@/lib/websocket";
import { PWAManager } from "@/lib/pwa";

export default function Home() {
  const [selectedUser, setSelectedUser] = useState<string | null>(null);
  const [deviceId, setDeviceId] = useState<string | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [wsManager, setWsManager] = useState<WebSocketManager | null>(null);

  useEffect(() => {
    // Initialize PWA
    PWAManager.init();

    // Check for existing user session
    const storedUser = localStorage.getItem('eternalus_user');
    const storedDeviceId = localStorage.getItem('eternalus_device_id');
    
    if (storedUser && storedDeviceId) {
      setSelectedUser(storedUser);
      setDeviceId(storedDeviceId);
      initializeWebSocket(storedUser, storedDeviceId);
    }
  }, []);

  const initializeWebSocket = async (userName: string, deviceId: string) => {
    const ws = new WebSocketManager();
    
    ws.onConnectionChange = setIsConnected;
    // Message handling will be set up in MainInterface component
    
    try {
      await ws.connect();
      await ws.register(deviceId, userName);
      setWsManager(ws);
    } catch (error) {
      console.error('WebSocket connection failed:', error);
    }
  };

  const handleUserSelection = async (userName: string) => {
    const newDeviceId = generateDeviceId();
    
    setSelectedUser(userName);
    setDeviceId(newDeviceId);
    
    localStorage.setItem('eternalus_user', userName);
    localStorage.setItem('eternalus_device_id', newDeviceId);
    
    await initializeWebSocket(userName, newDeviceId);
  };

  const generateDeviceId = (): string => {
    return 'device_' + Math.random().toString(36).substr(2, 9) + '_' + Date.now();
  };

  const handleLogout = () => {
    localStorage.removeItem('eternalus_user');
    localStorage.removeItem('eternalus_device_id');
    
    if (wsManager) {
      wsManager.disconnect();
    }
    
    setSelectedUser(null);
    setDeviceId(null);
    setIsConnected(false);
    setWsManager(null);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-black via-gray-900 to-black text-white overflow-hidden relative">
      <FloatingHearts />
      
      {!selectedUser ? (
        <NameSelection onUserSelect={handleUserSelection} />
      ) : (
        <MainInterface 
          userName={selectedUser}
          isConnected={isConnected}
          wsManager={wsManager}
          onLogout={handleLogout}
        />
      )}
    </div>
  );
}

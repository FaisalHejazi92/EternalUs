import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { WebSocketManager } from "@/lib/websocket";
import { PWAManager } from "@/lib/pwa";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import type { MessageSummary, DailyMood, GratitudeNote } from "@shared/schema";

interface MainInterfaceProps {
  userName: string;
  isConnected: boolean;
  wsManager: WebSocketManager | null;
  onLogout: () => void;
}

export function MainInterface({ userName, isConnected, wsManager, onLogout }: MainInterfaceProps) {
  const [isSending, setIsSending] = useState(false);
  const [messageNote, setMessageNote] = useState("");
  const [selectedMood, setSelectedMood] = useState<string | null>(null);
  const [gratitudeText, setGratitudeText] = useState("");
  const [partnerMood, setPartnerMood] = useState<{ mood: string; timestamp: Date; streak: number } | null>(null);
  const [nextMeetupDate, setNextMeetupDate] = useState<string>("");
  const [isEditingMeetup, setIsEditingMeetup] = useState(false);
  
  // Swipe-to-unlock Love You button state
  const [swipeProgress, setSwipeProgress] = useState(0);
  const [isSwiping, setIsSwiping] = useState(false);
  const [swipeStartX, setSwipeStartX] = useState(0);
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [showFloatingHearts, setShowFloatingHearts] = useState(false);
  
  const { toast } = useToast();
  const queryClient = useQueryClient();
  
  const partnerName = userName === 'Faisal' ? 'Atool' : 'Faisal';

  // Message type definitions (Love You separated for special swipe functionality)
  const regularMessageTypes = [
    { type: 'miss_you', emoji: '💝', label: 'Miss You' },
    { type: 'hug', emoji: '🤗', label: 'Hug' },
    { type: 'call_me', emoji: '📞', label: 'Call Me' },
    { type: 'thinking_of_you', emoji: '💭', label: 'Thinking' }
  ];
  
  const loveYouType = { type: 'love_you', emoji: '❤️', label: 'Love You' };
  
  const moodTypes = [
    { type: 'heart', emoji: '❤️', label: 'Love' },
    { type: 'happy', emoji: '😊', label: 'Happy' },
    { type: 'sad', emoji: '😔', label: 'Sad' },
    { type: 'tired', emoji: '😴', label: 'Tired' },
    { type: 'thinking', emoji: '🧠', label: 'Thinking' }
  ];

  useEffect(() => {
    // Request notification permission
    PWAManager.requestNotificationPermission();

    // Listen for incoming messages
    if (wsManager) {
      const messageHandler = (message: any) => {
        console.log('MainInterface received message:', message);
        if (message.type === 'message_received') {
          const messageTypeLabels = {
            miss_you: 'misses you',
            hug: 'sent you a hug',
            call_me: 'wants to call you',
            thinking_of_you: 'is thinking of you',
            love_you: 'loves you'
          };
          
          const emoji = message.from === 'Faisal' ? '🖤' : '🤍';
          const action = messageTypeLabels[message.messageType as keyof typeof messageTypeLabels] || 'sent you a message';
          const toastTitle = `${message.from} ${action} ${emoji}`;
          const toastDescription = message.note || "Tap to respond";
          
          toast({
            title: toastTitle,
            description: toastDescription,
            duration: 6000,
          });
          
          // Invalidate summary to refresh count
          queryClient.invalidateQueries({ queryKey: ['/api/messages/summary', userName] });
          
          // Show system notification if permission granted
          if (Notification.permission === 'granted') {
            PWAManager.showNotification(
              toastTitle,
              message.note || "Tap to open EternalUs"
            );
          }
        } else if (message.type === 'partner_mood_update') {
          setPartnerMood({
            mood: message.mood,
            timestamp: new Date(message.timestamp),
            streak: message.streak
          });
          
          const moodEmojis = {
            heart: '❤️',
            happy: '😊',
            sad: '😔',
            tired: '😴',
            thinking: '🧠'
          };
          
          toast({
            title: `${message.fromUser} is feeling ${moodEmojis[message.mood as keyof typeof moodEmojis]}`,
            description: `Streak: ${message.streak} days`,
            duration: 4000,
          });
        } else if (message.type === 'setting_update') {
          if (message.key === 'next_meetup') {
            setNextMeetupDate(message.value);
            toast({
              title: `${partnerName} updated your next meetup`,
              description: new Date(message.value).toLocaleDateString(),
              duration: 4000,
            });
          }
        } else if (message.type === 'gratitude_added') {
          // Refresh gratitude notes when partner adds one
          queryClient.invalidateQueries({ queryKey: ['/api/gratitude/all'] });
          
          toast({
            title: `${message.fromUser} added gratitude ✨`,
            description: "Check the gratitude jar!",
            duration: 4000,
          });
        }
      };
      
      wsManager.onMessage = messageHandler;
      
      // Cleanup function
      return () => {
        if (wsManager.onMessage === messageHandler) {
          wsManager.onMessage = () => {};
        }
      };
    }
  }, [wsManager, toast, userName, queryClient, partnerName]);
  
  // Data fetching hooks
  const { data: dailySummary } = useQuery({
    queryKey: ['/api/messages/summary', userName],
    enabled: !!userName,
  });
  
  const { data: myMood } = useQuery({
    queryKey: ['/api/mood', userName],
    enabled: !!userName,
  });
  
  const { data: streaks } = useQuery({
    queryKey: ['/api/mood/streaks/all'],
  });
  
  const { data: meetupSetting } = useQuery({
    queryKey: ['/api/settings', 'next_meetup'],
    select: (data: any) => data?.value,
  });

  const { data: allGratitudeNotes, isLoading: isLoadingGratitude } = useQuery<GratitudeNote[]>({
    queryKey: ['/api/gratitude/all'],
  });
  
  // Mutations
  const sendMessageMutation = useMutation({
    mutationFn: async (data: { toUser: string; fromUser: string; fromDeviceId: string; messageType: string; note?: string }) => {
      const response = await fetch('/api/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/messages/summary'] });
      setMessageNote("");
    },
  });
  
  const setMoodMutation = useMutation({
    mutationFn: async (data: { userId: string; mood: string; date: string }) => {
      const response = await fetch('/api/mood', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/mood'] });
      queryClient.invalidateQueries({ queryKey: ['/api/mood/streaks/all'] });
    },
  });
  
  const addGratitudeMutation = useMutation({
    mutationFn: async (data: { fromUser: string; text: string }) => {
      const response = await fetch('/api/gratitude', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      return response.json();
    },
    onSuccess: () => {
      setGratitudeText("");
      toast({
        title: "Added to gratitude jar 📝",
        description: "Your note has been saved for later",
        duration: 3000,
      });
    },
  });
  
  const pullGratitudeMutation = useMutation({
    mutationFn: async () => {
      const response = await fetch(`/api/gratitude/random/${userName}`);
      return response.json();
    },
    onSuccess: (note: GratitudeNote | null) => {
      if (note) {
        toast({
          title: `From ${note.fromUser} 📝`,
          description: note.text,
          duration: 8000,
        });
      } else {
        toast({
          title: "Jar is empty for now",
          description: "Add some gratitude notes first!",
          duration: 4000,
        });
      }
    },
  });
  
  const updateMeetupMutation = useMutation({
    mutationFn: async (value: string) => {
      const response = await fetch('/api/settings/next_meetup', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ value }),
      });
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/settings', 'next_meetup'] });
      setIsEditingMeetup(false);
    },
  });
  
  // Initialize meetup date from API
  useEffect(() => {
    if (meetupSetting && !nextMeetupDate) {
      setNextMeetupDate(meetupSetting);
    }
  }, [meetupSetting, nextMeetupDate]);

  const handleSendMessage = async (messageType: string) => {
    if (!wsManager || !isConnected || isSending) return;
    
    setIsSending(true);
    
    try {
      const deviceId = localStorage.getItem('eternalus_device_id');
      if (!deviceId) throw new Error('No device ID found');
      
      await sendMessageMutation.mutateAsync({
        fromUser: userName,
        toUser: partnerName,
        fromDeviceId: deviceId,
        messageType,
        note: messageNote || undefined
      });
      
      const typeLabel = [...regularMessageTypes, loveYouType].find(t => t.type === messageType)?.label || 'message';
      toast({
        title: `${typeLabel} sent! 🤍`,
        description: "Your love has been delivered",
        duration: 3000,
      });
    } catch (error) {
      toast({
        title: "Failed to send message",
        description: "Please check your connection and try again",
        variant: "destructive",
        duration: 3000,
      });
    } finally {
      setIsSending(false);
    }
  };
  
  const handleMoodSelect = async (mood: string) => {
    if (selectedMood === mood) return; // Already selected
    
    setSelectedMood(mood);
    
    try {
      await setMoodMutation.mutateAsync({
        userId: userName,
        mood,
        date: new Date().toISOString().split('T')[0]
      });
      
      const moodLabel = moodTypes.find(m => m.type === mood)?.emoji || mood;
      toast({
        title: `Mood set to ${moodLabel}`,
        description: "Your partner will see this",
        duration: 3000,
      });
    } catch (error) {
      toast({
        title: "Failed to update mood",
        description: "Please try again",
        variant: "destructive",
        duration: 3000,
      });
      setSelectedMood(null);
    }
  };
  
  const handleAddGratitude = async () => {
    if (!gratitudeText.trim()) return;
    
    try {
      await addGratitudeMutation.mutateAsync({
        fromUser: userName,
        text: gratitudeText.trim()
      });
    } catch (error) {
      toast({
        title: "Failed to add gratitude",
        description: "Please try again",
        variant: "destructive",
        duration: 3000,
      });
    }
  };
  
  const handleUpdateMeetup = async () => {
    if (!nextMeetupDate) return;
    
    try {
      await updateMeetupMutation.mutateAsync(nextMeetupDate);
      toast({
        title: "Meetup date updated",
        description: `Set for ${new Date(nextMeetupDate).toLocaleDateString()}`,
        duration: 3000,
      });
    } catch (error) {
      toast({
        title: "Failed to update meetup",
        description: "Please try again",
        variant: "destructive",
        duration: 3000,
      });
    }
  };
  
  const getCountdownText = () => {
    if (!nextMeetupDate) return "No meetup planned";
    
    const now = new Date();
    const meetup = new Date(nextMeetupDate);
    const diff = meetup.getTime() - now.getTime();
    
    if (diff <= 0) return "Meetup time! 🎉";
    
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    
    if (days > 0) {
      return `${days} day${days !== 1 ? 's' : ''} ${hours}h`;
    } else {
      return `${hours} hour${hours !== 1 ? 's' : ''}`;
    }
  };
  
  // Mark messages as read when component mounts
  useEffect(() => {
    if (dailySummary && (dailySummary as MessageSummary).totalCount > 0) {
      const today = new Date().toISOString().split('T')[0];
      fetch('/api/messages/mark-read', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: userName, date: today })
      }).catch(console.error);
    }
  }, [dailySummary, userName]);
  
  // Set current mood from API
  useEffect(() => {
    if (myMood && !selectedMood) {
      setSelectedMood((myMood as DailyMood).mood);
    }
  }, [myMood, selectedMood]);

  const renderDailySummary = () => {
    const summary = dailySummary as MessageSummary;
    if (!summary || summary.totalCount === 0) return null;
    
    const breakdownText = Object.entries(summary.breakdown)
      .map(([type, count]) => {
        const typeData = [...regularMessageTypes, loveYouType].find(t => t.type === type);
        return `${typeData?.emoji || '💝'} ${count} ${typeData?.label?.toLowerCase() || type}`;
      })
      .join(', ');
    
    return (
      <Card className="bg-gray-800/50 border-gray-700 mb-6" data-testid="daily-summary">
        <div className="p-4">
          <div className="text-center">
            <div className="text-lg font-semibold text-white mb-2">
              💫 Today from {partnerName}:
            </div>
            <div className="text-sm text-gray-300">
              {breakdownText}
            </div>
            {summary.hasNotes && (
              <div className="text-xs text-gray-400 mt-2">
                Some messages have notes
              </div>
            )}
          </div>
        </div>
      </Card>
    );
  };

  return (
    <div className="min-h-screen flex flex-col p-6 relative z-10 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between pt-4">
        <div className="flex items-center space-x-3">
          <div 
            className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-500' : 'bg-red-500'} animate-pulse`}
            data-testid="connection-status"
          />
          <span className="text-sm text-gray-400" data-testid="connection-text">
            {isConnected ? 'Connected' : 'Disconnected'}
          </span>
        </div>
        
        <div className="text-right">
          <div className="text-lg font-semibold text-white" data-testid="current-user">
            {userName}
          </div>
          <button 
            onClick={PWAManager.showInstallPrompt}
            className="text-xs text-gray-400 hover:text-white transition-colors"
            data-testid="install-prompt"
          >
            Add to Home Screen
          </button>
        </div>
      </div>
      
      {/* Daily Summary */}
      {renderDailySummary()}

      {/* Message Type Buttons */}
      <Card className="bg-gray-800/50 border-gray-700">
        <div className="p-4">
          <div className="text-center mb-4">
            <h3 className="text-lg font-semibold text-white">Send to {partnerName}:</h3>
          </div>
          
          <div className="grid grid-cols-2 gap-3 mb-4">
            {regularMessageTypes.map((type: any) => (
              <Button
                key={type.type}
                onClick={() => handleSendMessage(type.type)}
                disabled={!isConnected || isSending}
                className="bg-white hover:bg-gray-100 text-black font-semibold py-3 px-4 rounded-lg flex items-center space-x-2 transition-all duration-300 hover:scale-105 active:scale-95 disabled:opacity-50"
                data-testid={`message-button-${type.type}`}
              >
                <span className="text-lg">{type.emoji}</span>
                <span>{type.label}</span>
              </Button>
            ))}
          </div>
          
          {/* Special Swipe-to-Unlock Love You Button */}
          <div className="mb-4 relative">
            <div 
              className={`relative w-full h-16 rounded-lg overflow-hidden cursor-pointer select-none transition-all duration-500 ${
                isUnlocked 
                  ? 'bg-gradient-to-r from-yellow-400 to-pink-400 transform scale-105' 
                  : 'bg-gradient-to-r from-pink-500 to-red-500'
              }`}
              onMouseDown={(e) => {
                if (isUnlocked) return;
                setIsSwiping(true);
                const clientX = e.clientX;
                setSwipeStartX(clientX);
                setSwipeProgress(0);
                e.preventDefault();
              }}
              onMouseMove={(e) => {
                if (!isSwiping || isUnlocked) return;
                e.preventDefault();
                const deltaX = e.clientX - swipeStartX;
                const maxSwipe = 180;
                const progress = Math.max(0, Math.min(100, (deltaX / maxSwipe) * 100));
                setSwipeProgress(progress);
              }}
              onMouseUp={() => {
                if (isUnlocked) return;
                if (swipeProgress >= 85) {
                  setIsUnlocked(true);
                  setShowFloatingHearts(true);
                  handleSendMessage('love_you');
                  toast({
                    title: "💖 Love Unlocked! 💖",
                    description: "Your love has been sent with floating hearts!",
                    duration: 3000,
                  });
                  
                  // Auto-reset after 3 seconds
                  setTimeout(() => {
                    setIsUnlocked(false);
                    setShowFloatingHearts(false);
                    setSwipeProgress(0);
                  }, 3000);
                } else {
                  // Smooth snap back
                  setSwipeProgress(0);
                }
                setIsSwiping(false);
                setSwipeStartX(0);
              }}
              onMouseLeave={() => {
                if (isSwiping && !isUnlocked) {
                  setIsSwiping(false);
                  setSwipeProgress(0);
                  setSwipeStartX(0);
                }
              }}
              onTouchStart={(e) => {
                if (isUnlocked) return;
                setIsSwiping(true);
                const clientX = e.touches[0].clientX;
                setSwipeStartX(clientX);
                setSwipeProgress(0);
                e.preventDefault();
              }}
              onTouchMove={(e) => {
                if (!isSwiping || isUnlocked) return;
                e.preventDefault();
                const deltaX = e.touches[0].clientX - swipeStartX;
                const maxSwipe = 180;
                const progress = Math.max(0, Math.min(100, (deltaX / maxSwipe) * 100));
                setSwipeProgress(progress);
              }}
              onTouchEnd={() => {
                if (isUnlocked) return;
                if (swipeProgress >= 85) {
                  setIsUnlocked(true);
                  setShowFloatingHearts(true);
                  handleSendMessage('love_you');
                  toast({
                    title: "💖 Love Unlocked! 💖",
                    description: "Your love has been sent with floating hearts!",
                    duration: 3000,
                  });
                  
                  // Auto-reset after 3 seconds
                  setTimeout(() => {
                    setIsUnlocked(false);
                    setShowFloatingHearts(false);
                    setSwipeProgress(0);
                  }, 3000);
                } else {
                  // Smooth snap back
                  setSwipeProgress(0);
                }
                setIsSwiping(false);
                setSwipeStartX(0);
              }}
              data-testid="swipe-love-button"
            >
              {/* Background progress */}
              <div 
                className="absolute top-0 left-0 h-full bg-white/30 transition-all duration-300 ease-out"
                style={{ 
                  width: `${isUnlocked ? 100 : swipeProgress}%`,
                  transition: isSwiping ? 'none' : 'width 0.5s ease-out'
                }}
              />
              
              {/* Swipe indicator heart */}
              <div 
                className={`absolute top-2 left-2 w-12 h-12 bg-white rounded-full flex items-center justify-center text-2xl shadow-lg transition-all duration-300 ease-out ${
                  isUnlocked ? 'animate-pulse' : ''
                }`}
                style={{ 
                  transform: `translateX(${isUnlocked ? 160 : Math.min(swipeProgress * 1.6, 160)}px)`,
                  transition: isSwiping && !isUnlocked ? 'none' : 'transform 0.5s ease-out',
                  fontSize: isUnlocked ? '1.8rem' : '1.5rem'
                }}
              >
                {isUnlocked ? '💖' : '❤️'}
              </div>
              
              {/* Text */}
              <div className="flex items-center justify-center h-full text-white font-bold text-lg transition-all duration-300">
                {isUnlocked 
                  ? '🌟 Love Sent! 🌟' 
                  : swipeProgress >= 85 
                    ? '💖 Release to unlock! 💖' 
                    : 'Swipe to send love ➜'
                }
              </div>
            </div>
            
            {/* Floating Hearts Animation */}
            {showFloatingHearts && (
              <div className="absolute inset-0 pointer-events-none">
                {[...Array(8)].map((_, i) => (
                  <div
                    key={i}
                    className="absolute text-2xl animate-ping"
                    style={{
                      left: `${20 + (i * 10)}%`,
                      top: `${30 + (i % 2) * 20}%`,
                      animationDelay: `${i * 200}ms`,
                      animationDuration: '2s'
                    }}
                  >
                    💕
                  </div>
                ))}
              </div>
            )}
          </div>
          
          {/* Optional Note Input */}
          <div className="space-y-2">
            <Textarea
              value={messageNote}
              onChange={(e) => setMessageNote(e.target.value)}
              placeholder="Add a note (optional)..."
              className="bg-gray-700 border-gray-600 text-white resize-none"
              rows={2}
              maxLength={140}
              data-testid="message-note-input"
            />
            <div className="text-xs text-gray-400 text-right">
              {messageNote.length}/140
            </div>
          </div>
        </div>
      </Card>

      {/* Mood Section */}
      <Card className="bg-gray-800/50 border-gray-700">
        <div className="p-4">
          <div className="text-center mb-4">
            <h3 className="text-lg font-semibold text-white">How are you feeling?</h3>
            {partnerMood && (
              <div className="text-sm text-gray-300 mt-2">
                {partnerName}: {moodTypes.find(m => m.type === partnerMood.mood)?.emoji} 
                (Streak: {partnerMood.streak} days)
              </div>
            )}
          </div>
          
          <div className="flex justify-center space-x-4">
            {moodTypes.map((mood) => (
              <Button
                key={mood.type}
                onClick={() => handleMoodSelect(mood.type)}
                variant={selectedMood === mood.type ? "default" : "outline"}
                className={`text-2xl w-12 h-12 rounded-full ${
                  selectedMood === mood.type 
                    ? 'bg-white text-black' 
                    : 'bg-gray-700 border-gray-600 hover:bg-gray-600'
                }`}
                data-testid={`mood-button-${mood.type}`}
              >
                {mood.emoji}
              </Button>
            ))}
          </div>
          
          {streaks && (
            <div className="text-center mt-4 text-sm text-gray-400">
              Your streak: {String((streaks as any)?.[userName.toLowerCase() as 'faisal' | 'atool'] ?? 0)} days
            </div>
          )}
        </div>
      </Card>

      {/* Meetup Countdown */}
      <Card className="bg-gray-800/50 border-gray-700">
        <div className="p-4">
          <div className="text-center">
            <h3 className="text-lg font-semibold text-white mb-2">Next Together</h3>
            <div className="text-2xl font-bold text-white mb-2">
              {getCountdownText()} 🎯
            </div>
            
            {isEditingMeetup ? (
              <div className="space-y-2">
                <Input
                  type="datetime-local"
                  value={nextMeetupDate}
                  onChange={(e) => setNextMeetupDate(e.target.value)}
                  className="bg-gray-700 border-gray-600 text-white"
                  data-testid="meetup-date-input"
                />
                <div className="space-x-2">
                  <Button 
                    onClick={handleUpdateMeetup}
                    size="sm"
                    className="bg-white text-black hover:bg-gray-100"
                    data-testid="save-meetup-button"
                  >
                    Save
                  </Button>
                  <Button 
                    onClick={() => setIsEditingMeetup(false)}
                    size="sm"
                    variant="outline"
                    className="border-gray-600 text-gray-300 hover:bg-gray-700"
                    data-testid="cancel-meetup-button"
                  >
                    Cancel
                  </Button>
                </div>
              </div>
            ) : (
              <Button 
                onClick={() => setIsEditingMeetup(true)}
                size="sm"
                variant="outline"
                className="border-gray-600 text-gray-300 hover:bg-gray-700"
                data-testid="edit-meetup-button"
              >
                Edit Date
              </Button>
            )}
          </div>
        </div>
      </Card>

      {/* Gratitude Jar */}
      <Card className="bg-gray-800/50 border-gray-700">
        <div className="p-4">
          <div className="text-center mb-4">
            <h3 className="text-lg font-semibold text-white">Gratitude Jar 📝</h3>
          </div>
          
          <div className="space-y-3">
            <div className="flex space-x-2">
              <Input
                value={gratitudeText}
                onChange={(e) => setGratitudeText(e.target.value)}
                placeholder="Add something you're grateful for..."
                className="bg-gray-700 border-gray-600 text-white flex-1"
                maxLength={200}
                data-testid="gratitude-input"
              />
              <Button
                onClick={handleAddGratitude}
                disabled={!gratitudeText.trim()}
                className="bg-white text-black hover:bg-gray-100"
                data-testid="add-gratitude-button"
              >
                Add
              </Button>
            </div>
            
            {/* Display all gratitude notes directly */}
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {isLoadingGratitude ? (
                <div className="text-center text-gray-400 py-4">
                  Loading gratitude notes...
                </div>
              ) : allGratitudeNotes && Array.isArray(allGratitudeNotes) && allGratitudeNotes.length > 0 ? (
                allGratitudeNotes.map((note: any, index: number) => (
                  <div key={note.id || index} className="bg-gray-700/50 rounded-lg p-3">
                    <div className="text-sm text-white">{note.text}</div>
                    <div className="text-xs text-gray-400 mt-1">
                      From {note.fromUser} • {note.createdAt ? new Date(note.createdAt).toLocaleDateString() : 'Recently'}
                    </div>
                  </div>
                ))
              ) : (
                <div className="text-center text-gray-400 py-4">
                  No gratitude notes yet. Add one above! ✨
                </div>
              )}
            </div>
          </div>
        </div>
      </Card>

      {/* Footer */}
      <div className="text-center text-sm text-gray-400 pb-4">
        <div className="flex items-center justify-center space-x-4">
          <span data-testid="footer-text">Made with 🤍 for Faisal & Atool</span>
          <button 
            onClick={onLogout}
            className="text-xs text-gray-500 hover:text-gray-300 transition-colors underline"
            data-testid="logout-button"
          >
            Switch User
          </button>
        </div>
      </div>
    </div>
  );
}
import { useEffect, useState } from "react";

interface Heart {
  id: string;
  type: '🤍' | '🖤';
  left: number;
  delay: number;
  duration: number;
}

export function FloatingHearts() {
  const [hearts, setHearts] = useState<Heart[]>([]);

  useEffect(() => {
    const createHeart = (): Heart => ({
      id: Math.random().toString(36).substr(2, 9),
      type: Math.random() < 0.7 ? '🤍' : '🖤', // 70% white hearts
      left: Math.random() * 100,
      delay: Math.random() * 2,
      duration: 6 + Math.random() * 4,
    });

    // Create initial hearts
    const initialHearts = Array.from({ length: 5 }, createHeart);
    setHearts(initialHearts);

    // Continue creating hearts
    const interval = setInterval(() => {
      setHearts(prevHearts => {
        const newHeart = createHeart();
        // Remove old hearts and add new one
        const updatedHearts = prevHearts.filter(heart => 
          Date.now() - parseInt(heart.id, 36) < 10000
        );
        return [...updatedHearts, newHeart];
      });
    }, 2000);

    return () => clearInterval(interval);
  }, []);

  return (
    <div className="fixed inset-0 pointer-events-none z-0" data-testid="floating-hearts-container">
      {hearts.map((heart) => (
        <div
          key={heart.id}
          className="absolute text-4xl opacity-60 animate-float"
          style={{
            left: `${heart.left}vw`,
            animationDelay: `${heart.delay}s`,
            animationDuration: `${heart.duration}s`,
          }}
          data-testid={`floating-heart-${heart.id}`}
        >
          {heart.type}
        </div>
      ))}
    </div>
  );
}

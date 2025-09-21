import { Card } from "@/components/ui/card";

interface NameSelectionProps {
  onUserSelect: (userName: string) => void;
}

export function NameSelection({ onUserSelect }: NameSelectionProps) {
  const users = ['Faisal', 'Atool'];

  return (
    <div className="min-h-screen flex items-center justify-center p-6 relative z-10">
      <div className="max-w-md w-full space-y-8 text-center">
        <div className="space-y-4">
          <h1 className="text-4xl font-bold text-white" data-testid="app-title">
            Thinking of you
          </h1>
          <p className="text-gray-400 text-lg" data-testid="app-subtitle">
            Choose your identity
          </p>
        </div>
        
        <div className="grid grid-cols-1 gap-6">
          {users.map((userName) => (
            <Card
              key={userName}
              className="name-card bg-gradient-to-br from-gray-800 to-gray-900 border-gray-700 hover:border-gray-500 transition-all duration-300 cursor-pointer hover:transform hover:-translate-y-1 hover:shadow-xl hover:shadow-white/5"
              onClick={() => onUserSelect(userName)}
              data-testid={`select-user-${userName.toLowerCase()}`}
            >
              <div className="p-8 flex items-center space-x-4">
                <div className="text-4xl">
                  {userName === 'Faisal' ? '🖤' : '🤍'}
                </div>
                <div>
                  <div className="text-2xl font-semibold text-white mb-2" data-testid={`username-${userName.toLowerCase()}`}>
                    {userName}
                  </div>
                  <div className="text-gray-400" data-testid={`tap-instruction-${userName.toLowerCase()}`}>
                    Tap to connect
                  </div>
                </div>
              </div>
            </Card>
          ))}
        </div>

        <div className="text-sm text-gray-500" data-testid="app-disclaimer">
          This app is exclusively for Faisal & Atool
        </div>
      </div>
    </div>
  );
}

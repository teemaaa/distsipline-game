import { useState } from "react";

interface NicknameEditorProps {
  currentNickname: string;
  onSave: (nickname: string) => Promise<void>;
  onCancel: () => void;
}

export default function NicknameEditor({ currentNickname, onSave, onCancel }: NicknameEditorProps) {
  const [nickname, setNickname] = useState(currentNickname);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!nickname.trim()) return;
    
    try {
      setIsSubmitting(true);
      await onSave(nickname.trim());
    } catch (error) {
      console.error("Failed to update nickname:", error);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="mb-4">
      <div className="flex items-start space-x-2">
        <div className="flex-1">
          <input
            type="text"
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-300 focus:border-primary"
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            disabled={isSubmitting}
          />
          <p className="text-xs text-gray-500 mt-1">
            Choose a nickname that will be displayed to other players
          </p>
        </div>
        <div className="flex space-x-1">
          <button
            className={`p-2 bg-primary text-white rounded-md hover:bg-primary-600 focus:outline-none ${isSubmitting ? 'opacity-50 cursor-not-allowed' : ''}`}
            onClick={handleSubmit}
            disabled={isSubmitting}
          >
            <span className="material-icons text-sm">
              {isSubmitting ? "hourglass_empty" : "check"}
            </span>
          </button>
          <button
            className="p-2 bg-gray-200 text-gray-600 rounded-md hover:bg-gray-300 focus:outline-none"
            onClick={onCancel}
            disabled={isSubmitting}
          >
            <span className="material-icons text-sm">close</span>
          </button>
        </div>
      </div>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { 
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";

interface LanguageSelectorProps {
  currentLanguage: string;
  onSaveLanguage: (language: string) => Promise<void>;
}

interface Language {
  code: string;
  name: string;
  flag: string;
}

const languages: Language[] = [
  { code: 'ru', name: 'Русский', flag: '🇷🇺' },
  { code: 'en', name: 'English', flag: '🇬🇧' },
  { code: 'de', name: 'Deutsch', flag: '🇩🇪' },
  { code: 'fr', name: 'Français', flag: '🇫🇷' },
  { code: 'es', name: 'Español', flag: '🇪🇸' },
  { code: 'it', name: 'Italiano', flag: '🇮🇹' },
  { code: 'zh', name: '中文', flag: '🇨🇳' },
];

export default function LanguageSelector({ currentLanguage, onSaveLanguage }: LanguageSelectorProps) {
  const [selectedLanguage, setSelectedLanguage] = useState<string>(currentLanguage || 'ru');
  const [isChanged, setIsChanged] = useState(false);
  const { toast } = useToast();

  // Устанавливаем начальное значение при изменении входных данных
  useEffect(() => {
    setSelectedLanguage(currentLanguage || 'ru');
    setIsChanged(false);
  }, [currentLanguage]);

  const handleLanguageChange = (value: string) => {
    setSelectedLanguage(value);
    setIsChanged(value !== currentLanguage);
  };

  const handleSave = async () => {
    try {
      await onSaveLanguage(selectedLanguage);
      setIsChanged(false);
      toast({
        title: "Успешно",
        description: "Язык успешно изменен",
        variant: "default",
      });
    } catch (error) {
      toast({
        title: "Ошибка",
        description: "Не удалось изменить язык. Пожалуйста, повторите попытку.",
        variant: "destructive",
      });
    }
  };

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="language-select">Выберите язык</Label>
        <Select value={selectedLanguage} onValueChange={handleLanguageChange}>
          <SelectTrigger id="language-select" className="w-full">
            <SelectValue placeholder="Выберите язык" />
          </SelectTrigger>
          <SelectContent>
            {languages.map((lang) => (
              <SelectItem key={lang.code} value={lang.code}>
                <span className="flex items-center">
                  <span className="mr-2">{lang.flag}</span>
                  <span>{lang.name}</span>
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      
      {isChanged && (
        <Button onClick={handleSave} className="w-full">
          Сохранить
        </Button>
      )}
    </div>
  );
}
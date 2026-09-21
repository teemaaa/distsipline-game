import { User, Task, Activity, Achievement, UserAchievement, Duel, RatingSeason as DbRatingSeason, UserRating as DbUserRating, TeamRating as DbTeamRating } from "@shared/schema";

export interface UserContextType {
  user: User | null;
  isLoading: boolean;
  error: Error | null;
  updateUser: (updates: Partial<Omit<User, "telegram_id">>) => Promise<void>;
  refetchUser: () => Promise<any>;
}

export interface ActivityWithDate extends Activity {
  formattedDate: string;
}

export interface UserAchievementWithDetails extends UserAchievement {
  achievement: Achievement;
  progressPercentage: number;
}

export interface NavItem {
  label: string;
  path: string;
  icon: string;
  isExternal?: boolean;
}

export interface DuelWithParticipants extends Omit<Duel, 'participants' | 'participant_progress' | 'team_a' | 'team_b'> {
  challenger?: User;
  opponent?: User;
  participants?: string[] | null;
  participant_progress?: Record<string, number> | null;
  team_a?: string[] | null;
  team_b?: string[] | null;
}

export interface CreateDuelData {
  title: string;
  description: string | null;
  challenger_id: string;
  type: 'individual' | 'team';
  participants: string[];
  team_a: string[];
  team_b: string[];
  stake: number;
  prize_pool: number;
  required_level: number;
  condition_type: 'tasks' | 'stars' | 'days';
  condition_value: number;
  is_public: boolean;
  status: string;
  ends_at: string | null;
}

export interface RatingSeason extends DbRatingSeason {
  // Расширяем тип, если потребуется добавить дополнительные поля
}

export interface UserRating extends Omit<DbUserRating, 'members'> {
  user?: User; // Информация о пользователе для отображения в рейтинге
  wins: number; // Количество побед (duel_wins в базе)
  losses: number; // Количество поражений (duel_losses в базе)
}

export interface TeamRating extends Omit<DbTeamRating, 'members'> {
  isMyTeam?: boolean; // Флаг, указывающий, является ли команда моей
  members: string[]; // ID членов команды
  wins: number; // Количество побед (duel_wins в базе)
  losses: number; // Количество поражений (duel_losses в базе)
}

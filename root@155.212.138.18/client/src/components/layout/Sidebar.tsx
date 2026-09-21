import { Link, useLocation } from "wouter";
import { NavItem } from "@/types";
import { User } from "@shared/schema";
import { cn } from "@/lib/utils";

interface SidebarProps {
  isOpen: boolean;
  user: User | null;
}

const navItems: NavItem[] = [
  { label: "Видеообращения", path: "/video-messages", icon: "video_library" },
  { label: "Задачи", path: "/", icon: "dashboard" },
  { label: "Профиль", path: "/profile", icon: "person" },
  { label: "Игровая карта", path: "/game-map", icon: "map" },
  { label: "Дуэли", path: "/duels", icon: "flash_on" },
  // { label: "Рефералы", path: "/referral-system", icon: "group_add" },
  { label: "Магазин", path: "/shop", icon: "store" },
  { label: "Правила игры", path: "/rules", icon: "check_circle" },
  { label: "Настройки", path: "/settings", icon: "settings" },
  { label: "Техническая поддержка", path: "/tech-support", icon: "support" },
  // { label: "Блог создателя", path: "https://t.me/weakness_is_banned", icon: "article", isExternal: true },
  { label: "Блог создателя", path: "/blog", icon: "article"}
];

export default function Sidebar({ isOpen, user }: SidebarProps) {
  const [location] = useLocation();

  // Check if user is admin
  const isAdmin = user?.telegram_id === "123456789" || user?.telegram_id === "1961549934";

  return (
    <aside
      id="sidebar"
      className={`fixed inset-y-0 left-0 bg-card shadow-xl max-h-screen w-[280px] 
        ${isOpen ? "translate-x-0" : "-translate-x-full"}
        md:translate-x-0 transition-transform duration-300 ease-in-out z-50`}
    >
      {/* Sidebar Header */}
      <div className="flex items-center justify-center h-16 border-b">
        <h1 className="text-xl font-bold text-primary flex items-center">
          <span className="material-icons mr-2">rocket_launch</span>
          БОГ ДИСЦИПЛИНЫ
        </h1>
      </div>

      {/* Sidebar Navigation */}
      <nav className="py-4">
        <ul>
          {navItems.map((item) => (
            <li key={item.path}>
              {item.isExternal ? (
                <a
                  href={item.path}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center py-2 px-4 text-gray-500 hover:text-primary hover:bg-gray-50 transition-colors"
                >
                  <span className="material-icons mr-3">{item.icon}</span>
                  {item.label}
                </a>
              ) : (
                <Link 
                  href={item.path}
                  className={`flex items-center py-2 px-4 ${
                    location === item.path
                      ? "sidebar-link active text-primary font-medium border-l-4 border-primary bg-primary-50"
                      : "text-gray-500 hover:text-primary hover:bg-gray-50"
                  } transition-colors`}
                >
                  <span className="material-icons mr-3">{item.icon}</span>
                  {item.label}
                </Link>
              )}
            </li>
          ))}
          
          {/* Admin Panel Link - Only visible for admin users */}
          {isAdmin && (
            <li>
              <Link 
                href="/admin"
                className={cn(
                  "flex items-center py-2 px-4 transition-colors",
                  location === "/admin"
                    ? "sidebar-link active text-primary font-medium border-l-4 border-primary bg-primary-50"
                    : "text-gray-500 hover:text-primary hover:bg-gray-50"
                )}
              >
                <span className="material-icons mr-3">admin_panel_settings</span>
                Админ-панель
              </Link>
            </li>
          )}
        </ul>
      </nav>
    </aside>
  );
}
import { Router, Request, Response, NextFunction } from "express";
import { storage } from "./storage";

// Create admin router
const adminRouter = Router();

// Middleware to check if the user is an admin
const isAdmin = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const adminId = "123456789"; // ID пользователя-администратора
    // Get the user ID from the session (the way other API routes get it)
    const requesterId = req.headers["x-user-id"] as string;
    
    console.log("Admin auth check - requesterId:", requesterId, "adminId:", adminId);
    
    if (requesterId === adminId) {
      next();
    } else {
      return res.status(403).json({
        success: false,
        message: "Доступ запрещен. Требуются права администратора."
      });
    }
  } catch (error) {
    console.error("Admin middleware error:", error);
    return res.status(500).json({
      success: false,
      message: "Внутренняя ошибка сервера"
    });
  }
};

// Apply admin middleware to all admin routes
adminRouter.use(isAdmin);

// Получить информацию о пользователе (для админ-панели)
adminRouter.get("/users/:userId", async (req, res) => {
  try {
    const userId = req.params.userId;
    console.log("[ADMIN] Getting user info for ID:", userId);
    
    // Получаем пользователя
    const user = await storage.getUserByTelegramId(userId);
    
    if (!user) {
      console.log("[ADMIN] User not found:", userId);
      return res.status(404).json({
        success: false,
        message: "Пользователь не найден"
      });
    }
    
    console.log("[ADMIN] Found user:", user);
    
    return res.json({
      success: true,
      user: user
    });
  } catch (error) {
    console.error("Admin get user error:", error);
    return res.status(500).json({
      success: false,
      message: "Внутренняя ошибка сервера"
    });
  }
});

// Разблокировать все уровни для пользователя
adminRouter.post("/users/:userId/unlock-all-levels", async (req, res) => {
  try {
    const userId = req.params.userId;
    console.log("[ADMIN] Unlocking all levels for user ID:", userId);
    
    // Получаем пользователя
    const user = await storage.getUserByTelegramId(userId);
    
    if (!user) {
      console.log("[ADMIN] User not found:", userId);
      return res.status(404).json({
        success: false,
        message: "Пользователь не найден"
      });
    }
    
    // Разблокируем все уровни
    const updatedUser = await storage.updateUser(userId, {
      allLevelsUnlocked: true
    });
    
    console.log("[ADMIN] User levels unlocked, updated user:", updatedUser);
    
    // Создаем запись об активности
    await storage.createActivity({
      userId,
      type: "admin_action",
      description: "Администратор разблокировал все уровни",
      pointsEarned: 0,
      coinsEarned: 0
    });
    
    return res.json({
      success: true,
      message: "Все уровни разблокированы",
      user: updatedUser
    });
  } catch (error) {
    console.error("Admin unlock levels error:", error);
    return res.status(500).json({
      success: false,
      message: "Внутренняя ошибка сервера"
    });
  }
});

// Сбросить пользователя до 1 уровня
adminRouter.post("/users/:userId/reset-to-level1", async (req, res) => {
  try {
    const userId = req.params.userId;
    console.log("[ADMIN] Resetting user to level 1, user ID:", userId);
    
    // Получаем пользователя
    const user = await storage.getUserByTelegramId(userId);
    
    if (!user) {
      console.log("[ADMIN] User not found:", userId);
      return res.status(404).json({
        success: false,
        message: "Пользователь не найден"
      });
    }
    
    // Сбрасываем пользователя до уровня 1
    const updatedUser = await storage.updateUser(userId, {
      level: 1,
      allLevelsUnlocked: false
    });
    
    console.log("[ADMIN] User reset to level 1, updated user:", updatedUser);
    
    // Создаем запись об активности
    await storage.createActivity({
      userId,
      type: "admin_action",
      description: "Администратор сбросил пользователя до 1 уровня",
      pointsEarned: 0,
      coinsEarned: 0
    });
    
    return res.json({
      success: true,
      message: "Пользователь сброшен до 1 уровня",
      user: updatedUser
    });
  } catch (error) {
    console.error("Admin reset to level 1 error:", error);
    return res.status(500).json({
      success: false,
      message: "Внутренняя ошибка сервера"
    });
  }
});

// Заблокировать/разблокировать пользователя
adminRouter.post("/users/:userId/toggle-block", async (req, res) => {
  try {
    const userId = req.params.userId;
    const { blocked } = req.body;
    
    console.log("[ADMIN] Toggle block for user ID:", userId, "block status:", blocked);
    
    // Получаем пользователя
    const user = await storage.getUserByTelegramId(userId);
    
    if (!user) {
      console.log("[ADMIN] User not found:", userId);
      return res.status(404).json({
        success: false,
        message: "Пользователь не найден"
      });
    }
    
    // Блокируем/разблокируем пользователя
    const updatedUser = await storage.updateUser(userId, {
      is_blocked: blocked
    });
    
    console.log("[ADMIN] User block status updated to:", blocked, "updated user:", updatedUser);
    
    // Создаем запись об активности
    await storage.createActivity({
      userId,
      type: "admin_action",
      description: blocked ? "Администратор заблокировал пользователя" : "Администратор разблокировал пользователя",
      pointsEarned: 0,
      coinsEarned: 0
    });
    
    return res.json({
      success: true,
      blocked: blocked,
      message: blocked ? "Пользователь заблокирован" : "Пользователь разблокирован",
      user: updatedUser
    });
  } catch (error) {
    console.error("Admin toggle block error:", error);
    return res.status(500).json({
      success: false,
      message: "Внутренняя ошибка сервера"
    });
  }
});

export default adminRouter;
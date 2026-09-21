import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { UserProvider } from "./contexts/UserContext";
import MainLayout from "./components/layout/MainLayout";
import VideoMessagesPage from "./pages/VideoMessagesPage";
import ProfilePage from "./pages/ProfilePage";
import TasksPage from "./pages/TasksPage";
import DuelsPage from "./pages/DuelsPage";
import SettingsPage from "./pages/SettingsPage";
import GameMapPage from "./pages/GameMapPage";
import ShopPage from "./pages/ShopPage";
import WalletPage from "./pages/WalletPage";
import WallpapersPage from "./pages/Wallpapers";
import PaymentResultPage from "./pages/PaymentResultPage";
import NotFound from "@/pages/not-found";
import AllDuelsPage from './pages/AllDuelsPage';
import ReferralSystemPage from './pages/ReferralSystemPage';
import RulesPage from './pages/RulesPage';
import AdminPage from './pages/AdminPage';
import TechSupportPage from './pages/TechSupportPage';
import BlogPage from "@/pages/BlogPage.tsx";

function Router() {
  return (
    <>
      <Switch>
        <Route path="/result/:paymentId?">
          <PaymentResultPage />
        </Route>
        <Route>
          <MainLayout>
            <Switch>
              <Route path="/" component={TasksPage} />
              <Route path="/game" component={TasksPage} />
              <Route path="/app" component={TasksPage} />
              <Route path="/video-messages" component={VideoMessagesPage} />
              <Route path="/profile" component={ProfilePage} />
              <Route path="/rules" component={RulesPage} />
              <Route path="/duels/all" component={AllDuelsPage} />
              <Route path="/duels" component={DuelsPage} />
              <Route path="/game-map" component={GameMapPage} />
              <Route path="/shop" component={ShopPage} />
              <Route path="/wallet" component={WalletPage} />
              <Route path="/settings" component={SettingsPage} />
              <Route path="/wallpapers" component={WallpapersPage} />
              <Route path="/referral-system" component={ReferralSystemPage} />
              <Route path="/tech-support" component={TechSupportPage} />
              <Route path="/admin" component={AdminPage} />
              <Route path="/blog" component={BlogPage} />
              <Route component={NotFound} />
            </Switch>
          </MainLayout>
        </Route>
      </Switch>
    </>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <UserProvider>
        <Router />
        <Toaster />
      </UserProvider>
    </QueryClientProvider>
  );
}

export default App;
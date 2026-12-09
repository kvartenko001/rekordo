import { Toaster } from "@/shared/ui/toaster";
import { Toaster as Sonner } from "@/shared/ui/sonner";
import { TooltipProvider } from "@/shared/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { useColorScheme } from "@/shared/hooks/useColorScheme";
import { Layout } from "@/app/layout/Layout";
import Index from "@/app/pages/Index";
import AuthPage from "@/core/auth/pages/AuthPage";
import NotFound from "@/app/pages/NotFound";
import { SETTINGS_SCREEN, screensFor, KioskPage, CheckinPage } from "@/app/navigation";
import { InviteLanding, InviteAcceptor } from "@/core/auth/InviteHandler";
import { getActiveNiche } from "@/niches";
import PinEntryScreen from "@/core/auth/components/PinEntryScreen";
import { useState, useEffect, Suspense, lazy } from "react";
import { supabase } from "@/shared/api/supabase/client";
import { resetCurrentOrg } from "@/shared/api/org";
import type { Session } from "@supabase/supabase-js";

const queryClient = new QueryClient();
const BookingPage = lazy(() => import("@/modules/booking/pages/BookingPage"));
/** The client booking page is public: no login, no PIN. */
const isPublicPage = () => window.location.pathname.startsWith(`${import.meta.env.BASE_URL}book/`);
const niche = getActiveNiche();
const screens = screensFor(niche);

const App = () => {
  useColorScheme();
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [isPinVerified, setIsPinVerified] = useState(false);

  useEffect(() => {
    const INACTIVITY_KEY = "lastActiveAt";
    const getTimeoutMs = () => {
      const hours = Number(localStorage.getItem("inactivityTimeoutHours")) || 24;
      return hours * 60 * 60 * 1000;
    };

    const checkInactivity = async () => {
      const last = Number(localStorage.getItem(INACTIVITY_KEY));
      if (last && Date.now() - last > getTimeoutMs()) {
        localStorage.removeItem(INACTIVITY_KEY);
        sessionStorage.removeItem("pinVerified");
        await supabase.auth.signOut();
        return true;
      }
      return false;
    };

    const markActive = () => {
      localStorage.setItem(INACTIVITY_KEY, String(Date.now()));
    };

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
      resetCurrentOrg();
      if (!newSession) {
        sessionStorage.removeItem("pinVerified");
        setIsPinVerified(false);
      } else {
        markActive();
      }
    });

    (async () => {
      const { data } = await supabase.auth.getSession();
      if (data.session) {
        const signedOut = await checkInactivity();
        if (signedOut) {
          setSession(null);
        } else {
          setSession(data.session);
          markActive();
        }
      }
      setAuthLoading(false);
    })();

    const activityEvents = ["mousedown", "keydown", "touchstart", "scroll", "visibilitychange"];
    const onActivity = () => {
      if (document.visibilityState === "hidden") return;
      markActive();
    };
    activityEvents.forEach((e) => window.addEventListener(e, onActivity, { passive: true }));

    const interval = window.setInterval(() => { checkInactivity(); }, 60 * 1000);

    return () => {
      subscription.unsubscribe();
      activityEvents.forEach((e) => window.removeEventListener(e, onActivity));
      window.clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    const pinEnabled = localStorage.getItem("pinEnabled") === "true";
    const pinVerified = sessionStorage.getItem("pinVerified") === "true";
    setIsPinVerified(!pinEnabled || pinVerified);
  }, [session]);

  if (authLoading) return null;

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <div className="min-h-screen bg-background text-foreground">
          <BrowserRouter basename={import.meta.env.BASE_URL}>
            <Toaster />
            <Sonner />
            {isPublicPage() ? (
              <Routes>
                <Route path="/book/:slug" element={<Suspense fallback={null}><BookingPage /></Suspense>} />
                <Route path="*" element={<NotFound />} />
              </Routes>
            ) : !session ? (
              <Routes>
                <Route path="/auth" element={<AuthPage />} />
                <Route path="/invite" element={<InviteLanding />} />
                <Route path="*" element={<Navigate to="/auth" replace />} />
              </Routes>
            ) : !isPinVerified ? (
              <PinEntryScreen onSuccess={() => setIsPinVerified(true)} />
            ) : (
              <>
              <InviteAcceptor />
              <Routes>
                <Route path="/auth" element={<Navigate to="/dashboard" replace />} />
                <Route path="/invite" element={<Layout><div /></Layout>} />
                <Route path="/kiosk" element={<Suspense fallback={null}><KioskPage /></Suspense>} />
                <Route path="/checkin" element={<Layout><Suspense fallback={null}><CheckinPage /></Suspense></Layout>} />
                <Route path="/" element={<Index />} />
                <Route path="/messages" element={<Navigate to="/requests?tab=auto" replace />} />
                {screens.map(({ path, page: Page }) => (
                  <Route key={path} path={path} element={<Layout><Suspense fallback={null}><Page /></Suspense></Layout>} />
                ))}
                <Route path={SETTINGS_SCREEN.path} element={<Layout><Suspense fallback={null}><SETTINGS_SCREEN.page /></Suspense></Layout>} />
                <Route path="*" element={<NotFound />} />
              </Routes>
              </>
            )}
          </BrowserRouter>
        </div>
      </TooltipProvider>
    </QueryClientProvider>
  );
};

export default App;

import React, { useState, useEffect } from 'react';
import { Routes, Route, Navigate, useLocation, useNavigate, Link } from 'react-router-dom';
import { MotionConfig, AnimatePresence, motion } from 'framer-motion';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import { LanguageProvider } from './context/LanguageContext';
import { EmergencyProvider } from './context/EmergencyContext';
import ProtectedRoute from './components/ProtectedRoute';
import Navbar from './components/Navbar';
import NotificationCenter, { LiveNotificationBanner } from './components/NotificationCenter';
import { NotificationProvider } from './context/NotificationContext';
import MobileBottomNav from './components/MobileBottomNav';
import OfflineBanner from './components/OfflineBanner';
import ErrorBoundary from './components/ErrorBoundary';
import PwaInstallPrompt from './components/PwaInstallPrompt';
import Skeleton from './design-system/primitives/Skeleton';
import NamasteFooter from './components/NamasteFooter';

const OnboardingModal = React.lazy(() => import('./components/OnboardingModal'));

// Public pages (lazy loaded)
const Home = React.lazy(() => import('./pages/Home'));
const About = React.lazy(() => import('./pages/About'));
const Login = React.lazy(() => import('./pages/Login'));
const Register = React.lazy(() => import('./pages/Register'));
const DesignSystemShowcase = React.lazy(() => import('./design-system/Showcase'));

// Protected pages (lazy loaded)
const PatientDashboard = React.lazy(() => import('./pages/PatientDashboard'));
const Chat = React.lazy(() => import('./pages/Chat'));
const Screening = React.lazy(() => import('./pages/Screening'));
const WellnessStudio = React.lazy(() => import('./pages/WellnessStudio'));
const Companion = React.lazy(() => import('./pages/Companion'));
const AshaDashboard = React.lazy(() => import('./pages/AshaDashboard'));
const AdminDashboard = React.lazy(() => import('./pages/AdminDashboard'));
const Profile = React.lazy(() => import('./pages/Profile'));
const AICareAgent = React.lazy(() => import('./pages/AICareAgent'));

function RouteLoadingFallback() {
  return (
    <div className="flex-1 max-w-6xl w-full mx-auto p-4 sm:p-6 lg:p-8 space-y-6" role="status" aria-label="Loading page content">
      <div className="flex items-center justify-between">
        <Skeleton variant="text" width="220px" height="32px" />
        <Skeleton variant="rounded" width="110px" height="40px" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Skeleton variant="rounded" height="130px" />
        <Skeleton variant="rounded" height="130px" />
        <Skeleton variant="rounded" height="130px" />
      </div>
      <Skeleton variant="rounded" height="260px" />
    </div>
  );
}

function AppContent() {
  const location = useLocation();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const { reducedMotion } = useTheme();
  const isChatPage = location.pathname.includes('/chat');
  const isMitraHome = location.pathname === '/mitra' || location.pathname === '/mitra/';
  const [chatViewportBox, setChatViewportBox] = useState(null);
  const [onboardingOpen, setOnboardingOpen] = useState(() => {
    try {
      if (typeof window === 'undefined') return false;
      const done = localStorage.getItem('sanjeevani_onboarding_completed') === 'true';
      const skipPaths = ['/login', '/register', '/admin', '/asha'];
      const shouldShowOnRoute = !skipPaths.some((p) => window.location.pathname.startsWith(p));
      return !done && shouldShowOnRoute;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const openHandler = () => setOnboardingOpen(true);
    window.addEventListener('sanjeevani:open-onboarding', openHandler);
    return () => window.removeEventListener('sanjeevani:open-onboarding', openHandler);
  }, []);

  useEffect(() => {
    if (!isChatPage || typeof window === 'undefined') {
      setChatViewportBox(null);
      return;
    }

    const vv = window.visualViewport;
    const syncViewport = () => {
      const nextHeight = Math.round(vv ? vv.height : window.innerHeight);
      const nextTop = vv ? Math.max(0, Math.round(vv.offsetTop)) : 0;
      if (nextHeight > 180) {
        setChatViewportBox({ height: nextHeight, top: nextTop });
      }
      if (window.scrollY !== 0) {
        window.scrollTo(0, 0);
      }
    };

    syncViewport();
    if (vv) {
      vv.addEventListener('resize', syncViewport);
      vv.addEventListener('scroll', syncViewport);
    }
    window.addEventListener('resize', syncViewport);

    return () => {
      if (vv) {
        vv.removeEventListener('resize', syncViewport);
        vv.removeEventListener('scroll', syncViewport);
      }
      window.removeEventListener('resize', syncViewport);
    };
  }, [isChatPage]);

  return (
    <MotionConfig reducedMotion={reducedMotion ? 'always' : 'user'}>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2.5 focus:bg-sage focus:text-white focus:font-semibold focus:rounded-xl focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-white"
      >
        मुख्य सामग्री पर जाएं (Skip to main content)
      </a>
      <div
        className={`flex flex-col bg-mist text-primary transition-colors duration-300 ${
          isChatPage ? 'fixed inset-x-0 overflow-hidden' : 'min-h-screen'
        }`}
        style={
          isChatPage
            ? {
                height: chatViewportBox ? `${chatViewportBox.height}px` : '100dvh',
                top: chatViewportBox ? `${chatViewportBox.top}px` : '0px',
              }
            : undefined
        }
      >
        <OfflineBanner />
        <Navbar />
        <LiveNotificationBanner />
        <NotificationCenter />
        <main id="main-content" tabIndex="-1" className={isChatPage ? 'flex-1 flex flex-col overflow-hidden min-h-0' : 'flex-1 pb-24 lg:pb-0 focus:outline-none'}>
          <AnimatePresence mode="wait">
            <motion.div
              key={location.pathname}
              initial={reducedMotion ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reducedMotion ? { opacity: 1 } : { opacity: 0, y: -4 }}
              transition={{ duration: reducedMotion ? 0.01 : 0.2, ease: [0.16, 1, 0.3, 1] }}
              className={isChatPage ? 'h-full flex-1 flex flex-col overflow-hidden min-h-0' : 'flex-1 flex flex-col'}
            >
              <ErrorBoundary>
                <React.Suspense fallback={<RouteLoadingFallback />}>
                  <Routes location={location}>
              {/* ── Public Routes ──────────────────────────────────── */}
              <Route path="/" element={<Home />} />
              <Route path="/about" element={<About />} />
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
              <Route path="/design-system" element={<DesignSystemShowcase />} />

              {/* ── Sanjeevani Mitra / Citizen Wellness Routes ─────── */}
              {/* Canonical Mitra Hub (Dashboard) */}
              <Route path="/mitra" element={
                <ProtectedRoute allowedRoles={['patient', 'asha', 'admin']}>
                  <PatientDashboard />
                </ProtectedRoute>
              } />

              {/* Unified Wellness Studio (आरोग्यशाला) — Accessible to Guests & Signed-In Users */}
              <Route path="/mitra/wellness" element={<WellnessStudio />} />
              <Route path="/mitra/wellness/:section" element={<WellnessStudio />} />

              {/* Backward-Compatible Dhyan Guru & Yogashala Deep Links */}
              <Route path="/mitra/meditation" element={<WellnessStudio defaultTab="dhyan" />} />
              <Route path="/mitra/yoga" element={<WellnessStudio defaultTab="yoga" />} />

              {/* Companion (Sanjeevani Saathi) — Accessible to Guests & Signed-In Users */}
              <Route path="/mitra/saathi" element={<Companion />} />
              <Route path="/mitra/saathi/:subpage" element={<Companion />} />

              {/* Consultation & Preliminary Health Screening — Accessible to Guests & Signed-In Users */}
              <Route path="/mitra/chat" element={<Chat />} />
              <Route path="/mitra/screen" element={<Screening />} />

              {/* ── Legacy Redirects (Redirect all /patient/* and /companion aliases to /mitra/*) ── */}
              <Route path="/patient" element={<Navigate to="/mitra" replace />} />
              <Route path="/patient/chat" element={<Navigate to="/mitra/chat" replace />} />
              <Route path="/patient/screen" element={<Navigate to="/mitra/screen" replace />} />
              <Route path="/patient/wellness" element={<Navigate to="/mitra/wellness" replace />} />
              <Route path="/patient/wellness/:section" element={<Navigate to="/mitra/wellness" replace />} />
              <Route path="/patient/meditation" element={<Navigate to="/mitra/meditation" replace />} />
              <Route path="/patient/yoga" element={<Navigate to="/mitra/yoga" replace />} />
              <Route path="/patient/saathi" element={<Navigate to="/mitra/saathi" replace />} />
              <Route path="/patient/saathi/:subpage" element={<Navigate to="/mitra/saathi" replace />} />
              <Route path="/patient/companion" element={<Navigate to="/mitra/saathi" replace />} />
              <Route path="/patient/companion/:subpage" element={<Navigate to="/mitra/saathi" replace />} />
              <Route path="/mitra/companion" element={<Navigate to="/mitra/saathi" replace />} />
              <Route path="/mitra/companion/:subpage" element={<Navigate to="/mitra/saathi" replace />} />

              {/* ── ASHA Worker Routes ─────────────────────────────── */}
              <Route path="/asha" element={
                <ProtectedRoute allowedRoles={['asha', 'admin']}>
                  <AshaDashboard />
                </ProtectedRoute>
              } />

              {/* ── Admin Routes ───────────────────────────────────── */}
              <Route path="/admin" element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminDashboard />
                </ProtectedRoute>
              } />

              {/* ── Profile & Account Settings (Mitra, ASHA & Admin) ── */}
              <Route path="/profile" element={
                <ProtectedRoute allowedRoles={['patient', 'asha', 'admin']}>
                  <Profile />
                </ProtectedRoute>
              } />

              {/* ── Sanjeevani AI Care Agent (Isolated Agentic Module) ── */}
              <Route path="/ai-care" element={<AICareAgent />} />
              <Route path="/care-agent" element={<AICareAgent />} />
              <Route path="/mitra/care-agent" element={<AICareAgent />} />

              {/* ── Catch-all redirect ─────────────────────────────── */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </React.Suspense>
        </ErrorBoundary>
      </motion.div>
    </AnimatePresence>
  </main>
      {!isChatPage && <MobileBottomNav />}
      <PwaInstallPrompt />
      {onboardingOpen && (
        <React.Suspense fallback={null}>
          <OnboardingModal
            isOpen={onboardingOpen}
            onClose={() => setOnboardingOpen(false)}
            onStartChat={() => navigate('/mitra/chat')}
          />
        </React.Suspense>
      )}

      {isAuthenticated ? (
        isMitraHome && <NamasteFooter compact />
      ) : (
        !isChatPage && !location.pathname.startsWith('/admin') && <NamasteFooter />
      )}
    </div>
  </MotionConfig>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <AuthProvider>
          <NotificationProvider>
            <EmergencyProvider>
              <AppContent />
            </EmergencyProvider>
          </NotificationProvider>
        </AuthProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
}

import React, { useState, useEffect } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { MotionConfig, AnimatePresence, motion } from 'framer-motion';
import { motionVariables } from './design-system/motion';
import { useCompactNavigation, useNavigation } from './components/useNavigation';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import { EmergencyProvider } from './context/EmergencyContext';
import ProtectedRoute from './components/ProtectedRoute';
import JournalProvider from './journey/JournalProvider';
import Navbar from './components/Navbar';
import NotificationCenter, { LiveNotificationBanner } from './components/NotificationCenter';
import { NotificationProvider } from './context/NotificationContext';
import MobileBottomNav from './components/MobileBottomNav';
import OfflineBanner from './components/OfflineBanner';
import ErrorBoundary from './components/ErrorBoundary';
import PwaInstallPrompt from './components/PwaInstallPrompt';
import AppSplashScreen from './components/AppSplashScreen';
import Skeleton from './design-system/primitives/Skeleton';

function shouldShowLaunchSplash() {
  if (typeof window === 'undefined') return false;
  try {
    if (window.location.search.includes('notification') || window.location.search.includes('skipSplash=1')) {
      return false;
    }
    return window.location.pathname === '/' && !window.location.hash && localStorage.sjAwakened !== '1' && window.sessionStorage.getItem('sanjeevani_splash_seen') !== '1';
  } catch {
    return false;
  }
}
import NamasteFooter from './components/NamasteFooter';

// Public pages (lazy loaded)
const Home = React.lazy(() => import('./pages/Home'));
const About = React.lazy(() => import('./pages/About'));
const Login = React.lazy(() => import('./pages/Login'));
const Register = React.lazy(() => import('./pages/Register'));
const DesignSystemShowcase = React.lazy(() => import('./design-system/Showcase'));

// Protected pages (lazy loaded)
const Journey = React.lazy(() => import('./journey/Journey'));
const Today = React.lazy(() => import('./journey/Today'));
const PatientDashboard = React.lazy(() => import('./pages/PatientDashboard'));
const Chat = React.lazy(() => import('./pages/Chat'));
const Screening = React.lazy(() => import('./pages/Screening'));
const WellnessStudio = React.lazy(() => import('./pages/WellnessStudio'));
const Companion = React.lazy(() => import('./pages/Companion'));
const AshaDashboard = React.lazy(() => import('./pages/AshaDashboard'));
const Clinic = React.lazy(() => import('./clinic/Clinic'));
const VerifyNote = React.lazy(() => import('./clinic/VisitDesk').then(m=>({default:m.VerifyNote})));
const Experience = React.lazy(() => import('./clinic/Experience'));
const Access = React.lazy(() => import('./clinic/Sharing').then(m=>({default:m.Access})));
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

import VoiceDock from './journey/VoiceDock'
import './care.css'

function AppContent() {
  const location = useLocation();
  const compact = useCompactNavigation();
  const nav = useNavigation();
  const { l } = useLanguage();
  const { isAuthenticated } = useAuth();
  const { reducedMotion } = useTheme();
  const [showLaunchSplash, setShowLaunchSplash] = useState(() => shouldShowLaunchSplash());
  const isChatPage = location.pathname.includes('/chat');
  const isMitraHome = location.pathname === '/mitra' || location.pathname === '/mitra/';
  const [chatViewportBox, setChatViewportBox] = useState(null);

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
      <AppSplashScreen visible={showLaunchSplash} onComplete={() => setShowLaunchSplash(false)} />
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[90] focus:px-4 focus:py-2.5 focus:bg-forest focus:text-white focus:font-semibold focus:rounded-xl focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-white"
      >
        {l('मुख्य सामग्री पर जाएं', 'Skip to main content')}
      </a>
      <div
        data-compact={compact || undefined}
        data-chat={isChatPage || undefined}
        className={`flex flex-col bg-mist text-primary transition-colors duration-300 ${isChatPage ? 'fixed inset-x-0 overflow-hidden' : 'min-h-screen'
          }`}
        style={
          isChatPage
            ? {
              '--chat-height': chatViewportBox ? `${chatViewportBox.height}px` : '100dvh',
              '--chat-top': chatViewportBox ? `${chatViewportBox.top}px` : '0px',
              height: 'var(--chat-height)',
              top: 'var(--chat-top)',
            }
            : undefined
        }
      >
        <OfflineBanner />
        <Navbar nav={nav} compact={compact} />
        <LiveNotificationBanner />
        <NotificationCenter />
        {isAuthenticated && !isChatPage && /^\/(mitra|doctor|journey|admin|asha|care|profile)(\/|$)/.test(location.pathname)
          && !/wellness|yoga|screen|voice|login|register/.test(location.pathname) && <VoiceDock key={location.key}/>}
        <main id="main-content" tabIndex="-1" className={isChatPage ? 'flex-1 flex flex-col overflow-hidden min-h-0' : 'flex-1 focus:outline-none'}>
          <AnimatePresence mode="wait">
            <motion.div
              key={location.pathname.startsWith('/mitra/saathi') ? '/mitra/saathi' : location.pathname}
              data-route={location.pathname}
              style={motionVariables}
              initial={reducedMotion ? false : { opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reducedMotion ? undefined : { opacity: 0 }}
              transition={{ duration: reducedMotion ? 0 : 0.15, ease: [0.16, 1, 0.3, 1] }}
              className={isChatPage ? 'h-full flex-1 flex flex-col overflow-hidden min-h-0' : 'flex-1 flex flex-col'}
            >
              <ErrorBoundary>
                <React.Suspense fallback={<RouteLoadingFallback />}>
                  <Routes location={location}>
                    {/* ── Public Routes ──────────────────────────────────── */}
                    <Route path="/" element={<Home />} />
                    <Route path="/verify-note" element={<VerifyNote />} />
                    <Route path="/care/:pane" element={<Journey />} />
                    <Route path="/about" element={<About />} />
                    <Route path="/login" element={<Login />} />
                    <Route path="/register" element={<Register />} />
                    <Route path="/doctor/login" element={<Login doctor />} />
                    <Route path="/doctor/register" element={isAuthenticated ? <Navigate to="/doctor" replace /> : <Register doctor />} />
                    <Route path="/design-system" element={<DesignSystemShowcase />} />

                    {/* ── Sanjeevani Mitra / Citizen Wellness Routes ─────── */}
                    {/* Canonical Mitra Hub (Dashboard) */}
                    <Route path="/mitra" element={
                      <ProtectedRoute allowedRoles={['patient', 'asha', 'admin']}>
                        {new URLSearchParams(location.search).has('tab') ? <PatientDashboard /> : <Today />}
                      </ProtectedRoute>
                    } />

                    {/* Unified Wellness Studio (आरोग्यशाला) & Dedicated Sub-Pages */}
                    <Route path="/mitra/wellness" element={
                      <ProtectedRoute allowedRoles={['patient', 'asha', 'admin']}>
                        <WellnessStudio />
                      </ProtectedRoute>
                    } />
                    <Route path="/mitra/wellness/:section" element={
                      <ProtectedRoute allowedRoles={['patient', 'asha', 'admin']}>
                        <WellnessStudio />
                      </ProtectedRoute>
                    } />

                    {/* Backward-Compatible Dhyan Guru & Yogashala Deep Links */}
                    <Route path="/mitra/meditation" element={
                      <ProtectedRoute allowedRoles={['patient', 'asha', 'admin']}>
                        <WellnessStudio defaultTab="dhyan" />
                      </ProtectedRoute>
                    } />
                    <Route path="/mitra/yoga" element={
                      <ProtectedRoute allowedRoles={['patient', 'asha', 'admin']}>
                        <WellnessStudio defaultTab="yoga" />
                      </ProtectedRoute>
                    } />

                    {/* Village Companion (Sanjeevani Saathi) & Dedicated Sub-Pages */}
                    <Route path="/mitra/saathi" element={
                      <ProtectedRoute allowedRoles={['patient', 'asha', 'admin']}>
                        <Companion />
                      </ProtectedRoute>
                    } />
                    <Route path="/mitra/saathi/:subpage" element={
                      <ProtectedRoute allowedRoles={['patient', 'asha', 'admin']}>
                        <Companion />
                      </ProtectedRoute>
                    } />

                    {/* Clinical Triage Chat & Eye Screening */}
                    <Route path="/mitra/chat" element={
                      <ProtectedRoute allowedRoles={['patient', 'asha', 'admin']}>
                        <Chat />
                      </ProtectedRoute>
                    } />
                    <Route path="/mitra/screen" element={
                      <ProtectedRoute allowedRoles={['patient', 'asha', 'admin']}>
                        <Screening />
                      </ProtectedRoute>
                    } />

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
                    {['/journey','/doctor','/field-inbox','/access'].map(path => <Route key={path} path={path} element={
                      <ProtectedRoute allowedRoles={path==='/field-inbox'?['asha','admin']:['patient','asha','admin']}>
                        {path==='/access'?<Access/>:<Clinic/>}
                      </ProtectedRoute>
                    }/>)}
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
        {compact && !isChatPage && !['/admin','/asha','/journey','/doctor','/field-inbox'].includes(location.pathname) && <MobileBottomNav items={nav.mobile} />}
        <PwaInstallPrompt />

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
  const { pathname } = useLocation()
  if (pathname === '/try' || pathname === '/try/') {
    return <ThemeProvider><LanguageProvider>
      <React.Suspense fallback={<p role="status">Opening walkthrough…</p>}><Experience /></React.Suspense>
    </LanguageProvider></ThemeProvider>
  }
  return (
    <ThemeProvider>
      <LanguageProvider>
        <AuthProvider>
          <NotificationProvider>
            <EmergencyProvider>
              <JournalProvider><AppContent /></JournalProvider>
            </EmergencyProvider>
          </NotificationProvider>
        </AuthProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
}

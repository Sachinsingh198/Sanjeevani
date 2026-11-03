import React, { useState, useRef, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import AccessibilityBar from './AccessibilityBar';
import {
  HeartPulse, MessageSquare, Eye, Users, Info, PhoneCall,
  LogOut, LogIn, Shield, Menu, X, User, Sun, Moon,
  Wind, Activity, HeartHandshake, ChevronDown, Sparkles, Navigation,
  Stethoscope, BarChart3, AlertTriangle, ShieldCheck, Home
} from 'lucide-react';
import SanjeevaniOrb from './SanjeevaniOrb';

export default function Navbar() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, isAuthenticated, isAdmin, isAsha, isPatient, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { t, l } = useLanguage();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [moreDropdownOpen, setMoreDropdownOpen] = useState(false);
  const dropdownRef = useRef(null);

  const handleLogout = () => {
    logout();
    navigate('/', { replace: true });
  };

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setMoreDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Close mobile drawer on route change
  useEffect(() => {
    setMobileOpen(false);
    setMoreDropdownOpen(false);
  }, [location.pathname]);

  const morePatientLinks = [
    {
      name: l('प्रोफाइल व सेटिंग्स', 'Profile & Settings', 'Profile aur Settings'),
      path: '/profile',
      icon: User,
      desc: l('व्यक्तिगत विवरण, आभा आईडी व स्वास्थ्य सेटिंग्स', 'Personal details, ABHA ID & app settings', 'Personal details, ABHA ID aur app settings')
    },
    {
      name: l('नेत्र जांच', 'Eye Screening', 'Aankh Jaanch'),
      path: '/mitra/screen',
      icon: Eye,
      desc: l('गैर-आक्रामक एनीमिया व पीलिया प्राथमिक जांच', 'Non-invasive anemia & jaundice screening', 'Non-invasive anemia aur peeliya screening')
    },
    {
      name: l('संजीवनी के बारे में', 'About Sanjeevani', 'Sanjeevani ke baare mein'),
      path: '/about',
      icon: Info,
      desc: l('परियोजना मिशन, टीम व सुरक्षित स्वास्थ्य एआई', 'Project mission, team & ethical health AI', 'Mission, team aur surakshit swasthya AI')
    },
  ];

  const brandHomePath = !isAuthenticated
    ? '/'
    : isAdmin
      ? '/admin'
      : isAsha
        ? '/asha'
        : '/mitra';

  // Determine mobile bottom nav items based on auth and role
  const getBottomNavItems = () => {
    if (!isAuthenticated) {
      return [
        { label: 'Home', path: '/', icon: Home, active: location.pathname === '/' },
        { label: 'About', path: '/about', icon: Info, active: location.pathname === '/about' },
        { label: 'Sign In', path: '/login', icon: LogIn, active: location.pathname === '/login' },
      ];
    }
    if (isAdmin) {
      return [
        { label: 'Control Center', path: '/admin', icon: Shield, active: location.pathname.startsWith('/admin') },
        { label: 'About', path: '/about', icon: Info, active: location.pathname === '/about' },
      ];
    }
    if (isAsha) {
      return [
        { label: 'Field Queue', path: '/asha', icon: Users, active: location.pathname.startsWith('/asha') },
        { label: 'About', path: '/about', icon: Info, active: location.pathname === '/about' },
      ];
    }
    // Patient (Mitra)
    return [
      { label: 'Dashboard', path: '/patient', icon: Home, active: location.pathname === '/patient' || location.pathname === '/mitra' },
      { label: 'Triage Chat', path: '/patient/chat', icon: MessageSquare, active: location.pathname.includes('/chat') },
      { label: 'Eye Scan', path: '/patient/screen', icon: Eye, active: location.pathname.includes('/screen') },
    ];
  };

  const bottomNavItems = getBottomNavItems();

  return (
    <>
      <header className="sticky top-0 z-40 liquid-glass border-b border-black/[0.04] dark:border-white/[0.08] px-3 sm:px-6 lg:px-8 py-2 sm:py-2.5 transition-all select-none">
        <div className="max-w-6xl mx-auto flex items-center justify-between">

          {/* Brand */}
          <Link to={brandHomePath} className="flex items-center gap-2.5 sm:gap-3 group focus:outline-none focus:ring-2 focus:ring-sage rounded-2xl p-1 overflow-visible">
            <div className="hidden sm:block overflow-visible py-0.5"><SanjeevaniOrb state="idle" size={38} /></div>
            <div className="sm:hidden overflow-visible py-0.5"><SanjeevaniOrb state="idle" size={32} /></div>
            <div>
              <div className="font-serif text-lg sm:text-xl font-bold tracking-tight text-primary flex items-center gap-1.5">
                <span>Sanjeevani</span>
                <span className="text-[9px] sm:text-[10px] bg-sage/15 text-sage dark:text-booti-glow px-1.5 py-0.5 rounded-full font-sans uppercase font-bold tracking-wider border border-sage/20">
                  2.0
                </span>
              </div>
              <p className="text-[10px] sm:text-[11px] text-muted font-sans font-medium">Himalayan Health & Triage</p>
            </div>
          </Link>

          {/* Desktop Navigation Hierarchy */}
          <nav className="hidden md:flex items-center gap-1 liquid-glass-subtle p-1 rounded-full">
            {!isAuthenticated ? (
              /* PUBLIC NAVBAR */
              <>
                <Link
                  to="/"
                  className={`px-4 py-1.5 rounded-full text-xs font-bold transition-all ${location.pathname === '/' ? 'bg-sage text-white shadow-xs' : 'text-primary hover:text-sage hover:bg-black/5 dark:hover:bg-white/10'
                    }`}
                >
                  {t('nav_home')}
                </Link>
                <Link
                  to="/about"
                  className={`px-4 py-1.5 rounded-full text-xs font-bold transition-all ${location.pathname === '/about' ? 'bg-sage text-white shadow-xs' : 'text-primary hover:text-sage hover:bg-black/5 dark:hover:bg-white/10'
                    }`}
                >
                  {t('nav_about')}
                </Link>
                <Link
                  to="/login"
                  className={`px-4 py-1.5 rounded-full text-xs font-bold transition-all ${location.pathname === '/login' ? 'bg-sage text-white shadow-xs' : 'text-primary hover:text-sage hover:bg-black/5 dark:hover:bg-white/10'
                    }`}
                >
                  {t('login')}
                </Link>
                <Link
                  to="/register"
                  className={`px-4 py-1.5 rounded-full text-xs font-bold transition-all ${location.pathname === '/register' ? 'bg-gold-warm text-white shadow-xs' : 'text-gold-warm hover:bg-gold-warm/10'
                    }`}
                >
                  {t('register')}
                </Link>
              </>
            ) : isAdmin ? (
              /* ADMIN NAVBAR */
              <>
                <Link
                  to="/admin"
                  className={`px-4 py-1.5 rounded-full text-xs font-bold transition-all ${
                    location.pathname === '/admin' ? 'bg-warm-indigo text-white shadow-xs' : 'text-primary hover:text-sage hover:bg-black/5 dark:hover:bg-white/10'
                  }`}
                >
                  Control Center
                </Link>
                <Link
                  to="/about"
                  className={`px-4 py-1.5 rounded-full text-xs font-bold transition-all ${
                    location.pathname === '/about' ? 'bg-warm-indigo text-white shadow-xs' : 'text-primary hover:text-sage hover:bg-black/5 dark:hover:bg-white/10'
                  }`}
                >
                  About
                </Link>
              </>
            ) : isAsha ? (
              /* ASHA NAVBAR */
              <>
                <Link
                  to="/asha"
                  className={`px-4 py-1.5 rounded-full text-xs font-bold transition-all ${
                    location.pathname === '/asha' ? 'bg-gold-warm text-white shadow-xs' : 'text-primary hover:text-sage hover:bg-black/5 dark:hover:bg-white/10'
                  }`}
                >
                  Field Portal
                </Link>
                <Link
                  to="/mitra/screen"
                  className={`px-4 py-1.5 rounded-full text-xs font-bold transition-all ${
                    location.pathname === '/mitra/screen' || location.pathname === '/patient/screen'
                      ? 'bg-sage text-white shadow-xs'
                      : 'text-primary hover:text-sage hover:bg-black/5 dark:hover:bg-white/10'
                  }`}
                >
                  Screenings
                </Link>
                <Link
                  to="/about"
                  className={`px-4 py-1.5 rounded-full text-xs font-bold transition-all ${
                    location.pathname === '/about' ? 'bg-sage text-white shadow-xs' : 'text-primary hover:text-sage hover:bg-black/5 dark:hover:bg-white/10'
                  }`}
                >
                  About
                </Link>
              </>
            ) : (
              /* MITRA / PATIENT NAVBAR: Home | Sehat | Dhyan | Yoga | Saathi | More */
              <>
                <Link
                  to="/mitra"
                  className={`px-4 py-1.5 rounded-full text-xs font-bold transition-all ${
                    location.pathname === '/mitra' || location.pathname === '/patient'
                      ? 'bg-sage text-white shadow-xs'
                      : 'text-primary hover:text-sage hover:bg-black/5 dark:hover:bg-white/10'
                  }`}
                >
                  {t('nav_home')}
                </Link>

                <Link
                  to="/mitra/chat"
                  className={`flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-bold transition-all ${
                    location.pathname === '/mitra/chat' || location.pathname === '/patient/chat'
                      ? 'bg-sage text-white shadow-xs'
                      : 'text-primary hover:text-sage hover:bg-black/5 dark:hover:bg-white/10'
                  }`}
                >
                  <Stethoscope className="w-3.5 h-3.5 text-gold-warm" />
                  <span>{l('स्वास्थ्य सलाह', 'Consultation', 'Doctor Salah')}</span>
                </Link>

                <Link
                  to="/mitra/wellness"
                  className={`flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-bold transition-all ${
                    location.pathname.includes('/wellness') || location.pathname.includes('/yoga') || location.pathname.includes('/meditation')
                      ? 'bg-sage text-white shadow-xs'
                      : 'text-primary hover:text-sage hover:bg-black/5 dark:hover:bg-white/10'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5 text-gold-warm" />
                  <span>{l('आरोग्य स्टूडियो', 'Wellness Studio', 'Arogya Studio')}</span>
                </Link>

                <Link
                  to="/mitra/saathi"
                  className={`flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-bold transition-all ${
                    location.pathname === '/mitra/saathi' || location.pathname === '/patient/saathi' || location.pathname === '/patient/companion'
                      ? 'bg-sage text-white shadow-xs'
                      : 'text-primary hover:text-sage hover:bg-black/5 dark:hover:bg-white/10'
                  }`}
                >
                  <HeartHandshake className="w-3.5 h-3.5 text-rose-soft" />
                  <span>{l('बुजुर्ग साथी', 'Companion', 'Buzurg Saathi')}</span>
                </Link>

                {/* More Dropdown */}
                <div className="relative" ref={dropdownRef}>
                  <button
                    onClick={() => setMoreDropdownOpen(!moreDropdownOpen)}
                    className={`flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                      moreDropdownOpen ? 'bg-gold-warm/20 text-primary' : 'text-primary hover:text-sage hover:bg-black/5 dark:hover:bg-white/10'
                    }`}
                    aria-expanded={moreDropdownOpen}
                    aria-haspopup="true"
                  >
                    <span>{l('अधिक', 'More', 'Aur')}</span>
                    <ChevronDown className={`w-3.5 h-3.5 transition-transform ${moreDropdownOpen ? 'rotate-180' : ''}`} />
                  </button>

                  {moreDropdownOpen && (
                    <div className="absolute right-0 mt-2.5 w-68 rounded-3xl liquid-glass p-2 z-50 animate-fadeIn space-y-1 shadow-2xl">
                      {morePatientLinks.map((item) => {
                        const Icon = item.icon;
                        const isActive = location.pathname === item.path;
                        return (
                          <Link
                            key={item.path}
                            to={item.path}
                            className={`flex items-start gap-2.5 p-3 rounded-2xl transition-all ${
                              isActive ? 'bg-sage/15 text-sage dark:text-booti-glow font-bold' : 'hover:bg-black/5 dark:hover:bg-white/5 text-primary'
                            }`}
                          >
                            <Icon className="w-4 h-4 mt-0.5 text-gold-warm shrink-0" />
                            <div>
                              <p className="text-xs font-bold leading-tight">{item.name}</p>
                              <p className="text-[11px] text-muted leading-tight mt-0.5">{item.desc}</p>
                            </div>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            )}
          </nav>

          {/* Right Actions */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Accessibility scaling & language */}
            <div className="hidden sm:block">
              <AccessibilityBar />
            </div>

            {/* Emergency 108 SOS Pill */}
            <a
              href="tel:108"
              className="apple-gloss-btn flex items-center gap-1 sm:gap-1.5 bg-rose-soft hover:bg-rose-soft/90 text-white text-[11px] sm:text-xs font-bold px-3 py-1.5 rounded-full shadow-xs transition-transform active:scale-95"
              title="Call 108 Emergency Ambulance"
            >
              <PhoneCall className="w-3 h-3 sm:w-3.5 sm:h-3.5 animate-pulse" />
              <span className="font-sans">108 SOS</span>
            </a>

            {/* Theme Switcher */}
            <button
              onClick={toggleTheme}
              className="liquid-glass-subtle p-2 text-muted hover:text-primary rounded-full transition-all cursor-pointer min-h-[36px] min-w-[36px] flex items-center justify-center"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5 text-gold-warm" /> : <Moon className="w-3.5 h-3.5 text-primary" />}
            </button>

            {/* User Profile & Logout */}
            {isAuthenticated ? (
              <div className="hidden md:flex items-center gap-2">
                <Link
                  to="/profile"
                  className="flex items-center gap-2 liquid-glass-subtle hover:bg-white/80 dark:hover:bg-white/10 px-3 py-1.5 rounded-full text-xs font-semibold text-primary transition-all group"
                  title="Open Profile & Settings"
                >
                  <User className="w-3.5 h-3.5 text-sage dark:text-booti-glow group-hover:scale-110 transition-transform" />
                  <span className="max-w-[110px] truncate">{user.name}</span>
                  <span className={`text-[9px] font-bold uppercase px-2 py-0.5 rounded-full ${
                    isAdmin ? 'bg-warm-indigo text-white' :
                    isAsha ? 'bg-gold-warm text-white' :
                    'bg-sage text-white'
                  }`}>
                    {isAdmin ? 'Admin' : isAsha ? 'ASHA' : 'Mitra'}
                  </span>
                </Link>

                <button
                  onClick={handleLogout}
                  className="liquid-glass-subtle p-2 text-muted hover:text-rose-soft rounded-full transition-all cursor-pointer min-h-[36px] min-w-[36px] flex items-center justify-center"
                  title="Sign Out"
                  aria-label="Sign Out"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <Link
                to="/login"
                className="hidden md:flex items-center gap-1.5 apple-gloss-btn bg-sage hover:bg-sage/90 text-white text-xs font-bold px-4 py-1.5 rounded-full shadow-xs transition-all"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Login</span>
              </Link>
            )}

            {/* Mobile Menu Toggle */}
            <button
              onClick={() => setMobileOpen(!mobileOpen)}
              className="md:hidden text-primary hover:bg-sage/10 dark:hover:bg-white/5 p-2.5 rounded-xl min-h-[44px] min-w-[44px] flex items-center justify-center"
              aria-label="Open mobile navigation menu"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="md:hidden mt-3 p-4 rounded-3xl liquid-glass space-y-2.5 animate-fadeIn shadow-2xl">
            {/* Mobile Accessibility & Language Bar */}
            <div className="liquid-glass-subtle p-2.5 rounded-2xl flex items-center justify-between gap-2 mb-2">
              <span className="text-[11px] font-bold text-primary">{l('भाषा व फॉन्ट:', 'Language & Font:')}</span>
              <AccessibilityBar />
            </div>
            {!isAuthenticated ? (
              <>
                <Link to="/" className="flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-bold text-primary hover:bg-sage/10">
                  {t('nav_home')}
                </Link>
                <Link to="/about" className="flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-bold text-primary hover:bg-sage/10">
                  {t('nav_about')}
                </Link>
                <Link to="/login" className="flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-bold bg-sage text-white shadow-xs">
                  <LogIn className="w-4 h-4" /> {t('login')}
                </Link>
                <Link to="/register" className="flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-bold bg-gold-warm text-primary shadow-xs">
                  <Sparkles className="w-4 h-4" /> {t('register')}
                </Link>
              </>
            ) : (
              <>
                {isPatient && (
                  <>
                    <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-muted dark:text-muted">
                      {l('संजीवनी मित्र सेवाएं', 'Sanjeevani Mitra Services', 'Sanjeevani Mitra Seva')}
                    </div>
                    <Link to="/mitra" className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-bold text-primary hover:bg-sage/10">
                      <SanjeevaniOrb state="idle" size={24} /> {l('मुख्य सेवाएं', 'Main Services', 'Mukhya Seva')}
                    </Link>
                    <Link to="/mitra/chat" className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-bold text-primary hover:bg-sage/10">
                      <Stethoscope className="w-4 h-4 text-gold-warm" /> {l('स्वास्थ्य सलाह', 'Health Consultation', 'Doctor Salah')}
                    </Link>
                    <Link to="/mitra/wellness" className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-bold text-primary hover:bg-sage/10">
                      <Sparkles className="w-4 h-4 text-gold-warm" /> {l('आरोग्य स्टूडियो', 'Wellness Studio', 'Arogya Studio')}
                    </Link>
                    <Link to="/mitra/saathi" className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-bold text-primary hover:bg-sage/10">
                      <HeartHandshake className="w-4 h-4 text-rose-soft" /> {l('बुजुर्ग साथी', 'Companion', 'Buzurg Saathi')}
                    </Link>
                    <Link to="/mitra/screen" className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-bold text-primary hover:bg-sage/10">
                      <Eye className="w-4 h-4 text-sage" /> {l('नेत्र जांच', 'Eye Screening', 'Aankh Jaanch')}
                    </Link>
                    <Link to="/about" className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-bold text-primary hover:bg-sage/10">
                      <Info className="w-4 h-4 text-gold-warm" /> {l('संजीवनी के बारे में', 'About Sanjeevani', 'Sanjeevani ke baare mein')}
                    </Link>
                  </>
                )}

                {isAsha && (
                  <>
                    <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-muted dark:text-muted">ASHA Field Portal</div>
                    <Link to="/asha" className="flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-bold bg-gold-warm text-primary">
                      <Users className="w-4 h-4" /> Field Dashboard
                    </Link>
                    <Link to="/mitra/screen" className="flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-bold text-primary hover:bg-sage/10">
                      <Eye className="w-4 h-4 text-sage" /> Screenings
                    </Link>
                    <Link to="/about" className="flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-bold text-primary hover:bg-sage/10">
                      <Info className="w-4 h-4 text-gold-warm" /> About
                    </Link>
                  </>
                )}

                {isAdmin && (
                  <>
                    <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-muted dark:text-muted">Admin Control Center</div>
                    <Link to="/admin" className="flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-bold bg-warm-indigo text-white">
                      <Shield className="w-4 h-4" /> Control Center
                    </Link>
                    <Link to="/about" className="flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-bold text-primary hover:bg-sage/10">
                      <Info className="w-4 h-4 text-gold-warm" /> About
                    </Link>
                  </>
                )}

                <div className="pt-2 border-t border-gray-200 dark:border-gray-800 space-y-2">
                  {/* Mobile User Profile & Role Pill */}
                  <div className="flex items-center justify-between p-2.5 rounded-2xl bg-surface border border-border-subtle">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-full bg-sage/20 text-sage dark:text-booti-glow flex items-center justify-center font-bold text-xs shrink-0">
                        {user?.name ? user.name.charAt(0).toUpperCase() : 'U'}
                      </div>
                      <div className="min-w-0">
                        <span className="text-xs font-bold text-primary block truncate">{user?.name || 'User'}</span>
                        <span className="text-[10px] text-muted block truncate">{user?.village || user?.email || ''}</span>
                      </div>
                    </div>
                    <span className="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-sage/15 text-sage dark:text-booti-glow uppercase tracking-wider border border-sage/30 shrink-0">
                      {user?.role === 'admin' ? 'Admin' : user?.role === 'asha' ? 'ASHA' : 'Mitra'}
                    </span>
                  </div>

                  <Link
                    to="/profile"
                    className="flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-bold text-primary hover:bg-sage/10 dark:hover:bg-white/5"
                  >
                    <User className="w-4 h-4 text-sage" />
                    <span>{l('प्रोफाइल व सेटिंग्स', 'Profile & Settings', 'Profile aur Settings')}</span>
                  </Link>

                  <button
                    onClick={handleLogout}
                    className="flex items-center gap-2 w-full px-3 py-2.5 rounded-xl text-sm font-bold text-rose-soft dark:text-rose-soft hover:bg-rose-soft/10 cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>{l('लॉग आउट', 'Sign Out', 'Sign Out')} ({user?.name || ''})</span>
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </header>

      {/* Floating Apple Liquid Glass Mobile Dock (Hidden on Chat to give composer 100% space) */}
      {!location.pathname.includes('/chat') && (
        <nav
          aria-label="Mobile Bottom Navigation Bar"
          className="md:hidden fixed bottom-3 left-3 right-3 z-40 liquid-glass rounded-full px-2 py-1 flex items-center justify-around shadow-2xl border border-white/60 dark:border-white/10"
          style={{ marginBottom: 'env(safe-area-inset-bottom, 0px)' }}
        >
          {bottomNavItems.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.path}
                to={item.path}
                className={`min-h-[40px] flex-1 flex flex-col items-center justify-center gap-0.5 rounded-full text-[10px] font-bold transition-all ${
                  item.active 
                    ? 'bg-sage text-white shadow-xs' 
                    : 'text-muted hover:text-primary'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 transition-transform ${item.active ? 'scale-110' : ''}`} />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
          {/* 108 SOS emergency button */}
          <a
            href="tel:108"
            className="min-h-[40px] flex-1 flex flex-col items-center justify-center gap-0.5 rounded-full text-[10px] font-bold text-rose-soft hover:bg-rose-soft/10 transition-all"
            title="Call 108 Emergency Ambulance"
          >
            <PhoneCall className="w-3.5 h-3.5 animate-pulse" />
            <span>108 SOS</span>
          </a>
        </nav>
      )}
    </>
  );
}
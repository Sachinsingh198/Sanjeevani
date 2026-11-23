import React, { useState, useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import {
  Home, Stethoscope, Eye, Sparkles, Users, Shield,
  Info, LogIn, PhoneCall, User
} from 'lucide-react';

export default function MobileBottomNav() {
  const location = useLocation();
  const { isAuthenticated, isAdmin, isAsha, user } = useAuth();
  const { reducedMotion } = useTheme();
  const { l } = useLanguage();

  const [isVisible, setIsVisible] = useState(true);
  const lastScrollY = useRef(0);

  // Hide on scroll down for non-chat pages, reveal on scroll up
  useEffect(() => {
    const handleScroll = () => {
      const currentScrollY = window.scrollY;
      if (currentScrollY > lastScrollY.current && currentScrollY > 70) {
        setIsVisible(false);
      } else {
        setIsVisible(true);
      }
      lastScrollY.current = currentScrollY;
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Hide mobile bottom navigation on clinical chat page to maximize input and message viewport
  if (location.pathname.includes('/chat')) {
    return null;
  }

  const getNavItems = () => {
    if (!isAuthenticated) {
      return [
        { label: l('होम', 'Home', 'Home'), path: '/', icon: Home, active: location.pathname === '/' },
        { label: l('परिचय', 'About', 'About'), path: '/about', icon: Info, active: location.pathname === '/about' },
        { label: l('लॉग इन', 'Sign In', 'Log In'), path: '/login', icon: LogIn, active: location.pathname === '/login' },
      ];
    }

    if (isAdmin) {
      return [
        { label: l('कंट्रोल रूम', 'Admin', 'Control'), path: '/admin', icon: Shield, active: location.pathname.startsWith('/admin') },
        { label: l('परिचय', 'About', 'About'), path: '/about', icon: Info, active: location.pathname === '/about' },
        { label: l('प्रोफाइल', 'Profile', 'Profile'), path: '/profile', icon: User, active: location.pathname === '/profile' },
      ];
    }

    if (isAsha) {
      return [
        { label: l('कार्यक्षेत्र', 'Field Queue', 'Field'), path: '/asha', icon: Users, active: location.pathname.startsWith('/asha') },
        { label: l('जांच', 'Screenings', 'Jaanch'), path: '/mitra/screen', icon: Eye, active: location.pathname.includes('/screen') },
        { label: l('प्रोफाइल', 'Profile', 'Profile'), path: '/profile', icon: User, active: location.pathname === '/profile' },
      ];
    }

    // Citizen / Mitra Navigation (4 Primary Care Destinations + Profile)
    return [
      {
        label: l('होम', 'Home', 'Home'),
        path: '/mitra',
        icon: Home,
        active: location.pathname === '/mitra' || location.pathname === '/',
      },
      {
        label: l('परामर्श', 'Consult', 'Consult'),
        path: '/mitra/chat',
        icon: Stethoscope,
        active: location.pathname.includes('/chat'),
      },
      {
        label: l('आरोग्य', 'Wellness', 'Arogya'),
        path: '/mitra/wellness',
        icon: Sparkles,
        active: location.pathname.includes('/wellness') || location.pathname.includes('/saathi'),
      },
      {
        label: l('प्रोफाइल', 'Profile', 'Profile'),
        path: '/profile',
        icon: User,
        active: location.pathname === '/profile',
      },
    ];
  };

  const navItems = getNavItems();

  return (
    <motion.nav
      aria-label="Mobile Navigation Bar"
      animate={{
        y: isVisible || reducedMotion ? 0 : 85,
        opacity: isVisible || reducedMotion ? 1 : 0
      }}
      transition={{
        duration: reducedMotion ? 0.05 : 0.22,
        ease: [0.16, 1, 0.3, 1]
      }}
      className="md:hidden fixed bottom-2 left-2 right-2 z-40 bg-surface/95 dark:bg-[#16222c]/95 backdrop-blur-xl rounded-2xl px-2 py-1.5 flex items-center justify-around shadow-card border border-border-subtle select-none"
      style={{ marginBottom: 'env(safe-area-inset-bottom, 0px)' }}
    >
      {navItems.map((item) => {
        const Icon = item.icon;
        return (
          <Link
            key={item.path}
            to={item.path}
            className={`relative min-h-[48px] min-w-[48px] flex-1 flex flex-col items-center justify-center gap-1 rounded-xl text-xs font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-sage ${
              item.active
                ? 'text-white'
                : 'text-muted hover:text-primary active:scale-95'
            }`}
          >
            {item.active && (
              <motion.div
                layoutId="activeMobileIndicator"
                className="absolute inset-0 bg-sage rounded-xl shadow-xs"
                transition={{ type: 'spring', stiffness: 450, damping: 35 }}
              />
            )}
            <Icon className={`relative z-10 w-5 h-5 transition-transform ${item.active ? 'scale-110 text-white' : ''}`} />
            <span className={`relative z-10 truncate max-w-[70px] text-center leading-none ${item.active ? 'text-white font-bold' : ''}`}>
              {item.label}
            </span>
          </Link>
        );
      })}

      {/* Emergency 108 SOS Speed-Dial Raised Action */}
      <a
        href="tel:108"
        aria-label={l('आपातकालीन 108 एम्बुलेंस को तुरंत कॉल करें', 'Emergency: Call 108 Ambulance immediately', '108 Aapaatkaal Call')}
        className="min-h-[48px] min-w-[54px] flex flex-col items-center justify-center gap-1 rounded-xl text-xs font-bold text-white bg-emergency hover:bg-emergency/90 shadow-md transition-all active:scale-95 px-2.5 focus-visible:ring-2 focus-visible:ring-emergency"
        title={l('108 आपातकालीन एम्बुलेंस को कॉल करें', 'Call 108 Emergency Ambulance', '108 Ambulance Call')}
      >
        <PhoneCall className="w-4 h-4 animate-pulse" />
        <span className="truncate leading-none">108 SOS</span>
      </a>
    </motion.nav>
  );
}

import React from 'react';
import { NavLink } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Home, MessageSquare, Eye, Sparkles, Heart, Activity, User, Shield } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';

/**
 * MobileBottomNav — Thumb-first bottom navigation bar for < lg screens.
 * Guarantees >= 48px touch targets and >= 12px legible bilingual labels.
 */
export default function MobileBottomNav() {
  const { isAuthenticated, isAdmin, isAsha } = useAuth();
  const { l } = useLanguage();

  const items = isAdmin
    ? [
        { to: '/admin', label: l('कमांड', 'Admin'), icon: Shield, end: true },
        { to: '/asha', label: l('आशा', 'ASHA'), icon: Activity },
        { to: '/mitra/chat', label: l('परामर्श', 'Consult'), icon: MessageSquare },
        { to: '/profile', label: l('प्रोफ़ाइल', 'Profile'), icon: User },
      ]
    : isAsha
    ? [
        { to: '/asha', label: l('फील्ड', 'Field'), icon: Activity, end: true },
        { to: '/mitra/chat', label: l('परामर्श', 'Consult'), icon: MessageSquare },
        { to: '/mitra/screen', label: l('जांच', 'Screen'), icon: Eye },
        { to: '/profile', label: l('प्रोफ़ाइल', 'Profile'), icon: User },
      ]
    : isAuthenticated
    ? [
        { to: '/mitra', label: l('स्वास्थ्य', 'Health'), icon: Home, end: true },
        { to: '/mitra/chat', label: l('परामर्श', 'Consult'), icon: MessageSquare },
        { to: '/mitra/screen', label: l('जांच', 'Screen'), icon: Eye },
        { to: '/mitra/wellness', label: l('वेलनेस', 'Wellness'), icon: Sparkles },
        { to: '/mitra/saathi', label: l('साथी', 'Saathi'), icon: Heart },
      ]
    : [
        { to: '/', label: l('होम', 'Home'), icon: Home, end: true },
        { to: '/mitra/chat', label: l('परामर्श', 'Consult'), icon: MessageSquare },
        { to: '/mitra/screen', label: l('जांच', 'Screen'), icon: Eye },
        { to: '/mitra/wellness', label: l('वेलनेस', 'Wellness'), icon: Sparkles },
        { to: '/login', label: l('लॉगिन', 'Login'), icon: User },
      ];

  return (
    <nav
      aria-label="Mobile quick navigation"
      className="lg:hidden fixed bottom-0 inset-x-0 z-45 glass-header border-t border-border-subtle px-1.5 pt-1 pb-[max(0.35rem,env(safe-area-inset-bottom))]"
    >
      <div className="max-w-xl mx-auto flex items-stretch justify-around gap-1">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `relative flex-1 min-h-[52px] min-w-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1.5 text-xs font-semibold transition-colors ${
                  isActive
                    ? 'text-forest dark:text-sage font-bold'
                    : 'text-muted hover:text-primary'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <motion.span
                      layoutId="mobileBottomNavPill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0.5 rounded-xl bg-sage-wash border border-forest/15 -z-10"
                    />
                  )}
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate max-w-full leading-tight">{item.label}</span>
                </>
              )}
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
}

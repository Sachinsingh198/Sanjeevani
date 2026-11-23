import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { cn } from '../../lib/utils';
import { Button } from './Button';

export function ErrorState({
  title = 'त्रुटि हुई / Something went wrong',
  message = 'कृपया दोबारा प्रयास करें या अपने इंटरनेट कनेक्शन की जांच करें।',
  onRetry,
  retryLabel = 'पुनः प्रयास करें (Retry)',
  className,
  error,
}) {
  return (
    <div
      role="alert"
      className={cn(
        'clean-card border-emergency/30 bg-tier-red-bg/40 p-6 sm:p-8 text-center flex flex-col items-center justify-center space-y-4 max-w-md mx-auto',
        className
      )}
    >
      <div className="w-14 h-14 rounded-2xl bg-emergency/15 text-emergency flex items-center justify-center shadow-xs">
        <AlertTriangle className="w-7 h-7" />
      </div>

      <div className="space-y-1">
        <h3 className="font-serif text-lg font-bold text-tier-red-text">
          {title}
        </h3>
        <p className="text-xs sm:text-sm text-secondary leading-relaxed">
          {message}
        </p>
        {error?.message && (
          <p className="text-xs text-muted font-mono mt-1 max-w-xs truncate">
            {error.message}
          </p>
        )}
      </div>

      {onRetry && (
        <Button
          variant="secondary"
          size="sm"
          onClick={onRetry}
          leftIcon={RefreshCw}
          className="border-emergency/30 text-emergency hover:bg-emergency/10"
        >
          {retryLabel}
        </Button>
      )}
    </div>
  );
}

export default ErrorState;

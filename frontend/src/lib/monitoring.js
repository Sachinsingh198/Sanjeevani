import * as Sentry from '@sentry/react';

// Drop telemetry containing one-use pass links or authenticator enrollment data.
const privateLink = event => /#(pass|document)=|otpauth:|%23(pass|house|document)%3D|verify-note|[?#&]house=|clinic\/(verify|visits)|field-access|admin\/operations/i.test(JSON.stringify(event))

export function initializeMonitoring(sentryDsn) {
  Sentry.init({
    dsn: sentryDsn,
    integrations: [
      Sentry.browserTracingIntegration(),
    ],
    tracesSampleRate: 0.1,
    beforeSendTransaction(event) {
      return privateLink(event) ? null : event
    },
    beforeSend(event) {
      if (privateLink(event)) return null
      // Scrub PII: user details, phone numbers, patient names
      if (event.user) {
        delete event.user.ip_address;
        delete event.user.email;
        delete event.user.username;
        if (event.user.id) event.user.id = '[SCRUBBED]';
      }

      // Scrub breadcrumbs data
      if (event.breadcrumbs) {
        event.breadcrumbs.forEach((crumb) => {
          if (crumb.data && typeof crumb.data === 'object') {
            ['phone', 'name', 'patient_name', 'otp', 'password', 'token', 'authorization'].forEach((key) => {
              if (crumb.data[key]) crumb.data[key] = '[SCRUBBED]';
            });
          }
        });
      }

      // Regex scrub 10-digit Indian phone numbers from event message
      if (typeof event.message === 'string') {
        event.message = event.message.replace(/\b[6-9]\d{9}\b/g, '[SCRUBBED_PHONE]');
      }

      return event;
    },
  });
}

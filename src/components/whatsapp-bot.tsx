"use client";

import { MessageCircle } from "lucide-react";
import { SITE_WHATSAPP_NUMBER } from "@/lib/site";

function WhatsAppGlyph() {
  return (
    <svg viewBox="0 0 32 32" width="26" height="26" fill="currentColor" aria-hidden="true">
      <path d="M16.02 3.2c-7.07 0-12.8 5.72-12.8 12.78 0 2.25.59 4.45 1.71 6.39L3.1 29l6.8-1.78a12.83 12.83 0 0 0 6.12 1.56h.01c7.06 0 12.79-5.73 12.79-12.79 0-3.42-1.33-6.63-3.75-9.05A12.7 12.7 0 0 0 16.02 3.2Zm0 23.42h-.01a10.6 10.6 0 0 1-5.41-1.48l-.39-.23-4.03 1.06 1.08-3.93-.25-.4a10.62 10.62 0 0 1-1.63-5.66c0-5.87 4.78-10.64 10.65-10.64 2.84 0 5.51 1.11 7.52 3.12a10.57 10.57 0 0 1 3.11 7.53c0 5.86-4.78 10.63-10.64 10.63Zm5.84-7.97c-.32-.16-1.89-.93-2.18-1.04-.29-.11-.51-.16-.72.16-.21.32-.82 1.04-1.01 1.25-.18.21-.37.24-.69.08-.32-.16-1.35-.5-2.57-1.59-.95-.85-1.59-1.9-1.78-2.22-.19-.32-.02-.49.14-.65.15-.15.32-.37.48-.56.16-.19.21-.32.32-.53.11-.22.05-.4-.03-.56-.08-.16-.72-1.73-.99-2.37-.26-.62-.52-.54-.72-.55h-.61c-.22 0-.56.08-.85.4-.3.32-1.12 1.1-1.12 2.67s1.15 3.1 1.31 3.31c.16.21 2.26 3.45 5.47 4.84.76.33 1.36.53 1.82.67.77.24 1.47.21 2.02.13.62-.09 1.89-.77 2.16-1.52.27-.75.27-1.39.19-1.52-.08-.13-.3-.21-.62-.37Z" />
    </svg>
  );
}

export function WhatsAppBot() {
  return (
    <div className="wa-bot-root">
      <a
        href={`https://wa.me/${SITE_WHATSAPP_NUMBER}`}
        target="_blank"
        rel="noopener noreferrer"
        className="wa-bot-launcher"
        aria-label="Chat on WhatsApp"
      >
        <WhatsAppGlyph />
        <span className="wa-bot-label">
          <MessageCircle size={13} aria-hidden="true" /> Enquiry
        </span>
      </a>
    </div>
  );
}

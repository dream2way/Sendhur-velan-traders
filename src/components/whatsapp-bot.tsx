"use client";

import { MessageCircle, Send, Sparkles, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useAdminStore } from "@/store/admin-store";
import { useCommerceStore } from "@/store/commerce-store";

const quickTopics = [
  "Mattress recommendation",
  "Custom bed dimensions",
  "Price & discount enquiry",
  "Order & delivery status",
] as const;

function WhatsAppGlyph() {
  return (
    <svg viewBox="0 0 32 32" width="26" height="26" fill="currentColor" aria-hidden="true">
      <path d="M16.02 3.2c-7.07 0-12.8 5.72-12.8 12.78 0 2.25.59 4.45 1.71 6.39L3.1 29l6.8-1.78a12.83 12.83 0 0 0 6.12 1.56h.01c7.06 0 12.79-5.73 12.79-12.79 0-3.42-1.33-6.63-3.75-9.05A12.7 12.7 0 0 0 16.02 3.2Zm0 23.42h-.01a10.6 10.6 0 0 1-5.41-1.48l-.39-.23-4.03 1.06 1.08-3.93-.25-.4a10.62 10.62 0 0 1-1.63-5.66c0-5.87 4.78-10.64 10.65-10.64 2.84 0 5.51 1.11 7.52 3.12a10.57 10.57 0 0 1 3.11 7.53c0 5.86-4.78 10.63-10.64 10.63Zm5.84-7.97c-.32-.16-1.89-.93-2.18-1.04-.29-.11-.51-.16-.72.16-.21.32-.82 1.04-1.01 1.25-.18.21-.37.24-.69.08-.32-.16-1.35-.5-2.57-1.59-.95-.85-1.59-1.9-1.78-2.22-.19-.32-.02-.49.14-.65.15-.15.32-.37.48-.56.16-.19.21-.32.32-.53.11-.22.05-.4-.03-.56-.08-.16-.72-1.73-.99-2.37-.26-.62-.52-.54-.72-.55h-.61c-.22 0-.56.08-.85.4-.3.32-1.12 1.1-1.12 2.67s1.15 3.1 1.31 3.31c.16.21 2.26 3.45 5.47 4.84.76.33 1.36.53 1.82.67.77.24 1.47.21 2.02.13.62-.09 1.89-.77 2.16-1.52.27-.75.27-1.39.19-1.52-.08-.13-.3-.21-.62-.37Z" />
    </svg>
  );
}

export function WhatsAppBot() {
  const [open, setOpen] = useState(false);
  const [topic, setTopic] = useState<string>(quickTopics[0]);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState(
    "Hello Sendhur Velan Traders, I would like guidance choosing the right mattress.",
  );
  const [sentNotice, setSentNotice] = useState(false);

  const addEnquiry = useAdminStore((state) => state.addEnquiry);
  const setToast = useCommerceStore((state) => state.setToast);
  const openConcierge = useCommerceStore((state) => state.openConcierge);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  function selectTopic(nextTopic: string) {
    setTopic(nextTopic);
    setSentNotice(false);
    const templates: Record<string, string> = {
      "Mattress recommendation":
        "Hello, please recommend a mattress based on my sleep posture and firmness preference.",
      "Custom bed dimensions":
        "Hello, I need a custom-sized mattress handcrafted for my bed frame dimensions.",
      "Price & discount enquiry":
        "Hello, I would like pricing and active offers for a Queen/King mattress.",
      "Order & delivery status":
        "Hello, I would like an update on delivery scheduling for my order.",
    };
    setMessage(templates[nextTopic] ?? `Hello, I have an enquiry about ${nextTopic}.`);
  }

  async function handleSend(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanMsg = message.trim() || `Enquiry: ${topic}`;

    const fullText = [
      `Topic: ${topic}`,
      name.trim() ? `Name: ${name.trim()}` : "",
      phone.trim() ? `Phone: ${phone.trim()}` : "",
      cleanMsg,
    ]
      .filter(Boolean)
      .join("\n");

    const waUrl = `https://wa.me/919884047459?text=${encodeURIComponent(fullText)}`;
    window.open(waUrl, "_blank", "noopener,noreferrer");

    const trimmedName = name.trim();
    const trimmedPhone = phone.trim();
    if (trimmedName.length >= 2 || trimmedPhone.length >= 6) {
      const safeName = (
        trimmedName.length >= 2
          ? trimmedName
          : trimmedName
            ? `${trimmedName} (Visitor)`
            : "WhatsApp Visitor"
      ).slice(0, 100);
      const safePhone = (trimmedPhone.length >= 6 ? trimmedPhone : "Via WhatsApp Chat").slice(
        0,
        30,
      );
      const safeNotes = (cleanMsg.length >= 2 ? cleanMsg : `Enquiry: ${topic}`).slice(0, 2000);
      const ok = await addEnquiry({
        name: safeName,
        phone: safePhone,
        email: "whatsapp-enquiry@sendhurvelantraders.com",
        topic: topic.slice(0, 120),
        dimensions: "Shared via WhatsApp Bot",
        notes: safeNotes,
      });
      setSentNotice(ok);
      if (ok) {
        setToast("Opening WhatsApp enquiry chat with our sleep concierge.");
      }
    } else {
      setSentNotice(true);
      setToast("Opening WhatsApp enquiry chat with our sleep concierge.");
    }
  }

  return (
    <div className="wa-bot-root">
      {open && (
        <section
          className="wa-bot-panel"
          role="dialog"
          aria-modal="false"
          aria-label="WhatsApp sleep enquiry bot"
        >
          <header className="wa-bot-header">
            <div className="wa-bot-avatar">
              <WhatsAppGlyph />
              <i aria-hidden="true" />
            </div>
            <div>
              <strong>SVT Sleep Concierge</strong>
              <small>Online · Replies in a few minutes</small>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close WhatsApp enquiry bot"
            >
              <X size={18} />
            </button>
          </header>

          <div className="wa-bot-body">
            <div className="wa-bot-bubble">
              <p>
                Namaste! Welcome to <b>Sendhur Velan Traders</b>. Pick a topic or type your mattress
                enquiry below to chat directly on WhatsApp.
              </p>
              <span>Concierge Bot</span>
            </div>

            <div className="wa-bot-chips" role="group" aria-label="Quick enquiry topics">
              {quickTopics.map((item) => (
                <button
                  type="button"
                  key={item}
                  className={topic === item ? "active" : ""}
                  onClick={() => selectTopic(item)}
                >
                  {item}
                </button>
              ))}
            </div>

            <form className="wa-bot-form" onSubmit={handleSend}>
              <div className="wa-bot-row">
                <input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Your name (optional)"
                  aria-label="Your name"
                />
                <input
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  placeholder="Mobile (optional)"
                  aria-label="Mobile number"
                />
              </div>
              <textarea
                rows={3}
                value={message}
                onChange={(event) => {
                  setMessage(event.target.value);
                  setSentNotice(false);
                }}
                placeholder="Type your mattress or custom size enquiry..."
                aria-label="Enquiry message"
              />
              {sentNotice && (
                <small className="wa-bot-sent">
                  ✓ Enquiry noted. Continue in the opened WhatsApp window.
                </small>
              )}
              <button type="submit" className="wa-bot-submit">
                <Send size={14} /> Start WhatsApp Chat
              </button>
            </form>

            <button
              type="button"
              className="wa-bot-modal-link"
              onClick={() => {
                setOpen(false);
                openConcierge(topic);
              }}
            >
              <Sparkles size={12} /> Or submit detailed Custom Size Quote form →
            </button>
          </div>
        </section>
      )}

      <button
        type="button"
        className="wa-bot-launcher"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={open ? "Close WhatsApp enquiry bot" : "Chat on WhatsApp for mattress enquiry"}
        aria-expanded={open}
      >
        {open ? <X size={24} /> : <WhatsAppGlyph />}
        {!open && (
          <span className="wa-bot-label">
            <MessageCircle size={13} /> Enquiry
          </span>
        )}
      </button>
    </div>
  );
}

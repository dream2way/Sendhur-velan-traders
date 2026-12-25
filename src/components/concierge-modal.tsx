"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, MessageCircle, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui";
import { useAdminStore } from "@/store/admin-store";
import { useCommerceStore } from "@/store/commerce-store";

const enquirySchema = z.object({
  name: z.string().min(2, "Enter your full name."),
  phone: z.string().regex(/^[0-9+ -]{8,16}$/, "Enter a valid mobile number."),
  email: z.string().email("Enter a valid email address."),
  topic: z.string().min(2, "Select an enquiry topic."),
  dimensions: z.string().optional(),
  notes: z.string().min(5, "Tell us a few details about your bed or sleep requirement."),
});

type EnquiryForm = z.infer<typeof enquirySchema>;

const topics = [
  "Custom Bespoke Bed Dimensions",
  "Mattress & Firmness Consultation",
  "Order Support & Delivery Slot",
  "Boutique Hotel / Bulk Order",
];

export function ConciergeModal() {
  const open = useCommerceStore((state) => state.conciergeOpen);
  const topic = useCommerceStore((state) => state.conciergeTopic);
  const closeConcierge = useCommerceStore((state) => state.closeConcierge);

  if (!open) return null;
  return <ConciergeModalContent key={topic} topic={topic} onClose={closeConcierge} />;
}

function ConciergeModalContent({ topic, onClose }: { topic: string; onClose: () => void }) {
  const setToast = useCommerceStore((state) => state.setToast);
  const addEnquiry = useAdminStore((state) => state.addEnquiry);
  const [submittedNote, setSubmittedNote] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors },
  } = useForm<EnquiryForm>({
    resolver: zodResolver(enquirySchema),
    defaultValues: {
      name: "",
      phone: "",
      email: "",
      topic: topics.includes(topic) ? topic : topics[0],
      dimensions: "",
      notes: topic && !topics.includes(topic) ? topic : "",
    },
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  function openWhatsApp() {
    const values = getValues();
    const message = encodeURIComponent(
      `Hello Sendhur Velan Traders, I would like assistance with: ${values.topic}. ${values.notes || ""}`.trim(),
    );
    window.open(`https://wa.me/919884047459?text=${message}`, "_blank", "noopener,noreferrer");
  }

  async function onSubmit(values: EnquiryForm) {
    if (submitting) return;
    setSubmitting(true);
    try {
      const ok = await addEnquiry({
        name: values.name.trim(),
        phone: values.phone.trim(),
        email: values.email.trim(),
        topic: values.topic,
        dimensions: values.dimensions?.trim() || "Standard / Not specified",
        notes: values.notes.trim(),
      });
      if (!ok) return;
      setSubmittedNote(
        `Hello Sendhur Velan Traders, I just submitted an enquiry (${values.topic}): ${values.notes}`,
      );
      setToast("Your sleep concierge enquiry has been registered.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="admin-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Sleep concierge enquiry"
      onClick={onClose}
    >
      <div className="admin-modal" onClick={(event) => event.stopPropagation()}>
        <header>
          <div>
            <span>Sendhur Velan Atelier</span>
            <h2>Sleep Concierge & Bespoke Sizing</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close concierge modal">
            <X />
          </button>
        </header>

        {submittedNote ? (
          <div className="concierge-success">
            <CheckCircle2 size={36} />
            <h3>Enquiry Recorded Successfully</h3>
            <p>
              Our Coimbatore master craftsmen and sleep advisors have received your note and will
              reach out shortly.
            </p>
            <div className="concierge-success-actions">
              <a
                className="button button-gold"
                href={`https://wa.me/919884047459?text=${encodeURIComponent(submittedNote)}`}
                target="_blank"
                rel="noreferrer"
              >
                <MessageCircle size={16} /> Continue on WhatsApp
              </a>
              <Button type="button" onClick={onClose}>
                Done
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)}>
            <div className="admin-form-grid">
              <label>
                Full name
                <input {...register("name")} placeholder="Enter your full name" />
                {errors.name && <small className="form-error">{errors.name.message}</small>}
              </label>
              <label>
                Mobile / WhatsApp number
                <input {...register("phone")} placeholder="+91 98840 47459" />
                {errors.phone && <small className="form-error">{errors.phone.message}</small>}
              </label>
              <label>
                Email address
                <input {...register("email")} type="email" placeholder="you@example.com" />
                {errors.email && <small className="form-error">{errors.email.message}</small>}
              </label>
              <label>
                Enquiry focus
                <select {...register("topic")}>
                  {topics.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </label>
              <label className="full">
                Bed dimensions & thickness (optional)
                <input
                  {...register("dimensions")}
                  placeholder='e.g. 78 × 72 in · 8" Royal or circular antique frame'
                />
              </label>
              <label className="full">
                Sleep preference or frame details
                <textarea
                  {...register("notes")}
                  placeholder="Share preferred firmness, sleeper posture, or custom measurement notes..."
                />
                {errors.notes && <small className="form-error">{errors.notes.message}</small>}
              </label>
            </div>
            <footer>
              <Button type="button" variant="ghost" onClick={openWhatsApp}>
                <MessageCircle size={15} /> WhatsApp directly
              </Button>
              <Button type="button" variant="ghost" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? "Sending..." : "Send enquiry"}
              </Button>
            </footer>
          </form>
        )}
      </div>
    </div>
  );
}

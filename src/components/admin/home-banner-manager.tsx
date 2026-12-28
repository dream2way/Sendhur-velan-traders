"use client";

import {
  ArrowLeft,
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  ImagePlus,
  Link2,
  Pencil,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useId, useState } from "react";
import { Button } from "@/components/ui";
import { useHydrated } from "@/hooks/use-hydrated";
import { isFirebaseConfigured } from "@/lib/firebase/config";
import { uploadHomeBannerImageToStorage } from "@/lib/firebase/storage";
import { isValidImageSource, resizeImageToDataUrl } from "@/lib/image-upload";
import { type HomeBannerItem, useAdminStore } from "@/store/admin-store";
import { useCommerceStore } from "@/store/commerce-store";

const MAX_HOME_BANNERS = 10;
const MAX_INLINE_BYTES_TOTAL = 620_000;

function formatBannerTimestamp(): string {
  return new Date().toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function createBannerId(): string {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return `banner-${globalThis.crypto.randomUUID().slice(0, 8)}`;
  }
  return `banner-${Date.now().toString(36)}-${Math.floor(100 + Math.random() * 900)}`;
}

function isSafeLinkUrl(url: string): boolean {
  const clean = url.trim();
  if (!clean) return true;
  if (clean.startsWith("/") && !clean.startsWith("//")) return true;
  try {
    const parsed = new URL(clean);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function HomeBannerManager() {
  const hydrated = useHydrated();
  const settings = useAdminStore((state) => state.settings);
  const saveSettings = useAdminStore((state) => state.saveSettings);
  const setToast = useCommerceStore((state) => state.setToast);

  const titleInputId = useId();
  const linkInputId = useId();
  const urlInputId = useId();
  const fileInputId = useId();

  const [draftTitle, setDraftTitle] = useState("");
  const [draftLinkUrl, setDraftLinkUrl] = useState("");
  const [draftImageUrl, setDraftImageUrl] = useState("");
  const [uploading, setUploading] = useState(false);
  const [formError, setFormError] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editLinkUrl, setEditLinkUrl] = useState("");

  const banners = hydrated ? (settings.homeBanners ?? []) : [];
  const homeBannerEnabled = hydrated ? Boolean(settings.homeBannerEnabled) : false;
  const activeBanners = banners.filter((item) => item.enabled && item.imageUrl.trim());

  function persistBanners(nextEnabled: boolean, nextBanners: HomeBannerItem[], message?: string) {
    saveSettings({
      ...settings,
      homeBannerEnabled: nextEnabled,
      homeBanners: nextBanners,
    });
    if (message) setToast(message);
  }

  function handleMasterToggle() {
    const nextEnabled = !homeBannerEnabled;
    persistBanners(
      nextEnabled,
      banners,
      nextEnabled
        ? activeBanners.length > 0
          ? "Homepage banner enabled and now visible below the logo."
          : "Homepage banner display enabled. Add and enable an image to show it below the logo."
        : "Homepage banner hidden from the home page.",
    );
  }

  async function handleFileUpload(event: React.ChangeEvent<HTMLInputElement>) {
    const fileList = event.target.files;
    if (!fileList?.length || uploading) return;

    const remainingSlots = Math.max(0, MAX_HOME_BANNERS - banners.length);
    if (remainingSlots === 0) {
      setFormError(`Maximum ${MAX_HOME_BANNERS} homepage banner images allowed. Delete one first.`);
      event.target.value = "";
      return;
    }

    const cleanLink = draftLinkUrl.trim();
    if (!isSafeLinkUrl(cleanLink)) {
      setFormError("Enter a valid link path (e.g. /catalog) or full https:// URL.");
      event.target.value = "";
      return;
    }

    const selectedFiles = Array.from(fileList).slice(0, remainingSlots);
    const existingInlineBytes = banners
      .filter((b) => b.imageUrl.startsWith("data:"))
      .reduce((sum, b) => sum + b.imageUrl.length, 0);
    const availableInlineBytes = Math.max(60_000, MAX_INLINE_BYTES_TOTAL - existingInlineBytes);
    const perImageBudget = Math.min(
      180_000,
      Math.max(45_000, Math.floor(availableInlineBytes / Math.max(1, selectedFiles.length))),
    );

    setUploading(true);
    setFormError("");
    try {
      const cleanTitle = draftTitle.trim();
      const uploadedItems: HomeBannerItem[] = [];
      for (const file of selectedFiles) {
        if (!file.type.startsWith("image/")) {
          setFormError("Please select valid image files only (JPG, PNG, WebP).");
          continue;
        }
        let imageUrl: string | null = null;
        if (isFirebaseConfigured) {
          try {
            imageUrl = await uploadHomeBannerImageToStorage(file);
          } catch {
            imageUrl = null;
          }
        }
        if (!imageUrl) {
          imageUrl = await resizeImageToDataUrl(file, perImageBudget);
        }
        uploadedItems.push({
          id: createBannerId(),
          imageUrl,
          title: cleanTitle || undefined,
          linkUrl: cleanLink || undefined,
          enabled: true,
          createdAt: formatBannerTimestamp(),
        });
      }

      if (uploadedItems.length > 0) {
        const nextBanners = [...banners, ...uploadedItems].slice(0, MAX_HOME_BANNERS);
        const totalInlineAfter = nextBanners
          .filter((b) => b.imageUrl.startsWith("data:"))
          .reduce((sum, b) => sum + b.imageUrl.length, 0);
        if (totalInlineAfter > 850_000) {
          setFormError(
            "Image size limit reached for inline storage. Remove an older image or enable Firebase Storage.",
          );
          return;
        }
        persistBanners(
          homeBannerEnabled,
          nextBanners,
          `Added ${uploadedItems.length} image${uploadedItems.length > 1 ? "s" : ""} to homepage banners.${homeBannerEnabled ? "" : " Turn ON 'Show on Home Page' to display it below the logo."}`,
        );
        setDraftTitle("");
        setDraftLinkUrl("");
      }
    } catch {
      setFormError("Could not read the selected image file. Try another JPG, PNG, or WebP image.");
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  }

  function handleAddByUrl(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (banners.length >= MAX_HOME_BANNERS) {
      setFormError(`Maximum ${MAX_HOME_BANNERS} homepage banner images allowed.`);
      return;
    }
    const cleanUrl = draftImageUrl.trim();
    const cleanLink = draftLinkUrl.trim();
    if (!cleanUrl || !isValidImageSource(cleanUrl)) {
      setFormError(
        "Enter a valid /images/... path or an allowed HTTPS image URL (Firebase Storage / Unsplash).",
      );
      return;
    }
    if (!isSafeLinkUrl(cleanLink)) {
      setFormError("Enter a valid link path (e.g. /catalog) or full https:// URL.");
      return;
    }
    const newItem: HomeBannerItem = {
      id: createBannerId(),
      imageUrl: cleanUrl,
      title: draftTitle.trim() || undefined,
      linkUrl: cleanLink || undefined,
      enabled: true,
      createdAt: formatBannerTimestamp(),
    };
    const nextBanners = [...banners, newItem];
    persistBanners(
      homeBannerEnabled,
      nextBanners,
      `Banner image added.${homeBannerEnabled ? "" : " Turn ON 'Show on Home Page' to display it below the logo."}`,
    );
    setDraftImageUrl("");
    setDraftTitle("");
    setDraftLinkUrl("");
    setFormError("");
  }

  function toggleItemEnabled(id: string) {
    const target = banners.find((b) => b.id === id);
    if (!target) return;
    const nextState = !target.enabled;
    const nextBanners = banners.map((item) =>
      item.id === id ? { ...item, enabled: nextState } : item,
    );
    persistBanners(
      homeBannerEnabled,
      nextBanners,
      nextState ? "Image enabled for homepage display." : "Image hidden from homepage display.",
    );
  }

  function moveItem(index: number, direction: -1 | 1) {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= banners.length) return;
    const nextBanners = [...banners];
    const [moved] = nextBanners.splice(index, 1);
    nextBanners.splice(targetIndex, 0, moved);
    persistBanners(homeBannerEnabled, nextBanners);
  }

  function deleteItem(id: string) {
    const nextBanners = banners.filter((item) => item.id !== id);
    persistBanners(homeBannerEnabled, nextBanners, "Banner image removed.");
    if (editingId === id) setEditingId(null);
  }

  function startEditing(item: HomeBannerItem) {
    setEditingId(item.id);
    setEditTitle(item.title ?? "");
    setEditLinkUrl(item.linkUrl ?? "");
    setFormError("");
  }

  function saveItemEdit(id: string) {
    const cleanLink = editLinkUrl.trim();
    if (!isSafeLinkUrl(cleanLink)) {
      setFormError("Enter a valid link path (e.g. /catalog) or full https:// URL.");
      return;
    }
    const nextBanners = banners.map((item) =>
      item.id === id
        ? {
            ...item,
            title: editTitle.trim() || undefined,
            linkUrl: cleanLink || undefined,
          }
        : item,
    );
    persistBanners(homeBannerEnabled, nextBanners, "Banner details updated.");
    setEditingId(null);
    setFormError("");
  }

  return (
    <div className="admin-content">
      <section className="admin-panel admin-banner-toggle-panel">
        <div className="settings-toggle-row admin-banner-master-row">
          <div>
            <span className="admin-kicker">Homepage Showcase Control</span>
            <h2>Show on Home Page (below logo)</h2>
            <small>
              Turn ON to display enabled festival wishes, showroom photos, or promotional images
              directly below the Sendhur Velan Traders logo on the home page.
            </small>
          </div>
          <div className="admin-banner-master-actions">
            <span
              className={`status ${
                homeBannerEnabled && activeBanners.length > 0
                  ? "status-delivered"
                  : "status-cancelled"
              }`}
            >
              {homeBannerEnabled ? (
                <>
                  <Eye size={12} /> Live ({activeBanners.length})
                </>
              ) : (
                <>
                  <EyeOff size={12} /> Off
                </>
              )}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={homeBannerEnabled}
              aria-label="Enable homepage banner below logo"
              className={`settings-toggle-btn ${homeBannerEnabled ? "is-on" : "is-off"}`}
              onClick={handleMasterToggle}
            >
              <span className="toggle-track" aria-hidden="true">
                <span className="toggle-thumb" />
              </span>
              <span>{homeBannerEnabled ? "ON" : "OFF"}</span>
            </button>
          </div>
        </div>

        {!homeBannerEnabled && activeBanners.length > 0 && (
          <div className="admin-banner-callout" role="status">
            <span>
              You have {activeBanners.length} enabled image{activeBanners.length > 1 ? "s" : ""}{" "}
              ready. Turn ON the switch above to show {activeBanners.length > 1 ? "them" : "it"} on
              the home page below the logo.
            </span>
            <Button type="button" className="button-small" onClick={handleMasterToggle}>
              Enable now
            </Button>
          </div>
        )}
      </section>

      <section className="admin-grid-two">
        <article className="admin-panel">
          <div className="admin-panel-title">
            <div>
              <span>Festival &amp; admin photos</span>
              <h2>Add homepage image</h2>
            </div>
            <ImagePlus size={20} />
          </div>

          <form className="admin-banner-form" onSubmit={handleAddByUrl} noValidate>
            <div className="admin-banner-fields">
              <div className="admin-field">
                <label htmlFor={titleInputId}>Title / Festival caption (optional)</label>
                <input
                  id={titleInputId}
                  type="text"
                  maxLength={80}
                  value={draftTitle}
                  onChange={(event) => setDraftTitle(event.target.value)}
                  placeholder="e.g. Happy Diwali · Festive Sleep Offers"
                />
              </div>
              <div className="admin-field">
                <label htmlFor={linkInputId}>Click link (optional)</label>
                <input
                  id={linkInputId}
                  type="text"
                  value={draftLinkUrl}
                  onChange={(event) => setDraftLinkUrl(event.target.value)}
                  placeholder="e.g. /catalog"
                />
              </div>
            </div>

            <div className="admin-banner-upload-box">
              <label
                htmlFor={fileInputId}
                className={`button button-wine ${uploading ? "is-disabled" : ""}`}
              >
                <Upload size={15} />
                {uploading ? "Uploading image..." : "Upload photo from device"}
                <input
                  id={fileInputId}
                  type="file"
                  accept="image/*"
                  multiple
                  hidden
                  disabled={uploading}
                  onChange={handleFileUpload}
                />
              </label>
              <small>
                Supports JPG, PNG, WebP (festival posters, admin photos, showroom banners). Up to{" "}
                {MAX_HOME_BANNERS} images.
              </small>
            </div>

            <div className="admin-banner-url-row">
              <div className="admin-field">
                <label htmlFor={urlInputId}>Or paste image URL (optional)</label>
                <input
                  id={urlInputId}
                  type="url"
                  value={draftImageUrl}
                  onChange={(event) => {
                    setDraftImageUrl(event.target.value);
                    if (formError) setFormError("");
                  }}
                  placeholder="/images/festival-banner.jpg or https://..."
                />
              </div>
              <Button type="submit" variant="gold" disabled={uploading}>
                Add URL
              </Button>
            </div>

            {formError && (
              <p className="form-error" role="alert" aria-live="polite">
                {formError}
              </p>
            )}
          </form>
        </article>

        <article className="admin-panel">
          <div className="admin-panel-title">
            <div>
              <span>Storefront preview</span>
              <h2>Below logo preview</h2>
            </div>
            <Link href="/" target="_blank">
              View live homepage
            </Link>
          </div>
          <div className="admin-banner-preview-stage">
            <div className="admin-banner-preview-logo">
              <Image src="/images/logo.png" alt="Sendhur Velan Traders" width={180} height={130} />
            </div>
            {homeBannerEnabled && activeBanners.length > 0 ? (
              <div className="admin-banner-preview-frame">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={activeBanners[0].imageUrl}
                  alt={activeBanners[0].title || "Homepage banner preview"}
                />
                {activeBanners[0].title && <p>{activeBanners[0].title}</p>}
                {activeBanners.length > 1 && (
                  <small>
                    + {activeBanners.length - 1} more slide{activeBanners.length > 2 ? "s" : ""} in
                    carousel
                  </small>
                )}
              </div>
            ) : (
              <div className="admin-banner-preview-empty">
                <Sparkles size={18} />
                <p>
                  {banners.length === 0
                    ? "Upload a festival or admin image to preview it here."
                    : !homeBannerEnabled
                      ? "Preview hidden because 'Show on Home Page' is OFF."
                      : "Enable at least one image below to display it."}
                </p>
              </div>
            )}
          </div>
        </article>
      </section>

      <section className="admin-panel">
        <div className="admin-panel-title">
          <div>
            <span>
              Saved library ({banners.length} / {MAX_HOME_BANNERS})
            </span>
            <h2>Uploaded homepage images</h2>
          </div>
        </div>

        {banners.length > 0 ? (
          <div className="admin-banner-library">
            {banners.map((item, index) => (
              <article
                className={`admin-banner-card ${item.enabled ? "is-enabled" : "is-hidden"}`}
                key={item.id}
              >
                <div className="admin-banner-card-media">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={item.imageUrl} alt={item.title || `Homepage banner ${index + 1}`} />
                  <span className="admin-banner-card-index">#{index + 1}</span>
                </div>

                <div className="admin-banner-card-body">
                  {editingId === item.id ? (
                    <div className="admin-banner-card-edit">
                      <input
                        type="text"
                        aria-label="Edit banner title"
                        maxLength={80}
                        value={editTitle}
                        onChange={(event) => setEditTitle(event.target.value)}
                        placeholder="Caption (optional)"
                      />
                      <input
                        type="text"
                        aria-label="Edit banner link"
                        value={editLinkUrl}
                        onChange={(event) => setEditLinkUrl(event.target.value)}
                        placeholder="Link URL (optional, e.g. /catalog)"
                      />
                      <div className="admin-banner-card-edit-actions">
                        <Button
                          type="button"
                          className="button-small"
                          onClick={() => saveItemEdit(item.id)}
                        >
                          <Check size={13} /> Save
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          className="button-small"
                          onClick={() => setEditingId(null)}
                        >
                          <X size={13} /> Cancel
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="admin-banner-card-meta">
                        <strong>{item.title || "Homepage image"}</strong>
                        <small>Added {item.createdAt}</small>
                        {item.linkUrl && (
                          <span className="admin-banner-card-link">
                            <Link2 size={12} /> {item.linkUrl}
                          </span>
                        )}
                      </div>
                      <div className="admin-banner-card-controls">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={item.enabled}
                          aria-label={`Enable ${item.title || `banner ${index + 1}`}`}
                          className={`settings-toggle-btn compact ${item.enabled ? "is-on" : "is-off"}`}
                          onClick={() => toggleItemEnabled(item.id)}
                        >
                          <span className="toggle-track" aria-hidden="true">
                            <span className="toggle-thumb" />
                          </span>
                          <span>{item.enabled ? "Enabled" : "Hidden"}</span>
                        </button>

                        <div className="admin-banner-card-buttons">
                          <button
                            type="button"
                            className="admin-inline-button"
                            aria-label="Move earlier"
                            disabled={index === 0}
                            onClick={() => moveItem(index, -1)}
                          >
                            <ArrowLeft size={13} />
                          </button>
                          <button
                            type="button"
                            className="admin-inline-button"
                            aria-label="Move later"
                            disabled={index === banners.length - 1}
                            onClick={() => moveItem(index, 1)}
                          >
                            <ArrowRight size={13} />
                          </button>
                          <button
                            type="button"
                            className="admin-inline-button"
                            aria-label={`Edit ${item.title || `banner ${index + 1}`}`}
                            onClick={() => startEditing(item)}
                          >
                            <Pencil size={13} />
                          </button>
                          <button
                            type="button"
                            className="admin-inline-button danger"
                            aria-label={`Delete ${item.title || `banner ${index + 1}`}`}
                            onClick={() => deleteItem(item.id)}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="admin-banner-empty">
            <ImagePlus size={26} />
            <p>
              No homepage images uploaded yet. Upload a festival greeting or admin photo above to
              get started.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}

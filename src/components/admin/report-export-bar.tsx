"use client";

import { FileSpreadsheet, FileText, FileType2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui";
import {
  exportStructuredReport,
  type ReportDocumentInput,
  type ReportFormat,
} from "@/lib/report-export";
import { useCommerceStore } from "@/store/commerce-store";

export function ReportExportBar({
  buildReport,
  compact = false,
  className = "",
}: {
  buildReport: () => ReportDocumentInput;
  compact?: boolean;
  className?: string;
}) {
  const [busyFormat, setBusyFormat] = useState<ReportFormat | null>(null);
  const setToast = useCommerceStore((state) => state.setToast);

  async function handleExport(format: ReportFormat) {
    if (busyFormat) return;
    setBusyFormat(format);
    try {
      const report = buildReport();
      await exportStructuredReport(format, report);
      const label = format === "pdf" ? "PDF" : format === "word" ? "Word (.docx)" : "Excel (.xlsx)";
      setToast(`${report.title} exported as ${label}.`);
    } catch (error) {
      console.error(error);
      setToast("Unable to generate export file. Please try again.");
    } finally {
      setBusyFormat(null);
    }
  }

  return (
    <div className={`admin-export-group ${compact ? "is-compact" : ""} ${className}`}>
      <Button
        type="button"
        variant="ghost"
        disabled={busyFormat !== null}
        onClick={() => void handleExport("pdf")}
        aria-label="Export PDF report"
      >
        <FileText size={15} />
        {busyFormat === "pdf" ? "Generating…" : "PDF"}
      </Button>
      <Button
        type="button"
        variant="ghost"
        disabled={busyFormat !== null}
        onClick={() => void handleExport("word")}
        aria-label="Export Word report"
      >
        <FileType2 size={15} />
        {busyFormat === "word" ? "Generating…" : "Word"}
      </Button>
      <Button
        type="button"
        variant="ghost"
        disabled={busyFormat !== null}
        onClick={() => void handleExport("excel")}
        aria-label="Export Excel report"
      >
        <FileSpreadsheet size={15} />
        {busyFormat === "excel" ? "Generating…" : "Excel"}
      </Button>
    </div>
  );
}

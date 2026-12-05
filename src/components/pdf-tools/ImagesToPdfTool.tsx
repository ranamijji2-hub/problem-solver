"use client";

import { useState } from "react";
import { PDFDocument } from "pdf-lib";
import { FileDropzone } from "./FileDropzone";
import { PdfActionBar } from "./PdfActionBar";
import { PdfResultPanel } from "./PdfResultPanel";
import type { PdfToolStatus } from "@/lib/hooks/usePdfToolRequest";
import { downloadBlob } from "@/lib/downloadBlob";
import { trackEvent } from "@/lib/analytics/events";
import { HowToUse } from "@/components/calculators/HowToUse";
import { ExamplesBlock } from "@/components/calculators/ExamplesBlock";

const PAGE_WIDTH = 612;
const PAGE_HEIGHT = 792;
const PAGE_MARGIN = 24;

export function ImagesToPdfTool() {
  const [files, setFiles] = useState<File[]>([]);
  const [status, setStatus] = useState<PdfToolStatus>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [resultBlob, setResultBlob] = useState<Blob | null>(null);
  const [resultSize, setResultSize] = useState<number | null>(null);

  async function handleSubmit() {
    if (files.length === 0 || status === "loading") return;

    setStatus("loading");
    setErrorMessage(null);
    setResultBlob(null);
    setResultSize(null);
    const startedAt = Date.now();
    trackEvent({ eventType: "tool_start", toolSlug: "jpg-to-pdf" });

    try {
      const pdf = await PDFDocument.create();

      for (const file of files) {
        if (file.size === 0) {
          throw new Error(`"${file.name}" is empty.`);
        }
        if (file.size > 8 * 1024 * 1024) {
          throw new Error(`"${file.name}" is larger than the 8 MB per-image limit.`);
        }

        const bytes = new Uint8Array(await file.arrayBuffer());
        const isPng = file.type === "image/png" || file.name.toLowerCase().endsWith(".png");
        const isJpg = file.type === "image/jpeg" || /\\.jpe?g$/i.test(file.name);

        if (!isPng && !isJpg) {
          throw new Error(`"${file.name}" is not a supported JPG or PNG image.`);
        }

        const image = isPng ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes);
        const maxWidth = PAGE_WIDTH - PAGE_MARGIN * 2;
        const maxHeight = PAGE_HEIGHT - PAGE_MARGIN * 2;
        const scale = Math.min(maxWidth / image.width, maxHeight / image.height, 1);
        const width = image.width * scale;
        const height = image.height * scale;
        const page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);

        page.drawImage(image, {
          x: (PAGE_WIDTH - width) / 2,
          y: (PAGE_HEIGHT - height) / 2,
          width,
          height,
        });
      }

      const pdfBytes = await pdf.save();
      const blob = new Blob([new Uint8Array(pdfBytes)], { type: "application/pdf" });
      setResultBlob(blob);
      setResultSize(blob.size);
      setStatus("success");
      trackEvent({
        eventType: "tool_complete",
        toolSlug: "jpg-to-pdf",
        metadata: { durationMs: Date.now() - startedAt, success: true },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to create the PDF. Please try again.";
      setErrorMessage(message);
      setStatus("error");
      trackEvent({
        eventType: "tool_error",
        toolSlug: "jpg-to-pdf",
        metadata: { durationMs: Date.now() - startedAt },
      });
    }
  }

  function handleReset() {
    setFiles([]);
    setStatus("idle");
    setErrorMessage(null);
    setResultBlob(null);
    setResultSize(null);
  }

  function handleDownload() {
    if (!resultBlob) return;
    downloadBlob(resultBlob, "images.pdf");
    trackEvent({ eventType: "download", toolSlug: "jpg-to-pdf", metadata: { filename: "images.pdf" } });
  }

  return (
    <div>
      <div className="rounded-xs border border-line p-5 sm:p-6">
        <FileDropzone
          label="Images to convert"
          accept="image/jpeg,image/png,.jpg,.jpeg,.png"
          multiple
          kind="image"
          files={files}
          onFilesChange={(nextFiles) => {
            setFiles(nextFiles);
            setStatus("idle");
            setErrorMessage(null);
            setResultBlob(null);
            setResultSize(null);
          }}
          hint="JPG or PNG, up to 8MB each. One page per image, in the order added."
        />

        <PdfActionBar
          status={status}
          disabled={files.length === 0}
          onSubmit={handleSubmit}
          onReset={handleReset}
          submitLabel="Create PDF"
        />

        <div className="mt-4">
          <PdfResultPanel
            status={status}
            errorMessage={errorMessage}
            resultFilename={resultBlob ? "images.pdf" : null}
            resultSize={resultSize}
            onDownload={handleDownload}
          />
        </div>
      </div>

      <HowToUse
        steps={[
          "Add one or more JPG or PNG images.",
          "Select Create PDF — each image becomes its own page, in the order you added them.",
          "Download the combined PDF.",
        ]}
      />
      <ExamplesBlock examples={[{ input: "3 photos", output: "One 3-page PDF" }]} />
      <p className="mt-4 text-xs text-ink/45">
        Images are processed directly in your browser and are not uploaded to a server.
      </p>
    </div>
  );
}

export default ImagesToPdfTool;

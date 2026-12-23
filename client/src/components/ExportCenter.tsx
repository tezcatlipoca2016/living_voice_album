import { useState } from "react";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import QRCode from "qrcode";
import JSZip from "jszip";
import lamejs from "lamejs";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { BookDown, Download, FileArchive, FileText, Loader2, Music2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { filenamePart, getExportEligibility } from "@/lib/exportUtils";
import { trpc } from "@/lib/trpc";
import { paginateTimelineEntries, type TimelineExportEntry } from "@/lib/timelineExportUtils";
import { photoStoryPrintableText, paginateStoryLines } from "@/lib/photoStoryPrint";

type ExportChapter = {
  id: number;
  slotNumber: number;
  promptText: string;
  photoUrl: string | null;
  mediaUrl: string | null;
  mediaType: "audio" | "video" | null;
  durationSeconds: number | null;
  transcript: string | null;
  photoCaption?: string | null;
  chapterTitle: string | null;
  chapterSummary: string | null;
  qrCodeUrl: string | null;
};

interface ExportCenterProps {
  project: { id: number; title: string; recipientName: string | null };
  chapters: ExportChapter[];
}


const LETTER: [number, number] = [612, 792];
const MARGIN = 48;

function absoluteUrl(value: string) {
  return value.startsWith("http") ? value : `${window.location.origin}${value}`;
}

function triggerDownload(data: Blob | Uint8Array, filename: string, contentType: string) {
  const blob = data instanceof Blob ? data : new Blob([data as BlobPart], { type: contentType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 500);
}

function wrapText(text: string, font: PDFFont, size: number, maxWidth: number) {
  const lines: string[] = [];
  for (const paragraph of text.split(/\n+/)) {
    const words = paragraph.trim().split(/\s+/).filter(Boolean);
    if (!words.length) continue;
    let line = "";
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= maxWidth || !line) line = candidate;
      else {
        lines.push(line);
        line = word;
      }
    }
    if (line) lines.push(line);
    lines.push("");
  }
  return lines;
}

function drawLines(page: PDFPage, lines: string[], font: PDFFont, x: number, y: number, size: number, color = rgb(0.16, 0.12, 0.1), maxLines?: number) {
  const leading = size * 1.42;
  const visible = maxLines ? lines.slice(0, maxLines) : lines;
  visible.forEach((line, index) => {
    if (line) page.drawText(line, { x, y: y - index * leading, size, font, color });
  });
  return y - visible.length * leading;
}

function addTimelineSpreads(pdf: PDFDocument, entries: TimelineExportEntry[], serif: PDFFont, serifBold: PDFFont, sans: PDFFont, projectTitle: string) {
  for (const [pageIndex, pageEntries] of Array.from(paginateTimelineEntries(entries).entries())) {
    const page = pdf.addPage(LETTER);
    page.drawRectangle({ x: 0, y: 0, width: LETTER[0], height: LETTER[1], color: rgb(0.985, 0.972, 0.94) });
    page.drawText("FAMILY TIMELINE", { x: MARGIN, y: 746, size: 8, font: sans, color: rgb(0.54, 0.24, 0.18) });
    page.drawText("The moments that shaped us", { x: MARGIN, y: 695, size: 29, font: serifBold, color: rgb(0.19, 0.1, 0.08) });
    page.drawText(projectTitle, { x: MARGIN, y: 670, size: 10, font: serif, color: rgb(0.4, 0.25, 0.16) });
    page.drawLine({ start: { x: 112, y: 120 }, end: { x: 112, y: 630 }, thickness: 1, color: rgb(0.72, 0.55, 0.36) });
    pageEntries.forEach((entry, index) => {
      const y = 612 - index * 72;
      const date = entry.dateLabel || (entry.year ? String(entry.year) : "A family moment");
      page.drawCircle({ x: 112, y: y + 4, size: 5, color: rgb(0.49, 0.14, 0.12), borderColor: rgb(0.94, 0.86, 0.7), borderWidth: 2 });
      page.drawText(date.toUpperCase(), { x: 140, y: y + 11, size: 8, font: sans, color: rgb(0.54, 0.24, 0.18) });
      page.drawText(entry.title, { x: 140, y: y - 8, size: 16, font: serifBold, color: rgb(0.2, 0.12, 0.09) });
      if (entry.description) drawLines(page, wrapText(entry.description, serif, 9.5, 390), serif, 140, y - 26, 9.5, rgb(0.3, 0.22, 0.17), 2);
    });
    page.drawText(`Living Voice Album  •  Family Timeline ${pageIndex + 1}`, { x: MARGIN, y: 35, size: 8, font: sans, color: rgb(0.47, 0.31, 0.2) });
  }
}

async function fetchEmbeddedImage(pdf: PDFDocument, url: string) {
  try {
    const response = await fetch(absoluteUrl(url));
    if (!response.ok) return null;
    const bytes = await response.arrayBuffer();
    const contentType = response.headers.get("content-type") || "";
    const signature = new Uint8Array(bytes);
    if (signature[0] === 0x89 && signature[1] === 0x50 && signature[2] === 0x4e && signature[3] === 0x47) return await pdf.embedPng(bytes);
    if (signature[0] === 0xff && signature[1] === 0xd8) return await pdf.embedJpg(bytes);
    const bitmap = await createImageBitmap(new Blob([bytes], { type: contentType }));
    try {
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const context = canvas.getContext("2d");
      if (!context) return null;
      context.drawImage(bitmap, 0, 0);
      const png = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/png"));
      return png ? await pdf.embedPng(await png.arrayBuffer()) : null;
    } finally {
      bitmap.close();
    }
  } catch {
    return null;
  }
}

function floatTo16BitPCM(input: Float32Array) {
  const output = new Int16Array(input.length);
  for (let index = 0; index < input.length; index += 1) {
    const sample = Math.max(-1, Math.min(1, input[index]));
    output[index] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
  }
  return output;
}

async function transcodeToMp3(blob: Blob) {
  if (blob.type.includes("mpeg") || blob.type.includes("mp3")) return new Uint8Array(await blob.arrayBuffer());
  const AudioCtx = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) throw new Error("This browser cannot convert recordings to MP3.");
  const context = new AudioCtx();
  try {
    const audioBuffer = await context.decodeAudioData(await blob.arrayBuffer());
    const channels = Math.min(audioBuffer.numberOfChannels, 2) || 1;
    const encoder = new lamejs.Mp3Encoder(channels, audioBuffer.sampleRate, 128);
    const left = floatTo16BitPCM(audioBuffer.getChannelData(0));
    const right = channels === 2 ? floatTo16BitPCM(audioBuffer.getChannelData(1)) : undefined;
    const mp3Chunks: Int8Array[] = [];
    const blockSize = 1152;
    for (let start = 0; start < left.length; start += blockSize) {
      const leftChunk = left.subarray(start, start + blockSize);
      const rightChunk = right?.subarray(start, start + blockSize);
      const encoded = channels === 2 && rightChunk
        ? encoder.encodeBuffer(leftChunk, rightChunk)
        : encoder.encodeBuffer(leftChunk);
      if (encoded.length > 0) mp3Chunks.push(new Int8Array(encoded));
    }
    const flushed = encoder.flush();
    if (flushed.length > 0) mp3Chunks.push(new Int8Array(flushed));
    const length = mp3Chunks.reduce((total, chunk) => total + chunk.length, 0);
    const output = new Uint8Array(length);
    let offset = 0;
    for (const chunk of mp3Chunks) {
      output.set(chunk, offset);
      offset += chunk.length;
    }
    return output;
  } finally {
    await context.close();
  }
}

export function ExportCenter({ project, chapters }: ExportCenterProps) {
  const [activeExport, setActiveExport] = useState<"pdf" | "audio" | null>(null);
  const { completedChapters, audioChapters } = getExportEligibility(chapters);
  const timelineQuery = trpc.timeline.list.useQuery({ projectId: project.id });
  const timelineEntries = timelineQuery.data ?? [];

  const generateBookPdf = async () => {
    if (!completedChapters.length) {
      toast.error("Add at least one photo, story, or transcript before exporting your legacy book.");
      return;
    }
    setActiveExport("pdf");
    try {
      const pdf = await PDFDocument.create();
      pdf.setTitle(project.title);
      pdf.setAuthor("Living Voice Album");
      pdf.setSubject("A family legacy book of voices, memories, and photographs");
      pdf.setCreationDate(new Date());
      const serif = await pdf.embedFont(StandardFonts.TimesRoman);
      const serifBold = await pdf.embedFont(StandardFonts.TimesRomanBold);
      const sans = await pdf.embedFont(StandardFonts.Helvetica);

      // Refined title page.
      const cover = pdf.addPage(LETTER);
      cover.drawRectangle({ x: 0, y: 0, width: LETTER[0], height: LETTER[1], color: rgb(0.16, 0.045, 0.04) });
      cover.drawRectangle({ x: MARGIN, y: 108, width: LETTER[0] - MARGIN * 2, height: 1, color: rgb(0.8, 0.64, 0.36), opacity: 0.8 });
      cover.drawText("LIVING VOICE ALBUM", { x: MARGIN, y: 690, size: 11, font: sans, color: rgb(0.92, 0.83, 0.66) });
      const titleLines = wrapText(project.title, serifBold, 38, LETTER[0] - MARGIN * 2);
      drawLines(cover, titleLines, serifBold, MARGIN, 580, 38, rgb(1, 0.96, 0.88));
      const dedication = project.recipientName ? `The stories of ${project.recipientName}` : "A collection of family stories";
      cover.drawText(dedication, { x: MARGIN, y: 185, size: 18, font: serif, color: rgb(0.92, 0.83, 0.66) });
      cover.drawText("Each page carries a memory. Each code carries a voice.", { x: MARGIN, y: 152, size: 11, font: sans, color: rgb(0.88, 0.8, 0.72) });

      if (timelineEntries.length) addTimelineSpreads(pdf, timelineEntries, serif, serifBold, sans, project.title);

      for (const [index, chapter] of Array.from(completedChapters.entries())) {
        const page = pdf.addPage(LETTER);
        const pageNumber = index + 1;
        page.drawRectangle({ x: 0, y: 0, width: LETTER[0], height: LETTER[1], color: rgb(0.99, 0.975, 0.94) });
        page.drawText(`${String(pageNumber).padStart(2, "0")}  •  ${project.title.toUpperCase()}`, {
          x: MARGIN,
          y: 752,
          size: 8,
          font: sans,
          color: rgb(0.47, 0.31, 0.2),
        });
        page.drawLine({ start: { x: MARGIN, y: 738 }, end: { x: LETTER[0] - MARGIN, y: 738 }, thickness: 0.75, color: rgb(0.76, 0.65, 0.5) });

        const title = chapter.chapterTitle || `A Family Story`;
        const titleBaseline = drawLines(page, wrapText(title, serifBold, 25, LETTER[0] - MARGIN * 2), serifBold, MARGIN, 696, 25, rgb(0.19, 0.1, 0.08), 2);
        const summary = chapter.chapterSummary || chapter.promptText;
        const contentStart = drawLines(page, wrapText(summary, serif, 13, LETTER[0] - MARGIN * 2), serif, MARGIN, titleBaseline - 10, 13, rgb(0.28, 0.2, 0.16), 4);

        if (chapter.photoUrl) {
          const photo = await fetchEmbeddedImage(pdf, chapter.photoUrl);
          if (photo) {
            const dimensions = photo.scaleToFit(LETTER[0] - MARGIN * 2, 230);
            page.drawImage(photo, {
              x: (LETTER[0] - dimensions.width) / 2,
              y: contentStart - dimensions.height - 18,
              width: dimensions.width,
              height: dimensions.height,
            });
          }
        }

        const transcriptStart = chapter.photoUrl ? 268 : contentStart - 12;
        const transcript = photoStoryPrintableText(chapter) || "This photo is waiting for its story.";
        const storyPages = paginateStoryLines(wrapText(transcript, serif, 10.5, 388));
        page.drawText("THE STORY", { x: MARGIN, y: transcriptStart, size: 8, font: sans, color: rgb(0.54, 0.24, 0.18) });
        drawLines(page, storyPages[0], serif, MARGIN, transcriptStart - 20, 10.5, rgb(0.2, 0.16, 0.13));

        if (chapter.mediaUrl) {
          try {
            const qrData = await QRCode.toDataURL(absoluteUrl(chapter.mediaUrl), { width: 250, margin: 1, color: { dark: "#321513", light: "#fffaf2" } });
            const qr = await pdf.embedPng(await (await fetch(qrData)).arrayBuffer());
            page.drawRectangle({ x: 470, y: 42, width: 94, height: 118, color: rgb(0.96, 0.92, 0.85), borderColor: rgb(0.66, 0.49, 0.33), borderWidth: 0.75 });
            page.drawImage(qr, { x: 481, y: 72, width: 72, height: 72 });
            page.drawText("SCAN TO LISTEN", { x: 480, y: 57, size: 6, font: sans, color: rgb(0.4, 0.18, 0.14) });
          } catch {
            // The story remains in the exported book if QR rendering is unavailable.
          }
        }
        page.drawText(`Living Voice Album  •  Chapter ${pageNumber}`, { x: MARGIN, y: 35, size: 8, font: sans, color: rgb(0.47, 0.31, 0.2) });
        for (const lines of storyPages.slice(1)) {
          const continuation = pdf.addPage(LETTER);
          continuation.drawRectangle({ x: 0, y: 0, width: LETTER[0], height: LETTER[1], color: rgb(0.99, 0.975, 0.94) });
          continuation.drawText("THE STORY - CONTINUED", { x: MARGIN, y: 744, size: 8, font: sans, color: rgb(0.54, 0.24, 0.18) });
          drawLines(continuation, lines, serif, MARGIN, 710, 10.5, rgb(0.2, 0.16, 0.13));
          continuation.drawText(`Living Voice Album  •  Chapter ${pageNumber}`, { x: MARGIN, y: 35, size: 8, font: sans, color: rgb(0.47, 0.31, 0.2) });
        }
      }

      const bytes = await pdf.save();
      triggerDownload(bytes, `${filenamePart(project.title)}-legacy-book.pdf`, "application/pdf");
      toast.success("Your legacy book PDF is ready to download.");
    } catch (error) {
      toast.error(error instanceof Error ? `PDF export failed: ${error.message}` : "PDF export failed. Please try again.");
    } finally {
      setActiveExport(null);
    }
  };

  const downloadAudioBackup = async () => {
    if (!audioChapters.length) {
      toast.error("Add at least one recording before exporting an audio backup.");
      return;
    }
    setActiveExport("audio");
    try {
      const archive = new JSZip();
      const failures: string[] = [];
      const index: Array<{ chapter: number; title: string; prompt: string; durationSeconds: number | null; transcript: string | null }> = [];
      for (const [indexNumber, chapter] of Array.from(audioChapters.entries())) {
        if (!chapter.mediaUrl) continue;
        const displayName = chapter.chapterTitle || `chapter-${chapter.slotNumber}`;
        try {
          toast.message(`Preparing audio backup ${indexNumber + 1} of ${audioChapters.length}…`);
          const response = await fetch(absoluteUrl(chapter.mediaUrl));
          if (!response.ok) throw new Error("Recording could not be downloaded");
          const source = await response.blob();
          const mp3 = await transcodeToMp3(source);
          archive.file(`${String(indexNumber + 1).padStart(2, "0")}-${filenamePart(displayName)}.mp3`, mp3);
          index.push({
            chapter: chapter.slotNumber,
            title: displayName,
            prompt: chapter.promptText,
            durationSeconds: chapter.durationSeconds,
            transcript: chapter.transcript,
          });
        } catch (error) {
          failures.push(`${displayName}: ${error instanceof Error ? error.message : "conversion failed"}`);
        }
      }
      archive.file("story-index.json", JSON.stringify({ project: project.title, exportedAt: new Date().toISOString(), stories: index }, null, 2));
      archive.file("README.txt", "This offline archive contains MP3 versions of your Living Voice Album recordings and a story index with prompts, transcripts, and durations. Keep a copy in a safe location.");
      if (failures.length) archive.file("conversion-failures.txt", failures.join("\n"));
      const blob = await archive.generateAsync({ type: "blob", compression: "DEFLATE", compressionOptions: { level: 6 } });
      triggerDownload(blob, `${filenamePart(project.title)}-audio-backup.zip`, "application/zip");
      toast.success(failures.length ? `Audio backup downloaded with ${failures.length} conversion issue(s).` : "MP3 audio backup downloaded.");
    } catch (error) {
      toast.error(error instanceof Error ? `Audio backup failed: ${error.message}` : "Audio backup failed. Please try again.");
    } finally {
      setActiveExport(null);
    }
  };

  return (
    <div className="max-w-5xl mx-auto w-full">
      <div className="mb-7">
        <h2 className="font-display text-3xl font-semibold text-foreground flex items-center gap-3">
          <BookDown className="w-8 h-8 text-primary" />
          Export & Offline Backup
        </h2>
        <p className="mt-2 text-muted-foreground max-w-2xl">
          Preserve a complete, printable copy of your legacy book and keep independent MP3 backups of every recorded voice.
        </p>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        <Card className="p-6 flex flex-col">
          <div className="w-11 h-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center mb-4">
            <FileText className="w-6 h-6" />
          </div>
          <Badge variant="outline" className="w-fit mb-3">Print-ready PDF</Badge>
          <h3 className="font-display text-xl font-semibold">Download Legacy Book</h3>
          <p className="text-sm text-muted-foreground mt-2 flex-1">
            Export a polished Letter-size PDF with a chronological Family Timeline, chapter titles, summaries, photos, transcripts, and scannable listening QR codes.
          </p>
          <p className="text-xs text-muted-foreground mt-4 mb-4">{completedChapters.length} story chapter{completedChapters.length === 1 ? "" : "s"} and {timelineEntries.length} timeline moment{timelineEntries.length === 1 ? "" : "s"} ready</p>
          <Button size="lg" onClick={generateBookPdf} disabled={activeExport !== null}>
            {activeExport === "pdf" ? <Loader2 className="w-5 h-5 mr-2 animate-spin" /> : <Download className="w-5 h-5 mr-2" />}
            Download PDF Book
          </Button>
        </Card>

        <Card className="p-6 flex flex-col">
          <div className="w-11 h-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center mb-4">
            <Music2 className="w-6 h-6" />
          </div>
          <Badge variant="outline" className="w-fit mb-3">MP3 + story index</Badge>
          <h3 className="font-display text-xl font-semibold">Download Audio Backup</h3>
          <p className="text-sm text-muted-foreground mt-2 flex-1">
            Convert every recorded story to MP3 and download one ZIP archive with a searchable story index and saved transcripts.
          </p>
          <p className="text-xs text-muted-foreground mt-4 mb-4">{audioChapters.length} recording{audioChapters.length === 1 ? "" : "s"} ready</p>
          <Button size="lg" variant="outline" onClick={downloadAudioBackup} disabled={activeExport !== null}>
            {activeExport === "audio" ? <Loader2 className="w-5 h-5 mr-2 animate-spin" /> : <FileArchive className="w-5 h-5 mr-2" />}
            Create MP3 Backup ZIP
          </Button>
        </Card>
      </div>

      <div className="mt-6 flex items-start gap-3 rounded-xl bg-secondary/40 p-4 text-sm text-muted-foreground">
        <ShieldCheck className="w-5 h-5 text-primary shrink-0 mt-0.5" />
        <p>Exports are created directly in your browser. Your recordings and book content remain private while you create and download your backup.</p>
      </div>
    </div>
  );
}

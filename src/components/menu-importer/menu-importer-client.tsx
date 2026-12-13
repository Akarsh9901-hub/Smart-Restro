"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  FileText,
  FolderOpen,
  ImageIcon,
  Loader2,
  Sparkles,
  Trash2,
  UploadCloud,
  XCircle,
} from "lucide-react";
import { useDropzone } from "react-dropzone";
import { toast } from "sonner";
import {
  ACCEPTED_MENU_FILE_TYPES,
  MAX_MENU_UPLOAD_SIZE_BYTES,
} from "@/constants";
import { ReviewDashboard } from "@/components/menu-importer/review-dashboard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import type { MenuImportItemRecord, MenuImportJobRecord } from "@/types/menu";

interface QueuedFile {
  id: string;
  file: File;
  previewUrl: string | null;
}

interface MenuImporterClientProps {
  recentJobs: MenuImportJobRecord[];
  canPublish: boolean;
  currency: string;
  geminiConfigured: boolean;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function MenuImporterClient({
  recentJobs,
  canPublish,
  currency,
  geminiConfigured,
}: MenuImporterClientProps) {
  const [queuedFiles, setQueuedFiles] = useState<QueuedFile[]>([]);
  const [jobs, setJobs] = useState<MenuImportJobRecord[]>(recentJobs);
  const [activeJob, setActiveJob] = useState<MenuImportJobRecord | null>(null);
  const [activeItems, setActiveItems] = useState<MenuImportItemRecord[]>([]);
  const [stage, setStage] = useState<
    "idle" | "uploading" | "extracting" | "review" | "error"
  >("idle");
  const [uploadProgress, setUploadProgress] = useState(0);
  const [processingProgress, setProcessingProgress] = useState(0);
  const [statusMessage, setStatusMessage] = useState<string>("");
  const abortControllerRef = useRef<AbortController | null>(null);
  const currentJobIdRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      queuedFiles.forEach((qf) => {
        if (qf.previewUrl) URL.revokeObjectURL(qf.previewUrl);
      });
    };
  }, [queuedFiles]);

  const onDrop = useCallback((acceptedFiles: File[]) => {
    const nextQueued: QueuedFile[] = acceptedFiles.map((file) => ({
      id: `${file.name}-${file.size}-${Date.now()}-${Math.random()}`,
      file,
      previewUrl: file.type.startsWith("image/")
        ? URL.createObjectURL(file)
        : null,
    }));

    setQueuedFiles((prev) => [...prev, ...nextQueued]);
    setStage("idle");
    setStatusMessage("");
  }, []);

  const { getRootProps, getInputProps, isDragActive, open } = useDropzone({
    onDrop,
    accept: ACCEPTED_MENU_FILE_TYPES,
    maxSize: MAX_MENU_UPLOAD_SIZE_BYTES,
    noClick: true,
    onDropRejected: (rejections) => {
      for (const rejection of rejections) {
        const msg =
          rejection.errors[0]?.message || "Unsupported or oversized file.";
        toast.error(`${rejection.file.name}: ${msg}`);
      }
    },
  });

  function removeFile(id: string) {
    setQueuedFiles((prev) => {
      const target = prev.find((f) => f.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((f) => f.id !== id);
    });
  }

  async function handleCancelProcessing() {
    abortControllerRef.current?.abort();
    const jobId = currentJobIdRef.current;
    setStage("idle");
    setUploadProgress(0);
    setProcessingProgress(0);
    setStatusMessage("Processing cancelled.");

    if (jobId) {
      await fetch(`/api/ai-menu/jobs/${jobId}`, { method: "DELETE" }).catch(
        () => {}
      );
      setJobs((prev) => prev.filter((j) => j.id !== jobId));
      currentJobIdRef.current = null;
    }

    toast.info("Menu import cancelled.");
  }

  async function handleStartImport() {
    if (queuedFiles.length === 0) {
      toast.error("Please add at least one menu PDF or image.");
      return;
    }

    const hasPdf = queuedFiles.some(
      (q) => q.file.type === "application/pdf"
    );
    if (hasPdf && queuedFiles.length > 1) {
      toast.error(
        "Upload either one multi-page PDF or multiple menu images, not both together."
      );
      return;
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      // 1. Upload files
      setStage("uploading");
      setUploadProgress(25);
      setStatusMessage("Uploading menu files securely to Supabase Storage...");

      const formData = new FormData();
      queuedFiles.forEach((q) => formData.append("files", q.file));

      const uploadRes = await fetch("/api/ai-menu/upload", {
        method: "POST",
        body: formData,
        signal: controller.signal,
      });

      setUploadProgress(100);
      const uploadData = await uploadRes.json();
      if (!uploadRes.ok) {
        throw new Error(uploadData.error || "Upload failed");
      }

      const createdJob = uploadData.job as MenuImportJobRecord;
      currentJobIdRef.current = createdJob.id;
      setJobs((prev) => [createdJob, ...prev]);

      // 2. Run Gemini AI extraction
      setStage("extracting");
      setProcessingProgress(35);
      setStatusMessage(
        "Extracting categories, dishes, prices, variants & add-ons with Gemini AI..."
      );

      const extractRes = await fetch("/api/ai-menu/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId: createdJob.id }),
        signal: controller.signal,
      });

      setProcessingProgress(90);
      const extractData = await extractRes.json();
      if (!extractRes.ok) {
        throw new Error(extractData.error || "AI extraction failed");
      }

      setProcessingProgress(100);
      setActiveJob(extractData.job);
      setActiveItems(extractData.items ?? []);
      setJobs((prev) =>
        prev.map((j) => (j.id === extractData.job.id ? extractData.job : j))
      );
      setStage("review");
      setStatusMessage("Extraction complete! Review and approve items below.");
      toast.success(
        `Extracted ${extractData.items?.length ?? 0} menu items for review.`
      );
    } catch (error) {
      if ((error as Error).name === "AbortError") {
        return;
      }
      const message =
        error instanceof Error ? error.message : "Menu import failed";
      setStage("error");
      setStatusMessage(message);
      toast.error(message);
    } finally {
      abortControllerRef.current = null;
    }
  }

  async function handleOpenJob(jobId: string) {
    try {
      const res = await fetch(`/api/ai-menu/jobs/${jobId}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load job");
      setActiveJob(data.job);
      setActiveItems(data.items ?? []);
      setStage("review");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to load import job"
      );
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Link
              href="/restaurant/menu"
              className="text-sm text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
            >
              <ArrowLeft className="size-4" />
              Menu Management
            </Link>
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">
            AI Smart Menu Importer
          </h1>
          <p className="text-sm text-muted-foreground">
            Upload menu PDFs or photographs in English, Kannada, Hindi, or
            regional languages to extract structured dishes with Gemini AI.
          </p>
        </div>
      </div>

      {!geminiConfigured && (
        <Card className="border-amber-500/40 bg-amber-500/5">
          <CardHeader className="pb-2">
            <CardTitle className="text-base text-amber-700 dark:text-amber-400">
              Gemini API Configuration Required
            </CardTitle>
            <CardDescription>
              Set <code className="font-mono text-xs">GEMINI_API_KEY</code> and{" "}
              <code className="font-mono text-xs">GEMINI_MODEL</code> in{" "}
              <code className="font-mono text-xs">.env.local</code> to run live
              AI menu extraction.
            </CardDescription>
          </CardHeader>
        </Card>
      )}

      {stage !== "review" && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Sparkles className="size-4 text-primary" />
              Upload Menu Files
            </CardTitle>
            <CardDescription>
              Supported formats: PDF (up to 20 pages), JPG, JPEG, PNG, WebP (up
              to 20 MB per file).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div
              {...getRootProps()}
              className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors ${
                isDragActive
                  ? "border-primary bg-primary/5"
                  : "border-border hover:border-primary/50"
              }`}
            >
              <input {...getInputProps()} />
              <UploadCloud className="mb-3 size-10 text-muted-foreground" />
              <p className="text-sm font-medium">
                {isDragActive
                  ? "Drop your menu files here..."
                  : "Drag and drop menu PDFs or images here"}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Upload a multi-page PDF or multiple menu photographs
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-4"
                onClick={open}
                disabled={stage === "uploading" || stage === "extracting"}
              >
                <FolderOpen className="mr-2 size-4" />
                Browse Files
              </Button>
            </div>

            {queuedFiles.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium">
                    Selected Files ({queuedFiles.length})
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleStartImport}
                    disabled={stage === "uploading" || stage === "extracting"}
                  >
                    {stage === "uploading" || stage === "extracting" ? (
                      <Loader2 className="mr-2 size-4 animate-spin" />
                    ) : (
                      <Sparkles className="mr-2 size-4" />
                    )}
                    Extract Menu with AI
                  </Button>
                </div>

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {queuedFiles.map((qf) => (
                    <div
                      key={qf.id}
                      className="flex items-center justify-between gap-3 rounded-lg border bg-muted/20 p-2.5"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {qf.previewUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={qf.previewUrl}
                            alt={qf.file.name}
                            className="size-12 rounded object-cover border shrink-0"
                          />
                        ) : qf.file.type === "application/pdf" ? (
                          <div className="flex size-12 items-center justify-center rounded border bg-background shrink-0">
                            <FileText className="size-6 text-primary" />
                          </div>
                        ) : (
                          <div className="flex size-12 items-center justify-center rounded border bg-background shrink-0">
                            <ImageIcon className="size-6 text-muted-foreground" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">
                            {qf.file.name}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {formatBytes(qf.file.size)}
                          </p>
                        </div>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => removeFile(qf.id)}
                        disabled={
                          stage === "uploading" || stage === "extracting"
                        }
                        aria-label="Remove file"
                      >
                        <Trash2 className="size-4 text-destructive" />
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {(stage === "uploading" || stage === "extracting") && (
              <div className="space-y-3 rounded-lg border bg-muted/30 p-4">
                <div className="flex items-center justify-between text-sm">
                  <span className="flex items-center gap-2 font-medium">
                    <Loader2 className="size-4 animate-spin text-primary" />
                    {statusMessage}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleCancelProcessing}
                  >
                    <XCircle className="mr-1.5 size-4" />
                    Cancel
                  </Button>
                </div>
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>Upload Progress</span>
                    <span>{uploadProgress}%</span>
                  </div>
                  <Progress value={uploadProgress} className="h-1.5" />
                </div>
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>AI Extraction Progress</span>
                    <span>{processingProgress}%</span>
                  </div>
                  <Progress value={processingProgress} className="h-1.5" />
                </div>
              </div>
            )}

            {stage === "error" && statusMessage && (
              <div className="rounded-md border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
                {statusMessage}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {stage === "review" && activeJob && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <Badge variant="secondary" className="gap-1.5">
              <CheckCircle2 className="size-3.5 text-emerald-600" />
              Import Job: {activeJob.id.slice(0, 8)}... ({activeJob.status})
            </Badge>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setStage("idle");
                setActiveJob(null);
                setActiveItems([]);
              }}
            >
              Start Another Import
            </Button>
          </div>

          <ReviewDashboard
            job={activeJob}
            initialItems={activeItems}
            canPublish={canPublish}
            currency={currency}
          />
        </div>
      )}

      {stage !== "review" && jobs.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Recent Menu Imports</CardTitle>
            <CardDescription>
              Resume reviewing pending extractions or check published imports.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {jobs.map((job) => (
              <div
                key={job.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm"
              >
                <div>
                  <span className="font-medium capitalize">
                    {job.source_type.replace("_", " ")} Import
                  </span>
                  <span className="ml-2 text-xs text-muted-foreground">
                    {new Date(job.created_at).toLocaleString()}
                  </span>
                  {job.error_message && (
                    <p className="text-xs text-destructive">
                      {job.error_message}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="outline">{job.status}</Badge>
                  {(job.status === "review_pending" ||
                    job.status === "published") && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleOpenJob(job.id)}
                    >
                      Open Review
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

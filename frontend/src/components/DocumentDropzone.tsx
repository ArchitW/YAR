import { useState } from "react";
import { CheckCircle2, AlertCircle } from "lucide-react";
import { FileInput } from "@astryxdesign/core/FileInput";
import { VStack } from "@astryxdesign/core/VStack";
import { HStack } from "@astryxdesign/core/HStack";
import { Text } from "@astryxdesign/core/Text";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { List, ListItem } from "@astryxdesign/core/List";
import { ProgressBar } from "@astryxdesign/core/ProgressBar";
import { Spinner } from "@astryxdesign/core/Spinner";

interface DocumentDropzoneProps {
  workspaceId: number;
  onUploadSuccess: () => void;
  indexToMaster?: boolean;
}

type StageKey = "upload" | "extract" | "sanitize" | "chunk" | "vectorize";

interface FileJob {
  id: string;
  name: string;
  sizeBytes: number;
  progress: number;
  currentStage: StageKey | "complete" | "error";
  completedStages: StageKey[];
  stageDetails: Partial<Record<StageKey, string>>;
  summary?: string;
  error?: string;
}

const PIPELINE_STEPS: { key: StageKey; label: string }[] = [
  { key: "upload", label: "Upload" },
  { key: "extract", label: "Extract" },
  { key: "sanitize", label: "PII Scrub" },
  { key: "chunk", label: "Chunk" },
  { key: "vectorize", label: "Vectorize" },
];

const SUPPORTED_FORMATS = ["PDF", "TXT", "MD", "CSV", "XLSX", "EPUB", "PNG", "JPG"];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function DocumentDropzone({
  workspaceId,
  onUploadSuccess,
  indexToMaster = false,
}: DocumentDropzoneProps) {
  const [jobs, setJobs] = useState<FileJob[]>([]);

  const [selectedFiles, setSelectedFiles] = useState<File[] | null>(null);

  const updateJob = (jobId: string, updater: (prev: FileJob) => FileJob) => {
    setJobs((prev) => prev.map((j) => (j.id === jobId ? updater(j) : j)));
  };

  const uploadSingleFile = async (file: File, jobId: string): Promise<boolean> => {
    const formData = new FormData();
    formData.append("file", file);

    try {
      const res = await fetch(
        `http://localhost:8000/documents/upload/stream?workspace_id=${workspaceId}&index_to_master=${indexToMaster}`,
        { method: "POST", body: formData }
      );

      if (!res.ok) {
        let detail = `Upload failed with HTTP ${res.status}`;
        try {
          const err = await res.json();
          if (err?.detail) detail = String(err.detail);
        } catch {
          // ignore body parse errors
        }
        throw new Error(detail);
      }
      if (!res.body) {
        throw new Error("Upload failed: empty response");
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let succeeded = false;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          const raw = line.slice(6).trim();
          if (!raw) continue;

          const evt = JSON.parse(raw) as {
            stage: StageKey | "complete" | "error";
            progress: number;
            detail: string;
          };

          if (evt.stage === "error") {
            updateJob(jobId, (j) => ({
              ...j,
              progress: 100,
              currentStage: "error",
              error: evt.detail || "Ingestion failed",
            }));
            return false;
          }

          if (evt.stage === "complete") {
            succeeded = true;
            updateJob(jobId, (j) => ({
              ...j,
              progress: 100,
              currentStage: "complete",
              completedStages: ["upload", "extract", "sanitize", "chunk", "vectorize"],
              summary: evt.detail,
            }));
          } else {
            const stageIdx = PIPELINE_STEPS.findIndex((s) => s.key === evt.stage);
            const completed = PIPELINE_STEPS.slice(0, Math.max(0, stageIdx + 1)).map((s) => s.key);
            updateJob(jobId, (j) => ({
              ...j,
              progress: evt.progress,
              currentStage: evt.stage,
              completedStages: completed,
              stageDetails: { ...j.stageDetails, [evt.stage]: evt.detail },
            }));
          }
        }
      }
      return succeeded;
    } catch (err: any) {
      updateJob(jobId, (j) => ({
        ...j,
        progress: 100,
        currentStage: "error",
        error: err?.message || "Upload failed",
      }));
      return false;
    }
  };

  const uploadFiles = async (files: File[]) => {
    const newJobs: FileJob[] = files.map((file, idx) => ({
      id: `${Date.now()}-${idx}-${file.name}`,
      name: file.name,
      sizeBytes: file.size,
      progress: 5,
      currentStage: "upload",
      completedStages: [],
      stageDetails: {},
    }));

    setJobs((prev) => [...newJobs, ...prev]);

    let anySuccess = false;
    for (let i = 0; i < files.length; i++) {
      const ok = await uploadSingleFile(files[i], newJobs[i].id);
      if (ok) anySuccess = true;
    }

    if (anySuccess) {
      onUploadSuccess();
    }
  };

  const handleFileSelect = async (files: File | File[] | null) => {
    const list = !files ? [] : Array.isArray(files) ? files : [files];
    if (list.length === 0) return;
    setSelectedFiles(list);
    await uploadFiles(list);
    setSelectedFiles(null);
  };

  const overall = jobs.length
    ? Math.round(jobs.reduce((s, j) => s + j.progress, 0) / jobs.length)
    : 0;
  const allDone =
    jobs.length > 0 && jobs.every((j) => j.currentStage === "complete" || j.currentStage === "error");

  return (
    <VStack gap={3} width="100%">
      <FileInput
        label="Upload documents"
        description={`Click to upload or drag and drop. Multi-page documents, spreadsheets, text, and images (${SUPPORTED_FORMATS.join(", ")}).`}
        mode="dropzone"
        isMultiple
        value={selectedFiles}
        onChange={handleFileSelect}
        width="100%"
      />

      {jobs.length > 0 && (
        <Card padding={3}>
          <VStack gap={3}>
            <HStack hAlign="between" vAlign="center" gap={2}>
              <Text type="supporting" weight="semibold">
                Upload queue ({jobs.length})
              </Text>
              <HStack gap={2} vAlign="center">
                <Text type="supporting" hasTabularNumbers>
                  {overall}%
                </Text>
                {allDone && (
                  <Button
                    label="Clear"
                    variant="ghost"
                    size="sm"
                    onClick={() => setJobs([])}
                  />
                )}
              </HStack>
            </HStack>

            <ProgressBar
              label="Overall upload progress"
              isLabelHidden
              value={overall}
              max={100}
              variant={
                allDone
                  ? jobs.some((j) => j.currentStage === "error")
                    ? "error"
                    : "success"
                  : "accent"
              }
            />

            <List density="compact" hasDividers>
              {jobs.map((job) => {
                const isDone = job.currentStage === "complete";
                const isError = job.currentStage === "error";
                const stageLabel = PIPELINE_STEPS.find(
                  (s) => s.key === job.currentStage
                )?.label;
                const detail =
                  job.stageDetails[job.currentStage as StageKey];

                const description = isError
                  ? job.error || "Ingestion failed"
                  : isDone
                  ? job.summary
                  : `${stageLabel ?? ""}${detail ? ` — ${detail}` : "…"}`;

                return (
                  <ListItem
                    key={job.id}
                    label={job.name}
                    description={
                      isDone || isError ? (
                        description
                      ) : (
                        <VStack gap={1}>
                          <Text type="supporting">{description}</Text>
                          <ProgressBar
                            label={`${job.name} upload progress`}
                            isLabelHidden
                            value={job.progress}
                            max={100}
                          />
                        </VStack>
                      )
                    }
                    startContent={
                      isDone ? (
                        <CheckCircle2 size={14} aria-hidden="true" />
                      ) : isError ? (
                        <AlertCircle size={14} aria-hidden="true" />
                      ) : (
                        <Spinner size="sm" aria-label="Uploading" />
                      )
                    }
                    endContent={
                      <Text type="supporting" hasTabularNumbers>
                        {formatBytes(job.sizeBytes)} · {job.progress}%
                      </Text>
                    }
                  />
                );
              })}
            </List>
          </VStack>
        </Card>
      )}
    </VStack>
  );
}

import { useEffect, useMemo, useState } from "react";
import {
  FileText,
  RefreshCw,
  Eye,
  Trash2,
  Save,
  CheckCircle,
  Clock,
  AlertTriangle,
  Search,
  Circle,
} from "lucide-react";
import { DocumentItem } from "../types";
import { VStack } from "@astryxdesign/core/VStack";
import { HStack } from "@astryxdesign/core/HStack";
import { Text } from "@astryxdesign/core/Text";
import { Button } from "@astryxdesign/core/Button";
import { IconButton } from "@astryxdesign/core/IconButton";
import { TextInput } from "@astryxdesign/core/TextInput";
import { TextArea } from "@astryxdesign/core/TextArea";
import { Card } from "@astryxdesign/core/Card";
import { List, ListItem } from "@astryxdesign/core/List";
import { Badge } from "@astryxdesign/core/Badge";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { Banner } from "@astryxdesign/core/Banner";
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog";
import { Layout, LayoutContent } from "@astryxdesign/core/Layout";
import { AlertDialog } from "@astryxdesign/core/AlertDialog";
import { ProgressBar } from "@astryxdesign/core/ProgressBar";
import { Spinner } from "@astryxdesign/core/Spinner";
import { ScrollableArea } from "@astryxdesign/core/ScrollableArea";
import { Pagination } from "@astryxdesign/core/Pagination";

interface DocumentListProps {
  documents: DocumentItem[];
  isLoading: boolean;
  onRefresh: () => void;
  workspaceName: string;
  onDelete?: (doc: DocumentItem) => void;
  apiBase?: string;
  editable?: boolean;
}

export default function DocumentList({
  documents,
  isLoading,
  onRefresh,
  workspaceName,
  onDelete,
  apiBase,
  editable = false,
}: DocumentListProps) {
  const [selectedDoc, setSelectedDoc] = useState<DocumentItem | null>(null);
  const [editContent, setEditContent] = useState("");
  const [saving, setSaving] = useState(false);
  const [reindexing, setReindexing] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<DocumentItem | null>(null);
  const [reindexDoc, setReindexDoc] = useState<DocumentItem | null>(null);
  const [reindexStatus, setReindexStatus] = useState<"running" | "success" | "error">("running");
  const [reindexStage, setReindexStage] = useState(0);
  const [reindexChunks, setReindexChunks] = useState<number | null>(null);
  const [reindexError, setReindexError] = useState("");
  const [toast, setToast] = useState<{ type: "info" | "success" | "error"; message: string } | null>(null);

  useEffect(() => {
    if (!toast || toast.type === "info") return;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);
  const [actionFeedback, setActionFeedback] = useState<{ type: "success" | "error"; message: string } | null>(
    null
  );

  const canEdit = editable && !!apiBase;

  const REINDEX_STAGES = ["Purging old vectors", "Re-chunking text", "Embedding chunks", "Upserting to index"];

  useEffect(() => {
    if (!reindexDoc || reindexStatus !== "running") return;
    const t = setInterval(
      () => setReindexStage((s) => Math.min(s + 1, REINDEX_STAGES.length - 2)),
      1200
    );
    return () => clearInterval(t);
  }, [reindexDoc, reindexStatus]);

  const startReindex = async (doc: DocumentItem) => {
    if (!apiBase) return;
    setReindexDoc(doc);
    setReindexStatus("running");
    setReindexStage(0);
    setReindexChunks(null);
    setReindexError("");
    try {
      const res = await fetch(`${apiBase}/documents/${doc.id}/reindex`, { method: "POST" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setReindexChunks(data.chunks);
      setReindexStage(REINDEX_STAGES.length - 1);
      setReindexStatus("success");
      onRefresh();
    } catch (err: any) {
      setReindexError(err?.message || "Reindex failed");
      setReindexStatus("error");
    }
  };

  const PAGE_SIZE = 10;
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, documents.length]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return documents;
    return documents.filter((d) => d.name.toLowerCase().includes(q));
  }, [documents, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const page = Math.min(currentPage, totalPages);
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const openPreview = (doc: DocumentItem) => {
    setSelectedDoc(doc);
    setEditContent(doc.content || "");
    setActionFeedback(null);
  };

  const handleSave = async () => {
    if (!selectedDoc || !apiBase) return;
    setSaving(true);
    setActionFeedback(null);
    try {
      const res = await fetch(`${apiBase}/documents/${selectedDoc.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: editContent }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const updated: DocumentItem = await res.json();
      setSelectedDoc(updated);
      setEditContent(updated.content || "");
      setActionFeedback({ type: "success", message: "Saved. Reindex to apply changes to search." });
      onRefresh();
    } catch {
      setActionFeedback({ type: "error", message: "Failed to save changes." });
    } finally {
      setSaving(false);
    }
  };

  const handleReindex = async () => {
    if (!selectedDoc || !apiBase) return;
    setReindexing(true);
    setActionFeedback(null);
    try {
      const res = await fetch(`${apiBase}/documents/${selectedDoc.id}/reindex`, { method: "POST" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setActionFeedback({
        type: "success",
        message: `Reindexed ${data.chunks} chunk${data.chunks === 1 ? "" : "s"}.`,
      });
      onRefresh();
    } catch {
      setActionFeedback({ type: "error", message: "Failed to reindex document." });
    } finally {
      setReindexing(false);
    }
  };

  const confirmDelete = async (doc: DocumentItem) => {
    setPendingDelete(null);
    if (!apiBase) {
      onDelete?.(doc);
      return;
    }
    setToast({ type: "info", message: `Deleting “${doc.name}”…` });
    try {
      const res = await fetch(`${apiBase}/documents/${doc.id}?background=true`, { method: "DELETE" });
      if (!res.ok && res.status !== 404) throw new Error(`HTTP ${res.status}`);
      // Poll until the document row is gone (background purge may take a moment).
      let gone = res.status === 404;
      for (let i = 0; i < 20 && !gone; i++) {
        await new Promise((r) => setTimeout(r, 1500));
        const check = await fetch(`${apiBase}/documents/${doc.id}`);
        if (check.status === 404) gone = true;
      }
      setToast({
        type: gone ? "success" : "info",
        message: gone ? `“${doc.name}” deleted.` : `“${doc.name}” deletion in progress…`,
      });
      onRefresh();
    } catch {
      setToast({ type: "error", message: `Failed to delete “${doc.name}”.` });
    }
  };

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return "0 B";
    const k = 1024;
    const sizes = ["B", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
  };

  const statusVariant = (status: string): "success" | "warning" | "error" =>
    status === "indexed" ? "success" : status === "queued" ? "warning" : "error";

  const statusIcon = (status: string) =>
    status === "indexed" ? (
      <CheckCircle size={10} aria-hidden="true" />
    ) : status === "queued" ? (
      <Clock size={10} aria-hidden="true" />
    ) : (
      <AlertTriangle size={10} aria-hidden="true" />
    );

  return (
    <VStack gap={3} width="100%">
      {toast && (
        <Banner
          status={
            toast.type === "success"
              ? "success"
              : toast.type === "error"
              ? "error"
              : "info"
          }
          title={toast.message}
          isDismissable
          dismissLabel="Dismiss notification"
          onDismiss={() => setToast(null)}
          container="card"
        />
      )}

      <HStack hAlign="between" vAlign="center" gap={2}>
        <Text type="supporting" weight="semibold">
          Workspace Documents ({documents.length})
        </Text>
        <IconButton
          label="Refresh document list"
          icon={<RefreshCw size={14} />}
          variant="ghost"
          size="sm"
          isLoading={isLoading}
          tooltip="Refresh document list"
          onClick={onRefresh}
        />
      </HStack>

      {documents.length === 0 ? (
        <EmptyState
          isCompact
          icon={<FileText size={24} aria-hidden="true" />}
          title="No documents indexed yet"
          description={`Drop files above to index into "${workspaceName}".`}
        />
      ) : (
        <>
          <TextInput
            label="Search documents"
            isLabelHidden
            size="sm"
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search documents by name…"
            startIcon={<Search size={14} aria-hidden="true" />}
            hasClear
            width="100%"
          />

          {filtered.length === 0 ? (
            <EmptyState
              isCompact
              icon={<Search size={20} aria-hidden="true" />}
              title={`No matches for “${searchQuery}”`}
              description="Try a different document name or clear the search."
            />
          ) : (
            <Card padding={0}>
              <List density="compact" hasDividers edge="flush">
                {paged.map((doc) => (
                  <ListItem
                    key={doc.id}
                    label={doc.name}
                    description={`${formatBytes(doc.size_bytes)}${
                      doc.file_type ? ` • ${doc.file_type}` : ""
                    }`}
                    startContent={<FileText size={16} aria-hidden="true" />}
                    endContent={
                      <HStack gap={1} vAlign="center">
                        <Badge
                          label={doc.status}
                          variant={statusVariant(doc.status)}
                          icon={statusIcon(doc.status)}
                        />
                        {apiBase && (
                          <IconButton
                            label={`Reindex ${doc.name}`}
                            icon={<RefreshCw size={14} />}
                            variant="ghost"
                            size="sm"
                            tooltip="Reindex document"
                            onClick={() => startReindex(doc)}
                          />
                        )}
                        {doc.content && (
                          <IconButton
                            label={`Preview extracted text for ${doc.name}`}
                            icon={<Eye size={14} />}
                            variant="ghost"
                            size="sm"
                            tooltip={
                              canEdit
                                ? "View & edit extracted text"
                                : "Preview extracted text"
                            }
                            onClick={() => openPreview(doc)}
                          />
                        )}
                        {onDelete && (
                          <IconButton
                            label={`Delete ${doc.name}`}
                            icon={<Trash2 size={14} />}
                            variant="ghost"
                            size="sm"
                            tooltip="Delete document"
                            onClick={() => setPendingDelete(doc)}
                          />
                        )}
                      </HStack>
                    }
                  />
                ))}
              </List>
            </Card>
          )}

          {filtered.length > PAGE_SIZE && (
            <HStack
              hAlign="between"
              vAlign="center"
              gap={2}
              wrap="wrap"
            >
              <Text type="supporting" hasTabularNumbers>
                {(page - 1) * PAGE_SIZE + 1}–
                {Math.min(page * PAGE_SIZE, filtered.length)} of{" "}
                {filtered.length}
              </Text>
              <Pagination
                page={page}
                totalItems={filtered.length}
                pageSize={PAGE_SIZE}
                onChange={setCurrentPage}
                size="sm"
                variant="compact"
                label="Document pages"
              />
            </HStack>
          )}
        </>
      )}

      <Dialog
        isOpen={!!selectedDoc}
        onOpenChange={(open) => {
          if (!open) setSelectedDoc(null);
        }}
        width={800}
        padding={0}
        purpose="info"
      >
        <Layout
          header={
            selectedDoc ? (
              <DialogHeader
                title={`${
                  canEdit ? "Edit extracted text" : "Extracted Preview"
                }: ${selectedDoc.name}`}
                subtitle={`Status: ${selectedDoc.status} • Size: ${formatBytes(
                  selectedDoc.size_bytes
                )}`}
                onOpenChange={(open) => {
                  if (!open) setSelectedDoc(null);
                }}
              />
            ) : undefined
          }
          content={
            <LayoutContent padding={4} isScrollable>
              <VStack gap={3}>
                {actionFeedback && (
                  <Banner
                    status={
                      actionFeedback.type === "success"
                        ? "success"
                        : "error"
                    }
                    title={actionFeedback.message}
                    container="card"
                  />
                )}

                {selectedDoc &&
                  (canEdit ? (
                    <TextArea
                      label="Extracted document text"
                      isLabelHidden
                      hasSpellCheck={false}
                      value={editContent}
                      onChange={setEditContent}
                      rows={14}
                      width="100%"
                    />
                  ) : (
                    <ScrollableArea
                      label="Extracted document preview"
                      height={420}
                      axis="block"
                      padding={3}
                    >
                      <Text type="body" style={{ whiteSpace: "pre-wrap" }}>
                        {selectedDoc.content ||
                          "No extracted content available."}
                      </Text>
                    </ScrollableArea>
                  ))}

                <HStack gap={2} hAlign="end" wrap="wrap">
                  {canEdit && (
                    <>
                      <Button
                        label={reindexing ? "Reindexing…" : "Reindex"}
                        variant="secondary"
                        icon={<RefreshCw size={14} />}
                        isLoading={reindexing}
                        isDisabled={saving}
                        onClick={handleReindex}
                      />
                      <Button
                        label="Save"
                        variant="primary"
                        icon={<Save size={14} />}
                        isLoading={saving}
                        isDisabled={reindexing}
                        onClick={handleSave}
                      />
                    </>
                  )}
                  <Button
                    label="Close"
                    variant="secondary"
                    onClick={() => setSelectedDoc(null)}
                  />
                </HStack>
              </VStack>
            </LayoutContent>
          }
        />
      </Dialog>

      <Dialog
        isOpen={!!reindexDoc}
        onOpenChange={(open) => {
          if (!open && reindexStatus !== "running") setReindexDoc(null);
        }}
        width={440}
        padding={0}
        purpose={reindexStatus === "running" ? "required" : "info"}
      >
        <Layout
          header={
            reindexDoc ? (
              <DialogHeader
                title={
                  reindexStatus === "running"
                    ? "Reindexing document"
                    : reindexStatus === "success"
                    ? "Reindex complete"
                    : "Reindex failed"
                }
                subtitle={reindexDoc.name}
                onOpenChange={
                  reindexStatus !== "running"
                    ? (open) => {
                        if (!open) setReindexDoc(null);
                      }
                    : undefined
                }
              />
            ) : undefined
          }
          content={
            <LayoutContent padding={4} isScrollable>
              <VStack gap={3}>
                {reindexStatus === "running" ? (
                  <>
                    <ProgressBar
                      label="Reindex progress"
                      isLabelHidden
                      value={reindexStage + 1}
                      max={REINDEX_STAGES.length}
                    />
                    <List density="compact">
                      {REINDEX_STAGES.map((stage, i) => {
                        const done = i < reindexStage;
                        const active = i === reindexStage;
                        return (
                          <ListItem
                            key={stage}
                            label={stage}
                            startContent={
                              done ? (
                                <CheckCircle
                                  size={14}
                                  aria-hidden="true"
                                />
                              ) : active ? (
                                <Spinner
                                  size="sm"
                                  aria-label="Reindexing stage"
                                />
                              ) : (
                                <Circle size={14} aria-hidden="true" />
                              )
                            }
                          />
                        );
                      })}
                    </List>
                  </>
                ) : reindexStatus === "success" ? (
                  <Banner
                    status="success"
                    title={`Rebuilt ${reindexChunks ?? 0} chunk${
                      reindexChunks === 1 ? "" : "s"
                    } for search.`}
                    container="card"
                  />
                ) : (
                  <Banner
                    status="error"
                    title={reindexError || "Reindex failed"}
                    container="card"
                  />
                )}

                {reindexStatus !== "running" && (
                  <HStack hAlign="end">
                    <Button
                      label="Close"
                      variant="secondary"
                      onClick={() => setReindexDoc(null)}
                    />
                  </HStack>
                )}
              </VStack>
            </LayoutContent>
          }
        />
      </Dialog>

      <AlertDialog
        isOpen={!!pendingDelete}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null);
        }}
        title="Delete document?"
        description={
          pendingDelete
            ? `“${pendingDelete.name}” will be permanently removed along with its indexed vectors. This cannot be undone.`
            : ""
        }
        actionLabel="Delete"
        actionVariant="destructive"
        cancelLabel="Cancel"
        onAction={() => {
          const doc = pendingDelete;
          if (doc) confirmDelete(doc);
        }}
      />
    </VStack>
  );
}

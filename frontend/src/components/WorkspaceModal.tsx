import { useState, useEffect } from "react";
import { Trash2 } from "lucide-react";
import { Workspace } from "../types";
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog";
import { Layout, LayoutContent } from "@astryxdesign/core/Layout";
import { HStack } from "@astryxdesign/core/HStack";
import { VStack } from "@astryxdesign/core/VStack";
import { TextInput } from "@astryxdesign/core/TextInput";
import { TextArea } from "@astryxdesign/core/TextArea";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { AlertDialog } from "@astryxdesign/core/AlertDialog";
import { Divider } from "@astryxdesign/core/Divider";

interface WorkspaceModalProps {
  mode: "create" | "edit";
  isOpen: boolean;
  onClose: () => void;
  activeWorkspace?: Workspace | null;
  onSave: (name: string, description: string) => Promise<void>;
  onDelete?: (id: number) => Promise<void>;
}

export default function WorkspaceModal({
  mode,
  isOpen,
  onClose,
  activeWorkspace,
  onSave,
  onDelete,
}: WorkspaceModalProps) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (mode === "edit" && activeWorkspace) {
      setName(activeWorkspace.name);
      setDescription(activeWorkspace.description || "");
    } else {
      setName("");
      setDescription("");
    }
    setError(null);
    setConfirmDelete(false);
  }, [mode, activeWorkspace, isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("Workspace name is required");
      return;
    }
    setIsSubmitting(true);
    setError(null);
    try {
      await onSave(name.trim(), description.trim());
      onClose();
    } catch (err: any) {
      setError(err.message || "Failed to save workspace");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!activeWorkspace || !onDelete) return;
    setIsDeleting(true);
    try {
      await onDelete(activeWorkspace.id);
      setConfirmDelete(false);
      onClose();
    } catch (err: any) {
      setError(err.message || "Failed to delete workspace");
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <>
      <Dialog
        isOpen={isOpen}
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
        width={480}
        padding={0}
        purpose="form"
      >
        <Layout
          header={
            <DialogHeader
              title={
                mode === "create"
                  ? "Create New Workspace"
                  : "Workspace Settings"
              }
              onOpenChange={(open) => {
                if (!open) onClose();
              }}
            />
          }
          content={
            <LayoutContent padding={4}>
              <form onSubmit={handleSubmit}>
                <VStack gap={4}>
                  {error && (
                    <Banner
                      status="error"
                      title={error}
                      container="card"
                    />
                  )}

                  <TextInput
                    label="Workspace Name"
                    isRequired
                    hasAutoFocus
                    value={name}
                    onChange={setName}
                    placeholder="e.g. Project Apollo, Financial Audits"
                  />

                  <TextArea
                    label="Description"
                    isOptional
                    rows={3}
                    value={description}
                    onChange={setDescription}
                    placeholder="Notes on workspace scope and contents..."
                  />

                  <Divider />

                  <HStack
                    hAlign={
                      mode === "edit" && onDelete && activeWorkspace
                        ? "between"
                        : "end"
                    }
                    vAlign="center"
                    gap={2}
                    wrap="wrap"
                  >
                    {mode === "edit" &&
                    onDelete &&
                    activeWorkspace ? (
                      <Button
                        label={isDeleting ? "Deleting..." : "Delete Workspace"}
                        variant="destructive"
                        size="sm"
                        icon={<Trash2 size={14} />}
                        isLoading={isDeleting}
                        isDisabled={isSubmitting}
                        onClick={() => setConfirmDelete(true)}
                      />
                    ) : null}

                    <HStack gap={2}>
                      <Button
                        label="Cancel"
                        variant="secondary"
                        onClick={onClose}
                      />
                      <Button
                        label={
                          isSubmitting
                            ? "Saving..."
                            : mode === "create"
                            ? "Create Workspace"
                            : "Save Changes"
                        }
                        type="submit"
                        variant="primary"
                        isLoading={isSubmitting}
                        isDisabled={isDeleting}
                      />
                    </HStack>
                  </HStack>
                </VStack>
              </form>
            </LayoutContent>
          }
        />
      </Dialog>

      <AlertDialog
        isOpen={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Delete workspace?"
        description={
          activeWorkspace
            ? `Are you sure you want to delete workspace "${activeWorkspace.name}"? This cannot be undone.`
            : ""
        }
        actionLabel="Delete Workspace"
        actionVariant="destructive"
        cancelLabel="Cancel"
        isActionLoading={isDeleting}
        onAction={handleDelete}
      />
    </>
  );
}

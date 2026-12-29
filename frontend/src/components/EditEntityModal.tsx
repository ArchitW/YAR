import { useState, useEffect } from "react";
import { Sparkles } from "lucide-react";
import { MemoryNodeItem } from "../types";
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog";
import { Layout, LayoutContent } from "@astryxdesign/core/Layout";
import { VStack } from "@astryxdesign/core/VStack";
import { HStack } from "@astryxdesign/core/HStack";
import { TextInput } from "@astryxdesign/core/TextInput";
import { TextArea } from "@astryxdesign/core/TextArea";
import { Slider } from "@astryxdesign/core/Slider";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Badge } from "@astryxdesign/core/Badge";
import { Text } from "@astryxdesign/core/Text";
import { Divider } from "@astryxdesign/core/Divider";

interface EditEntityModalProps {
  entity: MemoryNodeItem | null;
  isOpen: boolean;
  onClose: () => void;
  onSave: (nodeId: string, patch: { name: string; content: string; importance_score: number }) => Promise<void>;
}

export default function EditEntityModal({
  entity,
  isOpen,
  onClose,
  onSave,
}: EditEntityModalProps) {
  const [name, setName] = useState("");
  const [content, setContent] = useState("");
  const [importance, setImportance] = useState(0.8);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (entity) {
      setName(entity.name);
      setContent(entity.content);
      setImportance(entity.importance_score);
    }
    setError(null);
  }, [entity, isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!entity) return;
    if (!name.trim() || !content.trim()) {
      setError("Name and content cannot be blank");
      return;
    }
    setIsSubmitting(true);
    setError(null);
    try {
      await onSave(entity.id, {
        name: name.trim(),
        content: content.trim(),
        importance_score: importance,
      });
      onClose();
    } catch (err: any) {
      setError(err.message || "Failed to update memory node");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog
      isOpen={isOpen && !!entity}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      width={520}
      padding={0}
      purpose="form"
    >
      <Layout
        header={
          <DialogHeader
            title="Edit Living Dossier Fact"
            startContent={<Sparkles size={16} aria-hidden="true" />}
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
                  <Banner status="error" title={error} container="card" />
                )}

                {entity && (
                  <HStack hAlign="between" vAlign="center" gap={2}>
                    <Badge label={entity.node_type} variant="info" />
                    <Text type="supporting">
                      ID: {entity.id.slice(0, 8)}...
                    </Text>
                  </HStack>
                )}

                <TextInput
                  label="Title / Subject"
                  isRequired
                  value={name}
                  onChange={setName}
                />

                <TextArea
                  label="Fact / Invariant / Directive"
                  isRequired
                  rows={4}
                  hasSpellCheck={false}
                  value={content}
                  onChange={setContent}
                />

                <Slider
                  label="Importance / Salience"
                  description="Higher salience ensures this preference is prioritized in prompt assembly and shielded from noise pruning."
                  value={importance}
                  min={0.1}
                  max={1.0}
                  step={0.05}
                  formatValue={(v) => `${(v * 100).toFixed(0)}%`}
                  valueDisplay="text"
                  onChange={(v: number | [number, number]) =>
                    setImportance(Array.isArray(v) ? v[0] : v)
                  }
                />

                <Divider />

                <HStack hAlign="end" gap={2}>
                  <Button
                    label="Cancel"
                    variant="secondary"
                    onClick={onClose}
                  />
                  <Button
                    label={isSubmitting ? "Saving..." : "Save Changes"}
                    type="submit"
                    variant="primary"
                    isLoading={isSubmitting}
                  />
                </HStack>
              </VStack>
            </form>
          </LayoutContent>
        }
      />
    </Dialog>
  );
}

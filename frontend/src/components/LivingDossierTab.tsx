import { Sparkles, Edit3, Trash2 } from "lucide-react";
import { MemoryNodeItem } from "../types";
import { VStack } from "@astryxdesign/core/VStack";
import { HStack } from "@astryxdesign/core/HStack";
import { Text } from "@astryxdesign/core/Text";
import { Badge } from "@astryxdesign/core/Badge";
import { IconButton } from "@astryxdesign/core/IconButton";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { Card } from "@astryxdesign/core/Card";
import { Divider } from "@astryxdesign/core/Divider";

interface LivingDossierTabProps {
  entities: MemoryNodeItem[];
  onEdit: (entity: MemoryNodeItem) => void;
  onDelete: (nodeId: string) => void;
}

export default function LivingDossierTab({
  entities,
  onEdit,
  onDelete,
}: LivingDossierTabProps) {
  return (
    <VStack gap={3}>
      <HStack hAlign="between" vAlign="center" gap={2} wrap="wrap">
        <Text type="supporting">
          Active invariants, concepts & preferences ({entities.length})
        </Text>
        <Badge label="Persists across sessions" variant="info" />
      </HStack>

      {entities.length === 0 ? (
        <EmptyState
          isCompact
          icon={<Sparkles size={24} aria-hidden="true" />}
          title="No dossier facts extracted yet"
          description="Preferences, architectural rules, and key concepts are automatically distilled from documents and interactions."
        />
      ) : (
        entities.map((entity) => (
          <Card key={entity.id} padding={3}>
            <VStack gap={2}>
              <HStack hAlign="between" vAlign="start" gap={2}>
                <VStack gap={1}>
                  <Badge label={entity.node_type} variant="info" />
                  <Text type="body" weight="semibold">
                    {entity.name}
                  </Text>
                </VStack>
                <HStack gap={1} vAlign="center">
                  <Badge
                    label={`${(entity.importance_score * 100).toFixed(0)}%`}
                  />
                  <IconButton
                    label={`Edit ${entity.name}`}
                    icon={<Edit3 size={14} />}
                    variant="ghost"
                    size="sm"
                    tooltip="Edit attribute"
                    onClick={() => onEdit(entity)}
                  />
                  <IconButton
                    label={`Delete ${entity.name}`}
                    icon={<Trash2 size={14} />}
                    variant="ghost"
                    size="sm"
                    tooltip="Forget memory"
                    onClick={() => onDelete(entity.id)}
                  />
                </HStack>
              </HStack>
              <Divider variant="subtle" />
              <Text type="body" style={{ whiteSpace: "pre-wrap" }}>
                {entity.content}
              </Text>
            </VStack>
          </Card>
        ))
      )}
    </VStack>
  );
}

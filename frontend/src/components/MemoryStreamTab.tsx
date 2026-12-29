import { Clock, Trash2 } from "lucide-react";
import { MemoryNodeItem } from "../types";
import { VStack } from "@astryxdesign/core/VStack";
import { HStack } from "@astryxdesign/core/HStack";
import { TabList, Tab } from "@astryxdesign/core/TabList";
import { Card } from "@astryxdesign/core/Card";
import { Badge } from "@astryxdesign/core/Badge";
import { Text } from "@astryxdesign/core/Text";
import { IconButton } from "@astryxdesign/core/IconButton";
import { EmptyState } from "@astryxdesign/core/EmptyState";

interface MemoryStreamTabProps {
  memories: MemoryNodeItem[];
  filter: string;
  onFilterChange: (filter: string) => void;
  onDelete: (nodeId: string) => void;
}

const FILTER_OPTIONS = ["all", "episodic_memory", "dream_insight", "concept", "entity"];

export default function MemoryStreamTab({
  memories,
  filter,
  onFilterChange,
  onDelete,
}: MemoryStreamTabProps) {
  return (
    <VStack gap={3}>
      <TabList
        value={filter}
        onChange={onFilterChange}
        size="sm"
        layout="hug"
        overflow="auto"
      >
        {FILTER_OPTIONS.map((f) => (
          <Tab
            key={f}
            value={f}
            label={f
              .replace(/_/g, " ")
              .replace(/^\w/, (c) => c.toUpperCase())}
          />
        ))}
      </TabList>

      {memories.length === 0 ? (
        <EmptyState
          isCompact
          icon={<Clock size={24} aria-hidden="true" />}
          title="No memories match filter"
          description="Try a different memory type filter."
        />
      ) : (
        memories.map((mem) => (
          <Card key={mem.id} padding={3}>
            <VStack gap={2}>
              <HStack hAlign="between" vAlign="start" gap={2}>
                <HStack gap={1} vAlign="center" wrap="wrap">
                  <Badge
                    label={mem.node_type}
                    variant={
                      mem.node_type === "dream_insight" ? "info" : "neutral"
                    }
                  />
                  <Text type="body" weight="semibold">
                    {mem.name}
                  </Text>
                </HStack>
                <IconButton
                  label={`Delete memory ${mem.name}`}
                  icon={<Trash2 size={14} />}
                  variant="ghost"
                  size="sm"
                  tooltip="Forget memory"
                  onClick={() => onDelete(mem.id)}
                />
              </HStack>
              <Text
                type="supporting"
                style={{
                  whiteSpace: "pre-wrap",
                  overflow: "hidden",
                  display: "-webkit-box",
                  WebkitLineClamp: 3,
                  WebkitBoxOrient: "vertical",
                }}
              >
                {mem.summary || mem.content}
              </Text>
              <HStack hAlign="between" vAlign="center" gap={2}>
                <Text type="supporting" hasTabularNumbers>
                  Salience: {(mem.importance_score * 100).toFixed(0)}%
                </Text>
                <Text type="supporting">
                  {mem.created_at
                    ? new Date(mem.created_at).toLocaleDateString()
                    : ""}
                </Text>
              </HStack>
            </VStack>
          </Card>
        ))
      )}
    </VStack>
  );
}

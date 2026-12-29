import { Moon, Sparkles } from "lucide-react";
import { DreamStatusData } from "../types";
import { VStack } from "@astryxdesign/core/VStack";
import { HStack } from "@astryxdesign/core/HStack";
import { Grid } from "@astryxdesign/core/Grid";
import { Card } from "@astryxdesign/core/Card";
import { Text } from "@astryxdesign/core/Text";
import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { Banner } from "@astryxdesign/core/Banner";

interface SleepDreamTabProps {
  dreamStatus: DreamStatusData | null;
  isDreaming: boolean;
  dreamResult: {
    type: "success" | "warning" | "error";
    message: string;
  } | null;
  onRunDreamCycle: () => void;
}

export default function SleepDreamTab({
  dreamStatus,
  isDreaming,
  dreamResult,
  onRunDreamCycle,
}: SleepDreamTabProps) {
  const stats = [
    { label: "Active Nodes", value: dreamStatus?.active_nodes ?? 0 },
    { label: "Pruned / Invalidated", value: dreamStatus?.invalidated_nodes ?? 0 },
    { label: "Total Edges", value: dreamStatus?.total_edges ?? 0 },
    { label: "Total Ingested", value: dreamStatus?.total_memories ?? 0 },
  ];

  return (
    <VStack gap={4}>
      <Grid columns={{ minWidth: 140, max: 2 }} gap={2}>
        {stats.map((stat) => (
          <Card key={stat.label} variant="muted" padding={3}>
            <VStack gap={0.5}>
              <Text type="supporting" weight="semibold">
                {stat.label}
              </Text>
              <Text
                type="large"
                weight="semibold"
                hasTabularNumbers
              >
                {stat.value}
              </Text>
            </VStack>
          </Card>
        ))}
      </Grid>

      {dreamStatus && dreamStatus.counts_by_type && (
        <Card variant="muted" padding={3}>
          <VStack gap={2}>
            <Text type="supporting" weight="semibold">
              Active Memory Topology
            </Text>
            <HStack gap={1} wrap="wrap">
              {Object.entries(dreamStatus.counts_by_type).map(
                ([t, count]) => (
                  <Badge key={t} label={`${t}: ${count}`} />
                )
              )}
            </HStack>
          </VStack>
        </Card>
      )}

      <Card padding={4}>
        <VStack gap={3}>
          <HStack gap={2} vAlign="center">
            <Moon size={16} aria-hidden="true" />
            <Text type="body" weight="semibold">
              Cognitive Sleep Consolidation
            </Text>
          </HStack>
          <Text type="supporting">
            Triggers NREM synaptic pruning (decaying old, low-salience
            memories) and REM associative synthesis (surfacing hidden
            cross-document insights).
          </Text>

          {dreamResult && (
            <Banner
              status={dreamResult.type}
              title={dreamResult.message}
              container="card"
            />
          )}

          <Button
            label={
              isDreaming
                ? "Dreaming & Consolidating..."
                : "Run Consolidation Cycle"
            }
            variant="primary"
            icon={<Sparkles size={14} />}
            isLoading={isDreaming}
            width="100%"
            onClick={onRunDreamCycle}
          />
        </VStack>
      </Card>
    </VStack>
  );
}

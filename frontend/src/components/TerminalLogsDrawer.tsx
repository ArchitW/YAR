import { useEffect, useRef, useState } from "react";
import { Pause, Play, Terminal, Trash2 } from "lucide-react";
import { Drawer, DrawerHeader } from "@astryxdesign/core/Drawer";
import { Layout, LayoutContent } from "@astryxdesign/core/Layout";
import { VStack } from "@astryxdesign/core/VStack";
import { HStack } from "@astryxdesign/core/HStack";
import { Text } from "@astryxdesign/core/Text";
import { Badge } from "@astryxdesign/core/Badge";
import { IconButton } from "@astryxdesign/core/IconButton";
import { Selector } from "@astryxdesign/core/Selector";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { Divider } from "@astryxdesign/core/Divider";

interface LogEntry {
  ts: string;
  level: string;
  logger: string;
  message: string;
}

interface TerminalLogsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  apiBase: string;
}

const LEVEL_VARIANTS: Record<string, "neutral" | "info" | "warning" | "error"> = {
  DEBUG: "neutral",
  INFO: "info",
  WARNING: "warning",
  ERROR: "error",
  CRITICAL: "error",
};

export default function TerminalLogsDrawer({
  isOpen,
  onClose,
  apiBase,
}: TerminalLogsDrawerProps) {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [paused, setPaused] = useState(false);
  const [levelFilter, setLevelFilter] = useState<"ALL" | "INFO" | "WARNING" | "ERROR">("ALL");
  const [connected, setConnected] = useState(false);
  const bottomRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!isOpen || paused) return;

    const es = new EventSource(`${apiBase}/health/logs/stream`);
    es.onopen = () => setConnected(true);
    es.onerror = () => setConnected(false);
    es.onmessage = (event) => {
      try {
        const entry = JSON.parse(event.data) as LogEntry;
        setLogs((prev) => {
          const next = [...prev, entry];
          return next.length > 400 ? next.slice(next.length - 400) : next;
        });
      } catch {
        // Ignore malformed events
      }
    };

    return () => {
      es.close();
      setConnected(false);
    };
  }, [isOpen, paused, apiBase]);

  useEffect(() => {
    if (isOpen && !paused) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [logs, isOpen, paused]);

  const filtered = logs.filter((entry) => {
    if (levelFilter === "ALL") return true;
    if (levelFilter === "ERROR") return entry.level === "ERROR" || entry.level === "CRITICAL";
    return entry.level === levelFilter;
  });

  const statusLabel = paused ? "PAUSED" : connected ? "LIVE" : "CONNECTING";
  const statusVariant = paused ? "warning" : connected ? "success" : "neutral";

  return (
    <Drawer
      isOpen={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      label="Backend Terminal"
      side="end"
      width={460}
      padding={0}
    >
      <Layout
        header={
          <DrawerHeader
            title="Backend Terminal"
            startContent={<Terminal size={16} aria-hidden="true" />}
            endContent={<Badge label={statusLabel} variant={statusVariant} />}
            onOpenChange={(open) => {
              if (!open) onClose();
            }}
          />
        }
        content={
          <LayoutContent padding={4} isScrollable>
            <VStack gap={3}>
              <HStack hAlign="between" vAlign="center" gap={2} wrap="wrap">
                <Selector
                  label="Filter log level"
                  isLabelHidden
                  size="sm"
                  value={levelFilter}
                  options={[
                    { value: "ALL", label: "All" },
                    { value: "INFO", label: "Info" },
                    { value: "WARNING", label: "Warnings" },
                    { value: "ERROR", label: "Errors" },
                  ]}
                  onChange={(value) =>
                    setLevelFilter(value as typeof levelFilter)
                  }
                />
                <HStack gap={1} vAlign="center">
                  <IconButton
                    label={paused ? "Resume stream" : "Pause stream"}
                    icon={
                      paused ? <Play size={14} /> : <Pause size={14} />
                    }
                    variant="ghost"
                    size="sm"
                    tooltip={paused ? "Resume stream" : "Pause stream"}
                    onClick={() => setPaused(!paused)}
                  />
                  <IconButton
                    label="Clear logs"
                    icon={<Trash2 size={14} />}
                    variant="ghost"
                    size="sm"
                    tooltip="Clear logs"
                    onClick={() => setLogs([])}
                  />
                </HStack>
              </HStack>

              <Text type="supporting" hasTabularNumbers>
                {filtered.length} of {logs.length} events
              </Text>

              <Divider variant="subtle" />

              {filtered.length === 0 ? (
                <EmptyState
                  isCompact
                  icon={<Terminal size={24} aria-hidden="true" />}
                  title="Waiting for backend logs..."
                />
              ) : (
                <VStack gap={1}>
                  {filtered.map((entry, idx) => (
                    <VStack key={`${entry.ts}-${idx}`} gap={0.5}>
                      <HStack gap={2} vAlign="center" wrap="wrap">
                        <Text type="supporting" hasTabularNumbers>
                          {entry.ts}
                        </Text>
                        <Badge
                          label={entry.level}
                          variant={LEVEL_VARIANTS[entry.level] || "neutral"}
                        />
                        <Text type="supporting">{entry.logger}</Text>
                      </HStack>
                      <Text
                        type="body"
                        style={{
                          whiteSpace: "pre-wrap",
                          wordBreak: "break-word",
                          fontFamily: "monospace",
                        }}
                      >
                        {entry.message}
                      </Text>
                    </VStack>
                  ))}
                </VStack>
              )}
              <VStack ref={bottomRef} gap={0} padding={0} />
            </VStack>
          </LayoutContent>
        }
      />
    </Drawer>
  );
}

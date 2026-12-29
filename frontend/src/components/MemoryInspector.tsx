import { useState, useEffect, useCallback } from "react";
import { Brain, Sparkles, Moon, Layers } from "lucide-react";
import { MemoryNodeItem, DreamStatusData } from "../types";
import EditEntityModal from "./EditEntityModal";
import LivingDossierTab from "./LivingDossierTab";
import MemoryStreamTab from "./MemoryStreamTab";
import SleepDreamTab from "./SleepDreamTab";
import { Drawer, DrawerHeader } from "@astryxdesign/core/Drawer";
import { Layout, LayoutContent } from "@astryxdesign/core/Layout";
import { VStack } from "@astryxdesign/core/VStack";
import { HStack } from "@astryxdesign/core/HStack";
import { TabList, Tab } from "@astryxdesign/core/TabList";
import { Spinner } from "@astryxdesign/core/Spinner";
import { Text } from "@astryxdesign/core/Text";

interface MemoryInspectorProps {
  workspaceId: number;
  workspaceName: string;
  isOpen: boolean;
  onClose: () => void;
  apiBase: string;
}

export default function MemoryInspector({
  workspaceId,
  workspaceName,
  isOpen,
  onClose,
  apiBase,
}: MemoryInspectorProps) {
  const [activeTab, setActiveTab] = useState<"dossier" | "stream" | "dream">("dossier");
  const [dossierEntities, setDossierEntities] = useState<MemoryNodeItem[]>([]);
  const [streamMemories, setStreamMemories] = useState<MemoryNodeItem[]>([]);
  const [streamFilter, setStreamFilter] = useState<string>("all");
  const [dreamStatus, setDreamStatus] = useState<DreamStatusData | null>(null);

  const [isLoading, setIsLoading] = useState(false);
  const [isDreaming, setIsDreaming] = useState(false);
  const [dreamResult, setDreamResult] = useState<string | null>(null);

  const [editingEntity, setEditingEntity] = useState<MemoryNodeItem | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);

  // Load Dossier Entities
  const fetchDossier = useCallback(async () => {
    try {
      const res = await fetch(`${apiBase}/memory/entities?workspace_id=${workspaceId}`);
      if (res.ok) {
        const data = await res.json();
        setDossierEntities(Array.isArray(data) ? data : []);
      }
    } catch {
      setDossierEntities([]);
    }
  }, [apiBase, workspaceId]);

  // Load Memory Stream
  const fetchStream = useCallback(async (typeFilter?: string) => {
    try {
      let url = `${apiBase}/memory?workspace_id=${workspaceId}&limit=50`;
      if (typeFilter && typeFilter !== "all") {
        url += `&node_type=${typeFilter}`;
      }
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        setStreamMemories(data.items || []);
      }
    } catch {
      setStreamMemories([]);
    }
  }, [apiBase, workspaceId]);

  // Load Dream Health Status
  const fetchDreamStatus = useCallback(async () => {
    try {
      const res = await fetch(`${apiBase}/memory/dream/status?workspace_id=${workspaceId}`);
      if (res.ok) {
        const data = await res.json();
        setDreamStatus(data);
      }
    } catch {
      setDreamStatus(null);
    }
  }, [apiBase, workspaceId]);

  // Refetch when drawer opens or workspace changes
  useEffect(() => {
    if (isOpen) {
      setIsLoading(true);
      Promise.all([fetchDossier(), fetchStream(streamFilter), fetchDreamStatus()]).finally(() => {
        setIsLoading(false);
      });
    }
  }, [isOpen, workspaceId, fetchDossier, fetchStream, fetchDreamStatus, streamFilter]);

  // Right-to-Forget: Delete memory
  const handleDeleteNode = async (nodeId: string) => {
    if (!window.confirm("Enforce Right-to-Forget: Invalidate and purge this memory?")) return;
    try {
      const res = await fetch(`${apiBase}/memory/${nodeId}`, { method: "DELETE" });
      if (res.ok) {
        setDossierEntities((prev) => prev.filter((item) => item.id !== nodeId));
        setStreamMemories((prev) => prev.filter((item) => item.id !== nodeId));
        fetchDreamStatus();
      }
    } catch {
      // Ignored
    }
  };

  // Edit Living Dossier entity
  const handleSaveEntity = async (
    nodeId: string,
    patch: { name: string; content: string; importance_score: number }
  ) => {
    const res = await fetch(`${apiBase}/memory/entities/${nodeId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (!res.ok) throw new Error("Failed to update entity");
    await fetchDossier();
    await fetchDreamStatus();
  };

  // Trigger Dream Consolidation Cycle
  const handleRunDreamCycle = async () => {
    setIsDreaming(true);
    setDreamResult(null);
    try {
      const res = await fetch(`${apiBase}/memory/dream`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspace_id: workspaceId,
          run_nrem: true,
          run_rem: true,
          max_dreams: 3,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const pruned = data.nrem?.pruned_count ?? 0;
        const dreams = data.rem?.dreams_created ?? 0;
        setDreamResult(
          `Cycle completed: Pruned ${pruned} low-salience nodes, created ${dreams} associative dreams.`
        );
        fetchDossier();
        fetchStream(streamFilter);
        fetchDreamStatus();
      } else {
        setDreamResult("Consolidation cycle completed with warnings.");
      }
    } catch {
      setDreamResult("Error running dream consolidation cycle.");
    } finally {
      setIsDreaming(false);
    }
  };

  return (
    <>
      <Drawer
        isOpen={isOpen}
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
        label="Memory and Dossier Inspector"
        side="end"
        width={500}
        padding={0}
      >
        <Layout
          header={
            <DrawerHeader
              title="Cognitive Memory"
              subtitle={workspaceName}
              startContent={<Brain size={16} aria-hidden="true" />}
              onOpenChange={(open) => {
                if (!open) onClose();
              }}
            />
          }
          content={
            <LayoutContent padding={4} isScrollable>
              <VStack gap={4}>
                <TabList
                  value={activeTab}
                  onChange={(value) =>
                    setActiveTab(value as "dossier" | "stream" | "dream")
                  }
                  size="sm"
                  layout="fill"
                  hasDivider
                >
                  <Tab
                    value="dossier"
                    label="Living Dossier"
                    icon={<Sparkles size={14} aria-hidden="true" />}
                  />
                  <Tab
                    value="stream"
                    label="Memory Stream"
                    icon={<Layers size={14} aria-hidden="true" />}
                  />
                  <Tab
                    value="dream"
                    label="Sleep & Dreaming"
                    icon={<Moon size={14} aria-hidden="true" />}
                  />
                </TabList>

                {isLoading && (
                  <HStack vAlign="center" hAlign="center" gap={2} padding={6}>
                    <Spinner size="sm" aria-label="Loading cognitive memory" />
                    <Text type="supporting">
                      Loading cognitive memory state...
                    </Text>
                  </HStack>
                )}

                {!isLoading && activeTab === "dossier" && (
                  <LivingDossierTab
                    entities={dossierEntities}
                    onEdit={(entity) => {
                      setEditingEntity(entity);
                      setIsEditModalOpen(true);
                    }}
                    onDelete={handleDeleteNode}
                  />
                )}

                {!isLoading && activeTab === "stream" && (
                  <MemoryStreamTab
                    memories={streamMemories}
                    filter={streamFilter}
                    onFilterChange={setStreamFilter}
                    onDelete={handleDeleteNode}
                  />
                )}

                {!isLoading && activeTab === "dream" && (
                  <SleepDreamTab
                    dreamStatus={dreamStatus}
                    isDreaming={isDreaming}
                    dreamResult={dreamResult}
                    onRunDreamCycle={handleRunDreamCycle}
                  />
                )}
              </VStack>
            </LayoutContent>
          }
        />
      </Drawer>

      {/* Edit Entity Modal */}
      <EditEntityModal
        entity={editingEntity}
        isOpen={isEditModalOpen}
        onClose={() => {
          setIsEditModalOpen(false);
          setEditingEntity(null);
        }}
        onSave={handleSaveEntity}
      />
    </>
  );
}

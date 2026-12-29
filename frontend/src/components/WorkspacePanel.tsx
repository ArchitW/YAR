import { Brain, Files, Terminal } from "lucide-react";
import { DocumentItem } from "../types";
import DocumentDropzone from "./DocumentDropzone";
import DocumentList from "./DocumentList";
import MemoryInspector from "./MemoryInspector";
import TerminalLogsDrawer from "./TerminalLogsDrawer";
import { Drawer, DrawerHeader } from "@astryxdesign/core/Drawer";
import { Layout, LayoutContent } from "@astryxdesign/core/Layout";
import { TabList, Tab } from "@astryxdesign/core/TabList";
import { VStack } from "@astryxdesign/core/VStack";
import { Text } from "@astryxdesign/core/Text";
import { EmptyState } from "@astryxdesign/core/EmptyState";

export type WorkspacePanelTab = "documents" | "memory" | "logs";

interface WorkspacePanelProps {
  activeTab: WorkspacePanelTab | null;
  onTabChange: (tab: WorkspacePanelTab) => void;
  onClose: () => void;
  workspaceId: number | null;
  workspaceName: string;
  documents: DocumentItem[];
  isLoadingDocs: boolean;
  onRefreshDocs: () => void;
  apiBase: string;
}

export default function WorkspacePanel({
  activeTab,
  onTabChange,
  onClose,
  workspaceId,
  workspaceName,
  documents,
  isLoadingDocs,
  onRefreshDocs,
  apiBase,
}: WorkspacePanelProps) {
  const isOpen = activeTab !== null;

  return (
    <Drawer
      isOpen={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      label="Workspace panel"
      side="end"
      width={480}
      padding={0}
    >
      <Layout
        header={
          <DrawerHeader
            title="Workspace"
            subtitle={workspaceName || undefined}
            startContent={<Files size={16} aria-hidden="true" />}
            onOpenChange={(open) => {
              if (!open) onClose();
            }}
          />
        }
        content={
          <LayoutContent padding={4} isScrollable>
            <VStack gap={4}>
              <TabList
                value={activeTab ?? "documents"}
                onChange={(value) => onTabChange(value as WorkspacePanelTab)}
                size="sm"
                layout="fill"
                hasDivider
              >
                <Tab
                  value="documents"
                  label="Documents"
                  icon={<Files size={14} aria-hidden="true" />}
                />
                <Tab
                  value="memory"
                  label="Memory"
                  icon={<Brain size={14} aria-hidden="true" />}
                />
                <Tab
                  value="logs"
                  label="Logs"
                  icon={<Terminal size={14} aria-hidden="true" />}
                />
              </TabList>

              {activeTab === "documents" && (
                <VStack gap={5}>
                  {workspaceId === null ? (
                    <EmptyState
                      isCompact
                      icon={<Files size={24} aria-hidden="true" />}
                      title="Select a workspace"
                      description="Create or select a workspace to upload and manage documents."
                    />
                  ) : (
                    <>
                      <VStack gap={2}>
                        <Text type="supporting" weight="semibold">
                          Upload New Files
                        </Text>
                        <DocumentDropzone
                          workspaceId={workspaceId}
                          onUploadSuccess={onRefreshDocs}
                        />
                      </VStack>
                      <DocumentList
                        documents={documents}
                        isLoading={isLoadingDocs}
                        onRefresh={onRefreshDocs}
                        workspaceName={workspaceName}
                        apiBase={apiBase}
                      />
                    </>
                  )}
                </VStack>
              )}

              {workspaceId !== null && (
                <MemoryInspector
                  workspaceId={workspaceId}
                  workspaceName={workspaceName}
                  isOpen={activeTab === "memory"}
                  onClose={onClose}
                  apiBase={apiBase}
                  isEmbedded
                />
              )}

              <TerminalLogsDrawer
                isOpen={activeTab === "logs"}
                onClose={onClose}
                apiBase={apiBase}
                isEmbedded
              />
            </VStack>
          </LayoutContent>
        }
      />
    </Drawer>
  );
}

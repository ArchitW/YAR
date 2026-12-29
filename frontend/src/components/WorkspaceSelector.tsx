import { FolderGit2, Plus, Settings, Check } from "lucide-react";
import {
  DropdownMenu,
  type DropdownMenuOption,
} from "@astryxdesign/core/DropdownMenu";
import { IconButton } from "@astryxdesign/core/IconButton";
import { HStack } from "@astryxdesign/core/HStack";
import { Workspace } from "../types";

interface WorkspaceSelectorProps {
  workspaces: Workspace[];
  activeWorkspace: Workspace | null;
  onSelectWorkspace: (workspace: Workspace) => void;
  onOpenCreateModal: () => void;
  onOpenEditModal: () => void;
}

export default function WorkspaceSelector({
  workspaces,
  activeWorkspace,
  onSelectWorkspace,
  onOpenCreateModal,
  onOpenEditModal,
}: WorkspaceSelectorProps) {
  const items: DropdownMenuOption[] = [
    ...(workspaces.length === 0
      ? [{ id: "empty", label: "No workspaces yet", isDisabled: true }]
      : workspaces.map((ws) => {
          const isSelected = activeWorkspace?.id === ws.id;
          return {
            id: String(ws.id),
            label: ws.name,
            description: ws.description || undefined,
            icon: isSelected ? <Check size={14} /> : undefined,
            onClick: () => onSelectWorkspace(ws),
          };
        })),
    { type: "divider" },
    {
      id: "create",
      label: "Create Workspace",
      icon: <Plus size={14} />,
      onClick: onOpenCreateModal,
    },
  ];

  return (
    <HStack gap={1} vAlign="center" width="100%">
      <DropdownMenu
        hasChevron
        menuWidth={260}
        button={{
          label: activeWorkspace ? activeWorkspace.name : "Select Workspace",
          icon: <FolderGit2 size={14} />,
          variant: "secondary",
          size: "sm",
          width: "100%",
        }}
        items={items}
      />
      {activeWorkspace && (
        <IconButton
          label="Workspace settings"
          icon={<Settings size={14} />}
          variant="ghost"
          size="sm"
          tooltip="Edit workspace"
          onClick={onOpenEditModal}
        />
      )}
    </HStack>
  );
}

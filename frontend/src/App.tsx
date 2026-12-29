import { useEffect, useState, useCallback, useRef } from "react";
import {
  AlertCircle,
  BookOpen,
  Brain,
  Check,
  Copy,
  Eye,
  EyeOff,
  Files,
  Globe,
  MessageSquare,
  Minus,
  MoreHorizontal,
  Paperclip,
  Plus,
  Settings,
  Sparkles,
  Terminal,
  UploadCloud,
} from "lucide-react";
import { Chat, Citation, DocumentItem, Message as ChatMessageData, Workspace } from "./types";
import WorkspaceSelector from "./components/WorkspaceSelector";
import WorkspaceModal from "./components/WorkspaceModal";
import DocumentDropzone from "./components/DocumentDropzone";
import DocumentList from "./components/DocumentList";
import MemoryInspector from "./components/MemoryInspector";
import CitationInspector from "./components/CitationInspector";
import { ModelsStatus } from "./components/ModelSettingsPanel";
import SettingsModal, { SettingsTab } from "./components/SettingsModal";
import TerminalLogsDrawer from "./components/TerminalLogsDrawer";
import { AppShell } from "@astryxdesign/core/AppShell";
import {
  SideNav,
  SideNavHeading,
  SideNavItem,
  SideNavSection,
} from "@astryxdesign/core/SideNav";
import { TopNav, TopNavHeading } from "@astryxdesign/core/TopNav";
import {
  DropdownMenu,
  type DropdownMenuOption,
} from "@astryxdesign/core/DropdownMenu";
import { Button as AstryxButton } from "@astryxdesign/core/Button";
import { IconButton } from "@astryxdesign/core/IconButton";
import { HStack } from "@astryxdesign/core/HStack";
import { VStack } from "@astryxdesign/core/VStack";
import { Text } from "@astryxdesign/core/Text";
import { Badge } from "@astryxdesign/core/Badge";
import { Selector } from "@astryxdesign/core/Selector";
import { Markdown } from "@astryxdesign/core/Markdown";
import { Collapsible } from "@astryxdesign/core/Collapsible";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { Spinner } from "@astryxdesign/core/Spinner";
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog";
import { Drawer, DrawerHeader } from "@astryxdesign/core/Drawer";
import { Layout, LayoutContent } from "@astryxdesign/core/Layout";
import { CheckboxInput } from "@astryxdesign/core/CheckboxInput";
import {
  ChatComposer,
  ChatLayout,
  ChatMessage,
  ChatMessageBubble,
  ChatMessageList,
  ChatMessageMetadata,
  ChatSystemMessage,
} from "@astryxdesign/core/Chat";

const API_BASE = "http://localhost:8000";

function linkifyCitations(text: string, citations?: Citation[]): string {
  if (!citations || citations.length === 0) return text;
  const validIndices = new Set(citations.map((c) => c.index));
  return text.replace(/\[(\d+)\](?!\()/g, (match, numStr) => {
    const num = Number(numStr);
    return validIndices.has(num) ? `[${match}](#cite-${num})` : match;
  });
}

function AssistantAnswer({
  text,
  citations,
  onSelect,
  isStreaming,
}: {
  text: string;
  citations?: Citation[];
  onSelect: (c: Citation) => void;
  isStreaming?: boolean;
}) {
  const markdownText = linkifyCitations(text, citations);
  return (
    <Markdown
      isStreaming={isStreaming}
      onLinkClick={(href) => {
        if (href?.startsWith("#cite-")) {
          const idx = Number(href.slice(6));
          const citation = citations?.find((x) => x.index === idx);
          if (citation) {
            onSelect(citation);
            return false;
          }
        }
        return undefined;
      }}
    >
      {markdownText}
    </Markdown>
  );
}

export default function App() {
  // Workspace state
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [activeWorkspace, setActiveWorkspace] = useState<Workspace | null>(null);
  const [workspaceModalMode, setWorkspaceModalMode] = useState<"create" | "edit" | null>(null);

  // Chat (conversation) state — a workspace holds many chats
  const [chats, setChats] = useState<Chat[]>([]);
  const [activeChat, setActiveChat] = useState<Chat | null>(null);

  // Chat & Retrieval state
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<ChatMessageData[]>([]);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [statusText, setStatusText] = useState("");
  const [mode, setMode] = useState<"auto" | "hybrid" | "semantic" | "keyword">("auto");
  const [showCitations, setShowCitations] = useState(true);
  const [activeCitation, setActiveCitation] = useState<Citation | null>(null);

  // Document Management Drawer state
  const [isDocumentsOpen, setIsDocumentsOpen] = useState(false);
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [isLoadingDocs, setIsLoadingDocs] = useState(false);

  // Cognitive Memory & Dossier Drawer state
  const [isMemoryOpen, setIsMemoryOpen] = useState(false);

  // Unified Full Settings — now driven by the /settings route
  const [settingsTab, setSettingsTab] = useState<SettingsTab | null>(null);
  const [modelsStatus, setModelsStatus] = useState<ModelsStatus | null>(null);
  const isSettingsPath = () => window.location.pathname.replace(/\/+$/, "") === "/settings";
  const [settingsOpen, setSettingsOpen] = useState(isSettingsPath);
  const settingsPushedRef = useRef(false);

  // Backend Terminal Logs Drawer state
  const [isLogsOpen, setIsLogsOpen] = useState(false);

  // Active-model selector (header dropdown) state
  const [isModelMenuOpen, setIsModelMenuOpen] = useState(false);

  // Left sidebar (mobile) state
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  // In-chat upload modal state
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [uploadToMaster, setUploadToMaster] = useState(false);
  const [uploadMinimized, setUploadMinimized] = useState(false);

  const fetchModelsStatus = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/chat/models`);
      if (res.ok) {
        const data: ModelsStatus = await res.json();
        setModelsStatus(data);
      }
    } catch {
      // Backend starting or offline
    }
  }, []);

  // /settings route: open navigates to /settings, close returns to the app.
  const openSettings = useCallback(
    (tab: SettingsTab = "models") => {
      setSettingsTab(tab);
      fetchModelsStatus();
      setIsSidebarOpen(false);
      if (!isSettingsPath()) {
        window.history.pushState(null, "", "/settings");
        settingsPushedRef.current = true;
      }
      setSettingsOpen(true);
    },
    [fetchModelsStatus]
  );

  const closeSettings = useCallback(() => {
    setSettingsOpen(false);
    setSettingsTab(null);
    if (isSettingsPath()) {
      if (settingsPushedRef.current) {
        settingsPushedRef.current = false;
        window.history.back();
      } else {
        // Deep-linked /settings: return to the app while keeping ?workspace=&chat=.
        window.history.replaceState(null, "", `/${window.location.search}`);
      }
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      const open = isSettingsPath();
      setSettingsOpen(open);
      if (!open) {
        setSettingsTab(null);
        settingsPushedRef.current = false;
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  // Switch the active LLM endpoint from the header dropdown.
  const activateProvider = useCallback(async (id: number) => {
    setIsModelMenuOpen(false);
    try {
      await fetch(`${API_BASE}/settings/llm-endpoints/${id}/activate`, { method: "POST" });
    } catch {
      // ignore
    }
    fetchModelsStatus();
  }, [fetchModelsStatus]);

  useEffect(() => {
    if (!activeWorkspace) return;
    const params = new URLSearchParams(window.location.search);
    params.set("workspace", String(activeWorkspace.id));
    if (activeChat) {
      params.set("chat", String(activeChat.id));
    } else {
      params.delete("chat");
    }
    const nextUrl = `${window.location.pathname}?${params.toString()}`;
    if (window.location.pathname + window.location.search !== nextUrl) {
      window.history.replaceState(null, "", nextUrl);
    }
  }, [activeWorkspace, activeChat]);

  // 1. Fetch or initialize workspaces & model status on mount
  useEffect(() => {
    fetchWorkspaces();
    fetchModelsStatus();
  }, [fetchModelsStatus]);

  const fetchWorkspaces = async () => {
    try {
      const res = await fetch(`${API_BASE}/workspaces`);
      if (!res.ok) throw new Error("Failed to load workspaces");
      const data: Workspace[] = await res.json();

      if (data.length === 0) {
        // Initialize default workspace
        const initRes = await fetch(`${API_BASE}/workspaces?name=Default%20Workspace&description=Default%20knowledge%20workspace`, {
          method: "POST",
        });
        if (initRes.ok) {
          const defaultWs = await initRes.json();
          setWorkspaces([defaultWs]);
          setActiveWorkspace(defaultWs);
          localStorage.setItem("yar_active_ws", String(defaultWs.id));
        }
      } else {
        setWorkspaces(data);
        const urlWsId = new URLSearchParams(window.location.search).get("workspace");
        const savedWsId = urlWsId || localStorage.getItem("yar_active_ws");
        const found = data.find((w) => String(w.id) === savedWsId);
        const selected = found || data[0];
        setActiveWorkspace(selected);
      }
    } catch {
      // Backend starting or offline
    }
  };

  // 2. Load scoped documents whenever active workspace changes
  const loadDocuments = useCallback(async (wsId: number) => {
    setIsLoadingDocs(true);
    try {
      const docRes = await fetch(`${API_BASE}/documents?workspace_id=${wsId}`);
      if (docRes.ok) {
        const docData = await docRes.json();
        setDocuments(docData);
      } else {
        setDocuments([]);
      }
    } catch {
      setDocuments([]);
    } finally {
      setIsLoadingDocs(false);
    }
  }, []);

  // Load the list of chats for a workspace and select the active one
  const fetchChats = useCallback(async (wsId: number) => {
    try {
      const res = await fetch(`${API_BASE}/chat/chats?workspace_id=${wsId}`);
      if (!res.ok) throw new Error("Failed to load chats");
      const data: Chat[] = await res.json();
      setChats(data);
      const params = new URLSearchParams(window.location.search);
      const urlWsId = params.get("workspace");
      const urlChatId = !urlWsId || urlWsId === String(wsId) ? params.get("chat") : null;
      const savedChatId = urlChatId || localStorage.getItem(`yar_active_chat_${wsId}`);
      const found = data.find((c) => String(c.id) === savedChatId);
      setActiveChat(found || data[0] || null);
    } catch {
      setChats([]);
      setActiveChat(null);
    }
  }, []);

  // Load chat history for the active chat
  const loadChatHistory = useCallback(async (chatId: number, wsId: number) => {
    setActiveCitation(null);
    try {
      const res = await fetch(`${API_BASE}/chat/history?workspace_id=${wsId}&chat_id=${chatId}`);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          setMessages(
            data.map((item: any) => ({
              id: item.id,
              role: item.role as "user" | "assistant",
              text: item.content,
              citations: item.citations,
              provider: item.provider,
              model: item.model,
              degraded: item.degraded,
            }))
          );
        }
      } else {
        setMessages([]);
      }
    } catch {
      setMessages([]);
    }
  }, []);

  useEffect(() => {
    if (activeWorkspace) {
      localStorage.setItem("yar_active_ws", String(activeWorkspace.id));
      setMessages([]);
      loadDocuments(activeWorkspace.id);
      fetchChats(activeWorkspace.id);
    }
  }, [activeWorkspace, loadDocuments, fetchChats]);

  useEffect(() => {
    if (activeWorkspace && activeChat) {
      localStorage.setItem(`yar_active_chat_${activeWorkspace.id}`, String(activeChat.id));
      loadChatHistory(activeChat.id, activeWorkspace.id);
    }
  }, [activeChat, activeWorkspace, loadChatHistory]);

  // Create a new chat under the active workspace
  const handleNewChat = async () => {
    if (!activeWorkspace) return;
    try {
      const res = await fetch(`${API_BASE}/chat/chats`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workspace_id: activeWorkspace.id, title: "New chat" }),
      });
      if (res.ok) {
        const created: Chat = await res.json();
        setChats((prev) => [...prev, created]);
        setActiveChat(created);
        setMessages([]);
      }
    } catch {
      // ignore
    }
  };

  // Summarize + drop older turns to free local-model context
  const compactConversation = async () => {
    if (!activeChat || !activeWorkspace) return;
    try {
      await fetch(`${API_BASE}/chat/chats/${activeChat.id}/compact`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ keep: 6 }),
      });
      await loadChatHistory(activeChat.id, activeWorkspace.id);
    } catch {
      // ignore
    }
  };

  // Update per-chat settings (local knowledge / memory)
  const updateActiveChat = async (patch: Partial<Chat>) => {
    if (!activeChat) return;
    const optimistic = { ...activeChat, ...patch };
    setActiveChat(optimistic);
    setChats((prev) => prev.map((c) => (c.id === activeChat.id ? optimistic : c)));
    try {
      await fetch(`${API_BASE}/chat/chats/${activeChat.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
    } catch {
      // ignore
    }
  };

  // Workspace CRUD handlers
  const handleSaveWorkspace = async (name: string, description: string) => {
    if (workspaceModalMode === "create") {
      const params = new URLSearchParams({ name, description });
      const res = await fetch(`${API_BASE}/workspaces?${params.toString()}`, { method: "POST" });
      if (!res.ok) throw new Error("Failed to create workspace");
      const created: Workspace = await res.json();
      setWorkspaces((prev) => [...prev, created]);
      setActiveWorkspace(created);
    } else if (workspaceModalMode === "edit" && activeWorkspace) {
      const params = new URLSearchParams({ name, description });
      const res = await fetch(`${API_BASE}/workspaces/${activeWorkspace.id}?${params.toString()}`, {
        method: "PATCH",
      });
      if (!res.ok) throw new Error("Failed to update workspace");
      const updated: Workspace = await res.json();
      setWorkspaces((prev) => prev.map((w) => (w.id === updated.id ? updated : w)));
      setActiveWorkspace(updated);
    }
  };

  const handleDeleteWorkspace = async (id: number) => {
    const res = await fetch(`${API_BASE}/workspaces/${id}`, { method: "DELETE" });
    if (!res.ok) throw new Error("Failed to delete workspace");
    const remaining = workspaces.filter((w) => w.id !== id);
    setWorkspaces(remaining);
    if (remaining.length > 0) {
      setActiveWorkspace(remaining[0]);
    } else {
      await fetchWorkspaces();
    }
  };

  // Send message
  const send = async (messageText?: string) => {
    const rawText = messageText ?? input;
    if (!rawText.trim() || loading || !activeWorkspace || !activeChat) return;
    const userQuery = rawText.trim();
    setInput("");
    setMessages((prev) => [...prev, { role: "user", text: userQuery }]);
    setLoading(true);

    try {
      const res = await fetch(`${API_BASE}/chat/stream`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspace_id: activeWorkspace.id,
          chat_id: activeChat.id,
          message: userQuery,
          mode,
        }),
      });

      if (!res.ok) {
        // Fallback to unary /chat if stream endpoint fails
        const unaryRes = await fetch(`${API_BASE}/chat`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            workspace_id: activeWorkspace.id,
            chat_id: activeChat.id,
            message: userQuery,
            mode,
          }),
        });
        if (!unaryRes.ok) throw new Error(`HTTP ${unaryRes.status}`);
        const data = await unaryRes.json();
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            text: data.answer,
            citations: data.citations || [],
            provider: data.provider,
            model: data.model,
            degraded: data.degraded,
            input_tokens: data.input_tokens,
            output_tokens: data.output_tokens,
          },
        ]);
        return;
      }

      if (!res.body) throw new Error("No readable stream in response");

      // Append initial assistant placeholder
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: "",
          citations: [],
          steps: [],
          provider: "",
          model: "",
          degraded: false,
        },
      ]);

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let pending = "";
      let pendingThinking = "";
      let rafId: number | null = null;

      const flush = () => {
        rafId = null;
        if (!pending && !pendingThinking) return;
        const chunk = pending;
        const thinkingChunk = pendingThinking;
        pending = "";
        pendingThinking = "";
        setMessages((prev) => {
          const next = [...prev];
          const last = next[next.length - 1];
          if (last && last.role === "assistant") {
            next[next.length - 1] = {
              ...last,
              text: chunk ? last.text + chunk : last.text,
              thinking: thinkingChunk ? (last.thinking || "") + thinkingChunk : last.thinking,
            };
          }
          return next;
        });
      };

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const parts = buffer.split("\n\n");
        buffer = parts.pop() || "";

        for (const part of parts) {
          const trimmed = part.trim();
          if (!trimmed.startsWith("data: ")) continue;
          try {
            const event = JSON.parse(trimmed.slice(6));
            if (event.type === "status") {
              const detail = event.detail || "";
              setStatusText(detail);
              if (detail) {
                setMessages((prev) => {
                  const next = [...prev];
                  const last = next[next.length - 1];
                  if (last && last.role === "assistant") {
                    const prevSteps = (last.steps || []).map((s) =>
                      s.status === "running" ? { ...s, status: "done" as const } : s
                    );
                    next[next.length - 1] = {
                      ...last,
                      steps: [
                        ...prevSteps,
                        {
                          stage: event.stage || "step",
                          detail,
                          status: "running" as const,
                        },
                      ],
                    };
                  }
                  return next;
                });
              }
            } else if (event.type === "init") {
              setMessages((prev) => {
                const next = [...prev];
                const last = next[next.length - 1];
                if (last && last.role === "assistant") {
                  next[next.length - 1] = {
                    ...last,
                    citations: [],
                    steps: (last.steps || []).map((s) => ({ ...s, status: "done" as const })),
                    provider: event.provider,
                    model: event.model,
                    degraded: event.degraded,
                  };
                }
                return next;
              });
            } else if (event.type === "thinking") {
              pendingThinking += event.token || "";
              if (rafId === null) rafId = requestAnimationFrame(flush);
            } else if (event.type === "token") {
              pending += event.token;
              if (rafId === null) rafId = requestAnimationFrame(flush);
            } else if (event.type === "done") {
              if (rafId !== null) {
                cancelAnimationFrame(rafId);
                rafId = null;
              }
              if (pending || pendingThinking) {
                const chunk = pending;
                const thinkingChunk = pendingThinking;
                pending = "";
                pendingThinking = "";
                setMessages((prev) => {
                  const next = [...prev];
                  const last = next[next.length - 1];
                  if (last && last.role === "assistant") {
                    next[next.length - 1] = {
                      ...last,
                      text: chunk ? last.text + chunk : last.text,
                      thinking: thinkingChunk ? (last.thinking || "") + thinkingChunk : last.thinking,
                    };
                  }
                  return next;
                });
              }
              setStatusText("");
              setMessages((prev) => {
                const next = [...prev];
                const last = next[next.length - 1];
                if (last && last.role === "assistant") {
                  next[next.length - 1] = {
                    ...last,
                    text: event.answer || last.text,
                    citations: event.citations || last.citations,
                    steps: (last.steps || []).map((s) => ({ ...s, status: "done" as const })),
                    provider: event.provider || last.provider,
                    model: event.model || last.model,
                    degraded: event.degraded ?? last.degraded,
                    input_tokens: event.input_tokens ?? last.input_tokens,
                    output_tokens: event.output_tokens ?? last.output_tokens,
                  };
                }
                return next;
              });
            } else if (event.type === "error") {
              setStatusText("");
              setMessages((prev) => {
                const next = [...prev];
                const last = next[next.length - 1];
                if (last && last.role === "assistant") {
                  next[next.length - 1] = {
                    ...last,
                    text: event.error ? `Error: ${event.error}` : "Streaming request failed.",
                    steps: (last.steps || []).map((s) => ({ ...s, status: "done" as const })),
                    degraded: true,
                  };
                }
                return next;
              });
            }
          } catch {
            // Ignore partial JSON parse errors
          }
        }
      }
    } catch {
      setMessages((prev) => {
        const next = [...prev];
        const last = next[next.length - 1];
        if (last && last.role === "assistant" && !last.text) {
          next[next.length - 1] = {
            ...last,
            text: "Error contacting backend service. Please ensure the API is running.",
          };
          return next;
        } else if (last && last.role === "user") {
          return [
            ...next,
            {
              role: "assistant",
              text: "Error contacting backend service. Please ensure the API is running.",
            },
          ];
        }
        return next;
      });
    } finally {
      setLoading(false);
      setStatusText("");
    }
  };

  const enabledProviders = (modelsStatus?.providers ?? []).filter((p) => p.enabled);
  const modelMenuItems: DropdownMenuOption[] = [
    ...(enabledProviders.length === 0
      ? [{ id: "none", label: "No endpoints configured yet", isDisabled: true }]
      : [
          {
            type: "section" as const,
            id: "active-model",
            title: "Active model",
            items: enabledProviders.map((p) => ({
              id: String(p.id),
              label: p.name,
              description: p.model,
              icon:
                p.id === modelsStatus?.active_provider_id ? (
                  <Check size={14} />
                ) : undefined,
              onClick: () => activateProvider(p.id),
            })),
          },
        ]),
    ...((modelsStatus?.providers?.some((p) => !p.enabled) ?? false)
      ? [
          {
            id: "disabled-count",
            label: `${modelsStatus?.providers?.filter((p) => !p.enabled).length} disabled`,
            isDisabled: true,
          },
        ]
      : []),
    { type: "divider" as const },
    {
      id: "manage",
      label: "Manage endpoints",
      icon: <Settings size={14} />,
      onClick: () => openSettings("models"),
    },
  ];

  const moreMenuItems: DropdownMenuOption[] = [
    {
      id: "citations",
      label: `Citations ${showCitations ? "On" : "Off"}`,
      icon: showCitations ? <Eye size={14} /> : <EyeOff size={14} />,
      onClick: () => setShowCitations((v) => !v),
    },
    {
      id: "logs",
      label: "Backend logs",
      icon: <Terminal size={14} />,
      onClick: () => {
        const next = !isLogsOpen;
        setIsLogsOpen(next);
        if (next) {
          setIsDocumentsOpen(false);
          setIsMemoryOpen(false);
          setActiveCitation(null);
        }
        setIsSidebarOpen(false);
      },
    },
    {
      id: "compact",
      label: "Compact conversation",
      icon: <Sparkles size={14} />,
      onClick: () => {
        compactConversation();
        setIsSidebarOpen(false);
      },
    },
    { type: "divider" as const },
    {
      id: "about",
      label: "YAR · workspace knowledge assistant",
      isDisabled: true,
    },
  ];

  return (
    <>
      <AppShell
        variant="section"
        contentPadding={0}
        height="fill"
        mobileNav={{ isOpen: isSidebarOpen, onOpenChange: setIsSidebarOpen }}
        sideNav={
          <SideNav
            header={
              <SideNavHeading
                heading="YAR"
                headingHref="/"
                icon={<BookOpen size={16} />}
              />
            }
            topContent={
              <VStack gap={2}>
                <WorkspaceSelector
                  workspaces={workspaces}
                  activeWorkspace={activeWorkspace}
                  onSelectWorkspace={setActiveWorkspace}
                  onOpenCreateModal={() => setWorkspaceModalMode("create")}
                  onOpenEditModal={() => setWorkspaceModalMode("edit")}
                />
                <AstryxButton
                  label="New chat"
                  icon={<Plus size={16} />}
                  variant="primary"
                  width="100%"
                  isDisabled={!activeWorkspace}
                  tooltip={
                    activeWorkspace
                      ? "Start a new conversation in this workspace"
                      : "Create a workspace first"
                  }
                  onClick={handleNewChat}
                />
              </VStack>
            }
            footer={
              <VStack gap={1}>
                <SideNavSection title="Tools" isHeaderHidden>
                  <SideNavItem
                    label="Documents"
                    icon={<Files size={16} />}
                    endContent={<Badge label={documents.length} />}
                    isSelected={isDocumentsOpen}
                    onClick={() => {
                      setIsDocumentsOpen(!isDocumentsOpen);
                      if (!isDocumentsOpen) {
                        setIsMemoryOpen(false);
                        setActiveCitation(null);
                      }
                      setIsSidebarOpen(false);
                    }}
                  />
                  <SideNavItem
                    label="Memory"
                    icon={<Brain size={16} />}
                    isSelected={isMemoryOpen}
                    onClick={() => {
                      setIsMemoryOpen(!isMemoryOpen);
                      if (!isMemoryOpen) {
                        setIsDocumentsOpen(false);
                        setActiveCitation(null);
                      }
                      setIsSidebarOpen(false);
                    }}
                  />
                  <SideNavItem
                    label="Settings"
                    icon={<Settings size={16} />}
                    onClick={() => openSettings("models")}
                  />
                </SideNavSection>
                <DropdownMenu
                  placement="above"
                  alignment="start"
                  button={{
                    label: "More",
                    icon: <MoreHorizontal size={16} />,
                    variant: "ghost",
                    width: "100%",
                  }}
                  header={
                    <VStack gap={1} padding={2}>
                      <Text type="supporting">Retrieval mode</Text>
                      <Selector
                        label="Retrieval Mode"
                        isLabelHidden
                        size="sm"
                        value={mode}
                        options={[
                          { value: "auto", label: "Auto (Hybrid)" },
                          { value: "hybrid", label: "Hybrid" },
                          { value: "semantic", label: "Semantic" },
                          { value: "keyword", label: "Keyword" },
                        ]}
                        onChange={(value) => {
                          if (value) setMode(value as typeof mode);
                        }}
                      />
                    </VStack>
                  }
                  items={moreMenuItems}
                />
              </VStack>
            }
          >
            <SideNavSection title="Chats">
              {chats.length === 0 ? (
                <VStack padding={2}>
                  <EmptyState
                    isCompact
                    headingLevel={3}
                    icon={<MessageSquare size={22} aria-hidden="true" />}
                    title="No chats yet"
                    description="Start a new chat to ask questions about this workspace."
                    actions={
                      <AstryxButton
                        label="New chat"
                        size="sm"
                        variant="secondary"
                        icon={<Plus size={14} />}
                        isDisabled={!activeWorkspace}
                        onClick={handleNewChat}
                      />
                    }
                  />
                </VStack>
              ) : (
                chats.map((c) => (
                  <SideNavItem
                    key={c.id}
                    label={c.title || "New chat"}
                    icon={<MessageSquare size={16} />}
                    isSelected={activeChat?.id === c.id}
                    onClick={() => {
                      setActiveChat(c);
                      setIsSidebarOpen(false);
                    }}
                  />
                ))
              )}
            </SideNavSection>
          </SideNav>
        }
        topNav={
          <TopNav
            label="Main"
            heading={
              <TopNavHeading
                superheading={activeWorkspace?.name || undefined}
                heading={activeChat?.title || "New chat"}
              />
            }
            endContent={
              <HStack gap={1} vAlign="center">
                <AstryxButton
                  label="Local KB"
                  icon={<Files size={14} />}
                  size="sm"
                  variant={activeChat?.use_local_knowledge ? "secondary" : "ghost"}
                  isDisabled={!activeChat}
                  tooltip={
                    activeChat?.use_local_knowledge
                      ? "Local KB is on — answers are grounded in workspace documents. Click to turn off."
                      : "Ground answers in this workspace's documents"
                  }
                  onClick={() =>
                    updateActiveChat({
                      use_local_knowledge: !activeChat?.use_local_knowledge,
                    })
                  }
                />
                <AstryxButton
                  label="Memory"
                  icon={<Brain size={14} />}
                  size="sm"
                  variant={activeChat?.save_to_memory ? "secondary" : "ghost"}
                  isDisabled={!activeChat}
                  tooltip={
                    activeChat?.save_to_memory
                      ? "Memory is on — this conversation is saved to cognitive memory. Click to turn off."
                      : "Save this conversation to cognitive memory"
                  }
                  onClick={() =>
                    updateActiveChat({ save_to_memory: !activeChat?.save_to_memory })
                  }
                />
                <DropdownMenu
                  hasChevron
                  placement="below"
                  alignment="end"
                  isMenuOpen={isModelMenuOpen}
                  onOpenChange={setIsModelMenuOpen}
                  button={{
                    label: modelsStatus?.configured_model || "Add LLM Endpoint",
                    icon: <Settings size={14} />,
                    variant: "secondary",
                    size: "sm",
                    tooltip: "Active model — switch endpoint or manage providers",
                  }}
                  items={modelMenuItems}
                />
              </HStack>
            }
          />
        }
      >
        <VStack gap={0} height="100%" minHeight={0}>
        <ChatLayout
          density="balanced"
          style={{ height: "100%" }}
          composer={
            <ChatComposer
              value={input}
              onChange={setInput}
              onSubmit={(value) => send(value)}
              placeholder={
                !activeWorkspace
                  ? "Create a workspace to get started..."
                  : !activeChat
                  ? "Start a new chat to begin..."
                  : activeChat.use_local_knowledge
                  ? `Ask in "${activeChat.title || "chat"}"...`
                  : "Chat freely (Local KB off)..."
              }
              isDisabled={loading || !activeWorkspace || !activeChat}
              headerActions={
                <IconButton
                  label="Upload documents"
                  icon={<Paperclip size={16} />}
                  variant="ghost"
                  size="sm"
                  tooltip="Upload documents"
                  isDisabled={!activeWorkspace}
                  onClick={() => {
                    setIsUploadOpen(true);
                    setUploadMinimized(false);
                  }}
                />
              }
            />
          }
        >
          <ChatMessageList
            isStreaming={loading}
            emptyState={
              <EmptyState
                icon={<BookOpen size={32} />}
                title={
                  !activeWorkspace
                    ? "Welcome to YAR"
                    : activeChat
                    ? activeChat.title || "Start a conversation"
                    : `Start a chat in ${activeWorkspace.name}`
                }
                description={
                  !activeWorkspace
                    ? "Create a workspace to organize your documents and chats."
                    : "Chat freely, or upload documents to ground answers with citations. Use Local KB to search your files and Memory to remember this chat."
                }
                actions={
                  !activeWorkspace ? (
                    <AstryxButton
                      label="Create workspace"
                      variant="primary"
                      icon={<Plus size={14} />}
                      onClick={() => setWorkspaceModalMode("create")}
                    />
                  ) : (
                    <HStack gap={2} wrap="wrap" hAlign="center">
                      {!activeChat && (
                        <AstryxButton
                          label="New chat"
                          variant="primary"
                          icon={<Plus size={14} />}
                          onClick={handleNewChat}
                        />
                      )}
                      <AstryxButton
                        label="Upload documents"
                        variant={activeChat ? "primary" : "secondary"}
                        icon={<UploadCloud size={14} />}
                        onClick={() => {
                          setIsUploadOpen(true);
                          setUploadMinimized(false);
                        }}
                      />
                      {activeChat && (
                        <AstryxButton
                          label={
                            activeChat.use_local_knowledge
                              ? "Local KB on"
                              : "Enable Local KB"
                          }
                          variant={
                            activeChat.use_local_knowledge
                              ? "secondary"
                              : "ghost"
                          }
                          icon={<Files size={14} />}
                          onClick={() =>
                            updateActiveChat({
                              use_local_knowledge:
                                !activeChat.use_local_knowledge,
                            })
                          }
                        />
                      )}
                    </HStack>
                  )
                }
              />
            }
          >
            {messages.map((m, idx) => {
              const isUser = m.role === "user";
              const isLastAssistant =
                loading && idx === messages.length - 1 && !isUser;
              const hasSteps =
                (m.steps && m.steps.length > 0) || Boolean(m.thinking);

              return (
                <ChatMessage
                  key={idx}
                  sender={m.role}
                  metadata={
                    !isUser && !isLastAssistant ? (
                      <ChatMessageMetadata
                        footer={
                          <HStack gap={1} vAlign="center">
                            <IconButton
                              label={
                                copiedIdx === idx
                                  ? "Response copied"
                                  : "Copy response"
                              }
                              icon={
                                copiedIdx === idx ? (
                                  <Check size={14} />
                                ) : (
                                  <Copy size={14} />
                                )
                              }
                              variant="ghost"
                              size="sm"
                              tooltip={
                                copiedIdx === idx
                                  ? "Copied!"
                                  : "Copy response"
                              }
                              onClick={() => {
                                navigator.clipboard?.writeText(m.text);
                                setCopiedIdx(idx);
                                setTimeout(() => setCopiedIdx(null), 1500);
                              }}
                            />
                            {copiedIdx === idx && (
                              <Text type="supporting">Copied</Text>
                            )}
                            {(m.input_tokens != null ||
                              m.output_tokens != null) && (
                              <Text type="supporting" hasTabularNumbers>
                                {m.input_tokens ?? 0} in ·{" "}
                                {m.output_tokens ?? 0} out tokens
                              </Text>
                            )}
                          </HStack>
                        }
                      />
                    ) : undefined
                  }
                >
                  {isUser ? (
                    <ChatMessageBubble>
                      <Text type="body" style={{ whiteSpace: "pre-wrap" }}>
                        {m.text}
                      </Text>
                    </ChatMessageBubble>
                  ) : (
                    <ChatMessageBubble variant="ghost" width="100%">
                      <VStack gap={2}>
                        {m.degraded && (
                          <HStack gap={1} vAlign="center">
                            <AlertCircle size={12} />
                            <Text type="supporting">Extractive Fallback</Text>
                          </HStack>
                        )}

                        {hasSteps && (
                          <Collapsible
                            defaultIsOpen={!m.text}
                            trigger={
                              <HStack gap={1} vAlign="center">
                                {isLastAssistant && !m.text ? (
                                  <Spinner size="sm" aria-label="Thinking" />
                                ) : (
                                  <Check size={14} />
                                )}
                                {isLastAssistant && !m.text ? (
                                  <Text type="supporting">
                                    {m.thinking
                                      ? "Reasoning…"
                                      : m.steps?.[m.steps.length - 1]
                                          ?.detail || "Processing…"}
                                  </Text>
                                ) : (
                                  <Text type="supporting">
                                    {`Processed in ${m.steps?.length || 1} ${
                                      (m.steps?.length || 1) === 1
                                        ? "step"
                                        : "steps"
                                    }`}
                                  </Text>
                                )}
                              </HStack>
                            }
                          >
                            <VStack gap={1} paddingBlockStart={1}>
                              {(m.steps || []).map((step, sIdx) => (
                                <HStack
                                  key={`${step.stage}-${sIdx}`}
                                  gap={1}
                                  vAlign="center"
                                >
                                  {step.status === "running" ? (
                                    <Spinner
                                      size="sm"
                                      aria-label="Running step"
                                    />
                                  ) : (
                                    <Check size={14} />
                                  )}
                                  <Text type="supporting">
                                    {step.detail}
                                  </Text>
                                </HStack>
                              ))}
                              {m.thinking && (
                                <Text
                                  type="supporting"
                                  style={{
                                    whiteSpace: "pre-wrap",
                                    maxHeight: 192,
                                    overflowY: "auto",
                                  }}
                                >
                                  {m.thinking}
                                </Text>
                              )}
                            </VStack>
                          </Collapsible>
                        )}

                        {isLastAssistant && !m.text ? (
                          !hasSteps && (
                            <HStack gap={2} vAlign="center">
                              <Spinner size="sm" aria-label="Processing" />
                              <VStack gap={0}>
                                <Text type="body">
                                  {statusText ||
                                    "Processing your request…"}
                                </Text>
                                <Text type="supporting">
                                  {activeChat?.use_local_knowledge
                                    ? "Preparing local knowledge search"
                                    : "Preparing direct response"}
                                </Text>
                              </VStack>
                            </HStack>
                          )
                        ) : m.text ? (
                          <AssistantAnswer
                            text={m.text}
                            citations={m.citations}
                            onSelect={setActiveCitation}
                            isStreaming={isLastAssistant}
                          />
                        ) : (
                          <Text type="supporting">
                            No text response was recorded for this turn.
                          </Text>
                        )}

                        {showCitations &&
                          m.citations &&
                          m.citations.length > 0 && (
                            <VStack gap={1}>
                              <HStack gap={1} vAlign="center">
                                <Sparkles size={12} />
                                <Text type="supporting">Sources:</Text>
                              </HStack>
                              <HStack gap={1} wrap="wrap">
                                {m.citations.map((c) => {
                                  const isSelected =
                                    activeCitation?.index === c.index;
                                  const labelParts = [
                                    c.file_name ||
                                      c.title ||
                                      (c.is_web ? "Web" : "Doc"),
                                  ];
                                  if (c.page_number != null)
                                    labelParts.push(`p.${c.page_number}`);
                                  else if (c.section)
                                    labelParts.push(`§ ${c.section}`);
                                  return (
                                    <AstryxButton
                                      key={c.index}
                                      label={`[${c.index}] ${labelParts.join(" ")}`}
                                      icon={
                                        c.is_web ? (
                                          <Globe size={12} />
                                        ) : undefined
                                      }
                                      size="sm"
                                      variant={
                                        isSelected ? "primary" : "secondary"
                                      }
                                      onClick={() => setActiveCitation(c)}
                                    />
                                  );
                                })}
                              </HStack>
                            </VStack>
                          )}
                      </VStack>
                    </ChatMessageBubble>
                  )}
                </ChatMessage>
              );
            })}

            {loading &&
              messages.length > 0 &&
              messages[messages.length - 1].role === "user" && (
                <ChatSystemMessage>
                  <HStack gap={2} vAlign="center">
                    <Spinner size="sm" aria-label="Thinking" />
                    <Text type="supporting">
                      {statusText || "Thinking…"}
                    </Text>
                  </HStack>
                </ChatSystemMessage>
              )}
          </ChatMessageList>
        </ChatLayout>
        </VStack>
      </AppShell>

      {/* In-chat Upload Modal (with optional Master KB indexing + hideable progress) */}
      {isUploadOpen && activeWorkspace && (
        <Dialog
          isOpen={isUploadOpen}
          onOpenChange={(open) => {
            if (!open) setIsUploadOpen(false);
          }}
          width={560}
          padding={0}
          purpose="form"
        >
          <Layout
            header={
              <DialogHeader
                title="Upload documents"
                startContent={<UploadCloud size={16} aria-hidden="true" />}
                endContent={
                  <IconButton
                    label={
                      uploadMinimized ? "Expand upload" : "Minimize upload"
                    }
                    icon={<Minus size={16} />}
                    variant="ghost"
                    size="sm"
                    onClick={() => setUploadMinimized((v) => !v)}
                  />
                }
                onOpenChange={(open) => {
                  if (!open) setIsUploadOpen(false);
                }}
              />
            }
            content={
              <LayoutContent padding={4} isScrollable>
                {uploadMinimized ? (
                  <HStack hAlign="between" vAlign="center" gap={3}>
                    <HStack gap={2} vAlign="center">
                      <Spinner size="sm" aria-label="Indexing documents" />
                      <Text type="supporting">
                        Indexing documents in the background…
                      </Text>
                    </HStack>
                    <AstryxButton
                      label="Show progress"
                      variant="ghost"
                      size="sm"
                      onClick={() => setUploadMinimized(false)}
                    />
                  </HStack>
                ) : (
                  <VStack gap={4}>
                    <CheckboxInput
                      label="Also add to Master Knowledge Base"
                      description="Make these documents searchable from every workspace, not just this one."
                      value={uploadToMaster}
                      onChange={setUploadToMaster}
                    />
                    <DocumentDropzone
                      workspaceId={activeWorkspace.id}
                      indexToMaster={uploadToMaster}
                      onUploadSuccess={() => {
                        loadDocuments(activeWorkspace.id);
                      }}
                    />
                  </VStack>
                )}
              </LayoutContent>
            }
          />
        </Dialog>
      )}

      {/* Memory & Living Dossier Side Panel */}
      {activeWorkspace && (
        <MemoryInspector
          workspaceId={activeWorkspace.id}
          workspaceName={activeWorkspace.name}
          isOpen={isMemoryOpen}
          onClose={() => setIsMemoryOpen(false)}
          apiBase={API_BASE}
        />
      )}

      {/* Documents Drawer Side Panel */}
      {activeWorkspace && (
        <Drawer
          isOpen={isDocumentsOpen}
          onOpenChange={(open) => {
            if (!open) setIsDocumentsOpen(false);
          }}
          label="Workspace Knowledge"
          side="end"
          width={400}
          padding={0}
        >
          <Layout
            header={
              <DrawerHeader
                title="Workspace Knowledge"
                startContent={<Files size={16} aria-hidden="true" />}
                onOpenChange={(open) => {
                  if (!open) setIsDocumentsOpen(false);
                }}
              />
            }
            content={
              <LayoutContent padding={4} isScrollable>
                <VStack gap={5}>
                  <VStack gap={2}>
                    <Text type="supporting" weight="semibold">
                      Upload New Files
                    </Text>
                    <DocumentDropzone
                      workspaceId={activeWorkspace.id}
                      onUploadSuccess={() => loadDocuments(activeWorkspace.id)}
                    />
                  </VStack>
                  <DocumentList
                    documents={documents}
                    isLoading={isLoadingDocs}
                    onRefresh={() => loadDocuments(activeWorkspace.id)}
                    workspaceName={activeWorkspace.name}
                    apiBase={API_BASE}
                  />
                </VStack>
              </LayoutContent>
            }
          />
        </Drawer>
      )}

      {/* Unified Full Settings — rendered at the /settings route */}
      <SettingsModal
        isOpen={settingsOpen}
        initialTab={settingsTab || "models"}
        onClose={closeSettings}
        apiBase={API_BASE}
        workspaceId={activeWorkspace?.id ?? null}
        modelsStatus={modelsStatus}
        onModelsUpdated={(updated) => setModelsStatus(updated)}
      />

      {/* Backend Terminal Logs Side Panel */}
      <TerminalLogsDrawer
        isOpen={isLogsOpen}
        onClose={() => setIsLogsOpen(false)}
        apiBase={API_BASE}
      />

      {/* Citation Inspector Side Panel (Visual PDF Grounding & Split-Screen Canvas - TKT-017) */}
      <CitationInspector
        activeCitation={activeCitation}
        onClose={() => setActiveCitation(null)}
        apiBase={API_BASE}
      />

      {/* Workspace Create / Edit Modal */}
      <WorkspaceModal
        mode={workspaceModalMode || "create"}
        isOpen={workspaceModalMode !== null}
        onClose={() => setWorkspaceModalMode(null)}
        activeWorkspace={workspaceModalMode === "edit" ? activeWorkspace : null}
        onSave={handleSaveWorkspace}
        onDelete={handleDeleteWorkspace}
      />
    </>
  );
}

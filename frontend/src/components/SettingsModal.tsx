import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Brain,
  Cpu,
  Files,
  Globe,
  HardDrive,
  RefreshCw,
  Settings,
  Shield,
  Sparkles,
  Trash2,
} from "lucide-react";
import { ModelsStatus } from "./ModelSettingsPanel";
import LLMProvidersPanel from "./LLMProvidersPanel";
import DocumentList from "./DocumentList";
import DocumentDropzone from "./DocumentDropzone";
import { DocumentItem } from "../types";
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog";
import {
  Layout,
  LayoutContent,
  LayoutPanel,
} from "@astryxdesign/core/Layout";
import { HStack } from "@astryxdesign/core/HStack";
import { VStack } from "@astryxdesign/core/VStack";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Banner } from "@astryxdesign/core/Banner";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Selector } from "@astryxdesign/core/Selector";
import { Switch } from "@astryxdesign/core/Switch";
import { List, ListItem } from "@astryxdesign/core/List";
import { Grid } from "@astryxdesign/core/Grid";
import { Divider } from "@astryxdesign/core/Divider";
import { ProgressBar } from "@astryxdesign/core/ProgressBar";
import { Slider } from "@astryxdesign/core/Slider";
import { Code } from "@astryxdesign/core/Code";
import { Badge } from "@astryxdesign/core/Badge";
import { Spinner } from "@astryxdesign/core/Spinner";
import { AlertDialog } from "@astryxdesign/core/AlertDialog";

export type SettingsTab = "models" | "retrieval" | "memory" | "security" | "system" | "master";

interface FullSettings {
  llm_base_url: string;
  llm_model: string;
  llm_timeout: string;
  has_api_key: boolean;
  ollama_base_url: string;
  ollama_autodiscover: boolean;
  ollama_timeout: number;
  embedding_model: string;
  reranker_model: string;
  rerank_enabled: boolean;
  rerank_top_k: number;
  hf_offline: boolean;
  async_ingest: boolean;
  router_enabled: boolean;
  router_base_url: string;
  router_model: string;
  router_timeout: number;
  query_rewrite_enabled: boolean;
  hyde_enabled: boolean;
  web_search_enabled: boolean;
  web_search_confidence_threshold: number;
  searxng_base_url: string;
  auth_enabled: boolean;
  has_jwt_secret: boolean;
  compute_device: string;
  gpu_name?: string | null;
  database_type: string;
  qdrant_mode: string;
  qdrant_location: string;
  upload_dir: string;
  upload_file_count: number;
  upload_total_bytes: number;
}

interface HealthData {
  status: string;
  services: Record<string, string>;
}

interface ConnectorItem {
  id: number;
  name: string;
  query: string;
  status: string;
  last_synced_at?: string | null;
}

interface AuditItem {
  id: number;
  trace_id: string;
  event_type: string;
  status: string;
  summary: string;
  created_at?: string | null;
}

interface DreamStatus {
  total_memories: number;
  active_nodes: number;
  invalidated_nodes: number;
  total_edges: number;
  counts_by_type: Record<string, number>;
}

interface SettingsModalProps {
  isOpen: boolean;
  initialTab: SettingsTab;
  onClose: () => void;
  apiBase: string;
  workspaceId: number | null;
  modelsStatus: ModelsStatus | null;
  onModelsUpdated: (updated: ModelsStatus) => void;
}

const TABS: { id: SettingsTab; label: string; icon: any }[] = [
  { id: "models", label: "Models & Providers", icon: Cpu },
  { id: "master", label: "Master Knowledge", icon: Files },
  { id: "retrieval", label: "Retrieval & Search", icon: Globe },
  { id: "memory", label: "Memory & Dreaming", icon: Brain },
  { id: "security", label: "Security & Audit", icon: Shield },
  { id: "system", label: "System & Storage", icon: HardDrive },
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function SectionCard({
  title,
  description,
  icon: Icon,
  children,
  footer,
}: {
  title: string;
  description?: string;
  icon?: any;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <Card padding={4}>
      <VStack gap={4}>
        <HStack gap={2} vAlign="start">
          {Icon && <Icon size={18} aria-hidden="true" />}
          <VStack gap={0.5}>
            <Heading level={3}>{title}</Heading>
            {description && <Text type="supporting">{description}</Text>}
          </VStack>
        </HStack>
        <VStack gap={4}>{children}</VStack>
        {footer && (
          <>
            <Divider />
            <HStack gap={2} hAlign="end" wrap="wrap">
              {footer}
            </HStack>
          </>
        )}
      </VStack>
    </Card>
  );
}

function ToggleRow({
  checked,
  onChange,
  title,
  description,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  title: string;
  description: string;
}) {
  return (
    <Switch
      label={title}
      description={description}
      value={checked}
      onChange={onChange}
      labelPosition="start"
      labelSpacing="spread"
      width="100%"
    />
  );
}

function StatCard({ label, value }: { label: string; value: number }) {
  return (
    <Card variant="muted" padding={3}>
      <VStack gap={0.5}>
        <Text type="supporting">{label}</Text>
        <Text type="large" weight="semibold" hasTabularNumbers>
          {value}
        </Text>
      </VStack>
    </Card>
  );
}

export default function SettingsModal({
  isOpen,
  initialTab,
  onClose,
  apiBase,
  workspaceId,
  modelsStatus,
  onModelsUpdated,
}: SettingsModalProps) {
  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const [ollamaBaseUrl, setOllamaBaseUrl] = useState("http://localhost:11434");
  const [ollamaAutodiscover, setOllamaAutodiscover] = useState(true);
  const [ollamaTimeout, setOllamaTimeout] = useState(3);
  const [embModel, setEmbModel] = useState("BAAI/bge-small-en-v1.5");
  const [rrModel, setRrModel] = useState("cross-encoder/ettin-reranker-17m-v1");
  const [rerankEnabled, setRerankEnabled] = useState(false);
  const [rerankTopK, setRerankTopK] = useState(10);
  const [hfOffline, setHfOffline] = useState(true);
  const [asyncIngest, setAsyncIngest] = useState(false);
  const [routerEnabled, setRouterEnabled] = useState(false);
  const [routerBaseUrl, setRouterBaseUrl] = useState("http://127.0.0.1:8008");
  const [routerModel, setRouterModel] = useState("kev-latest");
  const [routerTimeout, setRouterTimeout] = useState(5);
  const [reindexing, setReindexing] = useState(false);
  const [reindexProgress, setReindexProgress] = useState<{ done: number; total: number } | null>(null);

  const [queryRewrite, setQueryRewrite] = useState(true);
  const [hydeEnabled, setHydeEnabled] = useState(false);
  const [webSearchEnabled, setWebSearchEnabled] = useState(true);
  const [webThreshold, setWebThreshold] = useState(0.25);
  const [searxngUrl, setSearxngUrl] = useState("http://localhost:8080");

  const [authEnabled, setAuthEnabled] = useState(false);
  const [hasJwtSecret, setHasJwtSecret] = useState(false);
  const [newJwtSecret, setNewJwtSecret] = useState("");

  const [systemInfo, setSystemInfo] = useState<FullSettings | null>(null);
  const [health, setHealth] = useState<HealthData | null>(null);
  const [connectors, setConnectors] = useState<ConnectorItem[]>([]);
  const [syncingId, setSyncingId] = useState<number | null>(null);
  const [dreamStatus, setDreamStatus] = useState<DreamStatus | null>(null);
  const [dreaming, setDreaming] = useState(false);
  const [auditLogs, setAuditLogs] = useState<AuditItem[]>([]);
  const [masterDocs, setMasterDocs] = useState<DocumentItem[]>([]);
  const [masterLoading, setMasterLoading] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);

  const loadMasterDocs = useCallback(async () => {
    setMasterLoading(true);
    try {
      const res = await fetch(`${apiBase}/documents?master=true`);
      if (res.ok) setMasterDocs(await res.json());
      else setMasterDocs([]);
    } catch {
      setMasterDocs([]);
    } finally {
      setMasterLoading(false);
    }
  }, [apiBase]);

  const deleteMasterDoc = async (doc: DocumentItem) => {
    try {
      await fetch(`${apiBase}/documents/${doc.id}`, { method: "DELETE" });
      setMasterDocs((prev) => prev.filter((d) => d.id !== doc.id));
      setFeedback({ type: "success", message: `Removed "${doc.name}" from the Master Knowledge Base.` });
    } catch {
      setFeedback({ type: "error", message: `Failed to delete "${doc.name}".` });
    }
  };

  useEffect(() => {
    if (isOpen && activeTab === "master") loadMasterDocs();
  }, [isOpen, activeTab, loadMasterDocs]);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setFeedback(null);
    }
  }, [isOpen, initialTab]);

  useEffect(() => {
    if (!feedback) return;
    const t = setTimeout(() => setFeedback(null), 4000);
    return () => clearTimeout(t);
  }, [feedback]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [sRes, hRes, cRes, aRes] = await Promise.all([
        fetch(`${apiBase}/settings`),
        fetch(`${apiBase}/health`),
        workspaceId ? fetch(`${apiBase}/connectors?workspace_id=${workspaceId}`) : Promise.resolve(null),
        fetch(`${apiBase}/audit-logs?limit=15`),
      ]);

      if (sRes.ok) {
        const s: FullSettings = await sRes.json();
        setSystemInfo(s);
        setOllamaBaseUrl(s.ollama_base_url || "http://localhost:11434");
        setOllamaAutodiscover(s.ollama_autodiscover);
        setOllamaTimeout(s.ollama_timeout);
        setEmbModel(s.embedding_model || "BAAI/bge-small-en-v1.5");
        setRrModel(s.reranker_model || "cross-encoder/ettin-reranker-17m-v1");
        setRerankEnabled(s.rerank_enabled);
        setRerankTopK(s.rerank_top_k);
        setHfOffline(s.hf_offline);
        setAsyncIngest(s.async_ingest);
        setRouterEnabled(s.router_enabled);
        setRouterBaseUrl(s.router_base_url || "http://127.0.0.1:8008");
        setRouterModel(s.router_model || "kev-latest");
        setRouterTimeout(s.router_timeout);
        setQueryRewrite(s.query_rewrite_enabled);
        setHydeEnabled(s.hyde_enabled);
        setWebSearchEnabled(s.web_search_enabled);
        setWebThreshold(s.web_search_confidence_threshold);
        setSearxngUrl(s.searxng_base_url || "http://localhost:8080");
        setAuthEnabled(s.auth_enabled);
        setHasJwtSecret(s.has_jwt_secret);
        setNewJwtSecret("");
      }
      if (hRes.ok) setHealth(await hRes.json());
      if (cRes && cRes.ok) setConnectors(await cRes.json());
      if (aRes.ok) {
        const data = await aRes.json();
        setAuditLogs(data.items || []);
      }
      if (workspaceId) {
        const dRes = await fetch(`${apiBase}/memory/dream/status?workspace_id=${workspaceId}`);
        if (dRes.ok) setDreamStatus(await dRes.json());
      }
    } catch {
      setFeedback({ type: "error", message: "Failed to load settings from backend." });
    } finally {
      setLoading(false);
    }
  }, [apiBase, workspaceId]);

  useEffect(() => {
    if (isOpen) loadAll();
  }, [isOpen, loadAll]);

  if (!isOpen) return null;

  const handleSaveSettings = async (patch: Record<string, any>, successMsg = "Settings saved and applied.") => {
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch(`${apiBase}/settings`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || `Failed with HTTP ${res.status}`);
      }
      const updated: FullSettings = await res.json();
      setSystemInfo(updated);
      setHasJwtSecret(updated.has_jwt_secret);
      setNewJwtSecret("");
      setFeedback({ type: "success", message: successMsg });

      const mRes = await fetch(`${apiBase}/chat/models`);
      if (mRes.ok) onModelsUpdated(await mRes.json());
    } catch (err: any) {
      setFeedback({ type: "error", message: err?.message || "Failed to save settings." });
    } finally {
      setSaving(false);
    }
  };

  const handleSyncConnector = async (id: number) => {
    setSyncingId(id);
    try {
      const res = await fetch(`${apiBase}/connectors/${id}/sync`, { method: "POST" });
      if (res.ok && workspaceId) {
        const cRes = await fetch(`${apiBase}/connectors?workspace_id=${workspaceId}`);
        if (cRes.ok) setConnectors(await cRes.json());
        setFeedback({ type: "success", message: "Connector sync completed." });
      }
    } catch {
      setFeedback({ type: "error", message: "Connector sync failed." });
    } finally {
      setSyncingId(null);
    }
  };

  const handleTriggerDream = async () => {
    if (!workspaceId) return;
    setDreaming(true);
    setFeedback(null);
    try {
      const res = await fetch(`${apiBase}/memory/dream?workspace_id=${workspaceId}`, { method: "POST" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const dRes = await fetch(`${apiBase}/memory/dream/status?workspace_id=${workspaceId}`);
      if (dRes.ok) setDreamStatus(await dRes.json());
      setFeedback({ type: "success", message: "NREM & REM memory consolidation completed." });
    } catch {
      setFeedback({ type: "error", message: "Failed to run memory dream cycle." });
    } finally {
      setDreaming(false);
    }
  };

  const handleReindexAll = async () => {
    setReindexing(true);
    setReindexProgress(null);
    setFeedback(null);
    try {
      const res = await fetch(`${apiBase}/settings/reindex-all`, { method: "POST" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      for (let i = 0; i < 600; i++) {
        await new Promise((r) => setTimeout(r, 1500));
        const s = await fetch(`${apiBase}/settings/reindex-status`);
        if (s.ok) {
          const st = await s.json();
          setReindexProgress({ done: st.done, total: st.total });
          if (!st.running) {
            setReindexing(false);
            setFeedback({ type: "success", message: `Reindexed ${st.done} document(s).` });
            return;
          }
        }
      }
      setReindexing(false);
      setFeedback({ type: "success", message: "Reindex still running in the background." });
    } catch {
      setReindexing(false);
      setFeedback({ type: "error", message: "Failed to start reindex." });
    }
  };

  const handleResetEverything = async () => {
    setResetting(true);
    setFeedback(null);
    try {
      const res = await fetch(`${apiBase}/settings/reset`, { method: "POST" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setFeedback({ type: "success", message: "Reset complete. Reloading…" });
      setTimeout(() => window.location.assign("/"), 800);
    } catch {
      setResetting(false);
      setConfirmReset(false);
      setFeedback({ type: "error", message: "Failed to reset. Please try again." });
    }
  };

  return (
    <>
      <Dialog
        isOpen={isOpen}
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
        variant="fullscreen"
        padding={0}
        purpose="info"
      >
        <Layout
          height="fill"
          style={{ minHeight: "100dvh" }}
          header={
            <DialogHeader
              title="Settings"
              subtitle="Configure YAR models, retrieval, and system"
              startContent={<Settings size={20} aria-hidden="true" />}
              onOpenChange={(open) => {
                if (!open) onClose();
              }}
            />
          }
          start={
            <LayoutPanel
              width={240}
              padding={2}
              hasDivider
              isScrollable
              role="navigation"
              label="Settings sections"
            >
              <VStack gap={3}>
                <Text type="supporting" weight="semibold">
                  Configuration
                </Text>
                <List density="balanced">
                  {TABS.map((tab) => {
                    const Icon = tab.icon;
                    return (
                      <ListItem
                        key={tab.id}
                        label={tab.label}
                        startContent={<Icon size={16} aria-hidden="true" />}
                        isSelected={activeTab === tab.id}
                        onClick={() => {
                          setActiveTab(tab.id);
                          setFeedback(null);
                        }}
                      />
                    );
                  })}
                </List>
              </VStack>
            </LayoutPanel>
          }
          content={
            <LayoutContent padding={4} isScrollable role="main">
              <VStack gap={4} maxWidth={1120} width="100%">
                {feedback && (
                  <Banner
                    status={feedback.type === "success" ? "success" : "error"}
                    title={feedback.message}
                    isDismissable
                    dismissLabel="Dismiss notification"
                    onDismiss={() => setFeedback(null)}
                    container="card"
                  />
                )}

                {loading && !systemInfo ? (
                  <VStack gap={4} padding={8} hAlign="center" aria-busy="true" aria-live="polite">
                    <Spinner size="md" />
                    <Text type="supporting">Loading settings…</Text>
                  </VStack>
                ) : (
                  <>
                    {activeTab === "models" && (
                      <VStack gap={6}>
                        <LLMProvidersPanel
                          apiBase={apiBase}
                          modelsStatus={modelsStatus}
                          onModelsUpdated={onModelsUpdated}
                        />

                        <SectionCard
                          icon={Cpu}
                          title="Embedding & Reranker Models"
                          description="Small, fast models by default. Changing the embedding model rebuilds the vector index — you'll need to reindex documents."
                          footer={
                            <Button
                              label="Save Models"
                              variant="primary"
                              isLoading={saving}
                              onClick={() =>
                                handleSaveSettings(
                                  { embedding_model: embModel, reranker_model: rrModel },
                                  "Model settings saved. Reindex documents if you changed the embedding model."
                                )
                              }
                            />
                          }
                        >
                          <TextInput
                            label="Embedding Model"
                            description="384-dim small models are fast but English-only (512 tokens). Use bge-m3 for multilingual / 8k context."
                            value={embModel}
                            onChange={setEmbModel}
                            placeholder="BAAI/bge-small-en-v1.5"
                          />
                          <TextInput
                            label="Reranker Model"
                            description="Cross-encoder used to re-rank retrieved candidates. Smaller = faster."
                            value={rrModel}
                            onChange={setRrModel}
                            placeholder="cross-encoder/ettin-reranker-17m-v1"
                          />
                        </SectionCard>

                        <SectionCard
                          icon={RefreshCw}
                          title="Reindex Documents"
                          description="Rebuild the vector index for every document. Required after changing the embedding model."
                          footer={
                            <Button
                              label={reindexing ? "Reindexing…" : "Reindex all"}
                              variant="primary"
                              icon={<RefreshCw size={14} />}
                              isLoading={reindexing}
                              onClick={handleReindexAll}
                            />
                          }
                        >
                          {reindexProgress && (
                            <ProgressBar
                              label="Reindex progress"
                              value={reindexProgress.done}
                              max={reindexProgress.total || 1}
                              hasValueLabel
                            />
                          )}
                          <Text type="supporting">
                            Changing the embedding model downloads it (if not cached) on save, then reindex here.
                          </Text>
                        </SectionCard>

                        <SectionCard
                          icon={Cpu}
                          title="Local Ollama Autodiscovery"
                          description="Probe a local Ollama daemon for installed models when no endpoint is active."
                          footer={
                            <Button
                              label="Save Ollama Settings"
                              variant="primary"
                              isLoading={saving}
                              onClick={() =>
                                handleSaveSettings(
                                  {
                                    ollama_base_url: ollamaBaseUrl,
                                    ollama_autodiscover: ollamaAutodiscover,
                                    ollama_timeout: ollamaTimeout,
                                  },
                                  "Ollama autodiscovery settings saved."
                                )
                              }
                            />
                          }
                        >
                          <ToggleRow
                            checked={ollamaAutodiscover}
                            onChange={setOllamaAutodiscover}
                            title="Probe local Ollama daemon"
                            description="Automatically discover installed models from the local daemon."
                          />
                          <Grid columns={{ minWidth: 220, max: 3 }} gap={3}>
                            <TextInput
                              label="Ollama Base URL"
                              value={ollamaBaseUrl}
                              onChange={setOllamaBaseUrl}
                              placeholder="http://localhost:11434"
                              inputMode="url"
                            />
                            <TextInput
                              label="Timeout (s)"
                              value={String(ollamaTimeout)}
                              onChange={(v) => setOllamaTimeout(Number(v))}
                              inputMode="decimal"
                            />
                          </Grid>
                        </SectionCard>
                      </VStack>
                    )}

                    {activeTab === "master" && (
                      <SectionCard
                        icon={Files}
                        title="Master Knowledge Base"
                        description="Documents here are shared across every workspace."
                      >
                        <Card variant="muted" padding={3}>
                          <HStack gap={2} vAlign="start">
                            <Files size={18} aria-hidden="true" />
                            <VStack gap={0.5}>
                              <Text type="body" weight="semibold">
                                {masterDocs.length} master document(s)
                              </Text>
                              <Text type="supporting">
                                Searchable from any workspace, in addition to that workspace’s own files. Upload below, or edit the extracted text of any document and reindex it.
                              </Text>
                            </VStack>
                          </HStack>
                        </Card>

                        {workspaceId != null && (
                          <VStack gap={2}>
                            <Text type="supporting" weight="semibold">
                              Add to Master Knowledge
                            </Text>
                            <DocumentDropzone
                              workspaceId={workspaceId}
                              indexToMaster
                              onUploadSuccess={loadMasterDocs}
                            />
                          </VStack>
                        )}

                        <DocumentList
                          documents={masterDocs}
                          isLoading={masterLoading}
                          onRefresh={loadMasterDocs}
                          workspaceName="Master Knowledge Base"
                          onDelete={deleteMasterDoc}
                          apiBase={apiBase}
                          editable
                        />
                      </SectionCard>
                    )}

                    {activeTab === "retrieval" && (
                      <SectionCard
                        icon={Globe}
                        title="Retrieval & Agentic Web Search"
                        description="Tune query rewriting, HyDE expansion, and automatic SearXNG fallback."
                        footer={
                          <Button
                            label="Save Retrieval"
                            variant="primary"
                            isLoading={saving}
                            onClick={() =>
                              handleSaveSettings({
                                query_rewrite_enabled: queryRewrite,
                                hyde_enabled: hydeEnabled,
                                web_search_enabled: webSearchEnabled,
                                web_search_confidence_threshold: webThreshold,
                                searxng_base_url: searxngUrl,
                                rerank_enabled: rerankEnabled,
                                rerank_top_k: rerankTopK,
                              })
                            }
                          />
                        }
                      >
                        <VStack gap={2}>
                          <ToggleRow
                            checked={queryRewrite}
                            onChange={setQueryRewrite}
                            title="Conversational Query Rewriting"
                            description="Resolves pronouns using the last 4 chat turns before vector search."
                          />
                          <ToggleRow
                            checked={hydeEnabled}
                            onChange={setHydeEnabled}
                            title="HyDE (Hypothetical Document Embeddings)"
                            description="Generates a synthetic passage to bridge vocabulary gaps (uses an extra LLM call)."
                          />
                          <ToggleRow
                            checked={webSearchEnabled}
                            onChange={setWebSearchEnabled}
                            title="Autonomous Web Search Fallback"
                            description="Queries SearXNG when local retrieval confidence falls below the threshold."
                          />
                          <ToggleRow
                            checked={rerankEnabled}
                            onChange={setRerankEnabled}
                            title="Cross-Encoder Reranking"
                            description="Re-rank retrieved candidates with the reranker model for higher precision (adds latency)."
                          />
                        </VStack>

                        <Grid columns={{ minWidth: 260, max: 2 }} gap={4}>
                          <Slider
                            label={`Web Fallback Threshold (${webThreshold.toFixed(2)})`}
                            value={webThreshold}
                            min={0}
                            max={1}
                            step={0.05}
                            formatValue={(v) => v.toFixed(2)}
                            valueDisplay="text"
                            onChange={(v: number | [number, number]) =>
                              setWebThreshold(Array.isArray(v) ? v[0] : v)
                            }
                          />
                          <TextInput
                            label="SearXNG Base URL"
                            value={searxngUrl}
                            onChange={setSearxngUrl}
                            inputMode="url"
                          />
                          <TextInput
                            label="Rerank Top-K (candidates)"
                            value={String(rerankTopK)}
                            onChange={(v) => setRerankTopK(Number(v))}
                            inputMode="numeric"
                          />
                        </Grid>

                        {connectors.length > 0 && (
                          <>
                            <Divider />
                            <VStack gap={2}>
                              <Heading level={4}>Workspace Web Connectors</Heading>
                              <List density="compact" hasDividers>
                                {connectors.map((c) => (
                                  <ListItem
                                    key={c.id}
                                    label={c.name}
                                    description={<Code>{c.query}</Code>}
                                    endContent={
                                      <Button
                                        label="Sync"
                                        variant="secondary"
                                        size="sm"
                                        icon={<RefreshCw size={12} />}
                                        isLoading={syncingId === c.id}
                                        onClick={() => handleSyncConnector(c.id)}
                                      />
                                    }
                                  />
                                ))}
                              </List>
                            </VStack>
                          </>
                        )}
                      </SectionCard>
                    )}

                    {activeTab === "memory" && (
                      <SectionCard
                        icon={Brain}
                        title="Cognitive Memory & Sleep Consolidation"
                        description="Inspect episodic/entity graph health and run NREM pruning + REM associative dreaming."
                      >
                        {dreamStatus ? (
                          <Grid columns={{ minWidth: 140, max: 4 }} gap={3}>
                            <StatCard label="Total Memories" value={dreamStatus.total_memories} />
                            <StatCard label="Active Nodes" value={dreamStatus.active_nodes} />
                            <StatCard label="Pruned Nodes" value={dreamStatus.invalidated_nodes} />
                            <StatCard label="Graph Edges" value={dreamStatus.total_edges} />
                          </Grid>
                        ) : (
                          <Text type="supporting">
                            Select a workspace to view memory metrics.
                          </Text>
                        )}

                        <Card variant="muted" padding={4}>
                          <HStack hAlign="between" vAlign="center" gap={4} wrap="wrap">
                            <VStack gap={0.5}>
                              <Text type="body" weight="semibold">
                                On-Demand Sleep Cycle (NREM + REM)
                              </Text>
                              <Text type="supporting">
                                Deduplicates noisy memories, resolves contradictions, and synthesizes cross-document dream insights.
                              </Text>
                            </VStack>
                            <Button
                              label="Run Dream Cycle"
                              variant="primary"
                              icon={<Sparkles size={14} />}
                              isLoading={dreaming}
                              isDisabled={!workspaceId}
                              onClick={handleTriggerDream}
                            />
                          </HStack>
                        </Card>
                      </SectionCard>
                    )}

                    {activeTab === "security" && (
                      <SectionCard
                        icon={Shield}
                        title="Authentication & Audit Trail"
                        description="Configure JWT authentication and review recent system audit events."
                      >
                        <Card variant="muted" padding={4}>
                          <VStack gap={4}>
                            <Switch
                              label="Require JWT Authentication"
                              description="AUTH_ENABLED gate for all protected routes."
                              value={authEnabled}
                              onChange={setAuthEnabled}
                              labelPosition="start"
                              labelSpacing="spread"
                              width="100%"
                            />

                            <HStack gap={2} vAlign="center">
                              <Text type="body">JWT Secret:</Text>
                              <Badge
                                label={hasJwtSecret ? "Configured" : "Not set"}
                                variant={hasJwtSecret ? "success" : "warning"}
                              />
                            </HStack>

                            <VStack gap={2}>
                              <TextInput
                                label="New JWT secret"
                                type="password"
                                value={newJwtSecret}
                                onChange={setNewJwtSecret}
                                placeholder="Set new JWT secret (leave blank to keep)"
                              />
                              <HStack gap={2} wrap="wrap">
                                <Button
                                  label="Generate Secret"
                                  variant="secondary"
                                  isDisabled={saving}
                                  onClick={() =>
                                    handleSaveSettings(
                                      { generate_jwt_secret: true },
                                      "Generated and saved new JWT secret."
                                    )
                                  }
                                />
                                <Button
                                  label="Save Auth"
                                  variant="primary"
                                  isDisabled={saving}
                                  onClick={() =>
                                    handleSaveSettings({
                                      auth_enabled: authEnabled,
                                      jwt_secret: newJwtSecret || undefined,
                                    })
                                  }
                                />
                              </HStack>
                            </VStack>
                          </VStack>
                        </Card>

                        <VStack gap={2}>
                          <Heading level={4}>Recent Audit Log (Last 15)</Heading>
                          {auditLogs.length === 0 ? (
                            <Text type="supporting">
                              No audit events recorded yet.
                            </Text>
                          ) : (
                            <List density="compact" hasDividers>
                              {auditLogs.map((log) => (
                                <ListItem
                                  key={log.id}
                                  label={log.summary}
                                  description={`${log.event_type} · trace:${log.trace_id.slice(0, 8)}`}
                                  endContent={
                                    <Badge
                                      label={log.status}
                                      variant={
                                        log.status === "success"
                                          ? "success"
                                          : "error"
                                      }
                                    />
                                  }
                                />
                              ))}
                            </List>
                          )}
                        </VStack>
                      </SectionCard>
                    )}

                    {activeTab === "system" && (
                      <VStack gap={6}>
                        {systemInfo && (
                          <SectionCard
                            icon={HardDrive}
                            title="System Health, Compute & Storage"
                            description="Live runtime diagnostics for compute device, databases, and uploaded files."
                          >
                            {health && (
                              <Grid columns={{ minWidth: 180, max: 3 }} gap={3}>
                                {Object.entries(health.services).map(
                                  ([svc, state]) => {
                                    const ok = state === "ok";
                                    return (
                                      <Card
                                        key={svc}
                                        variant="muted"
                                        padding={3}
                                      >
                                        <VStack gap={1}>
                                          <HStack
                                            hAlign="between"
                                            vAlign="center"
                                            gap={2}
                                          >
                                            <Text
                                              type="body"
                                              weight="medium"
                                              style={{
                                                textTransform: "capitalize",
                                              }}
                                            >
                                              {svc}
                                            </Text>
                                            <Badge
                                              label={ok ? "OK" : "OFFLINE"}
                                              variant={
                                                ok ? "success" : "warning"
                                              }
                                            />
                                          </HStack>
                                          {!ok && (
                                            <Text type="supporting">
                                              {state}
                                            </Text>
                                          )}
                                        </VStack>
                                      </Card>
                                    );
                                  }
                                )}
                              </Grid>
                            )}

                            <List density="compact" hasDividers>
                              <ListItem
                                label="Compute Device"
                                startContent={
                                  <Activity size={14} aria-hidden="true" />
                                }
                                endContent={
                                  <Code>
                                    {systemInfo.compute_device.toUpperCase()}
                                    {systemInfo.gpu_name
                                      ? ` (${systemInfo.gpu_name})`
                                      : ""}
                                  </Code>
                                }
                              />
                              <ListItem
                                label="Embedding / Reranker"
                                endContent={
                                  <Code>
                                    {systemInfo.embedding_model} ·{" "}
                                    {systemInfo.reranker_model}
                                  </Code>
                                }
                              />
                              <ListItem
                                label="Database"
                                endContent={
                                  <Code>
                                    {systemInfo.database_type.toUpperCase()}
                                  </Code>
                                }
                              />
                              <ListItem
                                label={`Qdrant (${systemInfo.qdrant_mode})`}
                                endContent={
                                  <Code>{systemInfo.qdrant_location}</Code>
                                }
                              />
                              <ListItem
                                label={`Uploads (${systemInfo.upload_file_count} files · ${formatBytes(systemInfo.upload_total_bytes)})`}
                                endContent={
                                  <Code>{systemInfo.upload_dir}</Code>
                                }
                              />
                            </List>
                          </SectionCard>
                        )}

                        <SectionCard
                          icon={Settings}
                          title="Advanced"
                          description="Low-level runtime toggles. Changes apply immediately (HF offline applies on next model load)."
                          footer={
                            <Button
                              label="Save Advanced"
                              variant="primary"
                              isLoading={saving}
                              onClick={() =>
                                handleSaveSettings(
                                  {
                                    hf_offline: hfOffline,
                                    async_ingest: asyncIngest,
                                    router_enabled: routerEnabled,
                                    router_base_url: routerBaseUrl,
                                    router_model: routerModel,
                                    router_timeout: routerTimeout,
                                  },
                                  "Advanced settings saved."
                                )
                              }
                            />
                          }
                        >
                          <VStack gap={2}>
                            <ToggleRow
                              checked={hfOffline}
                              onChange={setHfOffline}
                              title="Hugging Face offline mode"
                              description="Load embedding/reranker models from the local cache without contacting the hub."
                            />
                            <ToggleRow
                              checked={asyncIngest}
                              onChange={setAsyncIngest}
                              title="Asynchronous document ingestion"
                              description="Index uploads in the background instead of blocking the request."
                            />
                          </VStack>
                          <Divider />
                          <VStack gap={3}>
                            <ToggleRow
                              checked={routerEnabled}
                              onChange={setRouterEnabled}
                              title="Decision router"
                              description="Classify queries with a small local router model before retrieval."
                            />
                            <Grid columns={{ minWidth: 220, max: 2 }} gap={3}>
                              <TextInput
                                label="Router Base URL"
                                value={routerBaseUrl}
                                onChange={setRouterBaseUrl}
                                inputMode="url"
                              />
                              <TextInput
                                label="Router Model"
                                value={routerModel}
                                onChange={setRouterModel}
                              />
                              <TextInput
                                label="Router Timeout (s)"
                                value={String(routerTimeout)}
                                onChange={(v) =>
                                  setRouterTimeout(Number(v))
                                }
                                inputMode="decimal"
                              />
                            </Grid>
                          </VStack>
                        </SectionCard>

                        <SectionCard
                          icon={AlertTriangle}
                          title="Danger zone"
                          description="Permanently wipe all workspaces, documents, chats, memory, vectors, and uploaded files."
                          footer={
                            <Button
                              label="Reset everything"
                              variant="destructive"
                              icon={<Trash2 size={14} />}
                              onClick={() => setConfirmReset(true)}
                            />
                          }
                        >
                          <Banner
                            status="warning"
                            title="This cannot be undone."
                            description="The app will reload and you’ll need to re-add LLM endpoints and re-upload documents."
                            container="card"
                          />
                        </SectionCard>
                      </VStack>
                    )}
                  </>
                )}
              </VStack>
            </LayoutContent>
          }
        />
      </Dialog>

      <AlertDialog
        isOpen={confirmReset}
        onOpenChange={setConfirmReset}
        title="Reset everything?"
        description="Permanently wipe all workspaces, documents, chats, memory, vectors, and uploaded files. This cannot be undone."
        actionLabel="Yes, wipe everything"
        actionVariant="destructive"
        cancelLabel="Cancel"
        isActionLoading={resetting}
        onAction={handleResetEverything}
      />
    </>
  );
}

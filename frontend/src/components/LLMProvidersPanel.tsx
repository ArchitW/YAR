import { useCallback, useEffect, useState } from "react";
import {
  Check,
  Cpu,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import { LLMEndpoint } from "../types";
import { ModelsStatus } from "./ModelSettingsPanel";
import { Button } from "@astryxdesign/core/Button";
import { IconButton } from "@astryxdesign/core/IconButton";
import { HStack } from "@astryxdesign/core/HStack";
import { VStack } from "@astryxdesign/core/VStack";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { Banner } from "@astryxdesign/core/Banner";
import { Card } from "@astryxdesign/core/Card";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Selector } from "@astryxdesign/core/Selector";
import { Switch } from "@astryxdesign/core/Switch";
import { Grid } from "@astryxdesign/core/Grid";
import { Badge } from "@astryxdesign/core/Badge";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { Spinner } from "@astryxdesign/core/Spinner";
import { ScrollableArea } from "@astryxdesign/core/ScrollableArea";
import { List, ListItem } from "@astryxdesign/core/List";
import { AlertDialog } from "@astryxdesign/core/AlertDialog";

interface Props {
  apiBase: string;
  modelsStatus: ModelsStatus | null;
  onModelsUpdated: (updated: ModelsStatus) => void;
}

const PROVIDERS = [
  { id: "local", label: "Local (Ollama)", baseUrl: "http://localhost:11434/v1", defaultModel: "llama3.2" },
  { id: "openrouter", label: "OpenRouter", baseUrl: "https://openrouter.ai/api/v1", defaultModel: "openai/gpt-4o-mini" },
  { id: "gemini", label: "Google Gemini", baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai", defaultModel: "gemini-2.5-flash" },
  { id: "qwen", label: "Qwen (DashScope)", baseUrl: "https://dashscope-intl.aliyuncs.com/compatible-mode/v1", defaultModel: "qwen-plus" },
  { id: "openai", label: "OpenAI", baseUrl: "https://api.openai.com/v1", defaultModel: "gpt-4o-mini" },
  { id: "lmstudio", label: "LM Studio / vLLM", baseUrl: "http://localhost:1234/v1", defaultModel: "" },
  { id: "custom", label: "Custom Endpoint", baseUrl: "", defaultModel: "" },
];

type FormState = {
  id: number | null;
  name: string;
  base_url: string;
  model: string;
  api_key: string;
  timeout: string;
  enabled: boolean;
};

const emptyForm: FormState = { id: null, name: "", base_url: "", model: "", api_key: "", timeout: "60", enabled: true };

export default function LLMProvidersPanel({ apiBase, modelsStatus, onModelsUpdated }: Props) {
  const [endpoints, setEndpoints] = useState<LLMEndpoint[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [showKey, setShowKey] = useState(false);
  const [availableModels, setAvailableModels] = useState<string[]>([]);
  const [modelsLoading, setModelsLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<LLMEndpoint | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`${apiBase}/settings/llm-endpoints`);
      if (res.ok) setEndpoints(await res.json());
      else setEndpoints([]);
    } catch {
      setEndpoints([]);
    } finally {
      setLoading(false);
    }
  }, [apiBase]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!feedback) return;
    const t = setTimeout(() => setFeedback(null), 4000);
    return () => clearTimeout(t);
  }, [feedback]);

  const refreshModels = async () => {
    try {
      const mRes = await fetch(`${apiBase}/chat/models`);
      if (mRes.ok) onModelsUpdated(await mRes.json());
    } catch {
      // ignore
    }
  };

  const openAdd = () => {
    setForm(emptyForm);
    setShowKey(false);
    setAvailableModels([]);
    setShowForm(true);
    setFeedback(null);
  };

  const openEdit = (ep: LLMEndpoint) => {
    setForm({
      id: ep.id,
      name: ep.name,
      base_url: ep.base_url,
      model: ep.model,
      api_key: "",
      timeout: ep.timeout || "60",
      enabled: ep.enabled,
    });
    setShowKey(false);
    setAvailableModels([]);
    setShowForm(true);
    setFeedback(null);
    // Best-effort: public model lists (e.g. OpenRouter) load without a key.
    fetchModels(ep.base_url, "");
  };

  // Fetch the model list for a base URL via the backend test endpoint.
  const fetchModels = async (baseUrl: string, apiKey: string) => {
    const url = baseUrl.trim();
    if (!url) return;
    setModelsLoading(true);
    try {
      const res = await fetch(`${apiBase}/chat/models/test`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ base_url: url, model: "", api_key: apiKey.trim(), timeout: 8.0 }),
      });
      const data = await res.json();
      setAvailableModels(Array.isArray(data.models) ? data.models : []);
    } catch {
      setAvailableModels([]);
    } finally {
      setModelsLoading(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setFeedback(null);
    try {
      const res = await fetch(`${apiBase}/chat/models/test`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          base_url: form.base_url.trim(),
          model: form.model.trim(),
          api_key: form.api_key.trim(),
          timeout: 5.0,
        }),
      });
      const data = await res.json();
      setFeedback({
        type: data.ok ? "success" : "error",
        message: data.detail || (data.ok ? "Connection succeeded." : "Connection failed."),
      });
    } catch {
      setFeedback({ type: "error", message: "Could not reach backend to test connection." });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      const editing = form.id != null;
      const body: Record<string, any> = {
        name: form.name.trim(),
        base_url: form.base_url.trim(),
        model: form.model.trim(),
        timeout: form.timeout.trim() || "60",
        enabled: form.enabled,
      };
      if (form.api_key.trim() !== "") body.api_key = form.api_key.trim();

      const res = await fetch(
        editing ? `${apiBase}/settings/llm-endpoints/${form.id}` : `${apiBase}/settings/llm-endpoints`,
        {
          method: editing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || `Failed with HTTP ${res.status}`);
      }
      await load();
      await refreshModels();
      setShowForm(false);
      setForm(emptyForm);
      setFeedback({ type: "success", message: editing ? "Endpoint updated." : "Endpoint added." });
    } catch (err: any) {
      setFeedback({ type: "error", message: err?.message || "Failed to save endpoint." });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (ep: LLMEndpoint) => {
    setBusyId(ep.id);
    setFeedback(null);
    try {
      const res = await fetch(`${apiBase}/settings/llm-endpoints/${ep.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      await load();
      await refreshModels();
      setFeedback({ type: "success", message: `Deleted "${ep.name}".` });
    } catch {
      setFeedback({ type: "error", message: `Failed to delete "${ep.name}".` });
    } finally {
      setBusyId(null);
    }
  };

  const handleActivate = async (ep: LLMEndpoint) => {
    setBusyId(ep.id);
    setFeedback(null);
    try {
      const res = await fetch(`${apiBase}/settings/llm-endpoints/${ep.id}/activate`, { method: "POST" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      await load();
      await refreshModels();
      setFeedback({ type: "success", message: `"${ep.name}" is now the active model.` });
    } catch {
      setFeedback({ type: "error", message: `Failed to activate "${ep.name}".` });
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleEnabled = async (ep: LLMEndpoint) => {
    setBusyId(ep.id);
    try {
      const res = await fetch(`${apiBase}/settings/llm-endpoints/${ep.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: !ep.enabled }),
      });
      if (res.ok) {
        await load();
        await refreshModels();
      }
    } catch {
      // ignore
    } finally {
      setBusyId(null);
    }
  };

  const suggestions = Array.from(new Set(modelsStatus?.local_models || []));
  const filteredModels = (
    form.model.trim()
      ? availableModels.filter((m) => m.toLowerCase().includes(form.model.trim().toLowerCase()))
      : availableModels
  ).slice(0, 300);

  return (
    <VStack gap={4}>
      <HStack hAlign="between" vAlign="start" gap={3} wrap="wrap">
        <VStack gap={0.5}>
          <HStack gap={1} vAlign="center">
            <Cpu size={16} aria-hidden="true" />
            <Heading level={3}>LLM Endpoints</Heading>
          </HStack>
          <Text type="supporting">
            Register multiple providers, then pick which one to use from the top bar.
          </Text>
        </VStack>
        {!showForm && (
          <Button
            label="Add endpoint"
            variant="primary"
            icon={<Plus size={14} />}
            onClick={openAdd}
          />
        )}
      </HStack>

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

      {showForm && (
        <Card variant="muted" padding={4}>
          <VStack gap={4}>
            <HStack hAlign="between" vAlign="center">
              <Heading level={4}>
                {form.id != null ? "Edit endpoint" : "New endpoint"}
              </Heading>
              <IconButton
                label="Cancel"
                icon={<X size={16} />}
                variant="ghost"
                size="sm"
                onClick={() => setShowForm(false)}
              />
            </HStack>

            <Grid columns={{ minWidth: 240, max: 2 }} gap={3}>
              <Selector
                label="Provider preset"
                value={
                  PROVIDERS.find((p) => p.baseUrl === form.base_url)?.id ||
                  "custom"
                }
                options={PROVIDERS.map((p) => ({
                  value: p.id,
                  label: p.label,
                }))}
                onChange={(value) => {
                  const p = PROVIDERS.find((x) => x.id === value);
                  if (p && p.baseUrl) {
                    setForm((f) => ({
                      ...f,
                      base_url: p.baseUrl,
                      model: f.model || p.defaultModel,
                      name: f.name || (p.id === "custom" ? "" : p.label),
                    }));
                    setAvailableModels([]);
                    fetchModels(p.baseUrl, form.api_key);
                  }
                }}
              />
              <TextInput
                label="Display name"
                value={form.name}
                onChange={(v) => setForm((f) => ({ ...f, name: v }))}
                placeholder="e.g. Local Llama, OpenRouter"
              />
            </Grid>

            <TextInput
              label="Endpoint Base URL"
              value={form.base_url}
              onChange={(v) => setForm((f) => ({ ...f, base_url: v }))}
              placeholder="http://localhost:11434/v1"
              inputMode="url"
            />

            <VStack gap={2}>
              <HStack hAlign="between" vAlign="end" gap={2}>
                <TextInput
                  label="Model"
                  value={form.model}
                  onChange={(v) => setForm((f) => ({ ...f, model: v }))}
                  placeholder={
                    availableModels.length > 0
                      ? "Search or type a model…"
                      : "llama3.2"
                  }
                />
                <Button
                  label={modelsLoading ? "Loading…" : "Load models"}
                  variant="secondary"
                  size="sm"
                  icon={<RefreshCw size={12} />}
                  isLoading={modelsLoading}
                  isDisabled={!form.base_url.trim()}
                  onClick={() => fetchModels(form.base_url, form.api_key)}
                />
              </HStack>
              {suggestions.length > 0 && (
                <HStack gap={1} wrap="wrap">
                  {suggestions.map((m) => (
                    <Button
                      key={m}
                      label={m}
                      size="sm"
                      variant={form.model === m ? "primary" : "secondary"}
                      onClick={() => setForm((f) => ({ ...f, model: m }))}
                    />
                  ))}
                </HStack>
              )}
              {availableModels.length > 0 && (
                <VStack gap={1}>
                  <Text type="supporting">
                    Available models ({filteredModels.length})
                  </Text>
                  {filteredModels.length === 0 ? (
                    <Text type="supporting">
                      No models match “{form.model}”
                    </Text>
                  ) : (
                    <ScrollableArea label="Available models" height={160} axis="block">
                      <HStack gap={1} wrap="wrap" padding={1}>
                        {filteredModels.map((m) => (
                          <Button
                            key={m}
                            label={m}
                            size="sm"
                            variant={form.model === m ? "primary" : "secondary"}
                            onClick={() => setForm((f) => ({ ...f, model: m }))}
                          />
                        ))}
                      </HStack>
                    </ScrollableArea>
                  )}
                </VStack>
              )}
            </VStack>

            <Grid columns={{ minWidth: 240, max: 2 }} gap={3}>
              <HStack gap={2} vAlign="end">
                <TextInput
                  label={`API Key ${
                    form.id != null
                      ? "(leave blank to keep)"
                      : "(optional for local)"
                  }`}
                  type={showKey ? "text" : "password"}
                  value={form.api_key}
                  onChange={(v) => setForm((f) => ({ ...f, api_key: v }))}
                  placeholder="sk-..."
                />
                <IconButton
                  label={showKey ? "Hide API key" : "Show API key"}
                  icon={showKey ? <EyeOff size={16} /> : <Eye size={16} />}
                  variant="ghost"
                  onClick={() => setShowKey(!showKey)}
                />
              </HStack>
              <TextInput
                label="Request Timeout (seconds)"
                value={form.timeout}
                onChange={(v) => setForm((f) => ({ ...f, timeout: v }))}
                inputMode="numeric"
              />
            </Grid>

            <HStack gap={2} hAlign="end" wrap="wrap">
              <Button
                label="Test"
                variant="secondary"
                icon={<RefreshCw size={14} />}
                isLoading={testing}
                isDisabled={!form.base_url.trim()}
                onClick={handleTest}
              />
              <Button
                label="Cancel"
                variant="secondary"
                onClick={() => setShowForm(false)}
              />
              <Button
                label={form.id != null ? "Save changes" : "Add endpoint"}
                variant="primary"
                isLoading={saving}
                isDisabled={
                  !form.name.trim() ||
                  !form.base_url.trim() ||
                  !form.model.trim()
                }
                onClick={handleSave}
              />
            </HStack>
          </VStack>
        </Card>
      )}

      {loading ? (
        <VStack gap={2} padding={4} hAlign="center" aria-busy="true">
          <Spinner size="sm" />
          <Text type="supporting">Loading endpoints…</Text>
        </VStack>
      ) : endpoints.length === 0 ? (
        <EmptyState
          icon={<Cpu size={28} aria-hidden="true" />}
          title="No LLM endpoints yet"
          description="Add a local model or a hosted provider to get started."
          actions={
            !showForm ? (
              <Button
                label="Add endpoint"
                variant="primary"
                icon={<Plus size={14} />}
                onClick={openAdd}
              />
            ) : undefined
          }
        />
      ) : (
        <Card padding={0}>
          <List density="compact" hasDividers edge="flush">
            {endpoints.map((ep) => (
              <ListItem
                key={ep.id}
                label={
                  <HStack gap={1} vAlign="center" wrap="wrap">
                    <Text type="body" weight="semibold">
                      {ep.name}
                    </Text>
                    {ep.is_active && ep.enabled && (
                      <Badge label="Active" variant="info" />
                    )}
                    {!ep.enabled && <Badge label="Disabled" />}
                  </HStack>
                }
                description={
                  <Text type="supporting" style={{ wordBreak: "break-all" }}>
                    {ep.model} · {ep.base_url}
                  </Text>
                }
                startContent={<Cpu size={18} aria-hidden="true" />}
                endContent={
                  <HStack gap={1} vAlign="center">
                    {!ep.is_active && ep.enabled && (
                      <Button
                        label="Use"
                        variant="secondary"
                        size="sm"
                        icon={<Check size={12} />}
                        tooltip="Use this model"
                        isLoading={busyId === ep.id}
                        onClick={() => handleActivate(ep)}
                      />
                    )}
                    <Switch
                      label={
                        ep.enabled ? `Disable ${ep.name}` : `Enable ${ep.name}`
                      }
                      isLabelHidden
                      size="sm"
                      value={ep.enabled}
                      isDisabled={busyId === ep.id}
                      onChange={() => handleToggleEnabled(ep)}
                    />
                    <IconButton
                      label={`Edit ${ep.name}`}
                      icon={<Pencil size={14} />}
                      variant="ghost"
                      size="sm"
                      tooltip="Edit endpoint"
                      onClick={() => openEdit(ep)}
                    />
                    <IconButton
                      label={`Delete ${ep.name}`}
                      icon={<Trash2 size={14} />}
                      variant="ghost"
                      size="sm"
                      tooltip="Delete endpoint"
                      isDisabled={busyId === ep.id}
                      onClick={() => setDeleteTarget(ep)}
                    />
                  </HStack>
                }
              />
            ))}
          </List>
        </Card>
      )}

      <AlertDialog
        isOpen={!!deleteTarget}
        onOpenChange={(open) => {
          if (!open && busyId !== deleteTarget?.id) setDeleteTarget(null);
        }}
        title="Delete endpoint?"
        description={
          deleteTarget
            ? `"${deleteTarget.name}" (${deleteTarget.model}) will be removed from your configured endpoints. This cannot be undone.`
            : ""
        }
        actionLabel="Delete endpoint"
        actionVariant="destructive"
        cancelLabel="Cancel"
        isActionLoading={busyId === deleteTarget?.id}
        onAction={async () => {
          const ep = deleteTarget;
          if (!ep) return;
          await handleDelete(ep);
          setDeleteTarget(null);
        }}
      />
    </VStack>
  );
}

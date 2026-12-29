import { useEffect, useState } from "react";
import { Cpu, Eye, EyeOff, RefreshCw } from "lucide-react";
import { Drawer, DrawerHeader } from "@astryxdesign/core/Drawer";
import { Layout, LayoutContent } from "@astryxdesign/core/Layout";
import { HStack } from "@astryxdesign/core/HStack";
import { VStack } from "@astryxdesign/core/VStack";
import { Text } from "@astryxdesign/core/Text";
import { Button } from "@astryxdesign/core/Button";
import { IconButton } from "@astryxdesign/core/IconButton";
import { Banner } from "@astryxdesign/core/Banner";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Selector } from "@astryxdesign/core/Selector";

export interface ModelsStatus {
  configured_provider: string | null;
  configured_model: string | null;
  base_url: string | null;
  timeout: string;
  has_api_key: boolean;
  ollama_online: boolean;
  local_models: string[];
  providers?: {
    id: number;
    name: string;
    base_url: string;
    model: string;
    timeout: string;
    enabled: boolean;
    is_active: boolean;
    has_api_key: boolean;
  }[];
  active_provider_id?: number | null;
}

interface ModelSettingsPanelProps {
  isOpen: boolean;
  onClose: () => void;
  apiBase: string;
  modelsStatus: ModelsStatus | null;
  onSaved: (updated: ModelsStatus) => void;
}

const PROVIDERS = [
  {
    id: "local",
    label: "Local (Ollama)",
    baseUrl: "http://localhost:11434/v1",
    defaultModel: "llama3.2",
  },
  {
    id: "gemini",
    label: "Google Gemini",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    defaultModel: "gemini-2.5-flash",
  },
  {
    id: "qwen",
    label: "Qwen (DashScope)",
    baseUrl: "https://dashscope-intl.aliyuncs.com/compatible-mode/v1",
    defaultModel: "qwen-plus",
  },
  {
    id: "openai",
    label: "OpenAI",
    baseUrl: "https://api.openai.com/v1",
    defaultModel: "gpt-4o-mini",
  },
  {
    id: "lmstudio",
    label: "LM Studio / vLLM",
    baseUrl: "http://localhost:1234/v1",
    defaultModel: "",
  },
  {
    id: "custom",
    label: "Custom Endpoint",
    baseUrl: "",
    defaultModel: "",
  },
];

function detectProviderId(url: string): string {
  const normalized = url.trim().replace(/\/+$/, "");
  const match = PROVIDERS.find((p) => p.baseUrl && p.baseUrl === normalized);
  return match ? match.id : normalized ? "custom" : "local";
}

export default function ModelSettingsPanel({
  isOpen,
  onClose,
  apiBase,
  modelsStatus,
  onSaved,
}: ModelSettingsPanelProps) {
  const [providerId, setProviderId] = useState("local");
  const [baseUrl, setBaseUrl] = useState("");
  const [model, setModel] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [timeout, setTimeoutVal] = useState("60");
  const [showKey, setShowKey] = useState(false);

  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const [discoveredModels, setDiscoveredModels] = useState<string[]>([]);

  useEffect(() => {
    if (isOpen && modelsStatus) {
      const url = modelsStatus.base_url || "http://localhost:11434/v1";
      setProviderId(detectProviderId(url));
      setBaseUrl(url);
      setModel(modelsStatus.configured_model || "");
      setTimeoutVal(modelsStatus.timeout || "60");
      setApiKey("");
      setFeedback(null);
      setDiscoveredModels(modelsStatus.local_models || []);
    }
  }, [isOpen, modelsStatus]);

  const handleProviderChange = (nextId: string) => {
    setProviderId(nextId);
    setFeedback(null);
    const selected = PROVIDERS.find((p) => p.id === nextId);
    if (selected && selected.baseUrl) {
      setBaseUrl(selected.baseUrl);
      if (selected.defaultModel) {
        setModel(selected.defaultModel);
      }
    }
  };

  if (!isOpen) return null;

  const handleTest = async () => {
    setTesting(true);
    setFeedback(null);
    try {
      const res = await fetch(`${apiBase}/chat/models/test`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          base_url: baseUrl.trim(),
          model: model.trim(),
          api_key: apiKey.trim(),
          timeout: 5.0,
        }),
      });
      const data = await res.json();
      if (data.models && Array.isArray(data.models) && data.models.length > 0) {
        setDiscoveredModels(data.models);
      }
      setFeedback({
        type: data.ok ? "success" : "error",
        message: data.detail || (data.ok ? "Connection succeeded." : "Connection failed."),
      });
    } catch {
      setFeedback({
        type: "error",
        message: "Could not reach YAR backend to test endpoint.",
      });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const payload: Record<string, string> = {
        base_url: baseUrl.trim(),
        model: model.trim(),
        timeout: timeout.trim() || "60",
      };
      if (apiKey.trim() !== "") {
        payload.api_key = apiKey.trim();
      }
      const res = await fetch(`${apiBase}/chat/models/config`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || `Failed with HTTP ${res.status}`);
      }
      const updated: ModelsStatus = await res.json();
      onSaved(updated);
      setApiKey("");
      setFeedback({
        type: "success",
        message: "Endpoint configuration saved and applied.",
      });
    } catch (err: any) {
      setFeedback({
        type: "error",
        message: err?.message || "Failed to save configuration.",
      });
    } finally {
      setSaving(false);
    }
  };

  const allSuggestions = Array.from(
    new Set([...(modelsStatus?.local_models || []), ...discoveredModels])
  );

  return (
    <Drawer
      isOpen={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      label="Model & Provider Settings"
      side="end"
      width={420}
      purpose="form"
      padding={0}
    >
      <Layout
        header={
          <DrawerHeader
            title="Model & Provider Settings"
            startContent={<Cpu size={16} aria-hidden="true" />}
            onOpenChange={(open) => {
              if (!open) onClose();
            }}
          />
        }
        content={
          <LayoutContent padding={4}>
            <form onSubmit={handleSave}>
              <VStack gap={4}>
                <Text type="supporting">
                  Connect any OpenAI-compatible endpoint (Ollama, OpenAI,
                  vLLM, or LM Studio). Changes apply immediately without
                  restarting.
                </Text>

                <Selector
                  label="Provider"
                  value={providerId}
                  options={PROVIDERS.map((p) => ({
                    value: p.id,
                    label: p.label,
                  }))}
                  onChange={(value) => {
                    if (value) handleProviderChange(value);
                  }}
                />

                <TextInput
                  label="Endpoint Base URL"
                  value={baseUrl}
                  onChange={(val) => {
                    setBaseUrl(val);
                    setProviderId(detectProviderId(val));
                  }}
                  placeholder="http://localhost:11434/v1"
                  inputMode="url"
                />

                <VStack gap={2}>
                  <TextInput
                    label="Model Name"
                    value={model}
                    onChange={setModel}
                    placeholder="llama3.2"
                  />
                  {allSuggestions.length > 0 && (
                    <VStack gap={1}>
                      <Text type="supporting">Available models:</Text>
                      <HStack gap={1} wrap="wrap">
                        {allSuggestions.map((m) => (
                          <Button
                            key={m}
                            label={m}
                            size="sm"
                            variant={model === m ? "primary" : "secondary"}
                            onClick={() => setModel(m)}
                          />
                        ))}
                      </HStack>
                    </VStack>
                  )}
                </VStack>

                <HStack gap={2} vAlign="end">
                  <TextInput
                    label={`API Key ${
                      modelsStatus?.has_api_key
                        ? "(saved — leave blank to keep)"
                        : "(optional for local)"
                    }`}
                    type={showKey ? "text" : "password"}
                    value={apiKey}
                    onChange={setApiKey}
                    placeholder={
                      modelsStatus?.has_api_key ? "••••••••••••" : "sk-..."
                    }
                  />
                  <IconButton
                    label={showKey ? "Hide API key" : "Show API key"}
                    icon={
                      showKey ? <EyeOff size={16} /> : <Eye size={16} />
                    }
                    variant="ghost"
                    onClick={() => setShowKey(!showKey)}
                  />
                </HStack>

                <TextInput
                  label="Request Timeout (seconds)"
                  value={timeout}
                  onChange={setTimeoutVal}
                  inputMode="numeric"
                />

                {feedback && (
                  <Banner
                    status={feedback.type === "success" ? "success" : "error"}
                    title={feedback.message}
                    container="card"
                  />
                )}

                <HStack gap={2} wrap="wrap">
                  <Button
                    label="Test Connection"
                    variant="secondary"
                    icon={<RefreshCw size={14} />}
                    isLoading={testing}
                    isDisabled={!baseUrl.trim()}
                    onClick={handleTest}
                  />
                  <Button
                    label="Save & Apply"
                    type="submit"
                    variant="primary"
                    isLoading={saving}
                  />
                </HStack>
              </VStack>
            </form>
          </LayoutContent>
        }
      />
    </Drawer>
  );
}

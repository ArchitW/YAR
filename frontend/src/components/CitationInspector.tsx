import { useState } from "react";
import {
  ExternalLink,
  FileText,
  Globe,
  Maximize2,
  Minimize2,
  Crosshair,
  Layers,
} from "lucide-react";
import { Citation } from "../types";
import { Drawer, DrawerHeader } from "@astryxdesign/core/Drawer";
import { Layout, LayoutContent } from "@astryxdesign/core/Layout";
import { VStack } from "@astryxdesign/core/VStack";
import { HStack } from "@astryxdesign/core/HStack";
import { Grid } from "@astryxdesign/core/Grid";
import { Text } from "@astryxdesign/core/Text";
import { Badge } from "@astryxdesign/core/Badge";
import { Card } from "@astryxdesign/core/Card";
import { Button } from "@astryxdesign/core/Button";
import { IconButton } from "@astryxdesign/core/IconButton";
import { ScrollableArea } from "@astryxdesign/core/ScrollableArea";
import { Divider } from "@astryxdesign/core/Divider";
import { Code } from "@astryxdesign/core/Code";

interface CitationInspectorProps {
  activeCitation: Citation | null;
  onClose: () => void;
  apiBase?: string;
}

export default function CitationInspector({
  activeCitation,
  onClose,
  apiBase = "http://localhost:8000",
}: CitationInspectorProps) {
  const [isSplitView, setIsSplitView] = useState(true);

  if (!activeCitation) return null;

  const isPdf = Boolean(
    activeCitation.file_name?.toLowerCase().endsWith(".pdf") &&
    activeCitation.document_id
  );

  const hasBbox = Boolean(
    activeCitation.bbox &&
    activeCitation.bbox.length === 4
  );

  // Compute percentage coordinates for visual canvas overlay
  let leftPct = 10;
  let topPct = 15;
  let widthPct = 80;
  let heightPct = 12;

  if (hasBbox && activeCitation.bbox) {
    const pw = activeCitation.page_width || 612;
    const ph = activeCitation.page_height || 792;
    const [x0, y0, x1, y1] = activeCitation.bbox;

    leftPct = Math.max(0, Math.min(100, (x0 / pw) * 100));
    // PDF coordinate system origin is bottom-left; web is top-left
    const maxY = Math.max(y0, y1);
    topPct = Math.max(0, Math.min(100, ((ph - maxY) / ph) * 100));
    widthPct = Math.max(4, Math.min(100 - leftPct, (Math.abs(x1 - x0) / pw) * 100));
    heightPct = Math.max(3, Math.min(100 - topPct, (Math.abs(y1 - y0) / ph) * 100));
  }

  const pdfUrl = isPdf
    ? `${apiBase}/documents/${activeCitation.document_id}/file#page=${activeCitation.page_number || 1}&view=FitH`
    : "";

  return (
    <Drawer
      isOpen={!!activeCitation}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      label="Citation details"
      side="end"
      width={isPdf && isSplitView ? 840 : 420}
      padding={0}
    >
      <Layout
        header={
          <DrawerHeader
            title={`Citation [${activeCitation.index}]`}
            startContent={<FileText size={16} aria-hidden="true" />}
            endContent={
              <HStack gap={1} vAlign="center">
                {isPdf && (
                  <Button
                    label={isSplitView ? "Compact" : "Split Canvas"}
                    variant="ghost"
                    size="sm"
                    icon={
                      isSplitView ? (
                        <Minimize2 size={14} />
                      ) : (
                        <Maximize2 size={14} />
                      )
                    }
                    tooltip={
                      isSplitView
                        ? "Switch to compact view"
                        : "Switch to split canvas view"
                    }
                    onClick={() => setIsSplitView((prev) => !prev)}
                  />
                )}
                {isPdf && pdfUrl && (
                  <IconButton
                    label="Open PDF in new tab"
                    icon={<ExternalLink size={14} />}
                    variant="ghost"
                    size="sm"
                    tooltip="Open full PDF"
                    href={pdfUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  />
                )}
              </HStack>
            }
            onOpenChange={(open) => {
              if (!open) onClose();
            }}
          />
        }
        content={
          <LayoutContent padding={4} isScrollable>
            <VStack gap={4}>
              <HStack gap={2} vAlign="center" wrap="wrap">
                {isPdf && <Badge label="PDF" variant="info" />}
                {activeCitation.is_web && (
                  <Badge label="WEB" variant="success" />
                )}
                <Text type="supporting">
                  {activeCitation.file_name ||
                    activeCitation.title ||
                    "Unknown source"}
                </Text>
              </HStack>

              {/* PDF Split Canvas Mode */}
              {isPdf && isSplitView ? (
                <Grid columns={{ minWidth: 320, max: 2 }} gap={4}>
                  {/* Embedded Native PDF Viewer Frame */}
                  <VStack gap={2}>
                    <HStack
                      hAlign="between"
                      vAlign="center"
                      gap={2}
                      wrap="wrap"
                    >
                      <Text type="body" weight="semibold">
                        {activeCitation.file_name}
                      </Text>
                      <Text type="supporting" hasTabularNumbers>
                        Page {activeCitation.page_number || 1}
                      </Text>
                    </HStack>
                    <Card variant="muted" padding={0}>
                      <iframe
                        src={pdfUrl}
                        style={{
                          width: "100%",
                          height: 520,
                          border: 0,
                          borderRadius: "var(--radius-element)",
                        }}
                        title={`Original PDF: ${activeCitation.file_name}`}
                      />
                    </Card>
                  </VStack>

                  {/* Visual Grounding Overlay & Excerpt Panel */}
                  <VStack gap={4}>
                    {/* Visual Grounding Canvas Mini-Map */}
                    <VStack gap={2}>
                      <HStack
                        hAlign="between"
                        vAlign="center"
                        gap={2}
                        wrap="wrap"
                      >
                        <HStack gap={1} vAlign="center">
                          <Crosshair size={12} aria-hidden="true" />
                          <Text type="supporting" weight="semibold">
                            Visual Bounding-Box Grounding
                          </Text>
                        </HStack>
                        {activeCitation.page_number != null && (
                          <Badge label={`p.${activeCitation.page_number}`} />
                        )}
                      </HStack>

                      <Card variant="muted" padding={3}>
                        <VStack
                          gap={2}
                          style={{
                            position: "relative",
                            width: "100%",
                            aspectRatio: "8.5 / 11",
                            border: "2px dashed var(--color-border-emphasized)",
                            borderRadius: "var(--radius-element)",
                            overflow: "hidden",
                          }}
                        >
                          {/* Watermark / Sheet lines preview */}
                          <VStack
                            gap={2}
                            style={{ opacity: 0.25, pointerEvents: "none" }}
                          >
                            {["75%", "100%", "83%", "66%", "80%", "92%"].map(
                              (w, i) => (
                                <HStack
                                  key={i}
                                  style={{
                                    width: w,
                                    height: 6,
                                    background: "var(--color-border-emphasized)",
                                    borderRadius: "var(--radius-full)",
                                  }}
                                />
                              )
                            )}
                          </VStack>

                          {/* Bounding Box Highlight Overlay */}
                          <VStack
                            hAlign="center"
                            vAlign="center"
                            style={{
                              position: "absolute",
                              left: `${leftPct}%`,
                              top: `${topPct}%`,
                              width: `${widthPct}%`,
                              height: `${heightPct}%`,
                              border: "2px solid var(--color-warning)",
                              background: "var(--color-warning-muted)",
                              borderRadius: "var(--radius-element)",
                              pointerEvents: "none",
                            }}
                          >
                            <Badge
                              label={`[${activeCitation.index}] Grounded`}
                              variant="warning"
                            />
                          </VStack>

                          {/* Footer Coordinates Badge */}
                          <HStack
                            hAlign="between"
                            vAlign="center"
                            gap={2}
                            style={{ marginTop: "auto" }}
                          >
                            <Text type="supporting">
                              {hasBbox && activeCitation.bbox
                                ? `[${activeCitation.bbox.join(", ")}]`
                                : "Paragraph region"}
                            </Text>
                            <Text type="supporting" hasTabularNumbers>
                              {activeCitation.page_width || 612}×
                              {activeCitation.page_height || 792}pt
                            </Text>
                          </HStack>
                        </VStack>
                      </Card>
                    </VStack>

                    {/* Grounded Excerpt */}
                    <VStack gap={1.5}>
                      <Text type="supporting" weight="semibold">
                        Grounding Source Passage
                      </Text>
                      <Card variant="muted" padding={3}>
                        <ScrollableArea
                          label="Grounded excerpt"
                          height={220}
                          axis="block"
                        >
                          <Text
                            type="body"
                            style={{ whiteSpace: "pre-wrap" }}
                          >
                            {activeCitation.text ||
                              activeCitation.chunk_text ||
                              "No preview available"}
                          </Text>
                        </ScrollableArea>
                      </Card>
                    </VStack>

                    {/* Metadata details */}
                    <Card variant="muted" padding={3}>
                      <VStack gap={1.5}>
                        <HStack hAlign="between" gap={2}>
                          <Text type="supporting" weight="semibold">
                            Relevance
                          </Text>
                          <Text type="body" hasTabularNumbers>
                            {typeof activeCitation.score === "number"
                              ? activeCitation.score.toFixed(3)
                              : activeCitation.score ?? "—"}
                          </Text>
                        </HStack>
                        {activeCitation.section && (
                          <HStack hAlign="between" gap={2}>
                            <Text type="supporting" weight="semibold">
                              Section
                            </Text>
                            <Text type="body">
                              {activeCitation.section}
                            </Text>
                          </HStack>
                        )}
                        {activeCitation.chunk_index != null && (
                          <HStack hAlign="between" gap={2}>
                            <Text type="supporting" weight="semibold">
                              Chunk
                            </Text>
                            <Text type="body" hasTabularNumbers>
                              {activeCitation.chunk_index}
                              {activeCitation.total_chunks
                                ? ` / ${activeCitation.total_chunks}`
                                : ""}
                            </Text>
                          </HStack>
                        )}
                      </VStack>
                    </Card>
                  </VStack>
                </Grid>
              ) : (
                /* Standard / Compact View (for Non-PDF or Compact Mode) */
                <VStack gap={4}>
                  {/* Metadata Card */}
                  <Card variant="muted" padding={3}>
                    <VStack gap={3}>
                      <VStack gap={0.5}>
                        <Text type="supporting" weight="semibold">
                          Document
                        </Text>
                        <Text
                          type="body"
                          weight="medium"
                          style={{ wordBreak: "break-all" }}
                        >
                          {activeCitation.file_name ||
                            activeCitation.title ||
                            "Unknown source"}
                        </Text>
                      </VStack>

                      <Divider />

                      <Grid columns={{ minWidth: 140, max: 2 }} gap={2}>
                        {activeCitation.page_number != null && (
                          <VStack gap={0.5}>
                            <Text type="supporting" weight="semibold">
                              Page
                            </Text>
                            <Text type="body" hasTabularNumbers>
                              {activeCitation.page_number}
                            </Text>
                          </VStack>
                        )}

                        {activeCitation.section && (
                          <VStack gap={0.5}>
                            <Text type="supporting" weight="semibold">
                              Section
                            </Text>
                            <Text
                              type="body"
                              style={{ wordBreak: "break-all" }}
                            >
                              {activeCitation.section}
                            </Text>
                          </VStack>
                        )}

                        {activeCitation.chunk_index != null && (
                          <VStack gap={0.5}>
                            <Text type="supporting" weight="semibold">
                              Chunk Index
                            </Text>
                            <Text type="body" hasTabularNumbers>
                              {activeCitation.chunk_index}
                              {activeCitation.total_chunks
                                ? ` / ${activeCitation.total_chunks}`
                                : ""}
                            </Text>
                          </VStack>
                        )}

                        {activeCitation.score != null && (
                          <VStack gap={0.5}>
                            <Text type="supporting" weight="semibold">
                              Relevance Score
                            </Text>
                            <Text type="body" hasTabularNumbers>
                              {typeof activeCitation.score === "number"
                                ? activeCitation.score.toFixed(3)
                                : activeCitation.score}
                            </Text>
                          </VStack>
                        )}
                      </Grid>

                      {hasBbox && activeCitation.bbox && (
                        <>
                          <Divider />
                          <HStack hAlign="between" vAlign="center" gap={2}>
                            <HStack gap={1} vAlign="center">
                              <Crosshair size={12} aria-hidden="true" />
                              <Text type="supporting" weight="semibold">
                                BBox
                              </Text>
                            </HStack>
                            <Code>[{activeCitation.bbox.join(", ")}]</Code>
                          </HStack>
                        </>
                      )}

                      {activeCitation.url && (
                        <>
                          <Divider />
                          <Button
                            label="Open Web Source"
                            variant="secondary"
                            size="sm"
                            icon={<Globe size={14} />}
                            href={activeCitation.url}
                            target="_blank"
                            rel="noopener noreferrer"
                          />
                        </>
                      )}
                    </VStack>
                  </Card>

                  {/* Source Content Preview */}
                  <VStack gap={2}>
                    <HStack
                      hAlign="between"
                      vAlign="center"
                      gap={2}
                      wrap="wrap"
                    >
                      <Text type="supporting" weight="semibold">
                        Supporting Text Excerpt
                      </Text>
                      {isPdf && (
                        <Button
                          label="View on PDF Canvas"
                          variant="ghost"
                          size="sm"
                          icon={<Layers size={14} />}
                          onClick={() => setIsSplitView(true)}
                        />
                      )}
                    </HStack>
                    <Card variant="muted" padding={3}>
                      <ScrollableArea
                        label="Supporting text excerpt"
                        height={400}
                        axis="block"
                      >
                        <Text
                          type="body"
                          style={{ whiteSpace: "pre-wrap" }}
                        >
                          {activeCitation.text ||
                            activeCitation.chunk_text ||
                            "No preview text available"}
                        </Text>
                      </ScrollableArea>
                    </Card>
                  </VStack>
                </VStack>
              )}
            </VStack>
          </LayoutContent>
        }
      />
    </Drawer>
  );
}

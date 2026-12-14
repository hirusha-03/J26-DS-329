"use client";

import { useState } from "react";
import { Camera, Leaf, MapPin, Plus, Search } from "lucide-react";
import {
  Badge, Button, Card, PageHeader, Dialog, EmptyState, ErrorState, ErrorSummary, IconButton, Legend, List, ListRowButton,
  ListRowLink, OfflineNotice, ProgressBar, Section, Segmented, SelectField, Sheet, Skeleton, StatCard,
  StatusPill, StepProgress, SyncStatus, TextField, TextareaField, ToastProvider, useToast,
} from "@vanilla/ui";

// All sample data below is made up for the component review.
export default function Showcase() {
  return (
    <ToastProvider>
      <Content />
    </ToastProvider>
  );
}

function Content() {
  const toast = useToast();
  const [view, setView] = useState<"photo" | "heat">("heat");
  const [leaf, setLeaf] = useState<"healthy" | "yellowing" | "spots">("yellowing");
  const [sheet, setSheet] = useState(false);
  const [dialog, setDialog] = useState(false);

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-8 bg-canvas p-4 font-ui text-ink lg:p-8">
      <header className="flex flex-col gap-1">
        <p className="text-small font-semibold uppercase tracking-wider text-brand-600">@vanilla/ui · dev only</p>
        <h1 className="text-h1 font-bold text-brand-900">Component review</h1>
        <p className="text-body text-ink-muted">Check at 375px, with reduced motion and 200% text size.</p>
      </header>

      <Section title="Page header">
        <PageHeader eyebrow="Mon 14 Dec · Zone A round" title="Today" subtitle="12 of 20 plants done" status={<SyncStatus state="synced" onBrand />} />
        <PageHeader tone="plain" back={{ href: "#", label: "Back to Today" }} title="Log inspection" subtitle="A01-P014 · Zone A" status={<SyncStatus state="offline" pending={1} />} />
      </Section>

      <Section title="Buttons">
        <div className="flex flex-wrap gap-3">
          <Button size="lg" icon={<Plus />}>New inspection</Button>
          <Button variant="secondary">Save draft</Button>
          <Button variant="ghost">Cancel</Button>
          <Button variant="danger">Delete</Button>
          <Button loading>Saving</Button>
          <Button disabled>Disabled</Button>
          <IconButton label="Search plants" icon={<Search />} variant="secondary" />
        </div>
        <div className="flex flex-wrap gap-3 rounded-card bg-brand-800 p-4">
          <Button variant="on-brand" icon={<MapPin />}>Guide me</Button>
          <SyncStatus state="synced" onBrand lastSync="10:05" />
        </div>
      </Section>

      <Section title="Status">
        <div className="flex flex-wrap gap-2">
          <StatusPill tone="ok">Healthy</StatusPill>
          <StatusPill tone="warn">Leaf spot</StatusPill>
          <StatusPill tone="danger">Stem rot</StatusPill>
          <StatusPill tone="info">3 waiting to sync</StatusPill>
          <StatusPill tone="neutral" icon={<Leaf />}>Not inspected</StatusPill>
          <Badge tone="danger" label="3 hotspot checks">3</Badge>
        </div>
        <div className="flex flex-wrap gap-2">
          <SyncStatus state="synced" lastSync="10:05" />
          <SyncStatus state="pending" pending={3} />
          <SyncStatus state="syncing" />
          <SyncStatus state="offline" pending={2} />
        </div>
        <OfflineNotice pending={2} />
      </Section>

      <Section title="Form fields">
        <ErrorSummary errors={[{ id: "dev-height", message: "Vine height is required" }]} />
        <TextField id="dev-height" label="Vine height (cm)" numeric inputMode="decimal" required error="Enter the height in centimetres" />
        <TextField label="Plant ID" numeric hint="Printed on the post tag, e.g. A01-P001" defaultValue="A01-P014" />
        <SelectField label="Zone" defaultValue="A">
          <option value="A">Zone A</option>
          <option value="B">Zone B</option>
        </SelectField>
        <TextareaField label="Notes" hint="Anything the next inspector should know" />
        <Segmented
          label="Leaf condition"
          value={leaf}
          onChange={setLeaf}
          options={[{ value: "healthy", label: "Healthy" }, { value: "yellowing", label: "Yellowing" }, { value: "spots", label: "Spots" }]}
        />
        <Segmented label="Photo view" value={view} onChange={setView} options={[{ value: "photo", label: "Photo", icon: <Camera /> }, { value: "heat", label: "Heat map" }]} />
      </Section>

      <Section title="Cards and lists">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <StatCard label="Inspected today" value="12" note="of 20 in the round" />
          <StatCard label="To sync" value="3" valueClassName="text-info" />
          <StatCard label="Hotspot checks" value="2" valueClassName="text-danger" />
        </div>
        <List>
          <ListRowLink href="#" title={<span className="font-num">A01-P016</span>} subtitle="Last inspected 9 days ago" trailing={<span className="text-small text-ink-muted">15 m</span>} />
          <ListRowButton title={<span className="font-num">A01-P017</span>} subtitle="Leaf spot, recheck" trailing={<StatusPill tone="warn" size="sm">Leaf spot</StatusPill>} />
          <ListRowLink href="#" title="Inspection history" subtitle="12 today" />
        </List>
        <Card>
          <p className="text-body">Plain card for grouped content.</p>
        </Card>
      </Section>

      <Section title="Progress and legend">
        <StepProgress current={2} total={4} label="Leaves and stem" next="Growth" />
        <ProgressBar value={12} max={20} label="Round progress: 12 of 20 plants" />
        <Legend
          items={[
            { label: "Healthy", color: "var(--color-ok)", shape: "dot" },
            { label: "Needs care", color: "var(--color-map-b)", shape: "square" },
            { label: "Disease", color: "var(--color-danger)", shape: "diamond" },
            { label: "Hotspot", color: "var(--color-danger)", shape: "dashed-ring" },
          ]}
        />
      </Section>

      <Section title="Loading, empty, error">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-16" label="Loading plants" />
          <Skeleton className="h-16" />
        </div>
        <EmptyState title="No inspections yet" body="Inspections you save today appear here, even offline." action={<Button variant="secondary">Start an inspection</Button>} />
        <ErrorState title="Couldn't load plants" body="Check the connection and try again. Saved inspections are safe on this phone." action={<Button variant="secondary">Try again</Button>} />
      </Section>

      <Section title="Overlays and toasts">
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" onClick={() => setSheet(true)}>Open sheet</Button>
          <Button variant="secondary" onClick={() => setDialog(true)}>Open dialog</Button>
          <Button variant="secondary" onClick={() => toast({ message: "Inspection saved on this phone", tone: "ok" })}>Success toast</Button>
          <Button variant="secondary" onClick={() => toast({ message: "Plant removed", action: { label: "Undo", onClick: () => toast({ message: "Restored" }) } })}>Undo toast</Button>
          <Button variant="secondary" onClick={() => toast({ message: "Sync failed. Will retry.", tone: "danger" })}>Error toast</Button>
        </div>
      </Section>

      <Sheet
        open={sheet}
        onClose={() => setSheet(false)}
        title="Skip this plant?"
        description="It stays on tomorrow's list."
        footer={<><Button variant="secondary" onClick={() => setSheet(false)}>Cancel</Button><Button onClick={() => setSheet(false)}>Skip plant</Button></>}
      >
        <Segmented label="Reason" value={leaf} onChange={setLeaf} options={[{ value: "healthy", label: "Path blocked" }, { value: "yellowing", label: "Missing" }, { value: "spots", label: "No time" }]} />
      </Sheet>
      <Dialog
        open={dialog}
        onClose={() => setDialog(false)}
        title="Delete this submission?"
        description="This can't be undone."
        footer={<><Button variant="secondary" onClick={() => setDialog(false)}>Cancel</Button><Button variant="danger" onClick={() => setDialog(false)}>Delete</Button></>}
      />
    </div>
  );
}

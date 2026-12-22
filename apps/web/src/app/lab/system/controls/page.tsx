"use client";

import Link from "@/components/ui/link";
import { Filter, Plus, SlidersHorizontal } from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Toggle } from "@/components/ui/toggle";
import { DesignSwitch } from "@/lab/design-switch";

export default function ControlsSpecimen() {
  return (
    <main className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 text-sm sm:px-5">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link href="/lab" className="type-label text-muted-foreground hover:underline">
            Design lab
          </Link>
          <h1 className="type-page-title">Typography &amp; controls</h1>
        </div>
        <div className="flex items-center gap-4">
          <DesignSwitch />
          <ThemeToggle />
        </div>
      </header>

      <div className="grid gap-5 md:grid-cols-2 [&>*]:min-w-0">
        <section aria-labelledby="specimen-type" className="card-surface space-y-3 p-5">
          <h2 id="specimen-type" className="type-card-title">
            Type scale (Variant C §B)
          </h2>
          <div className="space-y-2">
            <p className="type-kpi-hero text-laurel">+10.57R</p>
            <div className="flex flex-wrap items-baseline gap-6">
              <span className="type-kpi">3.54</span>
              <span className="type-figure">91</span>
              <span className="type-price">1.08425</span>
            </div>
            <p className="type-body">
              Body copy at 14/20 keeps dense trading tables and forms calm without crowding.
            </p>
            <p className="type-label text-muted-foreground">
              Field label &amp; table heading (13/18 medium)
            </p>
          </div>
          <div className="card-well p-4">
            <div className="note-prose">
              <h2>Notebook section heading</h2>
              <p>Notebook prose reads at 16/26 inside a nested card-well with no competing border.</p>
            </div>
          </div>
        </section>

        <section aria-labelledby="specimen-buttons" className="card-surface space-y-4 p-5">
          <h2 id="specimen-buttons" className="type-card-title">
            Actions, toggles &amp; switches
          </h2>
          <div className="flex flex-wrap items-center gap-5">
            <Button data-testid="btn-primary">
              <Plus aria-hidden strokeWidth={1.75} /> Save grade
            </Button>
            <Button variant="secondary" data-testid="btn-secondary">
              Secondary
            </Button>
            <Button variant="outline" data-testid="btn-outline">
              Outline
            </Button>
            <Button variant="ghost" size="sm" data-testid="btn-toolbar">
              <Filter aria-hidden strokeWidth={1.75} /> Filters
            </Button>
            <Button variant="secondary" size="xs" data-testid="btn-grade">
              Met
            </Button>
            <Button variant="ghost" size="icon" aria-label="Action menu" data-testid="btn-icon">
              <SlidersHorizontal aria-hidden strokeWidth={1.75} />
            </Button>
            <Button variant="ghost" size="icon-sm" aria-label="Configure columns" data-testid="btn-icon-sm">
              <SlidersHorizontal aria-hidden strokeWidth={1.75} />
            </Button>
            <Button variant="ghost" size="icon-xs" aria-label="Compact action" data-testid="btn-icon-xs">
              <Filter aria-hidden strokeWidth={1.75} />
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-6 pt-1">
            <Toggle variant="outline" data-testid="toggle-default">
              Include BE
            </Toggle>
            <div className="flex min-h-11 items-center gap-2.5">
              <Switch id="specimen-switch" defaultChecked data-testid="switch-default" />
              <label htmlFor="specimen-switch" className="type-label cursor-pointer">
                Hide results while grading
              </label>
            </div>
            <div className="flex min-h-11 items-center gap-2.5">
              <Switch id="specimen-switch-sm" size="sm" data-testid="switch-sm" />
              <label htmlFor="specimen-switch-sm" className="type-label cursor-pointer">
                Compact switch
              </label>
            </div>
          </div>

          <Tabs defaultValue="discipline" className="pt-2">
            <TabsList variant="line" data-testid="tabs-line">
              <TabsTrigger value="discipline">Discipline</TabsTrigger>
              <TabsTrigger value="rules">Rules vs results</TabsTrigger>
              <TabsTrigger value="health">Health</TabsTrigger>
            </TabsList>
            <TabsContent value="discipline" className="pt-2 text-muted-foreground">
              Content tabs use 36px desktop height (44px touch) with a 2px primary underline and clean focus outline.
            </TabsContent>
            <TabsContent value="rules" className="pt-2 text-muted-foreground">
              Passed model and rule break quadrants stay aligned.
            </TabsContent>
            <TabsContent value="health" className="pt-2 text-muted-foreground">
              Six-axis score summary.
            </TabsContent>
          </Tabs>

          <Tabs defaultValue="r">
            <TabsList variant="default" data-testid="tabs-segmented">
              <TabsTrigger value="r">R</TabsTrigger>
              <TabsTrigger value="money">$</TabsTrigger>
              <TabsTrigger value="pct">%</TabsTrigger>
            </TabsList>
          </Tabs>
        </section>
      </div>

      <section aria-labelledby="specimen-fields" className="card-surface space-y-4 p-5">
        <h2 id="specimen-fields" className="type-card-title">
          Fields &amp; selects
        </h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="field-symbol" className="type-label text-muted-foreground">
              Instrument
            </label>
            <Input id="field-symbol" defaultValue="EUR/USD" data-testid="input-text" />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="field-risk" className="type-label text-muted-foreground">
              Risk per trade (%)
            </label>
            <Input
              id="field-risk"
              type="text"
              inputMode="decimal"
              defaultValue="1.00"
              data-testid="input-numeric"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="field-session" className="type-label text-muted-foreground">
              Session
            </label>
            <Select defaultValue="london">
              <SelectTrigger id="field-session" className="w-full" data-testid="select-default">
                <SelectValue placeholder="Choose session" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="london">London (07:00–10:00)</SelectItem>
                <SelectItem value="ny">New York (12:00–16:00)</SelectItem>
                <SelectItem value="asia">Asia (01:00–05:00)</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="field-notes" className="type-label text-muted-foreground">
            Execution review
          </label>
          <Textarea
            id="field-notes"
            placeholder="Wait for liquidity sweep before entry..."
            data-testid="textarea-default"
          />
        </div>
      </section>
    </main>
  );
}

"use client";

import { ChevronDown } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

const ACCOUNTS = [
  { value: "ftmo-100k", label: "FTMO 100k · Challenge" },
  { value: "all", label: "All accounts" },
];

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[140px_1fr] items-center gap-4">
      <p className="type-label text-muted-foreground">{label}</p>
      <div className="flex flex-wrap items-center gap-3">{children}</div>
    </div>
  );
}

export function PrimitivesDemo() {
  return (
    <div className="card-surface flex flex-col gap-5 p-5">
      <Row label="Buttons">
        <Button>Add trade</Button>
        <Button variant="secondary">Filters</Button>
        <Button variant="outline">Date range</Button>
        <Button variant="ghost">Cancel</Button>
        <Button variant="destructive">Delete trade</Button>
        <Button variant="outline" disabled>
          Disabled
        </Button>
      </Row>
      <Separator />
      <Row label="Input and select">
        <Input aria-label="Symbol" placeholder="Symbol" defaultValue="EUR/USD" className="w-40" />
        <Input aria-label="Stop loss" placeholder="Stop loss" className="w-40 font-mono" defaultValue="1.08525" />
        <Select defaultValue="ftmo-100k" items={ACCOUNTS}>
          <SelectTrigger aria-label="Account" className="w-56">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {ACCOUNTS.map((account) => (
              <SelectItem key={account.value} value={account.value}>
                {account.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Row>
      <Separator />
      <Row label="Choices">
        <label className="type-body flex items-center gap-2">
          <Checkbox defaultChecked /> Mark as reviewed
        </label>
        <label className="type-body flex items-center gap-2">
          <Switch defaultChecked /> Include missed trades
        </label>
        <ToggleGroup defaultValue={["r"]} aria-label="View mode" variant="outline">
          <ToggleGroupItem value="usd" aria-label="Dollars">
            $
          </ToggleGroupItem>
          <ToggleGroupItem value="pct" aria-label="Percent">
            %
          </ToggleGroupItem>
          <ToggleGroupItem value="r" aria-label="R multiple">
            R
          </ToggleGroupItem>
          <ToggleGroupItem value="pips" aria-label="Pips">
            pips
          </ToggleGroupItem>
        </ToggleGroup>
      </Row>
      <Separator />
      <Row label="Tabs">
        <Tabs defaultValue="stats" className="w-full max-w-md">
          <TabsList>
            <TabsTrigger value="stats">Stats</TabsTrigger>
            <TabsTrigger value="strategy">Strategy</TabsTrigger>
            <TabsTrigger value="executions">Executions</TabsTrigger>
            <TabsTrigger value="attachments">Attachments</TabsTrigger>
          </TabsList>
          <TabsContent value="stats" className="type-body text-muted-foreground">
            Net R, side, lots, pips, commissions.
          </TabsContent>
          <TabsContent value="strategy" className="type-body text-muted-foreground">
            Model, rubric stars, automatic fails, rule checklist.
          </TabsContent>
          <TabsContent value="executions" className="type-body text-muted-foreground">
            Every fill with time, price and lots.
          </TabsContent>
          <TabsContent value="attachments" className="type-body text-muted-foreground">
            Screenshots for this trade.
          </TabsContent>
        </Tabs>
      </Row>
      <Separator />
      <Row label="Overlays">
        <Tooltip>
          <TooltipTrigger render={<Button variant="outline" />}>Tooltip</TooltipTrigger>
          <TooltipContent>London sweeps the pullback side of Asia; M1 CHoCH in London</TooltipContent>
        </Tooltip>
        <Popover>
          <PopoverTrigger render={<Button variant="outline" />}>Popover</PopoverTrigger>
          <PopoverContent className="type-body w-64">
            Filters apply to every page and show as removable chips.
          </PopoverContent>
        </Popover>
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="outline" />}>
            Menu <ChevronDown aria-hidden strokeWidth={1.5} />
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem>Open trade</DropdownMenuItem>
            <DropdownMenuItem>Mark as reviewed</DropdownMenuItem>
            <DropdownMenuItem>Add tag</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Dialog>
          <DialogTrigger render={<Button variant="outline" />}>Dialog</DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Undo this import?</DialogTitle>
              <DialogDescription>12 trades from this file will be removed. Notes and reviews stay.</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <DialogClose render={<Button variant="ghost" />}>Keep import</DialogClose>
              <DialogClose render={<Button />}>Undo import</DialogClose>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </Row>
      <Separator />
      <Row label="Badges and loading">
        <Badge variant="secondary">slq london sweep asia</Badge>
        <Badge variant="outline">8 - 9am</Badge>
        <Skeleton className="h-6 w-24" />
        <Skeleton className="h-6 w-40" />
      </Row>
    </div>
  );
}

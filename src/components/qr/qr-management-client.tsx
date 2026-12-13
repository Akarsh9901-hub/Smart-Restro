"use client";

import { useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import {
  Ban,
  CheckCircle2,
  Copy,
  Download,
  Edit,
  Eye,
  Grid2x2Plus,
  Loader2,
  Plus,
  Power,
  Printer,
  QrCode,
  RefreshCw,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import type { BranchRecord } from "@/types/database";
import type { TableWithQr } from "@/types/qr";
import { QrPrintSheet } from "@/components/qr/qr-print-sheet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface QrManagementClientProps {
  initialTables: TableWithQr[];
  branches: BranchRecord[];
  restaurantName: string;
  logoUrl: string | null;
  uniqueSessionsCount: number;
  canManage: boolean;
}

export function QrManagementClient({
  initialTables,
  branches,
  restaurantName,
  logoUrl,
  uniqueSessionsCount,
  canManage,
}: QrManagementClientProps) {
  const [tables, setTables] = useState<TableWithQr[]>(initialTables);
  const [selectedBranchId, setSelectedBranchId] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Dialogs
  const [addOpen, setAddOpen] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [editTable, setEditTable] = useState<TableWithQr | null>(null);
  const [previewTable, setPreviewTable] = useState<TableWithQr | null>(null);
  const [previewQrUrl, setPreviewQrUrl] = useState<string>("");
  const [printOpen, setPrintOpen] = useState(false);

  // Single Table Form
  const [formBranchId, setFormBranchId] = useState(branches[0]?.id ?? "");
  const [tableNumber, setTableNumber] = useState("");
  const [tableName, setTableName] = useState("");
  const [capacity, setCapacity] = useState("4");
  const [section, setSection] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Bulk Table Form
  const [bulkBranchId, setBulkBranchId] = useState(branches[0]?.id ?? "");
  const [bulkPrefix, setBulkPrefix] = useState("Table ");
  const [bulkStart, setBulkStart] = useState("1");
  const [bulkCount, setBulkCount] = useState("5");
  const [bulkCapacity, setBulkCapacity] = useState("4");
  const [bulkSection, setBulkSection] = useState("");

  const branchNameMap = useMemo(
    () => new Map(branches.map((b) => [b.id, b.name])),
    [branches]
  );

  const branchTables = useMemo(() => {
    if (selectedBranchId === "all") return tables;
    return tables.filter((t) => t.branch_id === selectedBranchId);
  }, [tables, selectedBranchId]);

  const summary = useMemo(() => {
    let activeQrs = 0;
    let disabledQrs = 0;
    let totalScans = 0;

    for (const t of branchTables) {
      if (t.qr_code) {
        totalScans += t.qr_code.scan_count ?? 0;
        if (t.qr_code.status === "active" && t.qr_code.is_active) {
          activeQrs += 1;
        } else if (t.qr_code.status === "disabled") {
          disabledQrs += 1;
        }
      }
    }

    return {
      totalTables: branchTables.length,
      activeQrs,
      disabledQrs,
      totalScans,
    };
  }, [branchTables]);

  const filteredTables = useMemo(() => {
    const q = search.trim().toLowerCase();
    return branchTables.filter((t) => {
      if (q) {
        const matchesNum = t.table_number.toLowerCase().includes(q);
        const matchesName = (t.table_name ?? "").toLowerCase().includes(q);
        const matchesSec = (t.section ?? "").toLowerCase().includes(q);
        if (!matchesNum && !matchesName && !matchesSec) return false;
      }
      if (statusFilter === "active") {
        return t.qr_code?.status === "active" && t.qr_code.is_active;
      }
      if (statusFilter === "disabled") {
        return t.qr_code?.status === "disabled";
      }
      if (statusFilter === "no_qr") {
        return !t.qr_code;
      }
      return true;
    });
  }, [branchTables, search, statusFilter]);

  useEffect(() => {
    if (!previewTable?.qr_code) return;
    let cancelled = false;
    const url = `${window.location.origin}/q/${previewTable.qr_code.code_token}`;
    QRCode.toDataURL(url, {
      width: 512,
      margin: 2,
      errorCorrectionLevel: "H",
    }).then((dataUrl) => {
      if (!cancelled) setPreviewQrUrl(dataUrl);
    });
    return () => {
      cancelled = true;
    };
  }, [previewTable]);

  async function handleDownloadPng(table: TableWithQr) {
    if (!table.qr_code) return;
    const url = `${window.location.origin}/q/${table.qr_code.code_token}`;
    const dataUrl = await QRCode.toDataURL(url, {
      width: 1024,
      margin: 2,
      errorCorrectionLevel: "H",
    });
    const link = document.createElement("a");
    link.href = dataUrl;
    link.download = `${table.table_number.replace(/\s+/g, "-").toLowerCase()}-qr.png`;
    link.click();
  }

  async function handleBulkDownloadPng() {
    const targetTables =
      selectedIds.size > 0
        ? filteredTables.filter((t) => selectedIds.has(t.id) && t.qr_code)
        : filteredTables.filter((t) => t.qr_code);

    if (targetTables.length === 0) {
      toast.error("No QR codes selected or available for download.");
      return;
    }

    for (const table of targetTables) {
      await handleDownloadPng(table);
    }
    toast.success(`Downloaded ${targetTables.length} QR PNG file(s).`);
  }

  async function handleCreateTable(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/qr/tables", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branchId: formBranchId,
          tableNumber: tableNumber.trim(),
          tableName: tableName.trim() || null,
          capacity: Number(capacity) || 4,
          section: section.trim() || null,
          generateQr: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create table");

      setTables((prev) => [...prev, data.table]);
      setAddOpen(false);
      setTableNumber("");
      setTableName("");
      setSection("");
      toast.success(`Created ${data.table.table_number} with unique QR code`);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to create table"
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleBulkCreate(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/qr/tables", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branchId: bulkBranchId,
          prefix: bulkPrefix,
          startNumber: Number(bulkStart) || 1,
          count: Number(bulkCount) || 1,
          padDigits: 2,
          capacity: Number(bulkCapacity) || 4,
          section: bulkSection.trim() || null,
          generateQr: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Bulk creation failed");

      setTables((prev) => [...prev, ...(data.tables ?? [])]);
      setBulkOpen(false);
      toast.success(`Created ${data.tables?.length ?? 0} tables with QR codes`);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Bulk creation failed"
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleEditTable(e: React.FormEvent) {
    e.preventDefault();
    if (!editTable) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/qr/tables/${editTable.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branchId: formBranchId,
          tableNumber: tableNumber.trim(),
          tableName: tableName.trim() || null,
          capacity: Number(capacity) || 4,
          section: section.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update table");

      setTables((prev) =>
        prev.map((t) => (t.id === editTable.id ? data.table : t))
      );
      setEditTable(null);
      toast.success("Table updated");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to update table"
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleTableActive(table: TableWithQr) {
    try {
      const res = await fetch(`/api/qr/tables/${table.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !table.is_active }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Update failed");

      setTables((prev) =>
        prev.map((t) => (t.id === table.id ? data.table : t))
      );
      toast.success(
        data.table.is_active ? "Table activated" : "Table deactivated"
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Update failed");
    }
  }

  async function handleGenerateQrForTable(table: TableWithQr) {
    try {
      const res = await fetch(`/api/qr/tables/${table.id}`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to generate QR");

      setTables((prev) =>
        prev.map((t) => (t.id === table.id ? data.table : t))
      );
      toast.success(`Generated new QR code for ${table.table_number}`);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to generate QR"
      );
    }
  }

  async function handleQrAction(
    table: TableWithQr,
    action: "activate" | "disable" | "revoke" | "regenerate"
  ) {
    if (!table.qr_code) return;
    try {
      const res = await fetch(
        `/api/qr/codes/${table.qr_code.id}/action`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "QR action failed");

      const updatedQr = action === "revoke" ? null : data.qrCode;
      setTables((prev) =>
        prev.map((t) =>
          t.id === table.id ? { ...t, qr_code: updatedQr } : t
        )
      );
      if (previewTable?.id === table.id) {
        setPreviewTable(
          updatedQr ? { ...table, qr_code: updatedQr } : null
        );
      }

      toast.success(
        action === "regenerate"
          ? "QR regenerated! Previous token is permanently revoked."
          : `QR code ${action}d.`
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "QR action failed");
    }
  }

  const tablesForPrint = useMemo(() => {
    if (selectedIds.size > 0) {
      return filteredTables.filter((t) => selectedIds.has(t.id));
    }
    return filteredTables;
  }, [filteredTables, selectedIds]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            QR Code Management
          </h1>
          <p className="text-sm text-muted-foreground">
            Create restaurant tables, generate secure QR tokens, print table
            cards, and track scan analytics.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={selectedBranchId}
            onValueChange={(v) => {
              if (v) setSelectedBranchId(v);
            }}
          >
            <SelectTrigger className="w-[180px]">
              <SelectValue placeholder="All Branches" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Branches</SelectItem>
              {branches.map((b) => (
                <SelectItem key={b.id} value={b.id}>
                  {b.name} ({b.code})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleBulkDownloadPng}
          >
            <Download className="mr-1.5 size-4" />
            Download PNGs
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setPrintOpen(true)}
          >
            <Printer className="mr-1.5 size-4" />
            Print QR Cards
          </Button>

          {canManage && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setBulkBranchId(
                    selectedBranchId !== "all"
                      ? selectedBranchId
                      : branches[0]?.id ?? ""
                  );
                  setBulkOpen(true);
                }}
              >
                <Grid2x2Plus className="mr-1.5 size-4" />
                Bulk Create
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setFormBranchId(
                    selectedBranchId !== "all"
                      ? selectedBranchId
                      : branches[0]?.id ?? ""
                  );
                  setTableNumber("");
                  setTableName("");
                  setCapacity("4");
                  setSection("");
                  setAddOpen(true);
                }}
              >
                <Plus className="mr-1.5 size-4" />
                Add Table
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Tables</CardDescription>
            <CardTitle className="text-2xl">{summary.totalTables}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Active QR Codes</CardDescription>
            <CardTitle className="text-2xl text-emerald-600">
              {summary.activeQrs}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Disabled QR Codes</CardDescription>
            <CardTitle className="text-2xl text-amber-600">
              {summary.disabledQrs}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Scans</CardDescription>
            <CardTitle className="text-2xl">{summary.totalScans}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {uniqueSessionsCount} unique scan session(s)
          </CardContent>
        </Card>
      </div>

      {/* Table Grid */}
      <Card>
        <CardHeader className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <CardTitle className="flex items-center gap-2 text-base">
              <QrCode className="size-4" />
              Tables &amp; QR Codes ({filteredTables.length})
            </CardTitle>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search tables..."
                  className="w-48 pl-9"
                />
              </div>
              <Select
                value={statusFilter}
                onValueChange={(v) => {
                  if (v) setStatusFilter(v);
                }}
              >
                <SelectTrigger className="w-36">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="active">Active QR</SelectItem>
                  <SelectItem value="disabled">Disabled QR</SelectItem>
                  <SelectItem value="no_qr">No QR</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {filteredTables.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-lg border border-dashed py-12 text-center">
              <QrCode className="mb-3 size-8 text-muted-foreground" />
              <p className="text-sm font-medium">No tables found</p>
              <p className="mt-1 max-w-md text-xs text-muted-foreground">
                Add a single table or bulk-create tables to automatically
                generate secure dining QR codes.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-10">
                      <Checkbox
                        checked={
                          filteredTables.length > 0 &&
                          selectedIds.size === filteredTables.length
                        }
                        onCheckedChange={(checked) => {
                          if (checked) {
                            setSelectedIds(
                              new Set(filteredTables.map((t) => t.id))
                            );
                          } else {
                            setSelectedIds(new Set());
                          }
                        }}
                      />
                    </TableHead>
                    <TableHead>Table</TableHead>
                    <TableHead>Branch</TableHead>
                    <TableHead>QR Status</TableHead>
                    <TableHead>Scans</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredTables.map((table) => (
                    <TableRow key={table.id}>
                      <TableCell>
                        <Checkbox
                          checked={selectedIds.has(table.id)}
                          onCheckedChange={(checked) => {
                            setSelectedIds((prev) => {
                              const next = new Set(prev);
                              if (checked) next.add(table.id);
                              else next.delete(table.id);
                              return next;
                            });
                          }}
                        />
                      </TableCell>
                      <TableCell>
                        <div className="font-medium">
                          {table.table_number}
                          {!table.is_active && (
                            <Badge variant="destructive" className="ml-2 text-[10px]">
                              Table Inactive
                            </Badge>
                          )}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {[
                            table.table_name,
                            `${table.capacity} seats`,
                            table.section,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </div>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {branchNameMap.get(table.branch_id) || "—"}
                      </TableCell>
                      <TableCell>
                        {table.qr_code ? (
                          <Badge
                            variant={
                              table.qr_code.status === "active"
                                ? "secondary"
                                : "destructive"
                            }
                            className="capitalize"
                          >
                            {table.qr_code.status}
                          </Badge>
                        ) : (
                          <Badge variant="outline">Not Generated</Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-sm font-medium">
                        {table.qr_code?.scan_count ?? 0}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          {table.qr_code ? (
                            <>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                onClick={() => setPreviewTable(table)}
                                aria-label="Preview QR"
                              >
                                <Eye className="size-4" />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                onClick={() => handleDownloadPng(table)}
                                aria-label="Download QR PNG"
                              >
                                <Download className="size-4" />
                              </Button>
                            </>
                          ) : (
                            canManage && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => handleGenerateQrForTable(table)}
                              >
                                Generate QR
                              </Button>
                            )
                          )}
                          {canManage && (
                            <>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                onClick={() => {
                                  setEditTable(table);
                                  setFormBranchId(table.branch_id);
                                  setTableNumber(table.table_number);
                                  setTableName(table.table_name ?? "");
                                  setCapacity(String(table.capacity));
                                  setSection(table.section ?? "");
                                }}
                                aria-label="Edit table"
                              >
                                <Edit className="size-4" />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                onClick={() => handleToggleTableActive(table)}
                                aria-label="Toggle table active"
                              >
                                <Power className="size-4" />
                              </Button>
                            </>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Add Single Table Dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add Restaurant Table</DialogTitle>
            <DialogDescription>
              Creates a table and automatically generates a unique QR code.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateTable} className="space-y-3">
            <div className="space-y-1.5">
              <Label>Branch</Label>
              <Select
                value={formBranchId}
                onValueChange={(v) => {
                  if (v) setFormBranchId(v);
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {branches.map((b) => (
                    <SelectItem key={b.id} value={b.id}>
                      {b.name} ({b.code})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Table Number</Label>
                <Input
                  value={tableNumber}
                  onChange={(e) => setTableNumber(e.target.value)}
                  placeholder="Table 01"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Capacity</Label>
                <Input
                  type="number"
                  min="1"
                  value={capacity}
                  onChange={(e) => setCapacity(e.target.value)}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Table Name (Optional)</Label>
                <Input
                  value={tableName}
                  onChange={(e) => setTableName(e.target.value)}
                  placeholder="Window Booth"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Section (Optional)</Label>
                <Input
                  value={section}
                  onChange={(e) => setSection(e.target.value)}
                  placeholder="Patio / AC"
                />
              </div>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setAddOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting && (
                  <Loader2 className="mr-2 size-4 animate-spin" />
                )}
                Create Table &amp; QR
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Bulk Create Tables Dialog */}
      <Dialog open={bulkOpen} onOpenChange={setBulkOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Bulk Create Tables</DialogTitle>
            <DialogDescription>
              Generate multiple sequential tables and QR codes at once.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleBulkCreate} className="space-y-3">
            <div className="space-y-1.5">
              <Label>Branch</Label>
              <Select
                value={bulkBranchId}
                onValueChange={(v) => {
                  if (v) setBulkBranchId(v);
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {branches.map((b) => (
                    <SelectItem key={b.id} value={b.id}>
                      {b.name} ({b.code})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className="space-y-1.5">
                <Label>Prefix</Label>
                <Input
                  value={bulkPrefix}
                  onChange={(e) => setBulkPrefix(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Start #</Label>
                <Input
                  type="number"
                  min="1"
                  value={bulkStart}
                  onChange={(e) => setBulkStart(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Count</Label>
                <Input
                  type="number"
                  min="1"
                  max="50"
                  value={bulkCount}
                  onChange={(e) => setBulkCount(e.target.value)}
                  required
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Seats per Table</Label>
                <Input
                  type="number"
                  min="1"
                  value={bulkCapacity}
                  onChange={(e) => setBulkCapacity(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Section (Optional)</Label>
                <Input
                  value={bulkSection}
                  onChange={(e) => setBulkSection(e.target.value)}
                  placeholder="Main Hall"
                />
              </div>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setBulkOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting && (
                  <Loader2 className="mr-2 size-4 animate-spin" />
                )}
                Create {bulkCount || 0} Tables
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Table Dialog */}
      <Dialog
        open={Boolean(editTable)}
        onOpenChange={(open) => {
          if (!open) setEditTable(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Table</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleEditTable} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Table Number</Label>
                <Input
                  value={tableNumber}
                  onChange={(e) => setTableNumber(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Capacity</Label>
                <Input
                  type="number"
                  min="1"
                  value={capacity}
                  onChange={(e) => setCapacity(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Table Name</Label>
                <Input
                  value={tableName}
                  onChange={(e) => setTableName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Section</Label>
                <Input
                  value={section}
                  onChange={(e) => setSection(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditTable(null)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                Save Changes
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* QR Preview & Lifecycle Dialog */}
      <Dialog
        open={Boolean(previewTable)}
        onOpenChange={(open) => {
          if (!open) setPreviewTable(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {previewTable?.table_number} — QR Code
            </DialogTitle>
            <DialogDescription>
              {previewTable && branchNameMap.get(previewTable.branch_id)}
            </DialogDescription>
          </DialogHeader>

          {previewTable?.qr_code && (
            <div className="space-y-4 text-center">
              {previewQrUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={previewQrUrl}
                  alt={previewTable.table_number}
                  className="mx-auto size-56 rounded-lg border p-2 bg-white"
                />
              )}

              <div className="flex items-center justify-center gap-2">
                <code className="max-w-[260px] truncate rounded bg-muted px-2 py-1 text-xs">
                  {`/q/${previewTable.qr_code.code_token}`}
                </code>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => {
                    navigator.clipboard.writeText(
                      `${window.location.origin}/q/${previewTable.qr_code?.code_token}`
                    );
                    toast.success("QR link copied");
                  }}
                >
                  <Copy className="size-3.5" />
                </Button>
              </div>

              {canManage && (
                <div className="flex flex-wrap justify-center gap-2 pt-2">
                  {previewTable.qr_code.status === "active" ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleQrAction(previewTable, "disable")}
                    >
                      <Ban className="mr-1.5 size-3.5" />
                      Disable QR
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleQrAction(previewTable, "activate")}
                    >
                      <CheckCircle2 className="mr-1.5 size-3.5" />
                      Activate QR
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handleQrAction(previewTable, "regenerate")}
                  >
                    <RefreshCw className="mr-1.5 size-3.5" />
                    Regenerate Token
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    onClick={() => handleQrAction(previewTable, "revoke")}
                  >
                    Revoke
                  </Button>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <QrPrintSheet
        open={printOpen}
        onOpenChange={setPrintOpen}
        tables={tablesForPrint}
        restaurantName={restaurantName}
        logoUrl={logoUrl}
        branchNameMap={branchNameMap}
      />
    </div>
  );
}

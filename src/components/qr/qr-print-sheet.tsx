"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Printer } from "lucide-react";
import type { TableWithQr } from "@/types/qr";
import { Button } from "@/components/ui/button";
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

interface QrPrintSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tables: TableWithQr[];
  restaurantName: string;
  logoUrl: string | null;
  branchNameMap: Map<string, string>;
}

export function QrPrintSheet({
  open,
  onOpenChange,
  tables,
  restaurantName,
  logoUrl,
  branchNameMap,
}: QrPrintSheetProps) {
  const [layoutMode, setLayoutMode] = useState<"a4_grid" | "single">("a4_grid");
  const [tagline, setTagline] = useState("Scan to explore our digital menu");
  const [qrImages, setQrImages] = useState<Record<string, string>>({});

  const printableTables = tables.filter(
    (t) => t.qr_code && t.qr_code.status !== "revoked"
  );

  useEffect(() => {
    if (!open || printableTables.length === 0) return;

    let cancelled = false;
    (async () => {
      const entries: Record<string, string> = {};
      for (const table of printableTables) {
        if (!table.qr_code) continue;
        const url = `${window.location.origin}/q/${table.qr_code.code_token}`;
        entries[table.id] = await QRCode.toDataURL(url, {
          width: 512,
          margin: 2,
          errorCorrectionLevel: "H",
        });
      }
      if (!cancelled) {
        setQrImages(entries);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, printableTables]);

  function handlePrint() {
    const printContent = document.getElementById("smart-restro-qr-print-area");
    if (!printContent) return;

    const printWindow = window.open("", "_blank", "width=900,height=700");
    if (!printWindow) {
      window.print();
      return;
    }

    printWindow.document.write(`
      <!doctype html>
      <html>
        <head>
          <title>${restaurantName} - Printable QR Cards</title>
          <style>
            @page { size: A4; margin: 12mm; }
            body { font-family: system-ui, -apple-system, sans-serif; margin: 0; color: #111; }
            .grid-a4 { display: grid; grid-template-columns: repeat(2, 1fr); gap: 16px; }
            .grid-single { display: flex; flex-direction: column; gap: 24px; align-items: center; }
            .card {
              border: 1.5px solid #d4d4d8;
              border-radius: 16px;
              padding: 20px;
              text-align: center;
              page-break-inside: avoid;
              background: #fff;
            }
            .grid-single .card { width: 340px; padding: 32px; page-break-after: always; }
            .logo { width: 48px; height: 48px; object-fit: cover; border-radius: 10px; margin: 0 auto 8px; display: block; }
            .restro { font-size: 18px; font-weight: 700; margin: 0; }
            .branch { font-size: 12px; color: #52525b; margin: 2px 0 12px; }
            .qr { width: 200px; height: 200px; margin: 0 auto; display: block; }
            .grid-single .qr { width: 250px; height: 250px; }
            .table-num { font-size: 20px; font-weight: 700; margin: 12px 0 4px; }
            .tagline { font-size: 12px; color: #52525b; margin: 0; }
          </style>
        </head>
        <body>
          <div class="${layoutMode === "a4_grid" ? "grid-a4" : "grid-single"}">
            ${printableTables
              .map((t) => {
                const imgSrc = qrImages[t.id] || "";
                const branchName = branchNameMap.get(t.branch_id) || "";
                return `
                  <div class="card">
                    ${logoUrl ? `<img class="logo" src="${logoUrl}" alt="${restaurantName}" />` : ""}
                    <p class="restro">${restaurantName}</p>
                    <p class="branch">${branchName}</p>
                    ${imgSrc ? `<img class="qr" src="${imgSrc}" alt="${t.table_number}" />` : ""}
                    <p class="table-num">${t.table_number}</p>
                    <p class="tagline">${tagline}</p>
                  </div>
                `;
              })
              .join("")}
          </div>
          <script>
            window.onload = () => { window.print(); };
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Print &amp; PDF QR Cards</DialogTitle>
          <DialogDescription>
            Customize layout and branding, then print or save as PDF.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>Print Layout</Label>
            <Select
              value={layoutMode}
              onValueChange={(v) => {
                if (v) setLayoutMode(v as "a4_grid" | "single");
              }}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="a4_grid">
                  Multiple QR Cards (A4 Grid)
                </SelectItem>
                <SelectItem value="single">
                  Single QR Table Card (1 per page)
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Card Tagline</Label>
            <Input
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
            />
          </div>
        </div>

        <div
          id="smart-restro-qr-print-area"
          className={`max-h-[420px] overflow-y-auto rounded-lg border bg-muted/20 p-4 ${
            layoutMode === "a4_grid"
              ? "grid gap-4 sm:grid-cols-2"
              : "flex flex-col items-center gap-4"
          }`}
        >
          {printableTables.map((table) => (
            <div
              key={table.id}
              className="w-full max-w-xs rounded-xl border bg-background p-4 text-center shadow-xs"
            >
              {logoUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={logoUrl}
                  alt={restaurantName}
                  className="mx-auto mb-2 size-10 rounded-lg object-cover border"
                />
              )}
              <p className="font-bold text-sm">{restaurantName}</p>
              <p className="text-xs text-muted-foreground mb-3">
                {branchNameMap.get(table.branch_id) || "Branch"}
              </p>
              {qrImages[table.id] && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={qrImages[table.id]}
                  alt={table.table_number}
                  className="mx-auto size-40"
                />
              )}
              <p className="mt-3 text-base font-bold">{table.table_number}</p>
              <p className="text-xs text-muted-foreground">{tagline}</p>
            </div>
          ))}
          {printableTables.length === 0 && (
            <p className="col-span-2 py-8 text-center text-sm text-muted-foreground">
              No active or disabled QR codes selected for printing.
            </p>
          )}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Close
          </Button>
          <Button
            type="button"
            onClick={handlePrint}
            disabled={printableTables.length === 0}
          >
            <Printer className="mr-2 size-4" />
            Print / Save as PDF ({printableTables.length})
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

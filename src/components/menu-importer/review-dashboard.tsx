"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCheck,
  Edit,
  Loader2,
  Plus,
  Rocket,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { LOW_CONFIDENCE_THRESHOLD } from "@/constants";
import { mapDbDietaryTypeToFoodType } from "@/lib/validation/menu-schema";
import type {
  DuplicateResolution,
  ExtractedMenuAddon,
  ExtractedMenuVariant,
  ExtractionSummary,
  FoodType,
  MenuImportItemRecord,
  MenuImportJobRecord,
} from "@/types/menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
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
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";

interface ReviewDashboardProps {
  job: MenuImportJobRecord;
  initialItems: MenuImportItemRecord[];
  canPublish: boolean;
  currency: string;
}

type FilterTab = "all" | "needs_review" | "duplicates" | "missing_price";

export function ReviewDashboard({
  job,
  initialItems,
  canPublish,
  currency,
}: ReviewDashboardProps) {
  const router = useRouter();
  const [items, setItems] = useState<MenuImportItemRecord[]>(initialItems);
  const [filter, setFilter] = useState<FilterTab>("all");
  const [editingItem, setEditingItem] = useState<MenuImportItemRecord | null>(
    null
  );
  const [manualOpen, setManualOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);

  // Edit modal state
  const [editCategory, setEditCategory] = useState("");
  const [editName, setEditName] = useState("");
  const [editPrice, setEditPrice] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editFoodType, setEditFoodType] = useState<FoodType>("unknown");
  const [editVariants, setEditVariants] = useState<ExtractedMenuVariant[]>([]);
  const [editAddons, setEditAddons] = useState<ExtractedMenuAddon[]>([]);

  // Manual add modal state
  const [manualCategory, setManualCategory] = useState("Main Course");
  const [manualName, setManualName] = useState("");
  const [manualPrice, setManualPrice] = useState("");
  const [manualDescription, setManualDescription] = useState("");
  const [manualFoodType, setManualFoodType] = useState<FoodType>("vegetarian");

  const summary: ExtractionSummary = useMemo(() => {
    const categories = new Set(
      items.map((i) => (i.category_name || "Uncategorized").trim().toLowerCase())
    );
    let missingPrices = 0;
    let duplicateWarnings = 0;
    let itemsRequiringReview = 0;

    for (const item of items) {
      const hasMissingPrice =
        item.price === null && (!item.variants || item.variants.length === 0);
      const isLowConf = Number(item.confidence_score) < LOW_CONFIDENCE_THRESHOLD;
      if (hasMissingPrice) missingPrices += 1;
      if (item.is_duplicate) duplicateWarnings += 1;
      if (hasMissingPrice || isLowConf || item.is_duplicate) {
        itemsRequiringReview += 1;
      }
    }

    return {
      totalCategories: categories.size,
      totalItems: items.length,
      recognizedItems: items.length - itemsRequiringReview,
      itemsRequiringReview,
      duplicateWarnings,
      missingPrices,
    };
  }, [items]);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      const hasMissingPrice =
        item.price === null && (!item.variants || item.variants.length === 0);
      const isLowConf = Number(item.confidence_score) < LOW_CONFIDENCE_THRESHOLD;

      if (filter === "missing_price") return hasMissingPrice;
      if (filter === "duplicates") return item.is_duplicate;
      if (filter === "needs_review") {
        return hasMissingPrice || isLowConf || item.is_duplicate;
      }
      return true;
    });
  }, [items, filter]);

  const selectedIds = useMemo(
    () => items.filter((i) => i.is_selected).map((i) => i.id),
    [items]
  );

  function openEditModal(item: MenuImportItemRecord) {
    setEditingItem(item);
    setEditCategory(item.category_name ?? "Uncategorized");
    setEditName(item.item_name);
    setEditPrice(item.price !== null ? String(item.price) : "");
    setEditDescription(item.description ?? "");
    setEditFoodType(mapDbDietaryTypeToFoodType(item.dietary_type));
    setEditVariants(Array.isArray(item.variants) ? [...item.variants] : []);
    setEditAddons(Array.isArray(item.addons) ? [...item.addons] : []);
  }

  async function patchItem(
    itemId: string,
    payload: Record<string, unknown>,
    silent = false
  ) {
    const res = await fetch(`/api/ai-menu/jobs/${job.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: itemId, ...payload }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "Failed to update item");
    }

    setItems((prev) =>
      prev.map((item) => (item.id === itemId ? data.item : item))
    );
    if (!silent) {
      toast.success("Item updated");
    }
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingItem) return;

    const numericPrice =
      editPrice.trim() === "" ? null : Number(editPrice.trim());
    if (numericPrice !== null && (Number.isNaN(numericPrice) || numericPrice < 0)) {
      toast.error("Please enter a valid non-negative price.");
      return;
    }

    setSaving(true);
    try {
      await patchItem(editingItem.id, {
        category_name: editCategory.trim() || "Uncategorized",
        item_name: editName.trim(),
        price: numericPrice,
        description: editDescription.trim() || null,
        dietary_type: editFoodType,
        variants: editVariants.filter((v) => v.name.trim().length > 0),
        addons: editAddons.filter((a) => a.name.trim().length > 0),
      });
      setEditingItem(null);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to save changes"
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteItem(itemId: string) {
    try {
      const res = await fetch(
        `/api/ai-menu/jobs/${job.id}?itemId=${encodeURIComponent(itemId)}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to delete item");

      setItems((prev) => prev.filter((i) => i.id !== itemId));
      toast.success("Item removed from import draft");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to delete item"
      );
    }
  }

  async function handleAddManualItem(e: React.FormEvent) {
    e.preventDefault();
    if (!manualName.trim()) {
      toast.error("Dish name is required");
      return;
    }

    const numericPrice =
      manualPrice.trim() === "" ? null : Number(manualPrice.trim());
    if (numericPrice !== null && (Number.isNaN(numericPrice) || numericPrice < 0)) {
      toast.error("Enter a valid price");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/ai-menu/jobs/${job.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category_name: manualCategory.trim() || "Uncategorized",
          item_name: manualName.trim(),
          description: manualDescription.trim() || null,
          price: numericPrice,
          dietary_type: manualFoodType,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to add item");

      setItems((prev) => [...prev, data.item]);
      setManualOpen(false);
      setManualName("");
      setManualPrice("");
      setManualDescription("");
      toast.success("Manual item added to review list");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to add item"
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleApproveAllValid() {
    const validIds = items
      .filter(
        (i) =>
          (i.price !== null || (i.variants && i.variants.length > 0)) &&
          (!i.is_duplicate || i.duplicate_resolution !== "pending")
      )
      .map((i) => i.id);

    if (validIds.length === 0) {
      toast.error("No valid items ready to approve.");
      return;
    }

    setSaving(true);
    try {
      await Promise.all(
        items.map((item) =>
          patchItem(
            item.id,
            {
              is_selected: validIds.includes(item.id),
              review_status: validIds.includes(item.id) ? "approved" : "pending",
            },
            true
          )
        )
      );
      toast.success(`Selected ${validIds.length} valid items for publishing.`);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to approve items"
      );
    } finally {
      setSaving(false);
    }
  }

  async function handlePublish() {
    if (selectedIds.length === 0) {
      toast.error("Select at least one item to publish.");
      return;
    }

    setPublishing(true);
    try {
      const res = await fetch("/api/ai-menu/publish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jobId: job.id,
          approvedByOwner: true,
          selectedItemIds: selectedIds,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to publish menu items");
      }

      toast.success(
        `Published ${data.publishedCount} new items and merged ${data.mergedCount} items!`
      );
      router.push("/restaurant/menu");
      router.refresh();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Publish failed"
      );
    } finally {
      setPublishing(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Extraction Summary Cards */}
      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Card>
          <CardHeader className="pb-1">
            <CardDescription>Categories</CardDescription>
            <CardTitle className="text-xl">{summary.totalCategories}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-1">
            <CardDescription>Total Extracted</CardDescription>
            <CardTitle className="text-xl">{summary.totalItems}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-1">
            <CardDescription>Cleanly Recognized</CardDescription>
            <CardTitle className="text-xl text-emerald-600">
              {summary.recognizedItems}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-1">
            <CardDescription>Needs Review</CardDescription>
            <CardTitle className="text-xl text-amber-600">
              {summary.itemsRequiringReview}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-1">
            <CardDescription>Duplicates</CardDescription>
            <CardTitle className="text-xl text-amber-600">
              {summary.duplicateWarnings}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-1">
            <CardDescription>Missing Prices</CardDescription>
            <CardTitle className="text-xl text-destructive">
              {summary.missingPrices}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Review &amp; Approve Extracted Menu</CardTitle>
            <CardDescription>
              Edit prices, categories, variants, and resolve duplicates before
              publishing to your live menu.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setManualOpen(true)}
            >
              <Plus className="mr-1.5 size-4" />
              Add Missing Item
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleApproveAllValid}
              disabled={saving}
            >
              <CheckCheck className="mr-1.5 size-4" />
              Approve All Valid
            </Button>
            <AlertDialog>
              <AlertDialogTrigger
                render={
                  <Button
                    type="button"
                    size="sm"
                    disabled={
                      !canPublish || publishing || selectedIds.length === 0
                    }
                  />
                }
              >
                {publishing ? (
                  <Loader2 className="mr-1.5 size-4 animate-spin" />
                ) : (
                  <Rocket className="mr-1.5 size-4" />
                )}
                Publish ({selectedIds.length})
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>
                    Publish {selectedIds.length} items to live menu?
                  </AlertDialogTitle>
                  <AlertDialogDescription>
                    As restaurant owner, approving this import will publish the
                    selected categories, dishes, variants, and add-ons to your
                    live restaurant menu.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={handlePublish}>
                    Approve &amp; Publish
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {!canPublish && (
            <div className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
              Only the Restaurant Owner can publish extracted menus to the live
              catalog. You can still review and edit draft items.
            </div>
          )}

          <Tabs
            value={filter}
            onValueChange={(val) => setFilter(val as FilterTab)}
          >
            <TabsList>
              <TabsTrigger value="all">All ({items.length})</TabsTrigger>
              <TabsTrigger value="needs_review">
                Needs Review ({summary.itemsRequiringReview})
              </TabsTrigger>
              <TabsTrigger value="duplicates">
                Duplicates ({summary.duplicateWarnings})
              </TabsTrigger>
              <TabsTrigger value="missing_price">
                Missing Price ({summary.missingPrices})
              </TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">Use</TableHead>
                  <TableHead>Dish &amp; Category</TableHead>
                  <TableHead>Price</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Variants / Add-ons</TableHead>
                  <TableHead>Confidence &amp; Page</TableHead>
                  <TableHead>Warnings / Duplicate</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredItems.map((item) => {
                  const isMissingPrice =
                    item.price === null &&
                    (!item.variants || item.variants.length === 0);
                  const isLowConf =
                    Number(item.confidence_score) < LOW_CONFIDENCE_THRESHOLD;

                  return (
                    <TableRow
                      key={item.id}
                      className={
                        isMissingPrice || isLowConf
                          ? "bg-amber-500/5"
                          : undefined
                      }
                    >
                      <TableCell>
                        <Checkbox
                          checked={item.is_selected}
                          onCheckedChange={(checked) =>
                            patchItem(
                              item.id,
                              { is_selected: Boolean(checked) },
                              true
                            ).catch((err) => toast.error(err.message))
                          }
                        />
                      </TableCell>
                      <TableCell>
                        <div className="font-medium">{item.item_name}</div>
                        <div className="text-xs text-muted-foreground">
                          {item.category_name || "Uncategorized"}
                          {item.original_language
                            ? ` · ${item.original_language.toUpperCase()}`
                            : ""}
                        </div>
                        {item.description && (
                          <p className="mt-0.5 max-w-xs truncate text-xs text-muted-foreground">
                            {item.description}
                          </p>
                        )}
                      </TableCell>
                      <TableCell>
                        {item.price !== null ? (
                          <span className="font-medium">
                            {currency} {item.price}
                          </span>
                        ) : (
                          <Badge variant="destructive">Missing</Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="capitalize">
                          {(item.dietary_type || "unknown").replace("_", " ")}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        <div>{item.variants?.length ?? 0} variants</div>
                        <div>{item.addons?.length ?? 0} add-ons</div>
                      </TableCell>
                      <TableCell className="text-xs">
                        <Badge
                          variant={isLowConf ? "destructive" : "secondary"}
                        >
                          {Math.round(Number(item.confidence_score) * 100)}%
                        </Badge>
                        <div className="mt-1 text-muted-foreground">
                          Page {item.source_page}
                        </div>
                      </TableCell>
                      <TableCell className="space-y-1.5">
                        {item.validation_warnings?.map((w, idx) => (
                          <div
                            key={idx}
                            className="flex items-center gap-1 text-xs text-amber-700 dark:text-amber-400"
                          >
                            <AlertTriangle className="size-3 shrink-0" />
                            <span>{w}</span>
                          </div>
                        ))}
                        {item.is_duplicate && (
                          <Select
                            value={item.duplicate_resolution}
                            onValueChange={(val) => {
                              if (!val) return;
                              patchItem(item.id, {
                                duplicate_resolution:
                                  val as DuplicateResolution,
                              }).catch((err) => toast.error(err.message));
                            }}
                          >
                            <SelectTrigger className="h-7 w-36 text-xs">
                              <SelectValue placeholder="Resolve duplicate" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="pending">
                                Choose action...
                              </SelectItem>
                              <SelectItem value="merge">
                                Merge with existing
                              </SelectItem>
                              <SelectItem value="keep_separate">
                                Keep separate
                              </SelectItem>
                              <SelectItem value="skip">
                                Skip duplicate
                              </SelectItem>
                            </SelectContent>
                          </Select>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => openEditModal(item)}
                            aria-label="Edit item"
                          >
                            <Edit className="size-4" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="text-destructive"
                            onClick={() => handleDeleteItem(item.id)}
                            aria-label="Delete item"
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Edit Item Dialog */}
      <Dialog
        open={Boolean(editingItem)}
        onOpenChange={(open) => {
          if (!open) setEditingItem(null);
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit Extracted Menu Item</DialogTitle>
            <DialogDescription>
              Adjust fields, variants, and add-ons before publishing.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveEdit} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Category</Label>
                <Input
                  value={editCategory}
                  onChange={(e) => setEditCategory(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Food Name</Label>
                <Input
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Price ({currency})</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="Leave blank if variant-priced"
                  value={editPrice}
                  onChange={(e) => setEditPrice(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Food Type</Label>
                <Select
                  value={editFoodType}
                  onValueChange={(val) => {
                    if (val) setEditFoodType(val as FoodType);
                  }}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="vegetarian">Vegetarian</SelectItem>
                    <SelectItem value="non_vegetarian">
                      Non-Vegetarian
                    </SelectItem>
                    <SelectItem value="vegan">Vegan</SelectItem>
                    <SelectItem value="egg">Egg</SelectItem>
                    <SelectItem value="unknown">Unknown</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Description</Label>
                <Textarea
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  rows={2}
                />
              </div>
            </div>

            {/* Variants */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Variants</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setEditVariants((prev) => [
                      ...prev,
                      { name: "", size: null, portion: null, price: 0 },
                    ])
                  }
                >
                  <Plus className="mr-1 size-3" />
                  Add Variant
                </Button>
              </div>
              {editVariants.map((variant, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <Input
                    placeholder="Variant name (e.g. Half)"
                    value={variant.name}
                    onChange={(e) =>
                      setEditVariants((prev) =>
                        prev.map((v, i) =>
                          i === idx ? { ...v, name: e.target.value } : v
                        )
                      )
                    }
                  />
                  <Input
                    type="number"
                    step="0.01"
                    placeholder="Price"
                    className="w-28"
                    value={variant.price ?? ""}
                    onChange={(e) =>
                      setEditVariants((prev) =>
                        prev.map((v, i) =>
                          i === idx
                            ? {
                                ...v,
                                price:
                                  e.target.value === ""
                                    ? null
                                    : Number(e.target.value),
                              }
                            : v
                        )
                      )
                    }
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() =>
                      setEditVariants((prev) =>
                        prev.filter((_, i) => i !== idx)
                      )
                    }
                  >
                    <Trash2 className="size-4 text-destructive" />
                  </Button>
                </div>
              ))}
            </div>

            {/* Add-ons */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Add-ons</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setEditAddons((prev) => [...prev, { name: "", price: 0 }])
                  }
                >
                  <Plus className="mr-1 size-3" />
                  Add Add-on
                </Button>
              </div>
              {editAddons.map((addon, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <Input
                    placeholder="Add-on name (e.g. Extra Cheese)"
                    value={addon.name}
                    onChange={(e) =>
                      setEditAddons((prev) =>
                        prev.map((a, i) =>
                          i === idx ? { ...a, name: e.target.value } : a
                        )
                      )
                    }
                  />
                  <Input
                    type="number"
                    step="0.01"
                    placeholder="Price"
                    className="w-28"
                    value={addon.price ?? ""}
                    onChange={(e) =>
                      setEditAddons((prev) =>
                        prev.map((a, i) =>
                          i === idx
                            ? {
                                ...a,
                                price:
                                  e.target.value === ""
                                    ? null
                                    : Number(e.target.value),
                              }
                            : a
                        )
                      )
                    }
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() =>
                      setEditAddons((prev) => prev.filter((_, i) => i !== idx))
                    }
                  >
                    <Trash2 className="size-4 text-destructive" />
                  </Button>
                </div>
              ))}
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditingItem(null)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="mr-2 size-4 animate-spin" />}
                Save Item
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add Manual Item Dialog */}
      <Dialog open={manualOpen} onOpenChange={setManualOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add Missing Menu Item</DialogTitle>
            <DialogDescription>
              Manually add a dish that was missed during extraction.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAddManualItem} className="space-y-3">
            <div className="space-y-1.5">
              <Label>Category</Label>
              <Input
                value={manualCategory}
                onChange={(e) => setManualCategory(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label>Dish Name</Label>
              <Input
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Price ({currency})</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  value={manualPrice}
                  onChange={(e) => setManualPrice(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Food Type</Label>
                <Select
                  value={manualFoodType}
                  onValueChange={(val) => {
                    if (val) setManualFoodType(val as FoodType);
                  }}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="vegetarian">Vegetarian</SelectItem>
                    <SelectItem value="non_vegetarian">
                      Non-Vegetarian
                    </SelectItem>
                    <SelectItem value="vegan">Vegan</SelectItem>
                    <SelectItem value="egg">Egg</SelectItem>
                    <SelectItem value="unknown">Unknown</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Description</Label>
              <Textarea
                value={manualDescription}
                onChange={(e) => setManualDescription(e.target.value)}
                rows={2}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setManualOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="mr-2 size-4 animate-spin" />}
                Add Item
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

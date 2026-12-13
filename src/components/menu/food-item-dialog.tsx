"use client";

import { useState } from "react";
import { Loader2, Plus, Trash2, Upload, X } from "lucide-react";
import { toast } from "sonner";
import type { MenuCategory, MenuItemWithRelations } from "@/types/catalog";
import type { BranchRecord } from "@/types/database";
import type { AddonInput, VariantInput } from "@/lib/validation/catalog-schema";
import { Button } from "@/components/ui/button";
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
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";

interface FoodItemDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingItem: MenuItemWithRelations | null;
  categories: MenuCategory[];
  branches: BranchRecord[];
  selectedBranchId: string;
  currency: string;
  onSaved: (item: MenuItemWithRelations, isEdit: boolean) => void;
}

export function FoodItemDialog({
  open,
  onOpenChange,
  editingItem,
  categories,
  branches,
  selectedBranchId,
  currency,
  onSaved,
}: FoodItemDialogProps) {
  const [name, setName] = useState(editingItem?.name ?? "");
  const [description, setDescription] = useState(
    editingItem?.description ?? ""
  );
  const [categoryId, setCategoryId] = useState<string>(
    editingItem ? (editingItem.category_id ?? "none") : (categories[0]?.id ?? "none")
  );
  const [branchId, setBranchId] = useState<string>(
    editingItem
      ? (editingItem.branch_id ?? "all")
      : selectedBranchId !== "all"
        ? selectedBranchId
        : "all"
  );
  const [basePrice, setBasePrice] = useState(
    editingItem?.base_price !== null && editingItem?.base_price !== undefined
      ? String(editingItem.base_price)
      : ""
  );
  const [dietaryType, setDietaryType] = useState<
    "veg" | "non_veg" | "vegan" | "egg" | "unknown"
  >(editingItem?.dietary_type ?? "veg");
  const [dietaryLabelsText, setDietaryLabelsText] = useState(
    (editingItem?.dietary_labels ?? []).join(", ")
  );
  const [prepTime, setPrepTime] = useState(
    editingItem?.prep_time_minutes !== null &&
      editingItem?.prep_time_minutes !== undefined
      ? String(editingItem.prep_time_minutes)
      : ""
  );
  const [sortOrder, setSortOrder] = useState(
    String(editingItem?.sort_order ?? 0)
  );
  const [imageUrl, setImageUrl] = useState(editingItem?.image_url ?? "");
  const [uploadedStoragePath, setUploadedStoragePath] = useState<string | null>(
    null
  );
  const [isAvailable, setIsAvailable] = useState(
    editingItem?.is_available ?? true
  );
  const [variants, setVariants] = useState<VariantInput[]>(
    (editingItem?.variants ?? []).map((v, idx) => ({
      id: v.id,
      name: v.name,
      price: Number(v.price),
      isDefault: v.is_default,
      isAvailable: v.is_available,
      sortOrder: v.sort_order ?? idx,
    }))
  );
  const [addons, setAddons] = useState<AddonInput[]>(
    (editingItem?.addons ?? []).map((a) => ({
      id: a.id,
      groupName: a.group_name || "Extras",
      name: a.name,
      price: Number(a.price),
      isRequired: a.is_required ?? false,
      minSelection: a.min_selection ?? 0,
      maxSelection: a.max_selection ?? 1,
      isAvailable: a.is_available,
    }))
  );
  const [uploadingImage, setUploadingImage] = useState(false);
  const [saving, setSaving] = useState(false);

  async function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingImage(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("folder", "items");

      const res = await fetch("/api/menu/images", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Image upload failed");

      if (uploadedStoragePath) {
        await fetch(
          `/api/menu/images?path=${encodeURIComponent(uploadedStoragePath)}`,
          { method: "DELETE" }
        ).catch(() => {});
      }

      setImageUrl(data.publicUrl);
      setUploadedStoragePath(data.storagePath);
      toast.success("Food image uploaded & optimized");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Image upload failed"
      );
    } finally {
      setUploadingImage(false);
    }
  }

  async function handleRemoveImage() {
    if (uploadedStoragePath) {
      await fetch(
        `/api/menu/images?path=${encodeURIComponent(uploadedStoragePath)}`,
        { method: "DELETE" }
      ).catch(() => {});
      setUploadedStoragePath(null);
    }
    setImageUrl("");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("Food name is required");
      return;
    }

    const numericBasePrice =
      basePrice.trim() === "" ? null : Number(basePrice.trim());
    if (
      numericBasePrice !== null &&
      (Number.isNaN(numericBasePrice) || numericBasePrice < 0)
    ) {
      toast.error("Base price must be a non-negative number.");
      return;
    }

    const cleanVariants = variants.filter((v) => v.name.trim().length > 0);
    if (numericBasePrice === null && cleanVariants.length === 0) {
      toast.error("Enter a base price or add at least one variant.");
      return;
    }

    const cleanAddons = addons.filter((a) => a.name.trim().length > 0);
    const dietaryLabels = dietaryLabelsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    setSaving(true);
    try {
      const url = editingItem
        ? `/api/menu/items/${editingItem.id}`
        : "/api/menu/items";
      const method = editingItem ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() || null,
          categoryId: categoryId === "none" ? null : categoryId,
          branchId: branchId === "all" ? null : branchId,
          basePrice: numericBasePrice,
          dietaryType,
          dietaryLabels,
          prepTimeMinutes: prepTime.trim() ? Number(prepTime.trim()) : null,
          imageUrl: imageUrl || null,
          isAvailable,
          isPublished: true,
          sortOrder: Number(sortOrder) || 0,
          variants: cleanVariants,
          addons: cleanAddons,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save food item");

      onSaved(data.item, Boolean(editingItem));
      toast.success(editingItem ? "Food item updated" : "Food item added");
      onOpenChange(false);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to save food item"
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {editingItem ? `Edit "${editingItem.name}"` : "Add Food Item"}
          </DialogTitle>
          <DialogDescription>
            Configure dish details, photography, pricing variants, and add-on
            groups.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Image Upload */}
          <div className="space-y-2">
            <Label>Food Photograph</Label>
            <div className="flex flex-wrap items-center gap-4">
              {imageUrl ? (
                <div className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={imageUrl}
                    alt={name || "Dish preview"}
                    className="size-20 rounded-lg object-cover border"
                  />
                  <button
                    type="button"
                    onClick={handleRemoveImage}
                    className="absolute -right-2 -top-2 rounded-full bg-destructive p-1 text-white shadow"
                    aria-label="Remove image"
                  >
                    <X className="size-3" />
                  </button>
                </div>
              ) : null}
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border bg-background px-3 py-2 text-sm font-medium hover:bg-muted">
                {uploadingImage ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Upload className="size-4" />
                )}
                {imageUrl ? "Replace Photo" : "Upload Photo"}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={handleImageUpload}
                />
              </label>
              <span className="text-xs text-muted-foreground">
                JPG, PNG, or WebP (auto-compressed)
              </span>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Food Name</Label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Masala Dosa"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label>Category</Label>
              <Select
                value={categoryId}
                onValueChange={(v) => {
                  if (v) setCategoryId(v);
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select category" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Uncategorized</SelectItem>
                  {categories.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Branch Availability</Label>
              <Select
                value={branchId}
                onValueChange={(v) => {
                  if (v) setBranchId(v);
                }}
              >
                <SelectTrigger>
                  <SelectValue />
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
            </div>

            <div className="space-y-1.5">
              <Label>Base Price ({currency})</Label>
              <Input
                type="number"
                step="0.01"
                min="0"
                value={basePrice}
                onChange={(e) => setBasePrice(e.target.value)}
                placeholder="Leave blank if using variants"
              />
            </div>

            <div className="space-y-1.5">
              <Label>Food Type</Label>
              <Select
                value={dietaryType}
                onValueChange={(v) => {
                  if (v) {
                    setDietaryType(
                      v as "veg" | "non_veg" | "vegan" | "egg" | "unknown"
                    );
                  }
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="veg">Vegetarian</SelectItem>
                  <SelectItem value="non_veg">Non-Vegetarian</SelectItem>
                  <SelectItem value="vegan">Vegan</SelectItem>
                  <SelectItem value="egg">Egg</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Dietary Labels (comma-separated)</Label>
              <Input
                value={dietaryLabelsText}
                onChange={(e) => setDietaryLabelsText(e.target.value)}
                placeholder="Gluten-Free, Chef Special"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1.5">
                <Label>Prep Time (min)</Label>
                <Input
                  type="number"
                  min="0"
                  value={prepTime}
                  onChange={(e) => setPrepTime(e.target.value)}
                  placeholder="15"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Display Order</Label>
                <Input
                  type="number"
                  min="0"
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label>Description</Label>
              <Textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={2}
                placeholder="Crispy rice crepe stuffed with spiced potato masala..."
              />
            </div>

            <label className="flex items-center gap-2 text-sm sm:col-span-2">
              <Checkbox
                checked={isAvailable}
                onCheckedChange={(checked) => setIsAvailable(Boolean(checked))}
              />
              Available for ordering
            </label>
          </div>

          <Separator />

          {/* Variants */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <div>
                <Label>Pricing Variants</Label>
                <p className="text-xs text-muted-foreground">
                  Optional sizes or portions (e.g. Small / Medium / Large).
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setVariants((prev) => [
                    ...prev,
                    {
                      name: "",
                      price: 0,
                      isDefault: prev.length === 0,
                      isAvailable: true,
                      sortOrder: prev.length,
                    },
                  ])
                }
              >
                <Plus className="mr-1 size-3.5" />
                Add Variant
              </Button>
            </div>
            {variants.map((v, idx) => (
              <div key={idx} className="flex flex-wrap items-center gap-2">
                <Input
                  placeholder="Variant name (e.g. Large)"
                  value={v.name}
                  onChange={(e) =>
                    setVariants((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, name: e.target.value } : item
                      )
                    )
                  }
                  className="flex-1 min-w-[150px]"
                />
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="Price"
                  value={v.price}
                  onChange={(e) =>
                    setVariants((prev) =>
                      prev.map((item, i) =>
                        i === idx
                          ? { ...item, price: Number(e.target.value) || 0 }
                          : item
                      )
                    )
                  }
                  className="w-28"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() =>
                    setVariants((prev) => prev.filter((_, i) => i !== idx))
                  }
                >
                  <Trash2 className="size-4 text-destructive" />
                </Button>
              </div>
            ))}
          </div>

          <Separator />

          {/* Add-on Groups */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <div>
                <Label>Add-ons &amp; Modifiers</Label>
                <p className="text-xs text-muted-foreground">
                  Configure optional or required add-on groups with min/max
                  selection.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setAddons((prev) => [
                    ...prev,
                    {
                      groupName: "Extras",
                      name: "",
                      price: 0,
                      isRequired: false,
                      minSelection: 0,
                      maxSelection: 1,
                      isAvailable: true,
                    },
                  ])
                }
              >
                <Plus className="mr-1 size-3.5" />
                Add Add-on
              </Button>
            </div>
            {addons.map((a, idx) => (
              <div
                key={idx}
                className="grid gap-2 rounded-lg border bg-muted/20 p-2.5 sm:grid-cols-12 items-center"
              >
                <Input
                  placeholder="Group (e.g. Toppings)"
                  value={a.groupName}
                  onChange={(e) =>
                    setAddons((prev) =>
                      prev.map((item, i) =>
                        i === idx
                          ? { ...item, groupName: e.target.value }
                          : item
                      )
                    )
                  }
                  className="sm:col-span-3"
                />
                <Input
                  placeholder="Add-on name"
                  value={a.name}
                  onChange={(e) =>
                    setAddons((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, name: e.target.value } : item
                      )
                    )
                  }
                  className="sm:col-span-3"
                />
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="Price"
                  value={a.price}
                  onChange={(e) =>
                    setAddons((prev) =>
                      prev.map((item, i) =>
                        i === idx
                          ? { ...item, price: Number(e.target.value) || 0 }
                          : item
                      )
                    )
                  }
                  className="sm:col-span-2"
                />
                <Input
                  type="number"
                  min="0"
                  title="Min selection"
                  placeholder="Min"
                  value={a.minSelection}
                  onChange={(e) =>
                    setAddons((prev) =>
                      prev.map((item, i) =>
                        i === idx
                          ? {
                              ...item,
                              minSelection: Number(e.target.value) || 0,
                            }
                          : item
                      )
                    )
                  }
                  className="sm:col-span-1"
                />
                <Input
                  type="number"
                  min="1"
                  title="Max selection"
                  placeholder="Max"
                  value={a.maxSelection}
                  onChange={(e) =>
                    setAddons((prev) =>
                      prev.map((item, i) =>
                        i === idx
                          ? {
                              ...item,
                              maxSelection: Math.max(
                                1,
                                Number(e.target.value) || 1
                              ),
                            }
                          : item
                      )
                    )
                  }
                  className="sm:col-span-1"
                />
                <label className="flex items-center gap-1 text-xs sm:col-span-1">
                  <Checkbox
                    checked={a.isRequired}
                    onCheckedChange={(checked) =>
                      setAddons((prev) =>
                        prev.map((item, i) =>
                          i === idx
                            ? { ...item, isRequired: Boolean(checked) }
                            : item
                        )
                      )
                    }
                  />
                  Req
                </label>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="sm:col-span-1"
                  onClick={() =>
                    setAddons((prev) => prev.filter((_, i) => i !== idx))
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
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="mr-2 size-4 animate-spin" />}
              {editingItem ? "Save Changes" : "Create Food Item"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

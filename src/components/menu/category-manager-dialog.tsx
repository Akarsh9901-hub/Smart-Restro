"use client";

import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Edit,
  Loader2,
  Plus,
  Power,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import type { MenuCategory } from "@/types/catalog";
import { Badge } from "@/components/ui/badge";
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
import { Textarea } from "@/components/ui/textarea";

interface CategoryManagerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categories: MenuCategory[];
  onCategoriesChange: (categories: MenuCategory[]) => void;
  selectedBranchId: string;
}

export function CategoryManagerDialog({
  open,
  onOpenChange,
  categories,
  onCategoriesChange,
  selectedBranchId,
}: CategoryManagerDialogProps) {
  const [editing, setEditing] = useState<MenuCategory | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  // Safe delete reassignment state
  const [deleteTarget, setDeleteTarget] = useState<{
    category: MenuCategory;
    itemCount: number;
  } | null>(null);
  const [reassignToId, setReassignToId] = useState<string>("unassign");

  function resetForm() {
    setEditing(null);
    setName("");
    setDescription("");
    setImageUrl("");
  }

  function startEdit(cat: MenuCategory) {
    setEditing(cat);
    setName(cat.name);
    setDescription(cat.description ?? "");
    setImageUrl(cat.image_url ?? "");
  }

  async function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("folder", "categories");

      const res = await fetch("/api/menu/images", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Upload failed");

      setImageUrl(data.publicUrl);
      toast.success("Category image uploaded");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("Category name is required");
      return;
    }

    setSaving(true);
    try {
      const url = editing
        ? `/api/menu/categories/${editing.id}`
        : "/api/menu/categories";
      const method = editing ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() || null,
          imageUrl: imageUrl || null,
          branchId:
            selectedBranchId !== "all" ? selectedBranchId : undefined,
          sortOrder: editing ? editing.sort_order : categories.length,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save category");

      if (editing) {
        onCategoriesChange(
          categories.map((c) => (c.id === editing.id ? data.category : c))
        );
        toast.success("Category updated");
      } else {
        onCategoriesChange([...categories, data.category]);
        toast.success("Category created");
      }
      resetForm();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to save category"
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(cat: MenuCategory) {
    try {
      const res = await fetch(`/api/menu/categories/${cat.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !cat.is_active }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update status");

      onCategoriesChange(
        categories.map((c) => (c.id === cat.id ? data.category : c))
      );
      toast.success(
        data.category.is_active ? "Category activated" : "Category deactivated"
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Update failed");
    }
  }

  async function handleMove(index: number, direction: -1 | 1) {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= categories.length) return;

    const current = categories[index];
    const swapWith = categories[targetIndex];

    const updated = [...categories];
    updated[index] = { ...swapWith, sort_order: index };
    updated[targetIndex] = { ...current, sort_order: targetIndex };
    onCategoriesChange(updated);

    await Promise.all([
      fetch(`/api/menu/categories/${current.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sortOrder: targetIndex }),
      }),
      fetch(`/api/menu/categories/${swapWith.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sortOrder: index }),
      }),
    ]);
  }

  async function handleDelete(cat: MenuCategory, forceParams = "") {
    try {
      const res = await fetch(`/api/menu/categories/${cat.id}${forceParams}`, {
        method: "DELETE",
      });
      const data = await res.json();

      if (res.status === 409 && data.requiresReassignment) {
        setDeleteTarget({ category: cat, itemCount: data.itemCount });
        setReassignToId("unassign");
        return;
      }

      if (!res.ok) throw new Error(data.error || "Failed to delete category");

      onCategoriesChange(categories.filter((c) => c.id !== cat.id));
      setDeleteTarget(null);
      toast.success("Category deleted");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Delete failed");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Manage Categories</DialogTitle>
          <DialogDescription>
            Create, reorder, upload images, activate/deactivate, or safely
            delete menu categories.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={handleSave}
          className="space-y-3 rounded-lg border bg-muted/20 p-4"
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium">
              {editing ? `Editing "${editing.name}"` : "New Category"}
            </span>
            {editing && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={resetForm}
              >
                Cancel Edit
              </Button>
            )}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Category Name</Label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. South Indian"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label>Category Image</Label>
              <div className="flex items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border bg-background px-3 py-2 text-xs font-medium hover:bg-muted">
                  {uploading ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Upload className="size-3.5" />
                  )}
                  Upload
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={handleImageUpload}
                  />
                </label>
                {imageUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={imageUrl}
                    alt="Category preview"
                    className="size-9 rounded object-cover border"
                  />
                )}
              </div>
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Description (Optional)</Label>
              <Textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={2}
                placeholder="Short category description..."
              />
            </div>
          </div>
          <div className="flex justify-end">
            <Button type="submit" size="sm" disabled={saving}>
              {saving ? (
                <Loader2 className="mr-1.5 size-4 animate-spin" />
              ) : (
                <Plus className="mr-1.5 size-4" />
              )}
              {editing ? "Update Category" : "Add Category"}
            </Button>
          </div>
        </form>

        {deleteTarget && (
          <div className="space-y-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-sm">
            <p className="font-medium text-amber-800 dark:text-amber-300">
              &ldquo;{deleteTarget.category.name}&rdquo; contains{" "}
              {deleteTarget.itemCount} food item(s). Choose how to handle them:
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Select
                value={reassignToId}
                onValueChange={(v) => {
                  if (v) setReassignToId(v);
                }}
              >
                <SelectTrigger className="w-60 bg-background">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="unassign">
                    Move items to Uncategorized
                  </SelectItem>
                  {categories
                    .filter((c) => c.id !== deleteTarget.category.id)
                    .map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        Reassign to {c.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={() =>
                  handleDelete(
                    deleteTarget.category,
                    reassignToId === "unassign"
                      ? "?unassignItems=true"
                      : `?reassignToCategoryId=${encodeURIComponent(reassignToId)}`
                  )
                }
              >
                Confirm Delete
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setDeleteTarget(null)}
              >
                Cancel
              </Button>
            </div>
          </div>
        )}

        <div className="space-y-2">
          {categories.map((cat, idx) => (
            <div
              key={cat.id}
              className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm"
            >
              <div className="flex items-center gap-3 min-w-0">
                {cat.image_url && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={cat.image_url}
                    alt={cat.name}
                    className="size-9 rounded object-cover border shrink-0"
                  />
                )}
                <div className="min-w-0">
                  <p className="truncate font-medium">{cat.name}</p>
                  {cat.description && (
                    <p className="truncate text-xs text-muted-foreground">
                      {cat.description}
                    </p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <Badge variant={cat.is_active ? "secondary" : "outline"}>
                  {cat.is_active ? "Active" : "Inactive"}
                </Badge>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={idx === 0}
                  onClick={() => handleMove(idx, -1)}
                  aria-label="Move up"
                >
                  <ArrowUp className="size-3.5" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={idx === categories.length - 1}
                  onClick={() => handleMove(idx, 1)}
                  aria-label="Move down"
                >
                  <ArrowDown className="size-3.5" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => handleToggleActive(cat)}
                  aria-label="Toggle active"
                >
                  <Power className="size-3.5" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => startEdit(cat)}
                  aria-label="Edit category"
                >
                  <Edit className="size-3.5" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="text-destructive"
                  onClick={() => handleDelete(cat)}
                  aria-label="Delete category"
                >
                  <Trash2 className="size-3.5" />
                </Button>
              </div>
            </div>
          ))}
          {categories.length === 0 && (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No categories yet. Add your first category above.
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
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

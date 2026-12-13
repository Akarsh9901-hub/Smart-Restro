"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  Copy,
  Edit,
  Eye,
  FolderPlus,
  ImageIcon,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import type { MenuCategory, MenuItemWithRelations } from "@/types/catalog";
import type { BranchRecord } from "@/types/database";
import { CategoryManagerDialog } from "@/components/menu/category-manager-dialog";
import { FoodItemDialog } from "@/components/menu/food-item-dialog";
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
import { Input } from "@/components/ui/input";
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

interface MenuManagementClientProps {
  initialCategories: MenuCategory[];
  initialItems: MenuItemWithRelations[];
  branches: BranchRecord[];
  currency: string;
  canWrite: boolean;
}

export function MenuManagementClient({
  initialCategories,
  initialItems,
  branches,
  currency,
  canWrite,
}: MenuManagementClientProps) {
  const [categories, setCategories] =
    useState<MenuCategory[]>(initialCategories);
  const [items, setItems] = useState<MenuItemWithRelations[]>(initialItems);
  const [selectedBranchId, setSelectedBranchId] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [dietaryFilter, setDietaryFilter] = useState<string>("all");
  const [availabilityFilter, setAvailabilityFilter] = useState<
    "all" | "available" | "unavailable"
  >("all");

  const [categoryDialogOpen, setCategoryDialogOpen] = useState(false);
  const [itemDialogOpen, setItemDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MenuItemWithRelations | null>(
    null
  );

  const branchScopedItems = useMemo(() => {
    if (selectedBranchId === "all") return items;
    return items.filter(
      (i) => i.branch_id === null || i.branch_id === selectedBranchId
    );
  }, [items, selectedBranchId]);

  const summary = useMemo(() => {
    const available = branchScopedItems.filter((i) => i.is_available).length;
    return {
      totalCategories: categories.length,
      totalItems: branchScopedItems.length,
      availableItems: available,
      unavailableItems: branchScopedItems.length - available,
    };
  }, [categories, branchScopedItems]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return branchScopedItems.filter((item) => {
      if (q) {
        const matchesName = item.name.toLowerCase().includes(q);
        const matchesDesc = (item.description ?? "").toLowerCase().includes(q);
        if (!matchesName && !matchesDesc) return false;
      }
      if (categoryFilter === "uncategorized" && item.category_id !== null) {
        return false;
      }
      if (
        categoryFilter !== "all" &&
        categoryFilter !== "uncategorized" &&
        item.category_id !== categoryFilter
      ) {
        return false;
      }
      if (dietaryFilter !== "all" && item.dietary_type !== dietaryFilter) {
        return false;
      }
      if (availabilityFilter === "available" && !item.is_available) {
        return false;
      }
      if (availabilityFilter === "unavailable" && item.is_available) {
        return false;
      }
      return true;
    });
  }, [
    branchScopedItems,
    search,
    categoryFilter,
    dietaryFilter,
    availabilityFilter,
  ]);

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c.name])),
    [categories]
  );

  async function handleToggleAvailability(item: MenuItemWithRelations) {
    try {
      const res = await fetch(`/api/menu/items/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isAvailable: !item.is_available }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update status");

      setItems((prev) =>
        prev.map((i) => (i.id === item.id ? data.item : i))
      );
      toast.success(
        `${item.name} marked ${data.item.is_available ? "Available" : "Unavailable"}`
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to update availability"
      );
    }
  }

  async function handleDuplicate(item: MenuItemWithRelations) {
    try {
      const res = await fetch(`/api/menu/items/${item.id}/duplicate`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to duplicate item");

      setItems((prev) => [data.item, ...prev]);
      toast.success(`Duplicated "${item.name}"`);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to duplicate item"
      );
    }
  }

  async function handleDelete(itemId: string) {
    try {
      const res = await fetch(`/api/menu/items/${itemId}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to delete item");

      setItems((prev) => prev.filter((i) => i.id !== itemId));
      toast.success("Food item deleted");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to delete item"
      );
    }
  }

  function handleItemSaved(saved: MenuItemWithRelations, isEdit: boolean) {
    if (isEdit) {
      setItems((prev) => prev.map((i) => (i.id === saved.id ? saved : i)));
    } else {
      setItems((prev) => [saved, ...prev]);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Menu Management</h1>
          <p className="text-sm text-muted-foreground">
            Manage categories, dishes, pricing variants, add-on groups, and
            real-time availability.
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

          <Link
            href={
              selectedBranchId !== "all"
                ? `/restaurant/menu/preview?branchId=${selectedBranchId}`
                : "/restaurant/menu/preview"
            }
          >
            <Button variant="outline" size="sm">
              <Eye className="mr-1.5 size-4" />
              Preview Menu
            </Button>
          </Link>

          {canWrite && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setCategoryDialogOpen(true)}
              >
                <FolderPlus className="mr-1.5 size-4" />
                Add Category
              </Button>
              <Link href="/restaurant/menu/import">
                <Button variant="outline" size="sm">
                  <Sparkles className="mr-1.5 size-4" />
                  Import Menu with AI
                </Button>
              </Link>
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setEditingItem(null);
                  setItemDialogOpen(true);
                }}
              >
                <Plus className="mr-1.5 size-4" />
                Add Food Item
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Categories</CardDescription>
            <CardTitle className="text-2xl">
              {summary.totalCategories}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Food Items</CardDescription>
            <CardTitle className="text-2xl">{summary.totalItems}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Available Items</CardDescription>
            <CardTitle className="text-2xl text-emerald-600">
              {summary.availableItems}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Unavailable Items</CardDescription>
            <CardTitle className="text-2xl text-destructive">
              {summary.unavailableItems}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      {/* Filters & Catalog */}
      <Card>
        <CardHeader className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <CardTitle className="flex items-center gap-2 text-base">
              <BookOpen className="size-4" />
              Food Catalog ({filteredItems.length})
            </CardTitle>

            <Tabs
              value={availabilityFilter}
              onValueChange={(v) =>
                setAvailabilityFilter(v as "all" | "available" | "unavailable")
              }
            >
              <TabsList>
                <TabsTrigger value="all">
                  All ({branchScopedItems.length})
                </TabsTrigger>
                <TabsTrigger value="available">
                  Available ({summary.availableItems})
                </TabsTrigger>
                <TabsTrigger value="unavailable">
                  Unavailable ({summary.unavailableItems})
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search dishes..."
                className="pl-9"
              />
            </div>

            <Select
              value={categoryFilter}
              onValueChange={(v) => {
                if (v) setCategoryFilter(v);
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder="All Categories" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Categories</SelectItem>
                <SelectItem value="uncategorized">Uncategorized</SelectItem>
                {categories.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={dietaryFilter}
              onValueChange={(v) => {
                if (v) setDietaryFilter(v);
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder="All Food Types" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Food Types</SelectItem>
                <SelectItem value="veg">Vegetarian</SelectItem>
                <SelectItem value="non_veg">Non-Vegetarian</SelectItem>
                <SelectItem value="vegan">Vegan</SelectItem>
                <SelectItem value="egg">Egg</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>

        <CardContent>
          {filteredItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-lg border border-dashed py-12 text-center">
              <BookOpen className="mb-3 size-8 text-muted-foreground" />
              <p className="text-sm font-medium">No matching food items</p>
              <p className="mt-1 max-w-md text-xs text-muted-foreground">
                Add a dish manually, adjust your filters, or import your menu
                with Gemini AI.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Dish</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Price / Variants</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Availability</TableHead>
                    {canWrite && (
                      <TableHead className="text-right">Actions</TableHead>
                    )}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredItems.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          {item.image_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={item.image_url}
                              alt={item.name}
                              className="size-11 rounded-md object-cover border shrink-0"
                            />
                          ) : (
                            <div className="flex size-11 items-center justify-center rounded-md border bg-muted/40 shrink-0">
                              <ImageIcon className="size-4 text-muted-foreground" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="font-medium">{item.name}</div>
                            {item.description && (
                              <div className="max-w-xs truncate text-xs text-muted-foreground">
                                {item.description}
                              </div>
                            )}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {item.category_id
                          ? categoryMap.get(item.category_id) ?? "Uncategorized"
                          : "Uncategorized"}
                      </TableCell>
                      <TableCell className="text-sm">
                        <div className="font-medium">
                          {item.base_price !== null
                            ? `${currency} ${item.base_price}`
                            : "Variant-priced"}
                        </div>
                        {(item.variants?.length ?? 0) > 0 && (
                          <div className="text-xs text-muted-foreground">
                            {item.variants.length} variant(s) ·{" "}
                            {item.addons?.length ?? 0} add-on(s)
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="capitalize">
                          {(item.dietary_type || "unknown").replace("_", " ")}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {canWrite ? (
                          <Button
                            type="button"
                            size="sm"
                            variant={
                              item.is_available ? "secondary" : "destructive"
                            }
                            onClick={() => handleToggleAvailability(item)}
                          >
                            {item.is_available ? "Available" : "Unavailable"}
                          </Button>
                        ) : (
                          <Badge
                            variant={
                              item.is_available ? "secondary" : "destructive"
                            }
                          >
                            {item.is_available ? "Available" : "Unavailable"}
                          </Badge>
                        )}
                      </TableCell>
                      {canWrite && (
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => {
                                setEditingItem(item);
                                setItemDialogOpen(true);
                              }}
                              aria-label="Edit item"
                            >
                              <Edit className="size-4" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => handleDuplicate(item)}
                              aria-label="Duplicate item"
                            >
                              <Copy className="size-4" />
                            </Button>
                            <AlertDialog>
                              <AlertDialogTrigger
                                render={
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    className="text-destructive"
                                    aria-label="Delete item"
                                  />
                                }
                              >
                                <Trash2 className="size-4" />
                              </AlertDialogTrigger>
                              <AlertDialogContent>
                                <AlertDialogHeader>
                                  <AlertDialogTitle>
                                    Delete &ldquo;{item.name}&rdquo;?
                                  </AlertDialogTitle>
                                  <AlertDialogDescription>
                                    This removes the dish and its variants from
                                    your live menu. Historical order records
                                    remain preserved.
                                  </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                                  <AlertDialogAction
                                    onClick={() => handleDelete(item.id)}
                                  >
                                    Delete
                                  </AlertDialogAction>
                                </AlertDialogFooter>
                              </AlertDialogContent>
                            </AlertDialog>
                          </div>
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <CategoryManagerDialog
        open={categoryDialogOpen}
        onOpenChange={setCategoryDialogOpen}
        categories={categories}
        onCategoriesChange={setCategories}
        selectedBranchId={selectedBranchId}
      />

      <FoodItemDialog
        key={editingItem?.id ?? (itemDialogOpen ? "new" : "closed")}
        open={itemDialogOpen}
        onOpenChange={setItemDialogOpen}
        editingItem={editingItem}
        categories={categories}
        branches={branches}
        selectedBranchId={selectedBranchId}
        currency={currency}
        onSaved={handleItemSaved}
      />
    </div>
  );
}

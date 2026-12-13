"use client";

import { useMemo, useState } from "react";
import { Clock, ImageIcon, MapPin } from "lucide-react";
import type { MenuCategory, MenuItemWithRelations } from "@/types/catalog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

interface PublicQrMenuProps {
  restaurantName: string;
  restaurantType: string;
  logoUrl: string | null;
  currency: string;
  branchName: string;
  tableNumber: string;
  tableName: string | null;
  categories: MenuCategory[];
  items: MenuItemWithRelations[];
}

export function PublicQrMenu({
  restaurantName,
  restaurantType,
  logoUrl,
  currency,
  branchName,
  tableNumber,
  tableName,
  categories,
  items,
}: PublicQrMenuProps) {
  const [activeCategoryId, setActiveCategoryId] = useState<string>("all");

  const groupedSections = useMemo(() => {
    const sections: Array<{
      id: string;
      name: string;
      description: string | null;
      items: MenuItemWithRelations[];
    }> = [];

    const cats =
      activeCategoryId === "all"
        ? categories
        : categories.filter((c) => c.id === activeCategoryId);

    for (const cat of cats) {
      const catItems = items.filter((i) => i.category_id === cat.id);
      if (catItems.length > 0) {
        sections.push({
          id: cat.id,
          name: cat.name,
          description: cat.description,
          items: catItems,
        });
      }
    }

    if (activeCategoryId === "all") {
      const uncategorized = items.filter((i) => !i.category_id);
      if (uncategorized.length > 0) {
        sections.push({
          id: "uncategorized",
          name: "Other Dishes",
          description: null,
          items: uncategorized,
        });
      }
    }

    return sections;
  }, [categories, activeCategoryId, items]);

  return (
    <div className="min-h-screen bg-muted/20">
      <header className="sticky top-0 z-20 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto max-w-2xl px-4 py-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {logoUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={logoUrl}
                  alt={restaurantName}
                  className="size-11 rounded-xl object-cover border shrink-0"
                />
              )}
              <div className="min-w-0">
                <h1 className="truncate text-lg font-bold tracking-tight">
                  {restaurantName}
                </h1>
                <p className="flex items-center gap-1 text-xs text-muted-foreground truncate">
                  <MapPin className="size-3 shrink-0" />
                  {branchName} · {restaurantType}
                </p>
              </div>
            </div>

            <Badge variant="secondary" className="shrink-0">
              {tableNumber}
              {tableName ? ` (${tableName})` : ""}
            </Badge>
          </div>

          <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
            <Button
              type="button"
              size="sm"
              variant={activeCategoryId === "all" ? "default" : "outline"}
              className="rounded-full shrink-0"
              onClick={() => setActiveCategoryId("all")}
            >
              All
            </Button>
            {categories.map((cat) => (
              <Button
                key={cat.id}
                type="button"
                size="sm"
                variant={activeCategoryId === cat.id ? "default" : "outline"}
                className="rounded-full shrink-0"
                onClick={() => setActiveCategoryId(cat.id)}
              >
                {cat.name}
              </Button>
            ))}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-6 px-4 py-6">
        {groupedSections.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center text-sm text-muted-foreground">
              This restaurant&apos;s digital menu is currently empty.
            </CardContent>
          </Card>
        ) : (
          groupedSections.map((section) => (
            <section key={section.id} className="space-y-3">
              <div>
                <h2 className="text-base font-semibold">{section.name}</h2>
                {section.description && (
                  <p className="text-xs text-muted-foreground">
                    {section.description}
                  </p>
                )}
              </div>

              <div className="space-y-3">
                {section.items.map((item) => (
                  <Card
                    key={item.id}
                    className={!item.is_available ? "opacity-60" : undefined}
                  >
                    <CardContent className="flex gap-3 p-3.5">
                      <div className="flex-1 space-y-1.5 min-w-0">
                        <div className="flex items-center gap-2">
                          <Badge
                            variant="outline"
                            className="text-[10px] capitalize"
                          >
                            {(item.dietary_type || "veg").replace("_", " ")}
                          </Badge>
                          {!item.is_available && (
                            <Badge variant="destructive" className="text-[10px]">
                              Unavailable
                            </Badge>
                          )}
                        </div>

                        <p className="font-semibold text-sm">{item.name}</p>

                        {item.description && (
                          <p className="text-xs text-muted-foreground">
                            {item.description}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          {item.base_price !== null && (
                            <span className="font-semibold">
                              {currency} {item.base_price}
                            </span>
                          )}
                          {item.prep_time_minutes !== null && (
                            <span className="inline-flex items-center gap-1 text-muted-foreground">
                              <Clock className="size-3" />
                              {item.prep_time_minutes}m
                            </span>
                          )}
                        </div>

                        {item.variants?.length > 0 && (
                          <div className="flex flex-wrap gap-1 pt-1">
                            {item.variants.map((v) => (
                              <Badge
                                key={v.id}
                                variant="secondary"
                                className="text-[10px]"
                              >
                                {v.name}: {currency} {v.price}
                              </Badge>
                            ))}
                          </div>
                        )}

                        {item.addons?.length > 0 && (
                          <p className="text-[11px] text-muted-foreground pt-0.5">
                            Add-ons:{" "}
                            {item.addons
                              .map((a) => `${a.name} (+${currency} ${a.price})`)
                              .join(", ")}
                          </p>
                        )}
                      </div>

                      {item.image_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={item.image_url}
                          alt={item.name}
                          className="size-24 rounded-lg object-cover border shrink-0"
                        />
                      ) : (
                        <div className="flex size-24 items-center justify-center rounded-lg border bg-muted/30 shrink-0">
                          <ImageIcon className="size-5 text-muted-foreground" />
                        </div>
                      )}
                    </CardContent>
                  </Card>
                ))}
              </div>
            </section>
          ))
        )}
      </main>
    </div>
  );
}

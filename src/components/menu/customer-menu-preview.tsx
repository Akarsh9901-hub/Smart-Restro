"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Clock, ImageIcon, Smartphone } from "lucide-react";
import type { MenuCategory, MenuItemWithRelations } from "@/types/catalog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

interface CustomerMenuPreviewProps {
  restaurantName: string;
  restaurantType: string;
  logoUrl: string | null;
  currency: string;
  categories: MenuCategory[];
  items: MenuItemWithRelations[];
}

export function CustomerMenuPreview({
  restaurantName,
  restaurantType,
  logoUrl,
  currency,
  categories,
  items,
}: CustomerMenuPreviewProps) {
  const [activeCategoryId, setActiveCategoryId] = useState<string>("all");

  const activeCategories = useMemo(
    () => categories.filter((c) => c.is_active),
    [categories]
  );

  const groupedSections = useMemo(() => {
    const sections: Array<{
      id: string;
      name: string;
      description: string | null;
      items: MenuItemWithRelations[];
    }> = [];

    const catsToRender =
      activeCategoryId === "all"
        ? activeCategories
        : activeCategories.filter((c) => c.id === activeCategoryId);

    for (const cat of catsToRender) {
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
  }, [activeCategories, activeCategoryId, items]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link href="/restaurant/menu">
            <Button variant="outline" size="sm">
              <ArrowLeft className="mr-1.5 size-4" />
              Back to Menu Editor
            </Button>
          </Link>
          <Badge variant="secondary" className="gap-1.5">
            <Smartphone className="size-3.5" />
            Customer Menu Preview
          </Badge>
        </div>
      </div>

      {/* Mobile-responsive Customer Menu Frame */}
      <div className="mx-auto max-w-md rounded-2xl border bg-background shadow-sm overflow-hidden">
        {/* Restaurant Branding Header */}
        <div className="border-b bg-muted/30 p-5">
          <div className="flex items-center gap-3">
            {logoUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={logoUrl}
                alt={restaurantName}
                className="size-12 rounded-xl object-cover border"
              />
            )}
            <div>
              <h2 className="text-lg font-bold tracking-tight">
                {restaurantName}
              </h2>
              <p className="text-xs text-muted-foreground">{restaurantType}</p>
            </div>
          </div>

          {/* Category Navigation */}
          <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
            <Button
              type="button"
              size="sm"
              variant={activeCategoryId === "all" ? "default" : "outline"}
              className="rounded-full shrink-0"
              onClick={() => setActiveCategoryId("all")}
            >
              All
            </Button>
            {activeCategories.map((cat) => (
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

        {/* Menu Sections */}
        <div className="space-y-6 p-4">
          {groupedSections.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              No published menu items in this category yet.
            </div>
          ) : (
            groupedSections.map((section) => (
              <div key={section.id} className="space-y-3">
                <div>
                  <h3 className="text-base font-semibold">{section.name}</h3>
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
                      <CardContent className="flex gap-3 p-3">
                        <div className="flex-1 space-y-1.5 min-w-0">
                          <div className="flex items-center gap-2">
                            <Badge
                              variant="outline"
                              className="text-[10px] capitalize"
                            >
                              {(item.dietary_type || "veg").replace("_", " ")}
                            </Badge>
                            {!item.is_available && (
                              <Badge
                                variant="destructive"
                                className="text-[10px]"
                              >
                                Unavailable
                              </Badge>
                            )}
                          </div>

                          <p className="font-semibold text-sm">{item.name}</p>

                          {item.description && (
                            <p className="text-xs text-muted-foreground line-clamp-2">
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

                          {item.variants.length > 0 && (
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

                          {item.addons.length > 0 && (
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
                            className="size-20 rounded-lg object-cover border shrink-0"
                          />
                        ) : (
                          <div className="flex size-20 items-center justify-center rounded-lg border bg-muted/30 shrink-0">
                            <ImageIcon className="size-5 text-muted-foreground" />
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

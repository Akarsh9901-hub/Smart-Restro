"use client";

import { useState } from "react";
import {
  Building2,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  Save,
  Sparkles,
  Upload,
  User,
} from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import {
  branchInfoSchema,
  businessSettingsSchema,
  completeOnboardingSchema,
  DAYS_OF_WEEK,
  DEFAULT_BUSINESS_TIMINGS,
  ownerInfoSchema,
  RESTAURANT_TYPES,
  restaurantInfoSchema,
  type CompleteOnboardingInput,
} from "@/lib/validation/onboarding-schema";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";

interface OnboardingWizardProps {
  userId: string;
  initialStep: number;
  initialData: Partial<CompleteOnboardingInput>;
}

const STEPS = [
  { id: 1, title: "Owner Info", icon: User },
  { id: 2, title: "Restaurant Info", icon: Building2 },
  { id: 3, title: "Branch Info", icon: MapPin },
  { id: 4, title: "Business Settings", icon: Clock },
  { id: 5, title: "Complete", icon: CheckCircle2 },
] as const;

export function OnboardingWizard({
  userId,
  initialStep,
  initialData,
}: OnboardingWizardProps) {
  const [step, setStep] = useState<number>(
    Math.min(Math.max(initialStep || 1, 1), 5)
  );
  const [savingDraft, setSavingDraft] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [formData, setFormData] = useState<CompleteOnboardingInput>({
    ownerName: initialData.ownerName ?? "",
    email: initialData.email ?? "",
    phone: initialData.phone ?? "",
    restaurantName: initialData.restaurantName ?? "",
    restaurantType: initialData.restaurantType ?? "Restaurant",
    logoUrl: initialData.logoUrl ?? "",
    address: initialData.address ?? "",
    city: initialData.city ?? "",
    state: initialData.state ?? "",
    postalCode: initialData.postalCode ?? "",
    country: initialData.country ?? "India",
    contactNumber: initialData.contactNumber ?? "",
    branchName: initialData.branchName ?? "Main Branch",
    branchCode: initialData.branchCode ?? "MAIN-01",
    branchAddress: initialData.branchAddress ?? "",
    branchCity: initialData.branchCity ?? "",
    branchState: initialData.branchState ?? "",
    branchPostalCode: initialData.branchPostalCode ?? "",
    branchCountry: initialData.branchCountry ?? "India",
    branchPhone: initialData.branchPhone ?? "",
    branchEmail: initialData.branchEmail ?? initialData.email ?? "",
    currency: initialData.currency ?? "INR",
    timezone: initialData.timezone ?? "Asia/Kolkata",
    businessTimings: initialData.businessTimings ?? DEFAULT_BUSINESS_TIMINGS,
  });

  function updateField<K extends keyof CompleteOnboardingInput>(
    key: K,
    value: CompleteOnboardingInput[K]
  ) {
    setFormData((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  }

  function validateStep(currentStep: number): boolean {
    setErrors({});
    let result;

    if (currentStep === 1) {
      result = ownerInfoSchema.safeParse(formData);
    } else if (currentStep === 2) {
      result = restaurantInfoSchema.safeParse(formData);
    } else if (currentStep === 3) {
      result = branchInfoSchema.safeParse(formData);
    } else if (currentStep === 4) {
      result = businessSettingsSchema.safeParse(formData);
    } else {
      result = completeOnboardingSchema.safeParse(formData);
    }

    if (!result.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of result.error.issues) {
        const field = String(issue.path[0] ?? "form");
        if (!nextErrors[field]) {
          nextErrors[field] = issue.message;
        }
      }
      setErrors(nextErrors);
      toast.error("Please fix the highlighted fields before continuing.");
      return false;
    }

    return true;
  }

  async function persistDraft(targetStep: number, silent = false) {
    setSavingDraft(true);
    try {
      const res = await fetch("/api/onboarding", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          step: targetStep,
          draft: formData,
          ownerName: formData.ownerName,
          phone: formData.phone,
        }),
      });

      if (!res.ok) {
        const payload = await res.json();
        throw new Error(payload.error || "Failed to save progress");
      }

      if (!silent) {
        toast.success("Onboarding progress saved.");
      }
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to save progress"
      );
    } finally {
      setSavingDraft(false);
    }
  }

  async function handleNext() {
    if (!validateStep(step)) return;
    const nextStep = Math.min(step + 1, 5);
    await persistDraft(nextStep, true);
    setStep(nextStep);
  }

  function handleBack() {
    setErrors({});
    setStep((prev) => Math.max(prev - 1, 1));
  }

  function copyRestaurantAddressToBranch() {
    setFormData((prev) => ({
      ...prev,
      branchAddress: prev.address,
      branchCity: prev.city,
      branchState: prev.state,
      branchPostalCode: prev.postalCode,
      branchCountry: prev.country,
      branchPhone: prev.contactNumber || prev.phone,
      branchEmail: prev.email,
    }));
    toast.success("Copied restaurant address to primary branch.");
  }

  async function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast.error("Please upload an image file (PNG, JPG, WebP, SVG).");
      return;
    }

    setUploadingLogo(true);
    try {
      const supabase = createClient();
      const ext = file.name.split(".").pop() || "png";
      const filePath = `${userId}/logo-${Date.now()}.${ext}`;

      const { error: uploadError } = await supabase.storage
        .from("restaurant-logos")
        .upload(filePath, file, { upsert: true });

      if (uploadError) {
        throw uploadError;
      }

      const {
        data: { publicUrl },
      } = supabase.storage.from("restaurant-logos").getPublicUrl(filePath);

      updateField("logoUrl", publicUrl);
      toast.success("Logo uploaded successfully!");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Logo upload failed. You can also paste an image URL."
      );
    } finally {
      setUploadingLogo(false);
    }
  }

  async function handleComplete() {
    if (submitting) return;
    setSubmitError(null);

    if (!validateStep(5)) {
      setSubmitError(
        "Some required fields from earlier steps are incomplete or invalid. Please go back and review your details."
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });

      const payload = await res.json();
      if (!res.ok) {
        throw new Error(payload.error || "Failed to complete onboarding");
      }

      if (!payload.tenantId) {
        throw new Error("Server did not return a restaurant tenant ID.");
      }

      toast.success("Restaurant workspace created! Welcome to Smart Restro.");
      // Hard navigation clears any cached /restaurant -> /onboarding redirect in Client Router Cache
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/restaurant");
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Failed to complete registration";
      setSubmitError(message);
      toast.error(message);
      setSubmitting(false);
    }
  }

  const progressValue = Math.round((step / 5) * 100);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">
              Set up your restaurant
            </h1>
            <p className="text-sm text-muted-foreground">
              Step {step} of 5 — Your progress is saved automatically.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => persistDraft(step)}
            disabled={savingDraft}
          >
            {savingDraft ? (
              <Loader2 className="mr-2 size-4 animate-spin" />
            ) : (
              <Save className="mr-2 size-4" />
            )}
            Save Draft
          </Button>
        </div>

        <Progress value={progressValue} className="h-2" />

        <div className="grid grid-cols-5 gap-2 pt-1">
          {STEPS.map((item) => {
            const Icon = item.icon;
            const isActive = item.id === step;
            const isDone = item.id < step;
            return (
              <div
                key={item.id}
                className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors ${
                  isActive
                    ? "border-primary bg-primary/5 text-primary"
                    : isDone
                      ? "border-emerald-500/30 bg-emerald-500/5 text-emerald-700 dark:text-emerald-400"
                      : "border-border bg-background text-muted-foreground"
                }`}
              >
                <Icon className="size-3.5 shrink-0" />
                <span className="truncate hidden sm:inline">{item.title}</span>
                <span className="sm:hidden">{item.id}</span>
              </div>
            );
          })}
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{STEPS[step - 1].title}</CardTitle>
          <CardDescription>
            {step === 1 && "Confirm the primary restaurant owner details."}
            {step === 2 && "Tell us about your restaurant brand and address."}
            {step === 3 &&
              "Configure your first operational branch location."}
            {step === 4 &&
              "Set currency, timezone, and weekly operating hours."}
            {step === 5 &&
              "Review your setup and launch your multi-tenant workspace."}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {step === 1 && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="ownerName">Owner Full Name</Label>
                <Input
                  id="ownerName"
                  value={formData.ownerName}
                  onChange={(e) => updateField("ownerName", e.target.value)}
                  placeholder="Aarav Sharma"
                />
                {errors.ownerName && (
                  <p className="text-xs text-destructive">{errors.ownerName}</p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="email">Owner Email</Label>
                <Input
                  id="email"
                  type="email"
                  value={formData.email}
                  onChange={(e) => updateField("email", e.target.value)}
                />
                {errors.email && (
                  <p className="text-xs text-destructive">{errors.email}</p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="phone">Phone Number</Label>
                <Input
                  id="phone"
                  value={formData.phone}
                  onChange={(e) => updateField("phone", e.target.value)}
                  placeholder="+91 98765 43210"
                />
                {errors.phone && (
                  <p className="text-xs text-destructive">{errors.phone}</p>
                )}
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="restaurantName">Restaurant Name</Label>
                <Input
                  id="restaurantName"
                  value={formData.restaurantName}
                  onChange={(e) =>
                    updateField("restaurantName", e.target.value)
                  }
                  placeholder="Spice Garden Bistro"
                />
                {errors.restaurantName && (
                  <p className="text-xs text-destructive">
                    {errors.restaurantName}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label>Restaurant Type</Label>
                <Select
                  value={formData.restaurantType}
                  onValueChange={(value) => {
                    if (value) {
                      updateField(
                        "restaurantType",
                        value as CompleteOnboardingInput["restaurantType"]
                      );
                    }
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select type" />
                  </SelectTrigger>
                  <SelectContent>
                    {RESTAURANT_TYPES.map((type) => (
                      <SelectItem key={type} value={type}>
                        {type}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="logoUpload">Restaurant Logo (Optional)</Label>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border bg-background px-3 py-2 text-sm font-medium hover:bg-muted transition-colors">
                    {uploadingLogo ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Upload className="size-4" />
                    )}
                    <span>{uploadingLogo ? "Uploading..." : "Upload Logo"}</span>
                    <input
                      id="logoUpload"
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleLogoUpload}
                    />
                  </label>
                  <Input
                    placeholder="Or paste logo URL"
                    value={formData.logoUrl ?? ""}
                    onChange={(e) => updateField("logoUrl", e.target.value)}
                    className="flex-1 min-w-[200px]"
                  />
                </div>
              </div>

              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="address">Street Address</Label>
                <Input
                  id="address"
                  value={formData.address}
                  onChange={(e) => updateField("address", e.target.value)}
                  placeholder="100 Feet Road, Indiranagar"
                />
                {errors.address && (
                  <p className="text-xs text-destructive">{errors.address}</p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="city">City</Label>
                <Input
                  id="city"
                  value={formData.city}
                  onChange={(e) => updateField("city", e.target.value)}
                  placeholder="Bengaluru"
                />
                {errors.city && (
                  <p className="text-xs text-destructive">{errors.city}</p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="state">State / Province</Label>
                <Input
                  id="state"
                  value={formData.state}
                  onChange={(e) => updateField("state", e.target.value)}
                  placeholder="Karnataka"
                />
                {errors.state && (
                  <p className="text-xs text-destructive">{errors.state}</p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="postalCode">Postal Code</Label>
                <Input
                  id="postalCode"
                  value={formData.postalCode}
                  onChange={(e) => updateField("postalCode", e.target.value)}
                  placeholder="560038"
                />
                {errors.postalCode && (
                  <p className="text-xs text-destructive">
                    {errors.postalCode}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="country">Country</Label>
                <Input
                  id="country"
                  value={formData.country}
                  onChange={(e) => updateField("country", e.target.value)}
                />
                {errors.country && (
                  <p className="text-xs text-destructive">{errors.country}</p>
                )}
              </div>

              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="contactNumber">Restaurant Contact Number</Label>
                <Input
                  id="contactNumber"
                  value={formData.contactNumber}
                  onChange={(e) => updateField("contactNumber", e.target.value)}
                  placeholder="+91 80 4123 4567"
                />
                {errors.contactNumber && (
                  <p className="text-xs text-destructive">
                    {errors.contactNumber}
                  </p>
                )}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div className="flex justify-end">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={copyRestaurantAddressToBranch}
                >
                  Copy from Restaurant Info
                </Button>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="branchName">Branch Name</Label>
                  <Input
                    id="branchName"
                    value={formData.branchName}
                    onChange={(e) => updateField("branchName", e.target.value)}
                    placeholder="Indiranagar Flagship"
                  />
                  {errors.branchName && (
                    <p className="text-xs text-destructive">
                      {errors.branchName}
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="branchCode">Branch Code</Label>
                  <Input
                    id="branchCode"
                    value={formData.branchCode}
                    onChange={(e) => updateField("branchCode", e.target.value)}
                    placeholder="MAIN-01"
                  />
                  {errors.branchCode && (
                    <p className="text-xs text-destructive">
                      {errors.branchCode}
                    </p>
                  )}
                </div>

                <div className="space-y-2 sm:col-span-2">
                  <Label htmlFor="branchAddress">Branch Address</Label>
                  <Input
                    id="branchAddress"
                    value={formData.branchAddress}
                    onChange={(e) =>
                      updateField("branchAddress", e.target.value)
                    }
                  />
                  {errors.branchAddress && (
                    <p className="text-xs text-destructive">
                      {errors.branchAddress}
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="branchCity">City</Label>
                  <Input
                    id="branchCity"
                    value={formData.branchCity}
                    onChange={(e) => updateField("branchCity", e.target.value)}
                  />
                  {errors.branchCity && (
                    <p className="text-xs text-destructive">
                      {errors.branchCity}
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="branchState">State</Label>
                  <Input
                    id="branchState"
                    value={formData.branchState}
                    onChange={(e) => updateField("branchState", e.target.value)}
                  />
                  {errors.branchState && (
                    <p className="text-xs text-destructive">
                      {errors.branchState}
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="branchPostalCode">Postal Code</Label>
                  <Input
                    id="branchPostalCode"
                    value={formData.branchPostalCode}
                    onChange={(e) =>
                      updateField("branchPostalCode", e.target.value)
                    }
                  />
                  {errors.branchPostalCode && (
                    <p className="text-xs text-destructive">
                      {errors.branchPostalCode}
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="branchCountry">Country</Label>
                  <Input
                    id="branchCountry"
                    value={formData.branchCountry}
                    onChange={(e) =>
                      updateField("branchCountry", e.target.value)
                    }
                  />
                  {errors.branchCountry && (
                    <p className="text-xs text-destructive">
                      {errors.branchCountry}
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="branchPhone">Branch Phone</Label>
                  <Input
                    id="branchPhone"
                    value={formData.branchPhone}
                    onChange={(e) => updateField("branchPhone", e.target.value)}
                  />
                  {errors.branchPhone && (
                    <p className="text-xs text-destructive">
                      {errors.branchPhone}
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="branchEmail">Branch Email</Label>
                  <Input
                    id="branchEmail"
                    type="email"
                    value={formData.branchEmail}
                    onChange={(e) => updateField("branchEmail", e.target.value)}
                  />
                  {errors.branchEmail && (
                    <p className="text-xs text-destructive">
                      {errors.branchEmail}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="currency">Default Currency</Label>
                  <Select
                    value={formData.currency}
                    onValueChange={(value) => {
                      if (value) updateField("currency", value);
                    }}
                  >
                    <SelectTrigger id="currency">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="INR">INR (₹)</SelectItem>
                      <SelectItem value="USD">USD ($)</SelectItem>
                      <SelectItem value="EUR">EUR (€)</SelectItem>
                      <SelectItem value="GBP">GBP (£)</SelectItem>
                      <SelectItem value="AED">AED</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="timezone">Timezone</Label>
                  <Select
                    value={formData.timezone}
                    onValueChange={(value) => {
                      if (value) updateField("timezone", value);
                    }}
                  >
                    <SelectTrigger id="timezone">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Asia/Kolkata">
                        Asia/Kolkata (IST)
                      </SelectItem>
                      <SelectItem value="UTC">UTC</SelectItem>
                      <SelectItem value="America/New_York">
                        America/New_York (EST)
                      </SelectItem>
                      <SelectItem value="Europe/London">
                        Europe/London (GMT)
                      </SelectItem>
                      <SelectItem value="Asia/Dubai">
                        Asia/Dubai (GST)
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <Separator />

              <div className="space-y-3">
                <Label>Weekly Business Timings</Label>
                <div className="space-y-2">
                  {DAYS_OF_WEEK.map((day) => {
                    const timing = formData.businessTimings[day];
                    return (
                      <div
                        key={day}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm"
                      >
                        <span className="w-24 font-medium capitalize">
                          {day}
                        </span>
                        <div className="flex items-center gap-2">
                          <Input
                            type="time"
                            value={timing.open}
                            disabled={timing.closed}
                            onChange={(e) =>
                              updateField("businessTimings", {
                                ...formData.businessTimings,
                                [day]: { ...timing, open: e.target.value },
                              })
                            }
                            className="w-32"
                          />
                          <span className="text-muted-foreground">to</span>
                          <Input
                            type="time"
                            value={timing.close}
                            disabled={timing.closed}
                            onChange={(e) =>
                              updateField("businessTimings", {
                                ...formData.businessTimings,
                                [day]: { ...timing, close: e.target.value },
                              })
                            }
                            className="w-32"
                          />
                        </div>
                        <label className="flex items-center gap-2 text-xs text-muted-foreground">
                          <Checkbox
                            checked={timing.closed}
                            onCheckedChange={(checked) =>
                              updateField("businessTimings", {
                                ...formData.businessTimings,
                                [day]: {
                                  ...timing,
                                  closed: Boolean(checked),
                                },
                              })
                            }
                          />
                          Closed
                        </label>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-4 text-sm">
              {submitError && (
                <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  {submitError}
                </div>
              )}
              <div className="rounded-lg border bg-muted/40 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-base">
                    {formData.restaurantName}
                  </span>
                  <Badge variant="secondary">{formData.restaurantType}</Badge>
                </div>
                <p className="text-muted-foreground">
                  {formData.address}, {formData.city}, {formData.state}{" "}
                  {formData.postalCode}, {formData.country}
                </p>
                <Separator />
                <div className="grid gap-2 sm:grid-cols-2">
                  <div>
                    <span className="text-xs text-muted-foreground block">
                      Owner
                    </span>
                    <span className="font-medium">{formData.ownerName}</span>
                    <span className="block text-xs text-muted-foreground">
                      {formData.email} · {formData.phone}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-muted-foreground block">
                      Primary Branch
                    </span>
                    <span className="font-medium">
                      {formData.branchName} ({formData.branchCode.toUpperCase()}
                      )
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {formData.branchCity}, {formData.branchState}
                    </span>
                  </div>
                </div>
                <Separator />
                <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
                  <span>Currency: {formData.currency}</span>
                  <span>Timezone: {formData.timezone}</span>
                </div>
              </div>
            </div>
          )}
        </CardContent>

        <CardFooter className="flex items-center justify-between border-t pt-6">
          <Button
            type="button"
            variant="outline"
            onClick={handleBack}
            disabled={step === 1 || submitting}
          >
            Back
          </Button>

          {step < 5 ? (
            <Button
              type="button"
              onClick={handleNext}
              disabled={savingDraft}
            >
              {savingDraft && (
                <Loader2 className="mr-2 size-4 animate-spin" />
              )}
              Save &amp; Continue
            </Button>
          ) : (
            <Button
              type="button"
              onClick={handleComplete}
              disabled={submitting}
            >
              {submitting ? (
                <Loader2 className="mr-2 size-4 animate-spin" />
              ) : (
                <Sparkles className="mr-2 size-4" />
              )}
              Complete Registration
            </Button>
          )}
        </CardFooter>
      </Card>
    </div>
  );
}

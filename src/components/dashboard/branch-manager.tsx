"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Edit,
  GitBranch,
  Loader2,
  Plus,
  Power,
  UserCog,
} from "lucide-react";
import { toast } from "sonner";
import {
  createBranchSchema,
  type CreateBranchInput,
} from "@/lib/validation/branch-schema";
import type { BranchRecord } from "@/types/database";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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

export interface TenantMemberOption {
  userId: string;
  fullName: string;
  email: string;
  role: string;
}

interface BranchManagerProps {
  initialBranches: BranchRecord[];
  members: TenantMemberOption[];
  canManageBranches: boolean;
}

const EMPTY_FORM: CreateBranchInput = {
  name: "",
  code: "",
  address: "",
  city: "",
  state: "",
  postalCode: "",
  country: "India",
  phone: "",
  email: "",
  managerUserId: null,
  isActive: true,
};

export function BranchManager({
  initialBranches,
  members,
  canManageBranches,
}: BranchManagerProps) {
  const router = useRouter();
  const [branches, setBranches] = useState<BranchRecord[]>(initialBranches);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingBranch, setEditingBranch] = useState<BranchRecord | null>(null);
  const [form, setForm] = useState<CreateBranchInput>(EMPTY_FORM);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  function openCreateDialog() {
    setEditingBranch(null);
    setForm(EMPTY_FORM);
    setErrors({});
    setDialogOpen(true);
  }

  function openEditDialog(branch: BranchRecord) {
    setEditingBranch(branch);
    setForm({
      name: branch.name,
      code: branch.code,
      address: branch.address ?? "",
      city: branch.city ?? "",
      state: branch.state ?? "",
      postalCode: branch.postal_code ?? "",
      country: branch.country ?? "India",
      phone: branch.phone ?? "",
      email: branch.email ?? "",
      managerUserId: branch.manager_user_id ?? null,
      isActive: branch.is_active,
    });
    setErrors({});
    setDialogOpen(true);
  }

  async function handleSaveBranch(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});

    const parsed = createBranchSchema.safeParse(form);
    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "form");
        if (!nextErrors[key]) nextErrors[key] = issue.message;
      }
      setErrors(nextErrors);
      toast.error("Please fix the highlighted fields.");
      return;
    }

    setSubmitting(true);
    try {
      const url = editingBranch
        ? `/api/branches/${editingBranch.id}`
        : "/api/branches";
      const method = editingBranch ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });

      const payload = await res.json();
      if (!res.ok) {
        throw new Error(payload.error || "Failed to save branch");
      }

      if (editingBranch) {
        setBranches((prev) =>
          prev.map((b) => (b.id === editingBranch.id ? payload.branch : b))
        );
        toast.success("Branch updated successfully.");
      } else {
        setBranches((prev) => [...prev, payload.branch]);
        toast.success("New branch created!");
      }

      setDialogOpen(false);
      router.refresh();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to save branch"
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleActive(branch: BranchRecord) {
    setTogglingId(branch.id);
    try {
      const res = await fetch(`/api/branches/${branch.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !branch.is_active }),
      });

      const payload = await res.json();
      if (!res.ok) {
        throw new Error(payload.error || "Failed to update branch status");
      }

      setBranches((prev) =>
        prev.map((b) => (b.id === branch.id ? payload.branch : b))
      );
      toast.success(
        payload.branch.is_active ? "Branch activated" : "Branch deactivated"
      );
      router.refresh();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Failed to update branch status"
      );
    } finally {
      setTogglingId(null);
    }
  }

  function getManagerLabel(managerUserId: string | null) {
    if (!managerUserId) return "Unassigned";
    const found = members.find((m) => m.userId === managerUserId);
    return found ? found.fullName || found.email : "Assigned";
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Branch Management
          </h1>
          <p className="text-sm text-muted-foreground">
            Create, edit, assign managers, and control branch availability.
          </p>
        </div>
        {canManageBranches && (
          <Button onClick={openCreateDialog}>
            <Plus className="mr-2 size-4" />
            Add Branch
          </Button>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <GitBranch className="size-4" />
            Restaurant Branches ({branches.length})
          </CardTitle>
          <CardDescription>
            Each branch is isolated to your restaurant tenant.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Branch</TableHead>
                <TableHead>Location</TableHead>
                <TableHead>Contact</TableHead>
                <TableHead>Manager</TableHead>
                <TableHead>Status</TableHead>
                {canManageBranches && (
                  <TableHead className="text-right">Actions</TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {branches.map((branch) => (
                <TableRow key={branch.id}>
                  <TableCell>
                    <div className="font-medium">
                      {branch.name}{" "}
                      {branch.is_primary && (
                        <Badge variant="outline" className="ml-1.5 text-[10px]">
                          Primary
                        </Badge>
                      )}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      Code: {branch.code}
                    </div>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {[branch.city, branch.state, branch.country]
                      .filter(Boolean)
                      .join(", ") || "—"}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    <div>{branch.phone || "—"}</div>
                    <div className="text-xs">{branch.email || ""}</div>
                  </TableCell>
                  <TableCell className="text-sm">
                    <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                      <UserCog className="size-3.5" />
                      {getManagerLabel(branch.manager_user_id)}
                    </span>
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={branch.is_active ? "secondary" : "destructive"}
                    >
                      {branch.is_active ? "Active" : "Inactive"}
                    </Badge>
                  </TableCell>
                  {canManageBranches && (
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => openEditDialog(branch)}
                        >
                          <Edit className="mr-1.5 size-3.5" />
                          Edit
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={togglingId === branch.id}
                          onClick={() => handleToggleActive(branch)}
                        >
                          {togglingId === branch.id ? (
                            <Loader2 className="mr-1.5 size-3.5 animate-spin" />
                          ) : (
                            <Power className="mr-1.5 size-3.5" />
                          )}
                          {branch.is_active ? "Deactivate" : "Activate"}
                        </Button>
                      </div>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingBranch ? "Edit Branch" : "Add New Branch"}
            </DialogTitle>
            <DialogDescription>
              {editingBranch
                ? "Update branch contact details and manager assignment."
                : "Create a new operational branch under your restaurant."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveBranch} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="b-name">Branch Name</Label>
                <Input
                  id="b-name"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Koramangala Outlet"
                />
                {errors.name && (
                  <p className="text-xs text-destructive">{errors.name}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="b-code">Branch Code</Label>
                <Input
                  id="b-code"
                  value={form.code}
                  onChange={(e) => setForm({ ...form, code: e.target.value })}
                  placeholder="KRM-02"
                />
                {errors.code && (
                  <p className="text-xs text-destructive">{errors.code}</p>
                )}
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="b-address">Address</Label>
                <Input
                  id="b-address"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                />
                {errors.address && (
                  <p className="text-xs text-destructive">{errors.address}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="b-city">City</Label>
                <Input
                  id="b-city"
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                />
                {errors.city && (
                  <p className="text-xs text-destructive">{errors.city}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="b-state">State</Label>
                <Input
                  id="b-state"
                  value={form.state}
                  onChange={(e) => setForm({ ...form, state: e.target.value })}
                />
                {errors.state && (
                  <p className="text-xs text-destructive">{errors.state}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="b-postal">Postal Code</Label>
                <Input
                  id="b-postal"
                  value={form.postalCode}
                  onChange={(e) =>
                    setForm({ ...form, postalCode: e.target.value })
                  }
                />
                {errors.postalCode && (
                  <p className="text-xs text-destructive">
                    {errors.postalCode}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="b-country">Country</Label>
                <Input
                  id="b-country"
                  value={form.country}
                  onChange={(e) => setForm({ ...form, country: e.target.value })}
                />
                {errors.country && (
                  <p className="text-xs text-destructive">{errors.country}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="b-phone">Phone</Label>
                <Input
                  id="b-phone"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
                {errors.phone && (
                  <p className="text-xs text-destructive">{errors.phone}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="b-email">Email</Label>
                <Input
                  id="b-email"
                  type="email"
                  value={form.email ?? ""}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
                {errors.email && (
                  <p className="text-xs text-destructive">{errors.email}</p>
                )}
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label>Branch Manager</Label>
                <Select
                  value={form.managerUserId ?? "unassigned"}
                  onValueChange={(value) =>
                    setForm({
                      ...form,
                      managerUserId:
                        !value || value === "unassigned" ? null : value,
                    })
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Assign branch manager" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="unassigned">Unassigned</SelectItem>
                    {members.map((member) => (
                      <SelectItem key={member.userId} value={member.userId}>
                        {member.fullName || member.email} ({member.role})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting && (
                  <Loader2 className="mr-2 size-4 animate-spin" />
                )}
                {editingBranch ? "Save Changes" : "Create Branch"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

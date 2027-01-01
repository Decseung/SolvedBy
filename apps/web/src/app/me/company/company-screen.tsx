"use client";

import { CompanyForm } from "@/components/company-form";
import { RequireRole, useSession } from "@/lib/session";

export function CompanyScreen() {
  const { user } = useSession();
  return (
    <RequireRole role="COMPANY">
      {user && <CompanyForm user={user} />}
    </RequireRole>
  );
}

"use client";

import { RequirePermission } from "@/components/auth/require-permission";
import { BillsView } from "@/components/bills/bills-view";

export default function Page() {
  return (
    <RequirePermission permission="finance.view">
      <BillsView type="expense" />
    </RequirePermission>
  );
}

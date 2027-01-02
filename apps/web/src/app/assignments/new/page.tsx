"use client";

import React from "react";
import { AssignmentForm } from "@/components/assignments/AssignmentForm";
import { AppShell } from "@/components/layout/AppShell";

export default function NewAssignmentPage() {
  return (
    <AppShell backHref="/assignments" backLabel="Bài tập">
      <AssignmentForm />
    </AppShell>
  );
}

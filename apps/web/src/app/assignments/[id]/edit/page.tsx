"use client";

import { useParams } from "next/navigation";
import React, { useEffect, useState } from "react";
import { AssignmentForm } from "@/components/assignments/AssignmentForm";
import { AppShell } from "@/components/layout/AppShell";
import type { AssignmentDTO } from "@/lib/types";

export default function EditAssignmentPage() {
  const params = useParams<{ id: string }>();
  const [assignment, setAssignment] = useState<AssignmentDTO | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch(`/api/assignments/${params.id}`)
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || "Không tải được bài tập.");
        setAssignment(d.assignment);
      })
      .catch((e) => setError(e.message));
  }, [params.id]);

  return (
    <AppShell backHref="/assignments" backLabel="Bài tập">
      {error ? (
        <div className="max-w-xl mx-auto p-12 text-center text-sm text-rose-400">{error}</div>
      ) : !assignment ? (
        <div className="p-12 text-center text-sm text-azota-muted">Đang tải bài tập...</div>
      ) : (
        <AssignmentForm initial={assignment} />
      )}
    </AppShell>
  );
}

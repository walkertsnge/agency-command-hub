"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { Input, Select } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { moveStage } from "@/lib/clients/actions";
import { formatEur } from "@/lib/format";
import { dateInDays, DEPOSIT_LABEL, MANDATE_LABEL, STAGE_LABEL, STAGES, type DepositStatus, type MandateStatus, type Stage } from "@/lib/pipeline";

export type MoveTarget = {
  id: string;
  business_name: string;
  stage: Stage;
  package_id: string | null;
  deposit_status: string;
  mandate_status: string;
};
export type PackageOption = { id: string; name: string; build_cents: number; monthly_cents: number };

/** Stages that need more than a click: the drawer asks for what each one requires. */
export const NEEDS_DETAILS: Stage[] = ["won", "parked", "lost"];

type Props = {
  client: MoveTarget | null;
  /** Pre-selected destination (from a drag). Without it the drawer offers every stage. */
  to?: Stage | null;
  packages: PackageOption[];
  onClose: () => void;
  onMoved?: (stage: Stage) => void;
};

export function MoveStageDrawer({ client, to, packages, onClose, onMoved }: Props) {
  return client ? <MoveForm key={`${client.id}-${to ?? ""}`} client={client} to={to ?? null} packages={packages} onClose={onClose} onMoved={onMoved} /> : null;
}

function MoveForm({ client, to, packages, onClose, onMoved }: Omit<Props, "client"> & { client: MoveTarget; to: Stage | null }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [stage, setStage] = useState<Stage>(to ?? client.stage);
  const [packageId, setPackageId] = useState(client.package_id ?? packages.find((p) => p.name.toLowerCase().startsWith("core"))?.id ?? "");
  const [deposit, setDeposit] = useState<DepositStatus>(client.deposit_status as DepositStatus);
  const [mandate, setMandate] = useState<MandateStatus>(client.mandate_status as MandateStatus);
  const [parkedUntil, setParkedUntil] = useState(dateInDays(90));
  const [lostReason, setLostReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  const mandateMissing = stage === "won" && mandate !== "active";

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    start(async () => {
      const res = await moveStage({
        clientId: client.id,
        to: stage,
        ...(stage === "won" ? { packageId, depositStatus: deposit, mandateStatus: mandate } : {}),
        ...(stage === "parked" ? { parkedUntil } : {}),
        ...(stage === "lost" ? { lostReason } : {}),
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      toast({ tone: mandateMissing ? "warn" : "ok", title: `${client.business_name} moved to ${STAGE_LABEL[stage]}`, body: mandateMissing ? "SEPA mandate still to sign." : undefined });
      onMoved?.(stage);
      onClose();
      router.refresh();
    });
  }

  return (
    <Drawer
      open
      onClose={onClose}
      title={`Move ${client.business_name}`}
      description={`Currently in ${STAGE_LABEL[client.stage]}.`}
    >
      <form onSubmit={submit} className="flex flex-col gap-6" noValidate>
        <Select
          label="Stage"
          value={stage}
          onChange={(e) => setStage(e.target.value as Stage)}
          options={STAGES.map((s) => ({ value: s.id, label: s.label }))}
        />

        {stage === "won" ? (
          <>
            <Select
              label="Package"
              value={packageId}
              onChange={(e) => setPackageId(e.target.value)}
              placeholder="Choose a package"
              options={packages.map((p) => ({ value: p.id, label: `${p.name} · ${formatEur(p.build_cents)} + ${formatEur(p.monthly_cents)}/mo` }))}
            />
            <Select
              label="Deposit (50% of the build)"
              value={deposit}
              onChange={(e) => setDeposit(e.target.value as DepositStatus)}
              options={Object.entries(DEPOSIT_LABEL).map(([value, label]) => ({ value, label }))}
            />
            <Select
              label="SEPA mandate"
              value={mandate}
              onChange={(e) => setMandate(e.target.value as MandateStatus)}
              options={Object.entries(MANDATE_LABEL).map(([value, label]) => ({ value, label }))}
            />
            {mandateMissing ? (
              <div role="alert" className="rounded-xs border border-line-hi bg-transparent px-4 py-2 text-[14px]" data-testid="mandate-warning">
                <p className="font-medium text-warn">SEPA mandate not active</p>
                <p className="mt-2 text-ink-dim">The mandate is signed at kickoff, before any work starts. You can still move to Won; the next action becomes getting it signed.</p>
              </div>
            ) : null}
          </>
        ) : null}

        {stage === "parked" ? (
          <Input label="Revisit on" type="date" required value={parkedUntil} min={dateInDays(1)} onChange={(e) => setParkedUntil(e.target.value)} hint="Defaults to 90 days from today." />
        ) : null}

        {stage === "lost" ? (
          <Input label="Reason" required value={lostReason} maxLength={300} onChange={(e) => setLostReason(e.target.value)} placeholder="Went with a cousin's nephew" />
        ) : null}

        {error ? (
          <p role="alert" className="text-[14px] text-danger">
            {error}
          </p>
        ) : null}

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant={mandateMissing ? "secondary" : "primary"} loading={pending} disabled={stage === client.stage && stage !== "won"}>
            {mandateMissing ? "Move to Won anyway" : `Move to ${STAGE_LABEL[stage]}`}
          </Button>
        </div>
      </form>
    </Drawer>
  );
}

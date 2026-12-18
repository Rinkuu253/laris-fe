import { useCallback, useEffect, useState } from "react";
import {
  Badge,
  Button,
  Card,
  Dialog,
  Icon,
  InsetCard,
  TextField,
} from "../../components/ui";
import { ErrorBox } from "../auth/LoginPage";
import { ConfirmDialog, FormButtons, PageHeader } from "../settings/shared";
import { useZodForm } from "../../hooks/useZodForm";
import { invitationApi } from "@/data/repositories/invitation-api";
import {
  inviteInputSchema,
  type Invitation,
  type InvitationStatus,
  type IssuedInvitation,
} from "@/domain/entities/invitation";
import { errorMessage } from "@/core/lib/result";
import { useLocale, useT, useTErr } from "../../i18n/useT";
import type { MessageKey } from "../../i18n/messages";

const statusTone: Record<
  InvitationStatus,
  "brand" | "success" | "neutral" | "warning"
> = {
  pending: "brand",
  accepted: "success",
  revoked: "neutral",
  expired: "warning",
};

/**
 * Undangan akun kafe (khusus admin platform). Daftar publik ditutup: email yang diundang
 * menerima tautan /undangan/<token> untuk membuat akun pemiliknya.
 */
export function InvitationsPage() {
  const t = useT();
  const te = useTErr();
  const locale = useLocale();
  const [list, setList] = useState<Invitation[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [issued, setIssued] = useState<IssuedInvitation | null>(null);
  const [revoke, setRevoke] = useState<Invitation | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(() => {
    invitationApi
      .list()
      .then(setList)
      .catch((e) => setError(errorMessage(e)));
  }, []);
  useEffect(load, [load]);

  const fmt = (iso: string) =>
    new Intl.DateTimeFormat(locale, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(iso));

  const renew = async (inv: Invitation) => {
    setBusyId(inv.id);
    setError(null);
    try {
      setIssued(await invitationApi.renew(inv.id, true));
      load();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="mx-auto flex max-w-[1160px] flex-col gap-3 md:h-[calc(100dvh-56px-28px)] md:overflow-hidden lg:h-[calc(100dvh-64px-48px)] lg:gap-4">
      <PageHeader
        title={t("inv.title")}
        sub={t("inv.sub")}
        action={
          <Button size="md" onClick={() => setAdding(true)}>
            <Icon name="plus" /> {t("inv.add")}
          </Button>
        }
      />
      {error && <ErrorBox text={te(error)!} />}
      <Card className="scroll-touch min-h-0 flex-1 overflow-auto p-0">
        <table className="w-full min-w-[640px] border-collapse text-xs md:text-[13px] lg:text-sm">
          <thead className="sticky top-0 z-10 bg-page">
            <tr className="border-b border-line text-left text-xs text-ink-muted">
              <th className="px-4 py-3 font-bold">{t("inv.col.email")}</th>
              <th className="px-3.5 py-3 font-bold">{t("inv.col.cafe")}</th>
              <th className="px-3.5 py-3 font-bold">{t("common.status")}</th>
              <th className="px-3.5 py-3 font-bold">{t("inv.col.expires")}</th>
              <th className="px-4 py-3 text-right font-bold">
                {t("common.actions")}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line-soft">
            {(list ?? []).map((inv) => (
              <tr key={inv.id}>
                <td className="px-4 py-3 font-bold break-all">{inv.email}</td>
                <td className="px-3.5 py-3 text-ink-soft">
                  {inv.cafeName ?? "-"}
                </td>
                <td className="px-3.5 py-3">
                  <Badge tone={statusTone[inv.status]}>
                    {t(`inv.status.${inv.status}` as MessageKey)}
                  </Badge>
                </td>
                <td className="px-3.5 py-3 text-ink-soft">
                  {inv.status === "accepted" && inv.acceptedAt
                    ? fmt(inv.acceptedAt)
                    : fmt(inv.expiresAt)}
                </td>
                <td className="px-4 py-2 text-right whitespace-nowrap">
                  {inv.status !== "accepted" && (
                    <>
                      <Button
                        variant="ghost"
                        size="sm"
                        loading={busyId === inv.id}
                        disabled={!!busyId}
                        onClick={() => void renew(inv)}
                      >
                        {t("inv.renew")}
                      </Button>
                      {inv.status === "pending" && (
                        <Button
                          variant="danger"
                          size="sm"
                          disabled={!!busyId}
                          onClick={() => setRevoke(inv)}
                        >
                          {t("inv.revoke")}
                        </Button>
                      )}
                    </>
                  )}
                </td>
              </tr>
            ))}
            {list?.length === 0 && (
              <tr>
                <td
                  colSpan={5}
                  className="px-4 py-8 text-center text-sm text-ink-muted"
                >
                  {t("inv.empty")}
                </td>
              </tr>
            )}
            {list === null && !error && (
              <tr>
                <td
                  colSpan={5}
                  className="px-4 py-8 text-center text-sm text-ink-muted"
                >
                  {t("common.loading")}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>
      <InsetCard className="flex-none text-xs leading-normal text-ink-soft lg:text-sm">
        {t("inv.note")}
      </InsetCard>

      {adding && (
        <InviteDialog
          open
          onClose={() => setAdding(false)}
          onIssued={(r) => {
            setAdding(false);
            setIssued(r);
            load();
          }}
        />
      )}
      <IssuedDialog
        key={issued?.inviteUrl ?? "none"}
        issued={issued}
        onClose={() => setIssued(null)}
      />
      <ConfirmDialog
        open={!!revoke}
        title={t("inv.revokeTitle", { email: revoke?.email ?? "" })}
        description={t("inv.revokeDesc")}
        confirmLabel={t("inv.revoke")}
        onClose={() => setRevoke(null)}
        onConfirm={() =>
          revoke &&
          invitationApi
            .revoke(revoke.id)
            .then(load)
            .catch((e) => setError(errorMessage(e)))
        }
      />
    </div>
  );
}

function InviteDialog({
  open,
  onClose,
  onIssued,
}: {
  open: boolean;
  onClose: () => void;
  onIssued: (r: IssuedInvitation) => void;
}) {
  const t = useT();
  const te = useTErr();
  const form = useZodForm(inviteInputSchema, {
    email: "",
    cafeName: "",
    sendEmail: true,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = form.handleSubmit(async (data) => {
    setBusy(true);
    setError(null);
    try {
      onIssued(await invitationApi.create(data));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  });

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t("inv.add")}
      description={t("inv.addDesc")}
    >
      <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
        <TextField
          label="Email"
          type="email"
          autoComplete="off"
          value={form.values.email}
          onChange={(e) => form.set("email", e.target.value)}
          error={te(form.errors.email)}
        />
        <TextField
          label={t("inv.cafeOptional")}
          value={form.values.cafeName}
          onChange={(e) => form.set("cafeName", e.target.value)}
          error={te(form.errors.cafeName)}
        />
        {error && <ErrorBox text={te(error)!} />}
        <FormButtons onClose={onClose} busy={busy} label={t("inv.send")} />
      </form>
    </Dialog>
  );
}

/** Tautan hanya tampil sekali: salin atau bagikan lewat WhatsApp. */
function IssuedDialog({
  issued,
  onClose,
}: {
  issued: IssuedInvitation | null;
  onClose: () => void;
}) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  if (!issued) return null;
  const msg = t("inv.waText", { url: issued.inviteUrl });
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(issued.inviteUrl);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  return (
    <Dialog
      open
      onClose={onClose}
      title={t("inv.issuedTitle")}
      description={t("inv.issuedDesc", { email: issued.invitation.email })}
    >
      <div className="flex flex-col gap-3">
        <div
          className={
            issued.emailSent
              ? "rounded-control bg-success-soft px-3.5 py-3 text-sm font-semibold text-success"
              : "rounded-control bg-brand-soft px-3.5 py-3 text-sm text-brand-hover"
          }
        >
          {issued.emailSent ? t("inv.emailSent") : t("inv.emailManual")}
        </div>
        <input
          readOnly
          value={issued.inviteUrl}
          onFocus={(e) => e.currentTarget.select()}
          className="h-11 w-full rounded-control border border-line-strong bg-page px-3 font-mono text-xs"
          aria-label={t("inv.link")}
        />
        <div className="flex flex-wrap gap-2">
          <Button size="lg" className="flex-1" onClick={() => void copy()}>
            <Icon name={copied ? "check" : "doc"} />{" "}
            {copied ? t("inv.copied") : t("inv.copy")}
          </Button>
          <Button
            variant="secondary"
            size="lg"
            className="flex-1"
            onClick={() =>
              window.open(
                `https://wa.me/?text=${encodeURIComponent(msg)}`,
                "_blank",
                "noopener",
              )
            }
          >
            WhatsApp
          </Button>
        </div>
        <Button variant="ghost" size="md" onClick={onClose}>
          {t("inv.done")}
        </Button>
      </div>
    </Dialog>
  );
}

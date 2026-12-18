import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Logo } from "../../components/brand/Logo";
import { Button, TextField } from "../../components/ui";
import { useZodForm } from "../../hooks/useZodForm";
import { useSessionStore } from "../../stores/session-store";
import { Consent, ErrorBox, Header } from "../auth/LoginPage";
import { applyAuth } from "../auth/apply-auth";
import { invitationApi } from "@/data/repositories/invitation-api";
import { acceptInviteInputSchema } from "@/domain/entities/auth";
import type { InvitationPreview } from "@/domain/entities/invitation";
import { errorMessage, isAppError } from "@/core/lib/result";
import { env } from "@/core/config/env";

/** /undangan/:token: penerima undangan membuat akun kafe dengan email yang diundang. */
export function AcceptInvitePage() {
  const { token = "" } = useParams();
  const navigate = useNavigate();
  const [invite, setInvite] = useState<InvitationPreview | null>(null);
  const [fetchError, setLoadError] = useState<{
    code: string;
    message: string;
  } | null>(null);
  const loadError = env.apiEnabled
    ? fetchError
    : {
        code: "NO_SERVER",
        message: "Undangan hanya berlaku untuk versi yang terhubung ke server.",
      };
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const form = useZodForm(acceptInviteInputSchema, {
    cafeName: "",
    ownerName: "",
    password: "",
  });

  useEffect(() => {
    if (!env.apiEnabled) return;
    let alive = true;
    invitationApi
      .preview(token)
      .then((p) => {
        if (!alive) return;
        setInvite(p);
        if (p.cafeName) form.set("cafeName", p.cafeName);
      })
      .catch(
        (e) =>
          alive &&
          setLoadError({
            code: isAppError(e) ? e.code : "ERROR",
            message: errorMessage(e),
          }),
      );
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const onSubmit = form.handleSubmit(async (data) => {
    setBusy(true);
    setServerError(null);
    try {
      const session = await invitationApi.accept(token, data);
      useSessionStore.getState().setMode("api");
      await applyAuth(session);
      navigate("/mulai", { replace: true });
    } catch (e) {
      setServerError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  });

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-page p-4 lg:p-10">
      <Logo size={32} />
      <div className="flex w-full max-w-[420px] flex-col gap-3.5 rounded-dialog border border-line bg-card p-5 lg:gap-5 lg:p-8">
        {!invite && !loadError && (
          <p className="m-0 text-center text-sm text-ink-muted">
            Memeriksa undangan...
          </p>
        )}

        {loadError && (
          <>
            <Header
              step="Undangan"
              title={
                loadError.code === "INVITATION_USED"
                  ? "Undangan sudah dipakai"
                  : "Undangan tidak berlaku"
              }
              sub={
                loadError.code === "INVITATION_USED"
                  ? "Akun untuk undangan ini sudah dibuat. Silakan masuk."
                  : loadError.message
              }
            />
            <Link to="/masuk" className="no-underline">
              <Button size="lg" block>
                Ke halaman masuk
              </Button>
            </Link>
          </>
        )}

        {invite && (
          <>
            <Header
              step="Undangan"
              title="Buat akun kafe"
              sub="Anda diundang memakai Laris. Lengkapi data berikut untuk mulai."
            />
            <form
              onSubmit={onSubmit}
              className="flex flex-col gap-2.5 lg:gap-4"
              noValidate
            >
              <TextField
                label="Email"
                type="email"
                value={invite.email}
                readOnly
                disabled
                hint="Email dari undangan, dipakai untuk masuk."
              />
              <TextField
                label="Nama kafe"
                value={form.values.cafeName}
                onChange={(e) => form.set("cafeName", e.target.value)}
                error={form.errors.cafeName}
              />
              <TextField
                label="Nama Anda"
                autoComplete="name"
                value={form.values.ownerName}
                onChange={(e) => form.set("ownerName", e.target.value)}
                error={form.errors.ownerName}
              />
              <TextField
                label="Kata sandi"
                type="password"
                autoComplete="new-password"
                hint="Minimal 8 karakter"
                value={form.values.password}
                onChange={(e) => form.set("password", e.target.value)}
                error={form.errors.password}
              />
              {serverError && <ErrorBox text={serverError} />}
              <Button type="submit" size="lg" block loading={busy}>
                Buat akun
              </Button>
            </form>
            <Consent />
          </>
        )}
      </div>
    </div>
  );
}

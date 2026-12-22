import type { ReactNode } from "react";

export interface MetaIconProps {
  width?: number;
  height?: number;
  className?: string;
}

/** Triângulo de alerta (SVG inline — o painel não usa biblioteca de ícones). */
export function AlertTriangleIcon({ width = 16, height = 16, className = "" }: MetaIconProps) {
  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
      <path d="M12 9v4" />
      <path d="M12 17h.01" />
    </svg>
  );
}

/** Check de confirmação (SVG inline). */
export function CheckIcon({ width = 16, height = 16, className = "" }: MetaIconProps) {
  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

export type MetaAlertTone = "danger" | "warning" | "success";

const ALERT_TONES: Record<
  MetaAlertTone,
  { box: string; iconBox: string; title: string; body: string }
> = {
  danger: {
    box: "border-rose-200 bg-rose-50 text-rose-900",
    iconBox: "bg-rose-100 text-rose-700 ring-rose-200",
    title: "text-rose-950",
    body: "text-rose-900/85",
  },
  warning: {
    box: "border-amber-200 bg-amber-50 text-amber-950",
    iconBox: "bg-amber-100 text-amber-700 ring-amber-200",
    title: "text-amber-950",
    body: "text-amber-950/80",
  },
  success: {
    box: "border-emerald-200 bg-emerald-50/80 text-emerald-900",
    iconBox: "bg-emerald-100 text-emerald-700 ring-emerald-200",
    title: "text-emerald-950",
    body: "text-emerald-900/80",
  },
};

export interface MetaAlertProps {
  tone?: MetaAlertTone;
  title: ReactNode;
  children?: ReactNode;
  /** "compact" para blocos menores (cards laterais); padrão "default". */
  size?: "default" | "compact";
  /** Padrão: "alert" para danger e "status" para os demais. */
  role?: "alert" | "status";
  className?: string;
  id?: string;
}

/**
 * Aviso visual reutilizável de meta: bloco destacado com ícone de alerta
 * (danger), atenção (warning) ou confirmação (success).
 * Em "danger" usa role="alert" + aria-live="assertive"; nos demais, role="status" + aria-live="polite".
 */
export function MetaAlert({
  tone = "danger",
  title,
  children,
  size = "default",
  role,
  className = "",
  id,
}: MetaAlertProps) {
  const styles = ALERT_TONES[tone];
  const resolvedRole = role ?? (tone === "danger" ? "alert" : "status");
  const compact = size === "compact";
  const iconSize = compact ? 14 : 16;

  return (
    <div
      id={id}
      role={resolvedRole}
      aria-live={tone === "danger" ? "assertive" : "polite"}
      className={[
        "flex items-start rounded-2xl border",
        compact ? "gap-2.5 p-3" : "gap-3 p-4 sm:p-5",
        styles.box,
        className,
      ].join(" ")}
    >
      <span
        className={[
          "flex shrink-0 items-center justify-center rounded-xl ring-1",
          compact ? "h-7 w-7" : "h-9 w-9",
          styles.iconBox,
        ].join(" ")}
      >
        {tone === "success" ? (
          <CheckIcon width={iconSize} height={iconSize} />
        ) : (
          <AlertTriangleIcon width={iconSize} height={iconSize} />
        )}
      </span>
      <div className="min-w-0 flex-1">
        <p
          className={[
            "font-semibold leading-snug",
            compact ? "text-xs" : "text-sm",
            styles.title,
          ].join(" ")}
        >
          {title}
        </p>
        {children ? (
          <div
            className={[
              "leading-relaxed",
              compact ? "mt-1 text-[11px]" : "mt-1 text-xs sm:text-sm",
              styles.body,
            ].join(" ")}
          >
            {children}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export interface MetaStatusPillProps {
  status: "abaixo" | "ok";
  children: ReactNode;
  className?: string;
}

/** Selo compacto de status em relação à meta: "⚠ Abaixo da meta" ou "✓ Acima da meta". */
export function MetaStatusPill({ status, children, className = "" }: MetaStatusPillProps) {
  const abaixo = status === "abaixo";
  return (
    <span
      className={[
        "inline-flex w-fit items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset",
        abaixo
          ? "bg-rose-100 text-rose-800 ring-rose-300/80"
          : "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
        className,
      ].join(" ")}
    >
      {abaixo ? <AlertTriangleIcon width={11} height={11} /> : <CheckIcon width={11} height={11} />}
      {children}
    </span>
  );
}

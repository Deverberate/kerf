import { ExternalLink, ShieldAlert, X } from "lucide-react";

import type { Component } from "@/core/generated/Component";
import type { RuleEvaluation } from "@/core/generated/RuleEvaluation";
import type { Verdict } from "@/core/generated/Verdict";
import type { FixPreviewFailure, PendingFixPreview } from "@/core/useWorkshopBuilder";
import { Chip, VERDICT_PRESENTATION, evidenceDeltaClass, ruleTitle } from "@/components/ui";
import { cx } from "@/lib/cx";
import { diffRuleOutcomes } from "@/lib/fixPreview";
import { formatDelta, formatInr, formatQuantity, hostOf } from "@/lib/format";

/**
 * M4.4d fix-preview surfaces.
 *
 * Both components render the *same* pending preview object owned by the builder
 * hook: the compact bench banner and the detailed WHY panel can never disagree
 * about which fix is staged, and neither of them can install it. Only an explicit
 * activation of `Confirm fix` reaches the engine-gated mutation path.
 */

function VerdictChip({ verdict }: { verdict: Verdict }) {
  const info = VERDICT_PRESENTATION[verdict];
  return (
    <Chip tone={info.tone} showIcon>
      {info.code}
    </Chip>
  );
}

function EvidenceLine({ rule }: { rule: RuleEvaluation }) {
  if (!rule.evidence) return null;
  return (
    <span className="num-tech font-mono text-[10px] text-ink-dim">
      {formatQuantity(rule.evidence.unit, rule.evidence.actual)} /{" "}
      {formatQuantity(rule.evidence.unit, rule.evidence.limit)}{" "}
      <span className={evidenceDeltaClass(rule.outcome, "text-ink-faint")}>
        ({formatDelta(rule.evidence.unit, rule.evidence.delta)})
      </span>
    </span>
  );
}

/**
 * Keeps keyboard focus meaningful after confirm/cancel.
 *
 * Those actions remove the control that was activated, which drops focus to
 * `<body>` and forces a keyboard user to traverse the page again. If focus was
 * lost, it is handed back to the same fix's trigger, or to the drawer's Fixes
 * tab when that recommendation no longer exists.
 */
function restorePreviewFocus(fixId: string): void {
  if (typeof document === "undefined") return;

  const attempt = () => {
    const active = document.activeElement;
    if (active && active !== document.body) return;
    const trigger = [...document.querySelectorAll<HTMLElement>("[data-fix-preview-trigger]")].find(
      (element) => element.dataset.fixPreviewTrigger === fixId,
    );
    const fixesTab = document.querySelector<HTMLElement>("[data-why-fixes-tab]");
    (trigger ?? fixesTab)?.focus();
  };

  // React commits discrete click/Enter updates synchronously, so the microtask
  // already sees the updated DOM; the frame callback covers batched commits.
  if (typeof queueMicrotask === "function") queueMicrotask(attempt);
  if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
    window.requestAnimationFrame(attempt);
  }
}

export interface FixPreviewBannerProps {
  pendingFix: PendingFixPreview | null;
  isStale: boolean;
  failure: FixPreviewFailure | null;
  engineReady: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  onInspect: () => void;
}

/**
 * Persistent, compact bench-level fix preview.
 *
 * Stays mounted for as long as a fix is pending, whether or not the WHY drawer is
 * open, and always states that the proposal is *not installed*.
 */
export function FixPreviewBanner({
  pendingFix,
  isStale,
  failure,
  engineReady,
  onConfirm,
  onCancel,
  onInspect,
}: FixPreviewBannerProps) {
  if (!pendingFix) return null;

  const baseVerdict = pendingFix.baseEvaluation.verdict;
  const proposedVerdict = pendingFix.proposedEvaluation.verdict;
  const confirmBlocked = isStale || !engineReady;
  const staleMessage =
    failure?.reason === "stale"
      ? failure.message
      : "The build changed after this preview was evaluated. Preview the fix again from WHY before applying it.";

  return (
    <section
      aria-label="Pending engine fix preview"
      className={cx(
        "border-b px-3 py-2 sm:px-4",
        isStale
          ? "border-warn-border bg-warn-surface/35"
          : "border-accent-border bg-accent-surface/35",
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <span className={cx("label-drafting shrink-0", isStale ? "text-warn" : "text-accent")}>
            {isStale ? "Fix preview · stale" : "Proposed fix · not installed"}
          </span>
          <span className="h-3 w-px shrink-0 bg-line-strong" aria-hidden="true" />
          <span className="min-w-0 break-words font-mono text-[11px] text-ink-dim">
            <span className="text-ink">{ruleTitle(pendingFix.ruleId)}</span>
            {" · "}
            {pendingFix.fromModel ? `${pendingFix.fromModel} → ` : "empty bay → "}
            <span className="text-ink">{pendingFix.toModel}</span>
          </span>
          <span className="inline-flex items-center gap-1 font-mono text-[10px]">
            <span className="label-drafting text-ink-faint">now</span>
            <VerdictChip verdict={baseVerdict} />
            <span className="text-ink-faint" aria-hidden="true">
              →
            </span>
            <span className="label-drafting text-ink-faint">proposed</span>
            <VerdictChip verdict={proposedVerdict} />
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onInspect}
            className="min-h-[44px] rounded-[2px] border border-line-strong bg-surface-panel px-2.5 font-mono text-[10px] uppercase tracking-[0.1em] text-ink-dim hover:border-accent-border hover:text-ink xl:min-h-[30px]"
          >
            Inspect in WHY
          </button>
          <button
            type="button"
            onClick={() => {
              onCancel();
              restorePreviewFocus(pendingFix.id);
            }}
            className="inline-flex min-h-[44px] items-center gap-1 rounded-[2px] border border-line bg-surface-panel px-2.5 font-mono text-[10px] uppercase tracking-[0.1em] text-ink-dim hover:text-ink xl:min-h-[30px]"
          >
            <X className="size-3" aria-hidden="true" />
            <span>Cancel</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onConfirm();
              restorePreviewFocus(pendingFix.id);
            }}
            disabled={confirmBlocked}
            aria-label={`Confirm fix — install ${pendingFix.toModel}`}
            title={
              isStale
                ? "The build changed after this preview; preview the fix again"
                : !engineReady
                  ? "Waiting for the Rust/WASM engine"
                  : `Apply ${pendingFix.toModel} to the ${pendingFix.slot} bay`
            }
            className="min-h-[44px] rounded-[2px] border border-accent-border bg-accent-surface px-2.5 font-mono text-[10px] uppercase tracking-[0.1em] text-accent hover:bg-accent/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:pointer-events-none disabled:opacity-45 xl:min-h-[30px]"
          >
            Confirm fix
          </button>
        </div>
      </div>

      <p role="status" aria-live="polite" className="sr-only">
        {isStale
          ? `Fix preview is stale and cannot be confirmed. ${staleMessage}`
          : `Fix preview ready: ${pendingFix.toModel} is proposed, not installed. Installed build reports ${baseVerdict}; the proposed build reports ${proposedVerdict}. Confirm to apply.`}
      </p>

      {failure ? (
        <p
          role={failure.reason === "engine" ? "alert" : undefined}
          className={cx(
            "mt-1.5 font-mono text-[10px] leading-relaxed",
            failure.reason === "engine" ? "text-fail" : "text-warn",
          )}
        >
          {isStale && failure.reason !== "engine" ? staleMessage : failure.message}
        </p>
      ) : isStale ? (
        <p className="mt-1.5 font-mono text-[10px] leading-relaxed text-warn">{staleMessage}</p>
      ) : null}
    </section>
  );
}

export interface FixPreviewPanelProps {
  pendingFix: PendingFixPreview;
  isStale: boolean;
  failure: FixPreviewFailure | null;
  engineReady: boolean;
  proposedPart: Component | null;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Detailed WHY presentation of a staged fix: what changes, both verdicts, the
 * rules whose outcome or measured margin moves, remaining uncertainty, and the
 * provenance of the proposed component.
 */
export function FixPreviewPanel({
  pendingFix,
  isStale,
  failure,
  engineReady,
  proposedPart,
  onConfirm,
  onCancel,
}: FixPreviewPanelProps) {
  const base = pendingFix.baseEvaluation;
  const proposed = pendingFix.proposedEvaluation;
  const diff = diffRuleOutcomes(base, proposed);
  const proposedInfo = VERDICT_PRESENTATION[proposed.verdict];
  const baseInfo = VERDICT_PRESENTATION[base.verdict];
  const verdictMismatch = pendingFix.claimedResultingVerdict !== proposed.verdict;
  const confirmBlocked = isStale || !engineReady;

  return (
    <div
      role="group"
      aria-label="Proposed fix under evaluation"
      className={cx(
        "mt-3 rounded-[2px] border-2 border-dashed bg-surface-recessed p-3",
        isStale ? "border-warn-border/80" : "border-accent-border/80",
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={cx("label-drafting", isStale ? "text-warn" : "text-accent")}>
          {isStale ? "Proposed fix · stale, not confirmable" : "Proposed fix · evaluated, not installed"}
        </span>
        <span className="label-drafting text-ink-faint">Rust-evaluated</span>
      </div>

      <dl className="mt-2 space-y-1.5 font-mono text-[10px]">
        <div className="flex items-baseline justify-between gap-2">
          <dt className="text-ink-faint">Bay</dt>
          <dd className="text-ink">{pendingFix.slot}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <dt className="text-ink-faint">Installed now</dt>
          <dd className="text-right text-ink-dim">{pendingFix.fromModel ?? "empty bay"}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <dt className="text-ink-faint">Proposed</dt>
          <dd className="max-w-[62%] text-right text-ink">{pendingFix.toModel}</dd>
        </div>
        {pendingFix.priceDeltaInr != null ? (
          <div className="flex items-baseline justify-between gap-2">
            <dt className="text-ink-faint">Price change</dt>
            <dd className="num-tech text-ink-dim">
              {pendingFix.priceDeltaInr > 0 ? "+" : "−"}
              {formatInr(Math.abs(pendingFix.priceDeltaInr))}
            </dd>
          </div>
        ) : null}
      </dl>

      {/* Verdicts: installed build vs proposed build, never interchangeable. */}
      <div className="mt-3 grid grid-cols-2 gap-1.5">
        <div className="rounded-[2px] border border-line bg-surface-panel p-2">
          <p className="label-drafting text-ink-faint">Installed build</p>
          <div className="mt-1 flex flex-wrap items-center gap-1">
            <VerdictChip verdict={base.verdict} />
          </div>
          <p className="mt-1 text-[10px] leading-relaxed text-ink-dim">{baseInfo.label}</p>
        </div>
        <div className="rounded-[2px] border border-dashed border-accent-border bg-accent-surface/30 p-2">
          <p className="label-drafting text-accent">Proposed build</p>
          <div className="mt-1 flex flex-wrap items-center gap-1">
            <VerdictChip verdict={proposed.verdict} />
          </div>
          <p className="mt-1 text-[10px] leading-relaxed text-ink-dim">{proposedInfo.label}</p>
        </div>
      </div>

      <p className="mt-1.5 font-mono text-[10px] leading-relaxed text-ink-faint">
        The proposed verdict describes the build that would result if you confirm. It is not the
        installed build's verdict.
      </p>

      {/* Honest outcome language: never call an uncertain or rejected result a fix. */}
      {proposed.verdict === "INSUFFICIENT_DATA" ? (
        <p className="mt-2 rounded-[2px] border border-unknown-border/70 bg-unknown-surface/40 p-2 text-[11px] leading-relaxed text-unknown">
          The engine cannot establish compatibility for this change from published data. It has not
          been shown to fix anything.
        </p>
      ) : null}
      {proposed.verdict === "INCOMPATIBLE" ? (
        <p className="mt-2 rounded-[2px] border border-fail-border/70 bg-fail-surface/40 p-2 text-[11px] leading-relaxed text-fail">
          The proposed build is still rejected by the engine. Confirming would install a build that
          does not fit.
        </p>
      ) : null}
      {proposed.verdict === "COMPATIBLE_WITH_DISCLAIMERS" ? (
        <p className="mt-2 rounded-[2px] border border-warn-border/70 bg-warn-surface/40 p-2 text-[11px] leading-relaxed text-warn">
          The engine clears every hard constraint but keeps disclaimers on this build. Tight margins
          are reported, not hidden.
        </p>
      ) : null}
      {verdictMismatch ? (
        <p className="mt-2 rounded-[2px] border border-warn-border/70 bg-warn-surface/40 p-2 text-[11px] leading-relaxed text-warn">
          The engine's recommendation declared {pendingFix.claimedResultingVerdict}; its evaluation of
          the same build reports {proposed.verdict}. The evaluation is shown, not the declaration.
        </p>
      ) : null}

      {/* What actually changes in the engine's evidence. */}
      <div className="mt-3">
        <p className="label-drafting text-ink-dim">
          Rule outcomes that change ({diff.changed.length})
        </p>
        {diff.changed.length === 0 ? (
          <p className="mt-1 font-mono text-[10px] leading-relaxed text-ink-faint">
            No rule changes verdict. Only measured margins move.
          </p>
        ) : (
          <ul className="mt-1.5 space-y-1.5">
            {diff.changed.map((change) => (
              <li
                key={change.ruleId}
                className="rounded-[2px] border border-line bg-surface-panel p-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="text-[11px] text-ink">{ruleTitle(change.ruleId)}</span>
                  <span className="inline-flex items-center gap-1 font-mono text-[10px]">
                    <Chip tone={VERDICT_PRESENTATION[change.base.outcome].tone}>
                      {VERDICT_PRESENTATION[change.base.outcome].code}
                    </Chip>
                    <span className="text-ink-faint" aria-hidden="true">
                      →
                    </span>
                    <Chip tone={VERDICT_PRESENTATION[change.proposed.outcome].tone} showIcon>
                      {VERDICT_PRESENTATION[change.proposed.outcome].code}
                    </Chip>
                  </span>
                </div>
                <div className="mt-1">
                  <EvidenceLine rule={change.proposed} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {diff.marginsChanged.length > 0 ? (
        <div className="mt-2">
          <p className="label-drafting text-ink-dim">
            Measurements that move ({diff.marginsChanged.length})
          </p>
          <ul className="mt-1.5 space-y-1">
            {diff.marginsChanged.map((change) => (
              <li key={change.ruleId} className="flex flex-wrap items-baseline justify-between gap-1">
                <span className="font-mono text-[10px] text-ink-dim">{ruleTitle(change.ruleId)}</span>
                <span className="flex flex-wrap items-baseline gap-1">
                  <EvidenceLine rule={change.base} />
                  <span className="text-ink-faint" aria-hidden="true">
                    →
                  </span>
                  <EvidenceLine rule={change.proposed} />
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {diff.introduced.length > 0 || diff.cleared.length > 0 ? (
        <p className="mt-2 font-mono text-[10px] leading-relaxed text-ink-faint">
          {diff.introduced.length} rule(s) apply only to the proposed build;{" "}
          {diff.cleared.length} apply only to the installed build.
        </p>
      ) : null}

      {/* Remaining uncertainty is never hidden. */}
      {proposed.not_modelled.length > 0 ? (
        <div className="mt-2 rounded-[2px] border border-dashed border-line-strong bg-surface-panel p-2">
          <p className="label-drafting text-ink-dim">
            NOT_MODELLED boundaries remain ({proposed.not_modelled.length})
          </p>
          <ul className="mt-1 space-y-1">
            {proposed.not_modelled.map((notice) => (
              <li
                key={`${notice.scope}-${notice.component_id ?? "none"}`}
                className="text-[10px] leading-relaxed text-ink-faint"
              >
                <span className="mr-1 font-mono uppercase">{notice.scope}:</span>
                {notice.message}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {proposedPart ? (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5 font-mono text-[10px]">
          <span className="text-ink-faint">{proposedPart.id}</span>
          {proposedPart.provenance.source_url ? (
            <a
              href={proposedPart.provenance.source_url}
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex items-center gap-1 text-accent underline underline-offset-2"
            >
              <span>{hostOf(proposedPart.provenance.source_url)}</span>
              <ExternalLink className="size-3" aria-hidden="true" />
            </a>
          ) : null}
        </div>
      ) : null}

      {failure ? (
        <p
          role={failure.reason === "engine" ? "alert" : undefined}
          className={cx(
            "mt-2 rounded-[2px] border p-2 text-[11px] leading-relaxed",
            failure.reason === "engine"
              ? "border-fail-border/70 bg-fail-surface/40 text-fail"
              : "border-warn-border/70 bg-warn-surface/40 text-warn",
          )}
        >
          <ShieldAlert className="mr-1 inline size-3" aria-hidden="true" />
          {failure.message}
        </p>
      ) : null}

      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            onConfirm();
            restorePreviewFocus(pendingFix.id);
          }}
          disabled={confirmBlocked}
          aria-label={`Confirm fix — install ${pendingFix.toModel}`}
          className="min-h-[44px] rounded-[2px] border border-accent-border bg-accent-surface px-3 font-mono text-[10px] uppercase tracking-[0.1em] text-accent hover:bg-accent/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:pointer-events-none disabled:opacity-45 xl:min-h-[32px]"
        >
          Confirm fix
        </button>
        <button
          type="button"
          onClick={() => {
            onCancel();
            restorePreviewFocus(pendingFix.id);
          }}
          className="min-h-[44px] rounded-[2px] border border-line bg-surface-panel px-3 font-mono text-[10px] uppercase tracking-[0.1em] text-ink-dim hover:text-ink xl:min-h-[32px]"
        >
          Cancel preview
        </button>
      </div>

      {confirmBlocked ? (
        <p className="mt-1.5 font-mono text-[10px] leading-relaxed text-ink-faint">
          {isStale
            ? "Confirming is disabled until this fix is previewed against the current build."
            : "Confirming is disabled while the engine is unavailable."}
        </p>
      ) : null}
    </div>
  );
}

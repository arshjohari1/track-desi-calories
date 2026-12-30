"use client";

import { useCallback, useRef, useState } from "react";
import {
  PlusIcon,
  ScanIcon,
  SpiceIcon,
  UploadIcon,
} from "~/components/dashboard/icons";
import { SaveToKitchenButton } from "~/components/dashboard/save-to-kitchen-button";
import { ScanCooldownCard } from "~/components/dashboard/scan-cooldown-card";
import { ScanLimitCard } from "~/components/dashboard/scan-limit-card";
import { dropZoneClass, Viewfinder } from "~/components/dashboard/viewfinder";
import { LoggedCard } from "~/components/meals/logged-card";
import {
  MealTimeField,
  mealTimeInFuture,
} from "~/components/meals/meal-time-field";
import { PortionPicker } from "~/components/meals/portion-picker";
import { withNetworkFallback } from "~/lib/action-client";
import type { FoodAnalysis, FoodMacros } from "~/lib/ai/food";
import {
  type MealDateBounds,
  type MealTime,
  mealTimeToIso,
} from "~/lib/meal-time";
import { describePortion, formatPortion, scaleNutrition } from "~/lib/portion";
import {
  dataUrlToThumbnail,
  fileToCompressedDataUrl,
  postJson,
  ScanRequestError,
} from "~/lib/scan-client";
import { cn, withOccurrenceKeys } from "~/lib/utils";
import { logMeal } from "./actions";

const logMealSafely = withNetworkFallback(logMeal);

type Step = "upload" | "analyzing" | "questions" | "estimating" | "result";
type LogState = "idle" | "saving" | "saved";

const CONFIDENCE_STYLES: Record<FoodMacros["confidence"], string> = {
  high: "bg-green-600/10 text-green-700 dark:text-green-400",
  medium: "bg-orange-600/10 text-orange-700 dark:text-orange-400",
  low: "bg-red-600/10 text-red-700 dark:text-red-400",
};

/**
 * True for the canonical "Other (please specify)" catch-all option that the
 * analyze prompt is told to emit. Also tolerates a bare "Other" or any
 * "(specify)" wording in case the model drifts — but not phrases that merely
 * contain the word "other" (e.g. "Other vegetables"), which are real choices,
 * not a fill-in prompt. Selecting it reveals a free-text field.
 */
function isOtherOption(opt: string): boolean {
  const norm = opt.trim().toLowerCase();
  return norm === "other" || norm.includes("specify");
}

export function ScanFlow({
  needsPayment = false,
  canUpgrade = true,
  bounds,
  initialMealTime,
}: {
  /** A renewal failed: point the scan-limit card at billing. */
  needsPayment?: boolean;
  /** False while billing is off: there is no plan to offer. */
  canUpgrade?: boolean;
  bounds: MealDateBounds;
  /** Pre-picked day when arriving from a past day on the dashboard. */
  initialMealTime: MealTime;
}) {
  const [step, setStep] = useState<Step>("upload");
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  // The display-sized copy we persist. The full-size `imageUrl` above is what
  // the model sees; it never reaches the database.
  const [thumbUrl, setThumbUrl] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<FoodAnalysis | null>(null);
  const [scanId, setScanId] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  // Questions whose "Other" option is selected, so a free-text field is shown.
  const [otherActive, setOtherActive] = useState<Record<string, boolean>>({});
  const [macros, setMacros] = useState<FoodMacros | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Set when the free daily scan limit is hit — swaps the dropzone for an
  // upgrade prompt rather than a red error.
  const [limitMessage, setLimitMessage] = useState<string | null>(null);
  // The whole site is out of free scans, not just this account.
  const [siteLimit, setSiteLimit] = useState(false);
  // Premium fair-use spacing: when the next scan is allowed (epoch ms).
  const [cooldownUntil, setCooldownUntil] = useState<number | null>(null);
  const endCooldown = useCallback(() => setCooldownUntil(null), []);
  const [dragActive, setDragActive] = useState(false);
  const [logState, setLogState] = useState<LogState>("idle");
  const [logError, setLogError] = useState<string | null>(null);
  // How much of the estimated portion was eaten (½×, 2×…). Scales everything
  // shown, logged and saved to the Kitchen.
  const [portion, setPortion] = useState(1);
  const [mealTime, setMealTime] = useState<MealTime>(initialMealTime);
  const timeInFuture = mealTimeInFuture(mealTime, bounds.today);
  const shown = macros ? scaleNutrition(macros, portion) : null;
  const servingShown = macros
    ? describePortion(macros.servingSummary, portion)
    : null;

  const fileInputRef = useRef<HTMLInputElement>(null);

  const reset = useCallback(() => {
    setStep("upload");
    setImageUrl(null);
    setThumbUrl(null);
    setAnalysis(null);
    setScanId(null);
    setAnswers({});
    setOtherActive({});
    setMacros(null);
    setPortion(1);
    setError(null);
    setLimitMessage(null);
    setLogState("idle");
    setLogError(null);
    // The picked day stays: scanning several meals into yesterday is common.
  }, []);

  const handleLog = async () => {
    if (!macros || !shown || timeInFuture) return;
    setLogError(null);
    setLogState("saving");
    const result = await logMealSafely({
      image: thumbUrl,
      dishName: macros.dishName,
      servingSummary: servingShown,
      cuisine: analysis?.cuisine ?? null,
      isSouthAsian: analysis?.isSouthAsian ?? false,
      calories: shown.calories,
      protein: shown.protein,
      carbs: shown.carbs,
      fat: shown.fat,
      fiber: shown.fiber,
      sugar: shown.sugar,
      confidence: macros.confidence,
      assumptions: macros.assumptions,
      tip: macros.tip,
      eatenAt: mealTimeToIso(mealTime),
    });
    if (result.ok) {
      setLogState("saved");
    } else {
      setLogState("idle");
      setLogError(result.error);
    }
  };

  const handleFile = useCallback(async (file: File) => {
    if (!file.type.startsWith("image/")) {
      setError("Please choose an image file.");
      return;
    }
    setError(null);
    setLimitMessage(null);
    setMacros(null);
    setAnalysis(null);
    setScanId(null);
    setAnswers({});
    setOtherActive({});

    let dataUrl: string;
    try {
      dataUrl = await fileToCompressedDataUrl(file);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Couldn't read that photo. Try a different one.",
      );
      return;
    }
    setImageUrl(dataUrl);
    // Derive the thumbnail now rather than at log time: it keeps the log
    // handler quick and avoids redoing the work if the user logs twice.
    setThumbUrl(await dataUrlToThumbnail(dataUrl));
    setStep("analyzing");

    try {
      const { analysis: result, scanId } = await postJson<{
        analysis: FoodAnalysis;
        scanId: string;
      }>("/api/scan/analyze", { image: dataUrl });
      setAnalysis(result);
      setScanId(scanId);
      setStep("questions");
    } catch (err) {
      if (err instanceof ScanRequestError && err.code === "fair_use_cooldown") {
        setCooldownUntil(
          Date.now() + (err.retryAfterSeconds ?? 15 * 60) * 1000,
        );
        setImageUrl(null);
        setThumbUrl(null);
        setStep("upload");
        return;
      }
      if (
        err instanceof ScanRequestError &&
        (err.code === "scan_limit" || err.code === "site_limit")
      ) {
        setSiteLimit(err.code === "site_limit");
        setLimitMessage(err.message);
        setImageUrl(null);
        setThumbUrl(null);
        setStep("upload");
        return;
      }
      setError(err instanceof Error ? err.message : "Analysis failed.");
      setStep("upload");
    }
  }, []);

  const onInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void handleFile(file);
    // Allow re-selecting the same file later.
    e.target.value = "";
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void handleFile(file);
  };

  const allAnswered =
    analysis?.questions.every((q) => (answers[q.id] ?? "").trim().length > 0) ??
    false;

  const submitAnswers = async () => {
    if (!analysis || !imageUrl || !scanId) return;
    setError(null);
    setStep("estimating");
    try {
      const { macros: result } = await postJson<{ macros: FoodMacros }>(
        "/api/scan/estimate",
        {
          scanId,
          image: imageUrl,
          analysis: {
            dishName: analysis.dishName,
            cuisine: analysis.cuisine,
            isSouthAsian: analysis.isSouthAsian,
          },
          answers: analysis.questions.map((q) => ({
            question: q.label,
            answer: answers[q.id] ?? "",
          })),
        },
      );
      setMacros(result);
      setPortion(1);
      setStep("result");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Estimate failed.");
      setStep("questions");
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {error && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600 dark:border-red-900 dark:bg-red-950 dark:text-red-400">
          {error}
        </p>
      )}

      {limitMessage && (
        <ScanLimitCard
          message={limitMessage}
          needsPayment={needsPayment}
          canUpgrade={canUpgrade}
          siteLimit={siteLimit}
        />
      )}

      {cooldownUntil !== null && (
        <ScanCooldownCard availableAt={cooldownUntil} onReady={endCooldown} />
      )}

      {/* Hidden file input drives every "choose a photo" affordance. */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={onInputChange}
        className="hidden"
      />

      {step === "upload" && !limitMessage && cooldownUntil === null && (
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={(e) => {
            // Moving over the zone's own children fires dragleave too;
            // only clear the highlight once the pointer really leaves.
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
              setDragActive(false);
            }
          }}
          onDrop={onDrop}
          className={dropZoneClass(dragActive)}
        >
          <Viewfinder icon={ScanIcon} active={dragActive} />
          <div>
            <p className="font-semibold">Upload a photo of your meal</p>
            <p className="mt-1 max-w-sm text-sm text-muted-foreground">
              Our AI estimates the macros — tuned for South Asian home cooking
              (ghee, oil, rich gravies) as well as everything else.
            </p>
          </div>
          <span className="mt-1 flex items-center gap-2 rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-orange-700">
            <UploadIcon className="size-4" />
            Upload Photo
          </span>
          <p className="text-xs text-muted-foreground">
            or drag &amp; drop · JPG, PNG, or WebP
          </p>
        </button>
      )}

      {(step === "analyzing" || step === "estimating") && (
        <div className="flex flex-col items-center gap-5 rounded-xl border border-border bg-card px-6 py-16 text-center">
          {imageUrl && (
            // biome-ignore lint/performance/noImgElement: transient local data URL, not a remote asset
            <img
              src={imageUrl}
              alt="Your meal"
              className="size-28 rounded-xl object-cover shadow-sm"
            />
          )}
          <div className="flex items-center gap-3">
            <Spinner />
            <p className="text-sm font-medium">
              {step === "analyzing"
                ? "Identifying your dish…"
                : "Crunching the macros…"}
            </p>
          </div>
          <p className="max-w-xs text-xs text-muted-foreground">
            {step === "analyzing"
              ? "Looking at what's on your plate."
              : "Factoring in your answers about portion and cooking fats."}
          </p>
        </div>
      )}

      {step === "questions" && analysis && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[220px_1fr]">
          {/* Left: what the AI saw */}
          <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
            {imageUrl && (
              // biome-ignore lint/performance/noImgElement: transient local data URL, not a remote asset
              <img
                src={imageUrl}
                alt="Your meal"
                className="aspect-square w-full rounded-lg object-cover"
              />
            )}
            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                <h2 className="font-semibold leading-tight">
                  {analysis.dishName}
                </h2>
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {analysis.cuisine}
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {analysis.isSouthAsian && (
                <span className="inline-flex items-center gap-1 rounded-full bg-orange-600/10 px-2 py-0.5 text-xs font-medium text-orange-700 dark:text-orange-400">
                  <SpiceIcon className="size-3" />
                  South Asian
                </span>
              )}
              {/* Same colour scale as the estimate badge and the Kitchen card —
                  this was hardcoded neutral, so "high" read grey here and green
                  everywhere else.

                  The "· dish match" suffix matters: this badge and the one on the
                  results screen measure different things (is this the right dish
                  vs are these the right numbers), and unqualified "confidence" on
                  both made a normal high→medium transition look like a bug. */}
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-xs font-medium",
                  CONFIDENCE_STYLES[analysis.confidence],
                )}
              >
                <span className="capitalize">{analysis.confidence}</span>{" "}
                confidence · dish match
              </span>
            </div>
            {analysis.description && (
              <p className="text-xs text-muted-foreground">
                {analysis.description}
              </p>
            )}
          </div>

          {/* Right: follow-up questions */}
          <div className="flex flex-col gap-5 rounded-xl border border-border bg-card p-5">
            <div>
              <h3 className="font-semibold">A few quick questions</h3>
              <p className="mt-0.5 text-sm text-muted-foreground">
                {analysis.isSouthAsian
                  ? "Ghee, oil, and portion make a huge difference — help us nail the numbers."
                  : "Portion and prep make a big difference — a couple of details sharpen the estimate."}
              </p>
            </div>

            {analysis.questions.map((q, i) => (
              <fieldset key={q.id} className="space-y-2">
                <legend className="text-sm font-medium">
                  <span className="text-muted-foreground">{i + 1}. </span>
                  {q.label}
                </legend>
                {q.helpText && (
                  <p className="text-xs text-muted-foreground">{q.helpText}</p>
                )}
                {q.type === "single" && q.options.length > 0 ? (
                  <>
                    <div className="flex flex-wrap gap-2">
                      {q.options.map((opt) => {
                        const other = isOtherOption(opt);
                        const selected = other
                          ? Boolean(otherActive[q.id])
                          : !otherActive[q.id] && answers[q.id] === opt;
                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => {
                              if (other) {
                                setOtherActive((prev) => ({
                                  ...prev,
                                  [q.id]: true,
                                }));
                                // Clear so they must type the specifics before continuing.
                                setAnswers((prev) => ({ ...prev, [q.id]: "" }));
                              } else {
                                setOtherActive((prev) => ({
                                  ...prev,
                                  [q.id]: false,
                                }));
                                setAnswers((prev) => ({
                                  ...prev,
                                  [q.id]: opt,
                                }));
                              }
                            }}
                            className={cn(
                              "rounded-lg border px-3 py-2 text-sm font-medium transition-colors",
                              selected
                                ? "border-orange-600 bg-orange-600/10 text-foreground"
                                : "border-border text-muted-foreground hover:bg-muted",
                            )}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                    {otherActive[q.id] && (
                      <input
                        type="text"
                        value={answers[q.id] ?? ""}
                        onChange={(e) =>
                          setAnswers((prev) => ({
                            ...prev,
                            [q.id]: e.target.value,
                          }))
                        }
                        placeholder="Please specify…"
                        className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-orange-500"
                      />
                    )}
                  </>
                ) : (
                  /* Fallback only. The schema forces multiple choice, so this is
                     unreachable unless a response comes back with no options —
                     in which case a text box beats a dead-end question. */
                  <input
                    type="text"
                    value={answers[q.id] ?? ""}
                    onChange={(e) =>
                      setAnswers((prev) => ({
                        ...prev,
                        [q.id]: e.target.value,
                      }))
                    }
                    placeholder="Type your answer…"
                    className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                )}
              </fieldset>
            ))}

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={submitAnswers}
                disabled={!allAnswered}
                className="flex items-center gap-2 rounded-lg bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Calculate macros
              </button>
              <button
                type="button"
                onClick={reset}
                className="rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                Start over
              </button>
              {!allAnswered && (
                <span className="text-xs text-muted-foreground">
                  Answer all questions to continue.
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {step === "result" && macros && shown && (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-[200px_1fr]">
            {/* Calories headline */}
            <div className="flex flex-col items-center justify-center gap-1 rounded-xl border border-orange-600/30 bg-orange-600/5 p-5 text-center">
              {imageUrl && (
                // biome-ignore lint/performance/noImgElement: transient local data URL, not a remote asset
                <img
                  src={imageUrl}
                  alt="Your meal"
                  className="mb-2 size-20 rounded-xl object-cover shadow-sm"
                />
              )}
              <span className="text-4xl font-bold tracking-tight text-orange-600">
                {Math.round(shown.calories).toLocaleString()}
              </span>
              <span className="text-sm font-semibold text-muted-foreground">
                kcal
              </span>
              <p className="mt-1 text-xs text-muted-foreground">
                {servingShown}
              </p>
            </div>

            {/* Macro tiles */}
            <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-semibold leading-tight">
                    {macros.dishName}
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    {portion === 1
                      ? "Per portion"
                      : `${formatPortion(portion)}× the estimated portion`}
                  </p>
                </div>
                {/* Confidence in the numbers, not in the dish ID — see the
                    identify badge above. */}
                <span
                  className={cn(
                    "rounded-full px-2.5 py-0.5 text-xs font-medium",
                    CONFIDENCE_STYLES[macros.confidence],
                  )}
                >
                  <span className="capitalize">{macros.confidence}</span>{" "}
                  confidence · macros
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                <MacroTile label="Protein" value={shown.protein} />
                <MacroTile label="Carbs" value={shown.carbs} />
                <MacroTile label="Fat" value={shown.fat} />
                <MacroTile label="Fiber" value={shown.fiber} />
                <MacroTile label="Sugar" value={shown.sugar} />
              </div>
            </div>
          </div>

          {(macros.assumptions.length > 0 || macros.tip) && (
            <div className="rounded-xl border border-border bg-card p-5">
              {macros.assumptions.length > 0 && (
                <>
                  <h3 className="text-sm font-semibold">What we assumed</h3>
                  <ul className="mt-2 space-y-1.5">
                    {withOccurrenceKeys(macros.assumptions, (x) => x).map(
                      ({ key, item: a }) => (
                        <li
                          // The model can repeat an assumption, so text alone
                          // isn't unique.
                          key={key}
                          className="flex gap-2 text-sm text-muted-foreground"
                        >
                          <span className="mt-2 size-1 shrink-0 rounded-full bg-orange-600" />
                          {a}
                        </li>
                      ),
                    )}
                  </ul>
                </>
              )}
              {macros.tip && (
                <p className="mt-4 rounded-lg bg-muted/60 px-3 py-2 text-sm text-muted-foreground">
                  💡 {macros.tip}
                </p>
              )}
            </div>
          )}

          {logError && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600 dark:border-red-900 dark:bg-red-950 dark:text-red-400">
              {logError}
            </p>
          )}

          {logState === "saved" ? (
            <LoggedCard
              calories={shown.calories}
              mealTime={mealTime}
              bounds={bounds}
              anotherLabel="Scan another"
              anotherIcon={<UploadIcon className="size-4" />}
              onAnother={reset}
            />
          ) : (
            <>
              <div className="rounded-xl border border-border bg-card p-5">
                <PortionPicker
                  value={portion}
                  onChange={setPortion}
                  label="How much of it did you eat?"
                />
              </div>
              <MealTimeField
                value={mealTime}
                onChange={setMealTime}
                bounds={bounds}
              />
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={handleLog}
                  disabled={logState === "saving" || timeInFuture}
                  className="flex items-center gap-2 rounded-lg bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {logState === "saving" ? (
                    <>
                      <Spinner onBrand />
                      Logging…
                    </>
                  ) : (
                    <>
                      <PlusIcon className="size-4" />
                      Log this meal
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMacros(null);
                    setStep("questions");
                  }}
                  className="rounded-lg border border-border px-4 py-2.5 text-sm font-medium transition-colors hover:bg-muted"
                >
                  Adjust answers
                </button>
                <button
                  type="button"
                  onClick={reset}
                  className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  <UploadIcon className="size-4" />
                  Scan another meal
                </button>
              </div>
            </>
          )}

          {/* Saving is offered whether or not the meal was logged — a dish worth
              keeping is worth keeping either way. */}
          <div className="flex flex-wrap items-center gap-3">
            <SaveToKitchenButton
              defaultName={macros.dishName}
              dish={{
                source: "photo",
                thumbUrl,
                // The portion as eaten, so a Kitchen re-log matches it.
                servingSummary: servingShown,
                cuisine: analysis?.cuisine ?? null,
                isSouthAsian: analysis?.isSouthAsian ?? false,
                calories: shown.calories,
                protein: shown.protein,
                carbs: shown.carbs,
                fat: shown.fat,
                fiber: shown.fiber,
                sugar: shown.sugar,
                confidence: macros.confidence,
                prepAnswers:
                  analysis?.questions.map((q) => ({
                    question: q.label,
                    answer: answers[q.id] ?? "",
                  })) ?? [],
                assumptions: macros.assumptions,
                tip: macros.tip,
              }}
            />
            <p className="max-w-xs text-xs text-muted-foreground">
              Eat this often? Save it and log it next time in one tap.
            </p>
          </div>

          {/* Reworded rather than removed. "Actual values vary" read as a legal
              hedge that undercut the number directly above it; this says the same
              thing by pointing at the assumptions list, which is more useful and
              matches the app's whole pitch of showing its reasoning. */}
          <p className="text-center text-xs text-muted-foreground">
            Estimated from your photo and your answers — see the assumptions
            above.
          </p>
        </div>
      )}
    </div>
  );
}

function MacroTile({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border border-border bg-muted/30 px-3 py-3 text-center">
      <p className="text-xl font-bold tracking-tight">{Math.round(value)}g</p>
      <p className="mt-0.5 text-xs text-muted-foreground">{label}</p>
    </div>
  );
}

/** `onBrand` for use inside an orange button, where an orange ring vanishes. */
function Spinner({ onBrand = false }: { onBrand?: boolean }) {
  return (
    <span
      className={cn(
        "size-5 animate-spin rounded-full border-2 border-t-transparent",
        onBrand ? "border-white" : "border-orange-600",
      )}
      aria-hidden="true"
    />
  );
}

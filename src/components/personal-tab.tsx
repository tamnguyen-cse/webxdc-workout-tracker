import { useState, type ReactNode } from "react";

import { ask } from "@/components/ask-dialog";
import {
  BoltIcon,
  CakeIcon,
  FlameIcon,
  GenderIcon,
  ProteinIcon,
  RangeIcon,
  RulerIcon,
  ScaleIcon,
  TargetIcon,
  WorkoutIcon,
} from "@/components/icons";
import { Pill } from "@/components/pills";
import { BlockHeading, Panel, Prop, RecordPage } from "@/components/record-page";
import { TabHero } from "@/components/tab-hero";
import {
  PD_FIELDS,
  bmiCategory,
  outOfRange,
  pdNum,
  personalDirty,
  personalDraft,
  personalResults,
  savePersonal,
  type NumericField,
  type PersonalDraft,
} from "@/lib/personal";
import { personalHero } from "@/lib/heroes";
import { pageSummary } from "@/lib/summary";
import type { AppState } from "@/lib/types";
import { GlassButton, GlassTabs, GlassInput } from "@/ui";

type Change = (next: (current: AppState) => AppState) => void;

/* Line icons for the body data rows, as on every other tab; emoji drew in their own colours. */
const FIELD_ICON: Record<NumericField, ReactNode> = {
  height: <RulerIcon />,
  weight: <ScaleIcon />,
  age: <CakeIcon />,
  freq: <WorkoutIcon />,
};

/* A calculator: its name and result, then how it is worked out. */
function Calc({
  label,
  icon,
  desc,
  children,
}: {
  label: string;
  icon: ReactNode;
  desc: string;
  children: ReactNode;
}) {
  return (
    <div className="border-b border-black/5 py-2.5 last:border-0 dark:border-white/10">
      <div className="flex items-baseline gap-3">
        {/* Inline, not flex, so the label keeps its text baseline beside the result. */}
        <span className="w-32 shrink-0 text-sm text-neutral-500">
          <span className="mr-1.5 inline-block align-[-3px] [&_svg]:size-4">{icon}</span>
          {label}
        </span>
        <span className="min-w-0 flex-1 text-[15px]">{children}</span>
      </div>
      <p className="mt-1 text-xs text-neutral-500">{desc}</p>
    </div>
  );
}

const Needs = ({ what }: { what: string }) => (
  <span className="text-neutral-400">Needs {what}</span>
);

function Calculations({ data }: { data: AppState }) {
  const r = personalResults(data.personal);
  const cat = r.bmi ? bmiCategory(r.bmi) : null;
  return (
    <Panel className="!py-1">
      <Calc
        label="BMI"
        icon={<ScaleIcon />}
        desc="Body mass index = weight ÷ height² (m). Under 18.5 underweight, 18.5–24.9 normal, 25–29.9 overweight, 30+ obese. Adults only; muscle mass reads as overweight."
      >
        {r.bmi && cat ? (
          <span className="flex items-center gap-2">
            <b>{r.bmi.toFixed(1)}</b>
            <Pill color={cat.color}>{cat.label}</Pill>
          </span>
        ) : (
          <Needs what="height and weight" />
        )}
      </Calc>
      <Calc
        label="Healthy range"
        icon={<RangeIcon />}
        desc="The weight range that gives a BMI of 18.5–24.9 at your height."
      >
        {r.range ? `${r.range[0]}–${r.range[1]} kg` : <Needs what="height" />}
      </Calc>
      <Calc
        label="BMR"
        icon={<FlameIcon />}
        desc="Basal metabolic rate (Mifflin–St Jeor): energy burnt at complete rest."
      >
        {r.bmr ? `${r.bmr} kcal/day` : <Needs what="height, weight and age" />}
      </Calc>
      <Calc
        label="TDEE"
        icon={<BoltIcon />}
        desc="Total daily energy expenditure = BMR × activity factor: 0 workouts/week ×1.2, 1–3 ×1.375, 4–5 ×1.55, 6–7 ×1.725, 8+ ×1.9. Eating this much keeps your weight steady."
      >
        {r.tdee && r.act ? (
          `${r.tdee} kcal/day · ${r.act.label} (×${r.act.factor})`
        ) : (
          <Needs what="BMR inputs and workouts/week" />
        )}
      </Calc>
      <Calc
        label="Calories"
        icon={<TargetIcon />}
        desc="TDEE − 500 kcal loses about 0.5 kg a week (never below BMR); TDEE + 300 kcal is a lean bulk."
      >
        {r.tdee && r.bmr ? (
          `lose ${Math.max(r.bmr, r.tdee - 500)} · keep ${r.tdee} · gain ${r.tdee + 300} kcal/day`
        ) : (
          <Needs what="TDEE" />
        )}
      </Calc>
      <Calc
        label="Protein"
        icon={<ProteinIcon />}
        desc="1.6–2.2 g per kg of body weight a day supports muscle gain from training."
      >
        {r.protein ? `${r.protein[0]}–${r.protein[1]} g/day` : <Needs what="weight" />}
      </Calc>
    </Panel>
  );
}

function BodyDataEditor({
  draft,
  onDraft,
}: {
  draft: PersonalDraft;
  onDraft: (alter: (d: PersonalDraft) => PersonalDraft) => void;
}) {
  const bad = outOfRange(draft);
  return (
    <>
      <Panel>
        {PD_FIELDS.map((f) => (
          <Prop key={f.key} label={f.label} icon={FIELD_ICON[f.key]}>
            <span className="flex items-center gap-2">
              <GlassInput
                aria-label={`${f.label} (${f.unit})`}
                type="number"
                inputMode="decimal"
                min={f.min}
                max={f.max}
                step={f.step}
                placeholder={`${f.min}–${f.max}`}
                material="tinted"
                className="w-32 bg-neutral-100 dark:bg-neutral-800"
                value={draft[f.key]}
                onValueChange={(v) => onDraft((d) => ({ ...d, [f.key]: v }))}
              />
              <span className="text-sm text-neutral-500">{f.unit}</span>
            </span>
          </Prop>
        ))}
        <Prop label="Gender" icon={<GenderIcon />}>
          <GlassTabs
            aria-label="Gender"
            value={draft.gender}
            onValueChange={(gender) => onDraft((d) => ({ ...d, gender }))}
            options={[
              { value: "m", label: "Male" },
              { value: "f", label: "Female" },
            ]}
          />
        </Prop>
      </Panel>
      {bad.length > 0 && (
        <p role="status" className="mt-3 text-sm text-orange-700 dark:text-orange-300">
          Out of range: {bad.map((f) => `${f.label} ${f.min}–${f.max} ${f.unit}`).join(", ")}. Such
          a value is kept but left out of the calculations.
        </p>
      )}
      <p className="mt-3 text-sm text-neutral-500">
        Gender picks the BMR formula. Kept on this device and in backups (Settings → Make a backup).
      </p>
    </>
  );
}

/** The Personal tab: body data, the calculators it feeds, and its editor. */
export function PersonalTab({ data, change }: { data: AppState; change: Change }) {
  const [draft, setDraft] = useState<PersonalDraft | null>(null);
  const p = data.personal;

  const save = () => {
    if (!draft) return;
    if (personalDirty(draft, p)) {
      const next = savePersonal(draft);
      change((s) => ({ ...s, personal: next }));
    }
    setDraft(null);
  };

  const cancel = async () => {
    if (
      draft &&
      personalDirty(draft, p) &&
      !(await ask({ title: "Discard unsaved changes?", confirm: "Discard" }))
    )
      return;
    setDraft(null);
  };

  return (
    <div className="flex flex-col gap-3">
      <TabHero page="personal" summary={pageSummary(data, "personal")} {...personalHero(data)}>
        <div className="flex justify-end">
          <GlassButton
            size="lg"
            title="Edit (E)"
            data-key="edit"
            onClick={() => setDraft(personalDraft(p))}
          >
            Edit
          </GlassButton>
        </div>
      </TabHero>
      <Panel>
        {PD_FIELDS.map((f) => {
          const v = pdNum(p, f.key);
          return (
            <Prop key={f.key} label={f.label} icon={FIELD_ICON[f.key]}>
              {v === null ? "" : `${v} ${f.unit}`}
            </Prop>
          );
        })}
        <Prop label="Gender" icon={<GenderIcon />}>
          {p.gender === "f" ? "Female" : "Male"}
        </Prop>
      </Panel>
      <BlockHeading>Calculations</BlockHeading>
      <Calculations data={data} />

      {draft && (
        <RecordPage
          crumb="Personal"
          title={
            <h2 className="text-[28px] leading-tight font-extrabold tracking-tight">Body data</h2>
          }
          onClose={() => void cancel()}
          onSave={save}
          actions={
            <GlassButton
              material="tinted"
              className="bg-blue-600 text-white"
              title="Save (⌘Enter)"
              onClick={save}
            >
              Save
            </GlassButton>
          }
        >
          <BodyDataEditor
            draft={draft}
            onDraft={(alter) => setDraft((cur) => (cur ? alter(cur) : cur))}
          />
        </RecordPage>
      )}
    </div>
  );
}

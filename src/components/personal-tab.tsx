import { useContext, useState, type ReactNode } from "react";

import {
  BoltIcon,
  FlameIcon,
  ProteinIcon,
  RangeIcon,
  ScaleIcon,
  TargetIcon,
} from "@/components/icons";
import { VisibleContext } from "@/components/nav";
import { PAGE } from "@/components/pages";
import { Panel } from "@/components/pills";
import { personalHero } from "@/lib/heroes";
import {
  PD_FIELDS,
  outOfRange,
  pdNum,
  personalDirty,
  personalDraft,
  personalResults,
  savePersonal,
  type PersonalDraft,
} from "@/lib/personal";
import { pageSummary } from "@/lib/summary";
import type { AppState } from "@/lib/types";
import {
  AFTER_DIALOG_MS,
  BlockTitle,
  EditorPage,
  FIELD,
  GlassButton,
  GlassTabs,
  Row,
  Rows,
  TabHero,
  toast,
} from "@/ui";

type Change = (next: (current: AppState) => AppState) => void;

/* A calculator: its name and result, then how it is worked out. A result the band's card
   already shows is left out here (no children); the row still says how it is worked out. */
function Calc({
  label,
  icon,
  desc,
  children,
}: {
  label: string;
  icon: ReactNode;
  desc: string;
  children?: ReactNode;
}) {
  return (
    <div className="border-b border-black/5 py-2.5 last:border-0 dark:border-white/10">
      <div className="flex items-baseline gap-3">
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
  return (
    <Panel className="!py-1">
      <Calc
        label="BMI"
        icon={<ScaleIcon />}
        desc="Body mass index = weight ÷ height² (m). Under 18.5 underweight, 18.5–24.9 normal, 25–29.9 overweight, 30+ obese. Adults only; muscle mass reads as overweight."
      >
        {r.bmi ? null : <Needs what="height and weight" />}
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
        {r.bmr ? r.tdee ? `${r.bmr} kcal/day` : null : <Needs what="height, weight and age" />}
      </Calc>
      <Calc
        label="TDEE"
        icon={<BoltIcon />}
        desc="Total daily energy expenditure = BMR × activity factor: 0 workouts/week ×1.2, 1–3 ×1.375, 4–5 ×1.55, 6–7 ×1.725, 8+ ×1.9. Eating this much keeps your weight steady."
      >
        {r.tdee && r.act ? (
          `${r.act.label} (×${r.act.factor})`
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
          `lose ${Math.max(r.bmr, r.tdee - 500)} · gain ${r.tdee + 300} kcal/day`
        ) : (
          <Needs what="TDEE" />
        )}
      </Calc>
      <Calc
        label="Protein"
        icon={<ProteinIcon />}
        desc="1.6–2.2 g per kg of body weight a day supports muscle gain from training."
      >
        {r.protein ? null : <Needs what="weight" />}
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
      <Rows>
        {PD_FIELDS.map((f) => (
          <Row key={f.key} label={f.label}>
            <input
              aria-label={`${f.label} (${f.unit})`}
              type="text"
              inputMode="decimal"
              placeholder={`${f.min}–${f.max}`}
              value={draft[f.key]}
              onChange={(e) => onDraft((d) => ({ ...d, [f.key]: e.target.value }))}
              className={`w-28 text-right ${FIELD}`}
            />
            <span className="w-16 shrink-0 text-left text-sm text-neutral-500">{f.unit}</span>
          </Row>
        ))}
        <Row label="Gender">
          <GlassTabs
            aria-label="Gender"
            value={draft.gender}
            onValueChange={(gender) => onDraft((d) => ({ ...d, gender }))}
            options={[
              { value: "m", label: "Male" },
              { value: "f", label: "Female" },
            ]}
          />
        </Row>
      </Rows>
      {bad.length > 0 && (
        <p role="status" className="text-sm text-orange-700 dark:text-orange-300">
          Out of range: {bad.map((f) => `${f.label} ${f.min}–${f.max} ${f.unit}`).join(", ")}. Such
          a value is kept but left out of the calculations.
        </p>
      )}
      <p className="text-sm text-neutral-500">
        Gender picks the BMR formula. Kept on this device and in backups (Settings → Make a backup).
      </p>
    </>
  );
}

/** The Personal tab: body data, the calculators it feeds, and its editor. */
export function PersonalTab({ data, change }: { data: AppState; change: Change }) {
  const visible = useContext(VisibleContext);
  const [draft, setDraft] = useState<PersonalDraft | null>(null);
  const p = data.personal;

  const save = () => {
    if (!draft) return;
    const changed = personalDirty(draft, p);
    if (changed) {
      const next = savePersonal(draft);
      change((s) => ({ ...s, personal: next }));
    }
    setDraft(null);
    if (changed) setTimeout(() => toast.success("Body data saved"), AFTER_DIALOG_MS);
  };

  return (
    <div className="flex flex-col gap-3">
      <TabHero
        tone="pink"
        icon={PAGE.personal.icon}
        title={PAGE.personal.title}
        summary={pageSummary(data, "personal")}
        {...personalHero(data)}
      >
        <div className="flex justify-end">
          <GlassButton size="lg" onClick={() => setDraft(personalDraft(p))}>
            Edit
          </GlassButton>
        </div>
      </TabHero>
      <Rows>
        {PD_FIELDS.map((f) => {
          const v = pdNum(p, f.key);
          return (
            <Row key={f.key} label={f.label}>
              {v === null ? "" : `${v} ${f.unit}`}
            </Row>
          );
        })}
        <Row label="Gender">{p.gender === "f" ? "Female" : "Male"}</Row>
      </Rows>
      <BlockTitle>Calculations</BlockTitle>
      <Calculations data={data} />

      {visible && draft && (
        <EditorPage
          crumb="Personal / Edit"
          dirty={personalDirty(draft, p)}
          onSave={save}
          onClose={() => setDraft(null)}
        >
          <h1 className="text-[28px] leading-tight font-extrabold tracking-tight">Body data</h1>
          <BodyDataEditor
            draft={draft}
            onDraft={(alter) => setDraft((cur) => (cur ? alter(cur) : cur))}
          />
        </EditorPage>
      )}
    </div>
  );
}

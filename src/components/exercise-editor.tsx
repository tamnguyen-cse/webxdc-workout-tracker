import { useState } from "react";

import { ChoicePopover } from "@/components/choice-popover";
import { LevelPill, VideoLink } from "@/components/pills";
import { BlockHeading, Panel, Prop } from "@/components/record-page";
import { normaliseLink, type ExerciseDraft } from "@/lib/library";
import { isTime } from "@/lib/migrations";
import { cyclesUsing, hasLoggedSets, libraryEx, usedIn } from "@/lib/model";
import type { AppState } from "@/lib/types";
import { plural } from "@/lib/units";
import { GlassButton, GlassTabs, GlassInput } from "@/ui";

/** The big title of an editor, which is the record's name field. */
export const TitleField = ({
  value,
  onChange,
  placeholder,
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  label: string;
}) => (
  <input
    aria-label={label}
    value={value}
    placeholder={placeholder}
    onChange={(e) => onChange(e.target.value)}
    className="w-full bg-transparent text-[28px] leading-tight font-extrabold tracking-tight outline-none placeholder:text-neutral-400"
  />
);

/* A link reads as "▶ video" with Change and Remove; it is a field only while it is typed. */
function VideoField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(value);
  const commit = () => {
    onChange(normaliseLink(text));
    setEditing(false);
  };
  if (editing || !value)
    return (
      <span className="flex items-center gap-2">
        <GlassInput
          aria-label="Video link"
          placeholder="Paste video link"
          material="tinted"
          className="min-w-0 flex-1 bg-neutral-100 dark:bg-neutral-800"
          value={text}
          onValueChange={setText}
          onBlur={() => text !== value && commit()}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit();
            if (e.key === "Escape" && editing) {
              e.stopPropagation();
              e.preventDefault();
              setText(value);
              setEditing(false);
            }
          }}
        />
      </span>
    );
  return (
    <span className="flex flex-wrap items-center gap-2">
      <VideoLink url={value} />
      <GlassButton
        onClick={() => {
          setText(value);
          setEditing(true);
        }}
      >
        Change
      </GlassButton>
      <GlassButton
        onClick={() => {
          setText("");
          onChange("");
        }}
      >
        Remove
      </GlassButton>
    </span>
  );
}

/** The exercise editor's body: the same rows as its view, with controls in them. */
export function ExerciseEditorBody({
  data,
  id,
  draft,
  onDraft,
}: {
  data: AppState;
  id: string | null;
  draft: ExerciseDraft;
  /** Changes the draft from its latest value. */
  onDraft: (change: (d: ExerciseDraft) => ExerciseDraft) => void;
}) {
  const levels = data.settings.levels;
  // a level the list no longer has stays selectable on an exercise that still carries it
  const ids = levels.map((l) => l.id);
  if (!ids.includes(draft.level)) ids.push(draft.level);
  const saved = id ? libraryEx(data, id) : null;
  const locked = !!saved && hasLoggedSets(data, saved.id);
  const days = id ? usedIn(data, id) : [];
  const cycles = id ? cyclesUsing(data, id) : 0;
  return (
    <>
      <Panel>
        <Prop label="Level">
          <ChoicePopover
            title="Level"
            value={String(draft.level)}
            options={ids.map((l) => ({
              value: String(l),
              label: <LevelPill levels={levels} level={l} />,
            }))}
            onChange={(v) => onDraft((d) => ({ ...d, level: Number(v) }))}
          />
        </Prop>
        <Prop label="Counted by" stack>
          {locked ? (
            <>
              {isTime(saved) ? "Time (s)" : "Reps"}
              <span className="block text-sm text-neutral-500">
                It has logged sets. Duplicate it to count it another way.
              </span>
            </>
          ) : (
            <GlassTabs
              aria-label="Counted by"
              value={draft.by}
              onValueChange={(by) => onDraft((d) => ({ ...d, by }))}
              options={[
                { value: "reps", label: "Reps" },
                { value: "time", label: "Time (s)" },
              ]}
            />
          )}
        </Prop>
        <Prop label="Type" stack>
          <GlassTabs
            aria-label="Type"
            value={draft.bw ? "bw" : "wt"}
            onValueChange={(v) => onDraft((d) => ({ ...d, bw: v === "bw" }))}
            options={[
              { value: "bw", label: "Bodyweight" },
              { value: "wt", label: "Weights" },
            ]}
          />
        </Prop>
        <Prop label="Video">
          <VideoField value={draft.video} onChange={(video) => onDraft((d) => ({ ...d, video }))} />
        </Prop>
      </Panel>
      <BlockHeading>Notes</BlockHeading>
      <textarea
        aria-label="Notes"
        rows={4}
        placeholder="Ring height, cues…"
        value={draft.notes}
        onChange={(e) => onDraft((d) => ({ ...d, notes: e.target.value }))}
        className="w-full rounded-2xl bg-white p-4 text-[16px] outline-none focus:ring-2 focus:ring-blue-500 dark:bg-neutral-900"
      />
      <p className="mt-3 text-sm text-neutral-500">
        {id
          ? `Used in ${days.length ? days.join(", ") : "no days"}${cycles ? ` · ${plural(cycles, "cycle")}` : ""}. ` +
            "An edit here shows up everywhere it is used; logged sets are untouched."
          : "Saving adds it to the library: then pick it in a plan day from the Plan tab."}
      </p>
    </>
  );
}

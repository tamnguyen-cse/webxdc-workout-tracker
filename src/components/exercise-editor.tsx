import { useState } from "react";

import { VideoLink } from "@/components/pills";
import { levelOf } from "@/lib/levels";
import { normaliseLink, type ExerciseDraft } from "@/lib/library";
import { isTime } from "@/lib/migrations";
import { cyclesUsing, hasLoggedSets, libraryEx, usedIn } from "@/lib/model";
import type { AppState } from "@/lib/types";
import { plural } from "@/lib/units";
import { BlockTitle, ChoicePopover, FIELD, GlassButton, GlassTabs, Row, Rows } from "@/ui";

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
      <input
        type="url"
        aria-label="Video link"
        placeholder="Paste video link"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => text !== value && commit()}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commit();
          }
          if (e.key === "Escape" && editing) {
            e.stopPropagation();
            e.preventDefault();
            setText(value);
            setEditing(false);
          }
        }}
        className={`w-48 sm:w-64 ${FIELD}`}
      />
    );
  return (
    <span className="flex flex-wrap items-center justify-end gap-2">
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
      <Rows>
        <Row label="Level">
          <ChoicePopover
            title="Level"
            value={String(draft.level)}
            options={ids.map((l) => {
              const lv = levelOf(levels, l);
              return { value: String(l), label: `${lv.id} · ${lv.name}`, colour: lv.color };
            })}
            onChange={(v) => onDraft((d) => ({ ...d, level: Number(v) }))}
          />
        </Row>
        <Row label="Counted by">
          {locked ? (
            <div className="text-right">
              <div>{isTime(saved) ? "Time (s)" : "Reps"}</div>
              <span className="block text-xs text-neutral-500">
                It has logged sets. Duplicate it to count it another way.
              </span>
            </div>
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
        </Row>
        <Row label="Type">
          <GlassTabs
            aria-label="Type"
            value={draft.bw ? "bw" : "wt"}
            onValueChange={(v) => onDraft((d) => ({ ...d, bw: v === "bw" }))}
            options={[
              { value: "bw", label: "Bodyweight" },
              { value: "wt", label: "Weights" },
            ]}
          />
        </Row>
        <Row label="Video">
          <VideoField value={draft.video} onChange={(video) => onDraft((d) => ({ ...d, video }))} />
        </Row>
      </Rows>
      <BlockTitle>Notes</BlockTitle>
      <textarea
        aria-label="Notes"
        rows={3}
        placeholder="Add notes…"
        value={draft.notes}
        onChange={(e) => onDraft((d) => ({ ...d, notes: e.target.value }))}
        className="w-full rounded-2xl bg-white p-4 text-[16px] outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-[#3291FF] dark:bg-neutral-900"
      />
      <p className="text-sm text-neutral-500">
        {id
          ? `Used in ${days.length ? days.join(", ") : "no days"}${cycles ? ` · ${plural(cycles, "cycle")}` : ""}. ` +
            "An edit here shows up everywhere it is used; logged sets are untouched."
          : "Saving adds it to the library: then pick it in a plan day from the Plan tab."}
      </p>
    </>
  );
}

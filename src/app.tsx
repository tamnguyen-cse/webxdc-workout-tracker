import { live, sessionCount } from "@/lib/model";
import { plural } from "@/lib/units";
import { useAppData } from "@/lib/use-app-data";

/* Phase 1 of the move to liquid glass: the data layer only. This page shows that the saved
   data loads; the shell, tabs and dialogs arrive in the next phases (the Prism build in
   prism/ is the working app until then). */
export function App() {
  const { data, error } = useAppData();

  return (
    <div className="mx-auto min-h-dvh max-w-xl px-4 pt-[max(16px,env(safe-area-inset-top))] pb-[max(16px,env(safe-area-inset-bottom))]">
      <header className="mb-4 flex h-14 items-center">
        <h1 className="text-2xl font-bold tracking-tight">Workout Tracker</h1>
      </header>

      {error && (
        <p
          role="alert"
          className="mb-4 rounded-2xl bg-red-100 p-4 text-sm text-red-800 dark:bg-red-950 dark:text-red-200"
        >
          Saved data could not be read, so nothing is saved until this is fixed: {error}
        </p>
      )}

      <ul className="rounded-2xl bg-white p-4 text-sm leading-7 dark:bg-neutral-900">
        <li>{plural(live(data.exercises).length, "exercise")}</li>
        <li>{plural(live(data.templates).length, "plan")}</li>
        <li>{plural(live(data.cycles).length, "cycle")}</li>
        <li>{plural(sessionCount(data), "session")}</li>
      </ul>
    </div>
  );
}

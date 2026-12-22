import { Component, type ErrorInfo, type ReactNode } from "react";

type State = { error: Error | null };

/* The last line of defence: an error while rendering shows a message and a way back, instead
   of the blank page React leaves when nothing catches it. Saved data is untouched. */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error(error, info.componentStack);
  }

  override render(): ReactNode {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div role="alert" className="mx-auto flex max-w-md flex-col gap-3 p-6">
        <h1 className="text-xl font-bold">Something went wrong</h1>
        <p className="text-sm text-neutral-500">
          The app stopped on an error. Your saved data is unchanged. Reload to carry on.
        </p>
        <pre className="text-xs whitespace-pre-wrap text-neutral-500">{error.message}</pre>
        <button
          type="button"
          className="self-start rounded-full bg-indigo-600 px-4 py-2 text-sm font-semibold text-white"
          onClick={() => location.reload()}
        >
          Reload
        </button>
      </div>
    );
  }
}

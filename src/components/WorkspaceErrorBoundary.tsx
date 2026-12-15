import React from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { translateMessage } from "../i18n";
import { loadWorkspaceSettings } from "../services/storage";

interface Props {
  label?: string;
  onReset?: () => void;
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class WorkspaceErrorBoundary extends React.Component<Props, State> {
  state: State = { hasError: false, message: "" };

  static getDerivedStateFromError(error: unknown): State {
    const message =
      error instanceof Error ? error.message : "An unexpected rendering error occurred.";
    return { hasError: true, message };
  }

  componentDidCatch(error: unknown) {
    console.error(`[Moon ${this.props.label || "Workspace"}] ErrorBoundary caught:`, error);
  }

  handleRecover = () => {
    this.setState({ hasError: false, message: "" });
    this.props.onReset?.();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const lang = loadWorkspaceSettings().language;

    return (
      <div className="flex h-full w-full items-center justify-center bg-[#FAF8F8] p-6">
        <div className="max-w-md rounded-2xl border border-[#F3C6C8] bg-white p-6 text-center shadow-sm">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#FDF2F2] text-[#B81D24]">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <h3 className="mt-3 font-display text-base font-bold text-[#1C1917]">
            {translateMessage(lang, "error.title", { label: this.props.label || "Editor" })}
          </h3>
          <p className="mt-1.5 text-xs leading-relaxed text-[#57534E]">
            {this.state.message || translateMessage(lang, "error.defaultMessage")}
          </p>
          <button
            type="button"
            onClick={this.handleRecover}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#B81D24] px-4 py-2 text-xs font-semibold text-white hover:bg-[#96161C]"
          >
            <RotateCcw className="h-3.5 w-3.5" /> {translateMessage(lang, "error.reload")}
          </button>
        </div>
      </div>
    );
  }
}

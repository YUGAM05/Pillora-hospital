"use client";

import { Component, type ErrorInfo, type ReactNode } from "react";

type Props = {
    /** Short name shown in the fallback, e.g. "Payments". */
    name?: string;
    children: ReactNode;
};

type State = { error: Error | null };

/**
 * Keeps one failing dashboard section from replacing the whole page with the
 * global "Something went wrong" screen. Shows a small inline card with a retry.
 */
export default class SectionErrorBoundary extends Component<Props, State> {
    state: State = { error: null };

    static getDerivedStateFromError(error: Error): State {
        return { error };
    }

    componentDidCatch(error: Error, info: ErrorInfo) {
        console.error(`[SectionErrorBoundary${this.props.name ? `:${this.props.name}` : ""}]`, error, info.componentStack);
    }

    reset = () => this.setState({ error: null });

    render() {
        if (!this.state.error) return this.props.children;
        return (
            <div role="alert" className="rounded-2xl border border-red-100 bg-red-50 p-6 text-center">
                <p className="font-bold text-red-700">
                    {this.props.name ? `The ${this.props.name} section couldn't load.` : "This section couldn't load."}
                </p>
                <p className="mt-1 text-sm text-red-600">The rest of the dashboard still works.</p>
                <button
                    type="button"
                    onClick={this.reset}
                    className="mt-4 rounded-xl bg-white px-4 py-2 text-sm font-bold text-red-700 shadow-sm border border-red-200 hover:bg-red-100"
                >
                    Try again
                </button>
            </div>
        );
    }
}

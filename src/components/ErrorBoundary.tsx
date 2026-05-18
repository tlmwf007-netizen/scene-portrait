'use client';

import { Component, type ReactNode } from 'react';

interface Props { children: ReactNode; }
interface State { hasError: boolean; error: string | null; }

export default class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, error: null };

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex flex-col items-center justify-center min-h-[50vh] text-center px-4">
          <p className="text-[15px] text-[#86868b] mb-2">页面出了点问题</p>
          <p className="text-[13px] text-[#afafb2] mb-5">{this.state.error || '未知错误'}</p>
          <button onClick={() => { this.setState({ hasError: false, error: null }); window.location.reload(); }}
            className="px-5 py-2 rounded-xl border border-[#d2d2d7] text-[13px] text-[#1d1d1f] hover:bg-[#1d1d1f] hover:text-white transition-all">
            刷新页面
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

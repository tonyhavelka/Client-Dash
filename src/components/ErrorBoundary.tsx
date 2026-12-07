import { Component, type ErrorInfo, type ReactNode } from 'react';
import { FIREBASE_CONFIG, type FirestoreErrorInfo } from '../firebase.ts';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
  parsedInfo: FirestoreErrorInfo | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
    parsedInfo: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    let parsedInfo: FirestoreErrorInfo | null = null;
    try {
      const candidate = JSON.parse(error.message) as FirestoreErrorInfo;
      if (candidate && typeof candidate.error === 'string' && 'operationType' in candidate) {
        parsedInfo = candidate;
      }
    } catch {
      // plain runtime error
    }
    return {
      hasError: true,
      message: parsedInfo ? parsedInfo.error : error.message,
      parsedInfo,
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Client Dash ErrorBoundary caught:', error, errorInfo);
  }

  private handleReset = () => {
    this.setState({ hasError: false, message: '', parsedInfo: null });
    window.location.reload();
  };

  public render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const isQuotaError =
      this.state.message.includes('Quota exceeded') ||
      this.state.message.includes('Free daily read units');
    const isPermissionError =
      this.state.message.includes('Missing or insufficient permissions') ||
      this.state.message.includes('PERMISSION_DENIED');

    const consoleDbUrl = `https://console.firebase.google.com/project/${FIREBASE_CONFIG.projectId}/firestore/databases/${FIREBASE_CONFIG.firestoreDatabaseId}/data?openUpgradeDialog=true`;

    return (
      <div className="min-h-screen bg-slate-50 text-slate-900 flex items-center justify-center p-6">
        <div className="max-w-lg w-full bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="space-y-1">
            <p className="text-xs font-medium text-teal-700">Client Dash Workspace Guard</p>
            <h1 className="text-xl font-bold text-slate-900">
              {isQuotaError
                ? 'Daily Free Tier Quota Reached'
                : isPermissionError
                  ? 'Access Permission Check Triggered'
                  : 'Unexpected Workspace Error'}
            </h1>
          </div>

          <p className="text-sm text-slate-600 leading-relaxed">
            {isQuotaError
              ? 'Your Firebase Spark free-tier daily read/write quota has been reached and resets tomorrow. You can also inspect database usage in the Firebase Console.'
              : isPermissionError
                ? 'Firestore security rules blocked this operation for the current account or role. Sign in with a verified Google account authorized for this workspace.'
                : 'Client Dash encountered an unexpected interruption while syncing your workspace data.'}
          </p>

          {this.state.parsedInfo ? (
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs font-mono text-slate-700 space-y-1">
              <div>
                Operation: {this.state.parsedInfo.operationType} ·{' '}
                {this.state.parsedInfo.path || 'unknown'}
              </div>
              <div className="text-slate-500 break-words">{this.state.message}</div>
            </div>
          ) : (
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs font-mono text-slate-700 break-words">
              {this.state.message}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={this.handleReset}
              className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Reload Workspace
            </button>
            {isQuotaError ? (
              <a
                href={consoleDbUrl}
                target="_blank"
                rel="noreferrer"
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Open Firebase Console
              </a>
            ) : null}
          </div>
        </div>
      </div>
    );
  }
}

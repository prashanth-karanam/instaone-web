import { APP_NAME, APP_RELEASES_URL, APP_VERSION_NAME, CLI_URL, GITHUB_REPO_URL, GITHUB_URL } from '../version';
import { DiscordLink } from './DiscordLink';

export function GitHubMark({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.1.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.7-3.87-1.54-3.87-1.54-.52-1.33-1.28-1.68-1.28-1.68-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.23-1.28-5.23-5.68 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11.1 11.1 0 0 1 5.8 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.41-2.69 5.39-5.25 5.68.41.35.78 1.05.78 2.12 0 1.53-.01 2.76-.01 3.14 0 .31.21.67.8.56A11.5 11.5 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5z" />
    </svg>
  );
}

/** Footer with the privacy promise, support links and project links. */
export function SiteFooter() {
  return (
    <footer className="border-t border-slate-200 pt-6 mt-10 space-y-3 text-xs text-slate-500">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <p className="text-center sm:text-left leading-relaxed">
          <span className="font-semibold text-slate-700">{APP_NAME} v{APP_VERSION_NAME}</span> · Your data
          stays on your phone. Nothing is uploaded or shared, so local data needs no encryption.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
          <a
            href={GITHUB_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 font-semibold text-slate-700 hover:text-slate-900 hover:underline cursor-pointer"
          >
            <GitHubMark className="w-3.5 h-3.5" />
            <span>GitHub: prashanth-karanam</span>
          </a>
          <DiscordLink variant="text" />
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-4 gap-y-1 text-[11px]">
        <a href={GITHUB_REPO_URL} target="_blank" rel="noreferrer" className="hover:text-slate-800 hover:underline cursor-pointer">
          Static site source
        </a>
        <a href={APP_RELEASES_URL} target="_blank" rel="noreferrer" className="hover:text-slate-800 hover:underline cursor-pointer">
          Android app (login only in app)
        </a>
        <a href={CLI_URL} target="_blank" rel="noreferrer" className="hover:text-slate-800 hover:underline cursor-pointer">
          CLI version
        </a>
      </div>
    </footer>
  );
}

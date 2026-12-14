import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { CATEGORY_LABEL, type ToolCategory, type ToolEntry } from '../data/tools';

const FAVORITES_KEY = 'swiftutils:favorites';
const RECENT_KEY = 'swiftutils:recent';

function readList(key: string): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

function writeList(key: string, list: string[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(list));
  } catch {
    /* Private mode can refuse writes; the inline UI still works for this visit. */
  }
}

type HubProps = {
  tools: ToolEntry[];
  /** `hub` shows every category; a category name shows only that shelf. */
  variant: 'hub' | ToolCategory;
};

const ORDER: ToolCategory[] = ['image', 'pdf', 'word', 'latex'];

const iconProps = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2.2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
  focusable: false,
} as const;

const TOOL_ICONS: Record<string, ReactNode> = {
  compress: (
    <svg {...iconProps}>
      <path d="M4 4l5.5 5.5M20 4l-5.5 5.5M4 20l5.5-5.5M20 20l-5.5-5.5" />
      <path d="M7.5 4H4v3.5M16.5 4H20v3.5M7.5 20H4v-3.5M16.5 20H20v-3.5" />
    </svg>
  ),
  convert: (
    <svg {...iconProps}>
      <path d="M4 8h13M14 4l4 4-4 4M20 16H7M10 12l-4 4 4 4" />
    </svg>
  ),
  resize: (
    <svg {...iconProps}>
      <rect x="3.5" y="3.5" width="17" height="17" rx="2" />
      <path d="M8.5 15.5L15.5 8.5M11 8.5h4.5V13M13 15.5H8.5V11" />
    </svg>
  ),
  crop: (
    <svg {...iconProps}>
      <path d="M6 3v15h15M3 6h15v15" />
    </svg>
  ),
  rotate: (
    <svg {...iconProps}>
      <path d="M20 12a8 8 0 1 1-2.2-5.7M18.5 3v3.5H15" />
    </svg>
  ),
  metadata: (
    <svg {...iconProps}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 11v5" />
      <circle cx="12" cy="7.8" r="1.1" fill="currentColor" stroke="none" />
    </svg>
  ),
  'strip-metadata': (
    <svg {...iconProps}>
      <path d="M12 3l7 2.6V12c0 4.4-3 7.4-7 9-4-1.6-7-4.6-7-9V5.6z" />
      <path d="M8.5 8.5l7 7" />
    </svg>
  ),
  batch: (
    <svg {...iconProps}>
      <rect x="4" y="8" width="13" height="13" rx="2" />
      <path d="M8 8V4h12v12h-4" />
    </svg>
  ),
  'latex-editor': (
    <svg {...iconProps}>
      <path d="M7 3h7l4 4v14H7z" />
      <path d="M14 3v4h4" />
      <path d="M10 9.5h5M10 13h5" />
      <path d="M9.5 15.5c.8-.9 1.7-.9 2.5 0s1.7.9 2.5 0" />
    </svg>
  ),
};

const FORMAT_TAG: Record<string, string> = {
  compress: 'JPEG · PNG · WebP',
  convert: 'PNG · JPEG · WebP · AVIF',
  resize: 'JPEG · PNG · WebP',
  crop: 'PNG · JPEG · WebP',
  rotate: 'JPEG · PNG · WebP',
  metadata: 'EXIF read',
  'strip-metadata': 'EXIF strip',
  batch: 'ZIP archive',
  'latex-editor': 'TEX · LIVE',
};

export function Hub({ tools, variant }: HubProps) {
  const [query, setQuery] = useState('');
  const [favorites, setFavorites] = useState<string[]>([]);
  const [recent, setRecent] = useState<string[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setFavorites(readList(FAVORITES_KEY));
    setRecent(readList(RECENT_KEY));
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const normalized = query.trim().toLowerCase();
  const matches = (tool: ToolEntry) =>
    normalized.length === 0 ||
    `${tool.name} ${tool.blurb} ${tool.href}`.toLowerCase().includes(normalized);

  const categories: ToolCategory[] = variant === 'hub' ? ORDER : [variant];
  const visibleTools = tools.filter(matches);
  const favoriteTools = tools.filter((tool) => favorites.includes(tool.id));
  const recentTools = recent
    .map((id) => tools.find((tool) => tool.id === id))
    .filter((tool): tool is ToolEntry => tool !== undefined);

  const toggleFavorite = (id: string) => {
    const next = favorites.includes(id) ? favorites.filter((value) => value !== id) : [...favorites, id];
    setFavorites(next);
    writeList(FAVORITES_KEY, next);
  };

  return (
    <div>
      <div className="search-box" role="search">
        <svg className="search-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" strokeWidth="2" />
          <path d="M16 16l5 5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
        <input
          ref={inputRef}
          type="search"
          value={query}
          placeholder="Search tools by name or job"
          aria-label="Search tools"
          aria-describedby="search-hint"
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && visibleTools[0]) {
              window.location.href = visibleTools[0].href;
            }
            if (event.key === 'Escape') {
              setQuery('');
              inputRef.current?.blur();
            }
          }}
        />
        <kbd className="kbd" aria-label="Keyboard shortcut: Command K or Control K">⌘ K</kbd>
      </div>
      <p id="search-hint" className="sr-only">
        Filters the ledger below. Press Command K or Control K from anywhere on this page to jump here. Enter opens the
        first match.
      </p>

      {favoriteTools.length > 0 ? (
        <div className="shelf">
          <span className="shelf-title">Favorites</span>
          <div className="chip-row">
            {favoriteTools.map((tool) => (
              <a className="chip" key={tool.id} href={tool.href}>
                {tool.name}
              </a>
            ))}
          </div>
        </div>
      ) : null}

      {recentTools.length > 0 ? (
        <div className="shelf">
          <span className="shelf-title">Recent</span>
          <div className="chip-row">
            {recentTools.map((tool) => (
              <a className="chip" key={tool.id} href={tool.href}>
                {tool.name}
              </a>
            ))}
          </div>
        </div>
      ) : null}

      {normalized.length > 0 && visibleTools.length === 0 ? (
        <p className="shelf-empty" role="status" style={{ paddingTop: 'var(--space-sm)' }}>
          No tool matches “{query.trim()}”.
        </p>
      ) : null}

      <div className="ledger">
        {categories.map((category) => {
          const categoryTools = tools.filter((tool) => tool.category === category);
          if (categoryTools.length === 0) return null;

          const countLabel = `${categoryTools.length} ${categoryTools.length === 1 ? 'tool' : 'tools'}`;

          return (
            <section key={category} aria-labelledby={`ledger-${category}`}>
              {variant === 'hub' ? (
                <div className="ledger-category">
                  <h2 id={`ledger-${category}`}>{CATEGORY_LABEL[category]}</h2>
                  <span className="ledger-count">{countLabel}</span>
                </div>
              ) : null}
              <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                {categoryTools.map((tool) => {
                  const saved = favorites.includes(tool.id);
                  return (
                    <li
                      className="ledger-row"
                      key={tool.id}
                      hidden={!matches(tool)}
                      style={
                        {
                          '--cat':
                            tool.category === 'image'
                              ? 'var(--color-cat-image)'
                              : tool.category === 'pdf'
                                ? 'var(--color-cat-pdf)'
                                : tool.category === 'latex'
                                  ? 'var(--color-cat-latex)'
                                  : 'var(--color-cat-word)',
                        } as CSSProperties
                      }
                    >
                      <div className="ledger-body">
                        <span className="ledger-glyph" aria-hidden="true">
                          {TOOL_ICONS[tool.id] ?? (tool.category === 'image' ? (
                            <svg viewBox="0 0 24 24" focusable="false">
                              <rect x="3" y="5" width="18" height="14" rx="2" fill="none" stroke="currentColor" strokeWidth="2.2" />
                              <circle cx="9" cy="10" r="1.7" fill="currentColor" />
                              <path d="M4 17l5-4 4 3 3-2 4 3" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
                            </svg>
                          ) : tool.category === 'pdf' ? (
                            <svg viewBox="0 0 24 24" focusable="false">
                              <path d="M7 3h7l4 4v14H7z" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
                              <path d="M14 3v4h4M10 13h5M10 17h5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
                            </svg>
                          ) : tool.category === 'latex' ? (
                            <svg viewBox="0 0 24 24" focusable="false">
                              <path d="M7 3h7l4 4v14H7z" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
                              <path d="M14 3v4h4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
                              <path d="M10 9.5h5M10 13h5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
                              <path d="M9.5 15.5c.8-.9 1.7-.9 2.5 0s1.7.9 2.5 0" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
                            </svg>
                          ) : (
                            <svg viewBox="0 0 24 24" focusable="false">
                              <path d="M7 3h7l4 4v14H7z" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
                              <text x="9.5" y="17.5" fontSize="9" fontWeight="700" fill="currentColor">
                                W
                              </text>
                            </svg>
                          ))}
                        </span>
                        <a className="ledger-name" href={tool.href}>
                          {tool.name}
                        </a>
                        <p className="ledger-blurb">{tool.blurb}</p>
                      </div>
                      <div className="ledger-meta-block">
                        <span className="ledger-format" aria-hidden="true">
                          {FORMAT_TAG[tool.id] ??
                            (tool.category === 'pdf'
                              ? 'PDF'
                              : tool.category === 'word'
                                ? 'DOCX'
                                : tool.category === 'latex'
                                  ? 'TEX · LIVE'
                                  : (tool.accepted.split(',')[0] ?? 'JPEG').trim())}
                        </span>
                        <span className="ledger-meta">
                          {tool.accepted.split(',').filter(Boolean).length === 1
                            ? '1 format · Local'
                            : `${tool.accepted.split(',').filter(Boolean).length} formats · Local`}
                        </span>
                      </div>
                      <div className="ledger-actions">
                        <button
                          type="button"
                          className="star"
                          aria-pressed={saved}
                          aria-label={`${tool.name}: ${saved ? 'remove from favorites' : 'add to favorites'}`}
                          title={saved ? 'Remove from favorites' : 'Add to favorites'}
                          onClick={() => toggleFavorite(tool.id)}
                        >
                          <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
                            <path
                              d="M10 2.6l2.2 4.6 5 .7-3.6 3.6.9 5-4.5-2.4-4.5 2.4.9-5L2.8 7.9l5-.7L10 2.6z"
                              fill={saved ? 'currentColor' : 'none'}
                              stroke="currentColor"
                              strokeWidth="1.2"
                              strokeLinejoin="round"
                            />
                          </svg>
                          <span className="star-label" aria-hidden="true">
                            {saved ? 'Saved' : 'Save'}
                          </span>
                        </button>
                        <span className="ledger-chevron" aria-hidden="true">›</span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}

export default Hub;

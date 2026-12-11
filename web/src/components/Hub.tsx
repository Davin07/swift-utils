import { useEffect, useRef, useState } from 'react';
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
  variant: 'hub' | 'image';
};

const ORDER: ToolCategory[] = ['image', 'pdf', 'word'];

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

  const categories = variant === 'hub' ? ORDER : (['image'] as ToolCategory[]);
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

      <div className="shelf">
        <span className="shelf-title">Favorites</span>
        <div className="chip-row">
          {favoriteTools.length > 0 ? (
            favoriteTools.map((tool) => (
              <a className="chip" key={tool.id} href={tool.href}>
                {tool.name}
              </a>
            ))
          ) : (
            <span className="shelf-empty">Star a tool to pin it here.</span>
          )}
        </div>
      </div>

      <div className="shelf">
        <span className="shelf-title">Recent</span>
        <div className="chip-row">
          {recentTools.length > 0 ? (
            recentTools.map((tool) => (
              <a className="chip" key={tool.id} href={tool.href}>
                {tool.name}
              </a>
            ))
          ) : (
            <span className="shelf-empty">Tools you open appear here.</span>
          )}
        </div>
      </div>

      {normalized.length > 0 && visibleTools.length === 0 ? (
        <p className="shelf-empty" role="status" style={{ paddingTop: 'var(--space-sm)' }}>
          No tool matches “{query.trim()}”.
        </p>
      ) : null}

      <div className="ledger">
        {categories.map((category) => {
          const categoryTools = tools.filter((tool) => tool.category === category);
          if (categoryTools.length === 0) {
            if (normalized.length > 0) return null;
            return (
              <section key={category} aria-labelledby={`ledger-${category}`}>
                <div className="ledger-category">
                  <h2 id={`ledger-${category}`}>{CATEGORY_LABEL[category]}</h2>
                  <span className="ledger-soon">later wave</span>
                </div>
                <div className="ledger-row">
                  <span className="ledger-index" aria-hidden="true" />
                  <div className="ledger-body">
                    <p className="ledger-blurb">
                      {category === 'pdf'
                        ? 'Compress, merge, split and reorder PDFs.'
                        : 'Convert, clean and extract Word documents.'}
                    </p>
                  </div>
                  <span className="ledger-soon">Not built yet</span>
                </div>
              </section>
            );
          }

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
                {categoryTools.map((tool, index) => {
                  const saved = favorites.includes(tool.id);
                  return (
                    <li className="ledger-row" key={tool.id} hidden={!matches(tool)}>
                      <span className="ledger-index" aria-hidden="true">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <div className="ledger-body">
                        <a className="ledger-name" href={tool.href}>
                          {tool.name}
                        </a>
                        <p className="ledger-blurb">{tool.blurb}</p>
                      </div>
                      <div className="ledger-actions">
                        <button
                          type="button"
                          className="star"
                          aria-pressed={saved}
                          aria-label={`${tool.name}: ${saved ? 'remove from favorites' : 'add to favorites'}`}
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
                        </button>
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

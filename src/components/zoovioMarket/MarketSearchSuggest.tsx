import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { buildMarketSuggestions, type MarketSuggestion } from '../../market/predictiveSearch.ts';
import type { MarketCategoryRecord, MarketProductRecord, MarketProviderPublic } from '../../market/types.ts';

interface MarketSearchSuggestProps {
  query: string;
  products: MarketProductRecord[];
  categories: MarketCategoryRecord[];
  brands: string[];
  providers: MarketProviderPublic[];
  onQueryChange: (value: string) => void;
  onSubmitQuery: (value: string) => void;
  onPickSuggestion: (suggestion: MarketSuggestion) => void;
}

export const MarketSearchSuggest: React.FC<MarketSearchSuggestProps> = ({
  query,
  products,
  categories,
  brands,
  providers,
  onQueryChange,
  onSubmitQuery,
  onPickSuggestion,
}) => {
  const listId = useId();
  const inputId = useId();
  const [draft, setDraft] = useState(query);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const debounceRef = useRef<number | null>(null);

  useEffect(() => {
    setDraft(query);
  }, [query]);

  const suggestions = useMemo(
    () =>
      buildMarketSuggestions({
        query: draft,
        products,
        categories,
        brands,
        providers: providers.map((provider) => ({ id: provider.id, commercialName: provider.commercialName })),
      }),
    [draft, products, categories, brands, providers]
  );

  const commitQuery = (value: string) => {
    onQueryChange(value);
    onSubmitQuery(value);
    setOpen(false);
    setActiveIndex(-1);
  };

  return (
    <div className="zml-search">
      <label className="zml-muted" htmlFor={inputId}>
        <Search size={15} aria-hidden="true" /> Buscar
      </label>
      <div className="zml-search-field">
        <input
          id={inputId}
          className="zml-input"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open && suggestions.length > 0}
          aria-controls={listId}
          aria-activedescendant={activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined}
          value={draft}
          placeholder="Producto, marca, categoría o especie"
          autoComplete="off"
          onChange={(event) => {
            const value = event.target.value;
            setDraft(value);
            setOpen(true);
            setActiveIndex(-1);
            if (debounceRef.current) window.clearTimeout(debounceRef.current);
            debounceRef.current = window.setTimeout(() => onQueryChange(value), 280);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => {
            window.setTimeout(() => setOpen(false), 120);
          }}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown') {
              event.preventDefault();
              setOpen(true);
              setActiveIndex((current) => Math.min(suggestions.length - 1, current + 1));
            } else if (event.key === 'ArrowUp') {
              event.preventDefault();
              setActiveIndex((current) => Math.max(0, current - 1));
            } else if (event.key === 'Enter') {
              event.preventDefault();
              if (activeIndex >= 0 && suggestions[activeIndex]) {
                onPickSuggestion(suggestions[activeIndex]);
                setOpen(false);
              } else {
                commitQuery(draft);
              }
            } else if (event.key === 'Escape') {
              setOpen(false);
              setActiveIndex(-1);
            }
          }}
        />
        {open && suggestions.length > 0 ? (
          <ul id={listId} className="zml-suggest" role="listbox" aria-label="Sugerencias de búsqueda">
            {suggestions.map((suggestion, index) => (
              <li key={suggestion.id} role="presentation">
                <button
                  type="button"
                  id={`${listId}-${index}`}
                  role="option"
                  aria-selected={index === activeIndex}
                  className={`zml-suggest-item ${index === activeIndex ? 'is-active' : ''}`}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => {
                    onPickSuggestion(suggestion);
                    setOpen(false);
                  }}
                >
                  <strong>{suggestion.label}</strong>
                  <span>{suggestion.hint}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </div>
  );
};

import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, Building2, CalendarCheck, HeartPulse, Moon, PawPrint, Search, ShieldCheck, ShoppingBag, Store, Sun, UserCheck } from 'lucide-react';
import { fetchMarketCategories, fetchMarketProducts } from '../market/marketApi';
import type { MarketCategoryRecord, MarketProductPublic, MarketProviderPublic } from '../market/types';
import type { AccountType, PilotDemoRole } from '../types/zoovioPet';
import { filterPublicProducts, formatCopPrice } from '../lib/publicMarket';
import { AppFooter } from './shell/AppFooter';
import './public-landing.css';

interface PublicLandingProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onAccess: () => void;
  onCreateAccount: (profile: AccountType) => void;
  onStartDemo?: (role: PilotDemoRole) => void;
  onStartStoreDemo?: () => void;
  onOpenHelpCenter?: () => void;
}

const ROLES: { id: AccountType; icon: React.ReactNode; title: string; text: string }[] = [
  { id: 'owner', icon: <UserCheck size={20} aria-hidden="true" />, title: 'Propietarios', text: 'Historial de salud, vacunas, citas y pasaporte digital de tu mascota, siempre a la mano.' },
  { id: 'vet', icon: <Building2 size={20} aria-hidden="true" />, title: 'Clínicas veterinarias', text: 'Agenda, pacientes e historia clínica en un solo lugar. Concéntrate en el paciente, no en el software.' },
  { id: 'store', icon: <Store size={20} aria-hidden="true" />, title: 'Tiendas aliadas', text: 'Catálogo, pedidos y clientes en Zoovio Market, conectado con el ecosistema de salud animal.' },
];

export function PublicLanding({ theme, onToggleTheme, onAccess, onCreateAccount, onStartDemo, onStartStoreDemo, onOpenHelpCenter }: PublicLandingProps) {
  const [products, setProducts] = useState<MarketProductPublic[]>([]);
  const [providers, setProviders] = useState<MarketProviderPublic[]>([]);
  const [categories, setCategories] = useState<MarketCategoryRecord[]>([]);
  const [marketState, setMarketState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [query, setQuery] = useState('');
  const [categoryId, setCategoryId] = useState('');

  useEffect(() => {
    let alive = true;
    Promise.allSettled([fetchMarketProducts(), fetchMarketCategories()]).then(([p, c]) => {
      if (!alive) return;
      if (p.status === 'fulfilled') { setProducts(p.value.products || []); setProviders(p.value.providers || []); setMarketState('ready'); }
      else setMarketState('error');
      if (c.status === 'fulfilled') setCategories((c.value || []).filter((x) => x.active));
    });
    return () => { alive = false; };
  }, []);

  const visible = useMemo(() => filterPublicProducts(products, providers, query, categoryId), [products, providers, query, categoryId]);
  const providerName = useMemo(() => new Map(providers.map((p) => [p.id, p.commercialName])), [providers]);

  return (
    <div className="public-landing">
      <header className="zoovio-header public-landing-header">
        <div className="zoovio-brand-lockup">
          <img src="/assets/zoovio-isotipo-transparent.png" alt="Isotipo oficial de Zoovio Pet" className="zoovio-brand-logo" referrerPolicy="no-referrer" />
          <span className="zoovio-brand"><span className="zoovio-brand-pet">Zoovio </span><span className="zoovio-brand-pass">Pet</span></span>
        </div>
        <nav className="public-landing-nav" aria-label="Navegación pública">
          <a href="#market-publico">Market</a>
          <a href="#perfiles">Perfiles</a>
          {onOpenHelpCenter ? <button type="button" className="public-landing-navlink" onClick={onOpenHelpCenter}>Ayuda</button> : null}
          <button type="button" className="theme-toggle-btn" aria-pressed={theme === 'dark'} aria-label={theme === 'dark' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'} onClick={onToggleTheme}>
            {theme === 'dark' ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
          </button>
          <button type="button" id="landingAccessBtn" className="pp-btn" onClick={onAccess}>Iniciar sesión</button>
        </nav>
      </header>

      <main id="main-content" tabIndex={-1} className="public-landing-main">
        <section className="public-landing-hero" aria-labelledby="publicLandingTitle">
          <div className="public-landing-hero-copy">
            <p className="public-landing-eyebrow"><ShieldCheck size={15} aria-hidden="true" /> Plataforma privada de salud animal</p>
            <h1 id="publicLandingTitle">La salud de tu mascota, organizada y segura</h1>
            <p className="public-landing-lead">Tu plataforma privada de salud animal y coordinación veterinaria: propietarios, clínicas y tiendas conectados, con la información clínica protegida y disponible cuando la necesitas.</p>
            <div className="public-landing-ctas">
              <button type="button" id="landingCreateAccountBtn" className="pp-btn public-landing-cta" onClick={() => onCreateAccount('owner')}>Crear cuenta</button>
              <a className="pp-btn alt public-landing-cta" href="/market"><ShoppingBag size={16} aria-hidden="true" /> Explorar Market sin cuenta</a>
            </div>
            <ul className="public-landing-indicators" aria-label="Qué incluye Zoovio">
              <li><HeartPulse size={16} aria-hidden="true" /> Historial y vacunas</li>
              <li><CalendarCheck size={16} aria-hidden="true" /> Citas y recordatorios</li>
              <li><PawPrint size={16} aria-hidden="true" /> Pasaporte digital QR</li>
            </ul>
          </div>
          <div className="public-landing-petcard" aria-label="Ejemplo de identificación del paciente">
            <div className="public-landing-petcard-head"><PawPrint size={22} aria-hidden="true" /><div><strong>Paciente identificado</strong><span>Foto, señas e historial en un solo perfil</span></div></div>
            <dl>
              <div><dt>Historial</dt><dd>Organizado por fecha y clínica</dd></div>
              <div><dt>Vacunas</dt><dd>Con vencimientos y recordatorios</dd></div>
              <div><dt>Acceso</dt><dd>Solo personas autorizadas</dd></div>
            </dl>
          </div>
        </section>

        <section id="perfiles" className="public-landing-section" aria-labelledby="publicRolesTitle">
          <h2 id="publicRolesTitle">Un espacio para cada perfil</h2>
          <div className="public-landing-roles">
            {ROLES.map((role) => (
              <article key={role.id} className="public-landing-card">
                <span className="public-landing-card-icon">{role.icon}</span>
                <h3>{role.title}</h3><p>{role.text}</p>
                <button type="button" className="pp-btn alt" onClick={() => onCreateAccount(role.id)}>Crear cuenta</button>
              </article>
            ))}
          </div>
        </section>

        <section id="market-publico" className="public-landing-section" aria-labelledby="publicMarketTitle">
          <div className="public-landing-section-head">
            <div><h2 id="publicMarketTitle">Zoovio Market, abierto para explorar</h2>
            <p>Busca productos y servicios de tiendas aliadas sin crear cuenta. Para comprar, sí necesitas iniciar sesión.</p></div>
            <a className="pp-btn alt" href="/market">Ver todo en Market</a>
          </div>
          <div className="public-landing-market-tools">
            <label className="public-landing-search">
              <Search size={16} aria-hidden="true" />
              <span className="public-landing-sr">Buscar en Market</span>
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar alimento, juguetes, una tienda…" />
            </label>
            {categories.length ? (
              <label className="public-landing-category">
                <span className="public-landing-sr">Categoría</span>
                <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                  <option value="">Todas las categorías</option>
                  {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </label>
            ) : null}
          </div>
          {marketState === 'loading' ? (
            <div className="public-landing-grid" aria-busy="true" aria-label="Cargando productos de Market">
              {[0, 1, 2].map((i) => <div key={i} className="public-landing-skeleton" aria-hidden="true" />)}
            </div>
          ) : marketState === 'error' ? (
            <p className="public-landing-empty" role="status">No pudimos cargar el catálogo en este momento. Puedes intentarlo en <a href="/market">Zoovio Market</a>.</p>
          ) : visible.length === 0 ? (
            <p className="public-landing-empty" role="status">{products.length ? 'Sin resultados para esa búsqueda. Prueba con otra palabra o categoría.' : 'Aún no hay productos publicados. Vuelve pronto o explora Market.'}</p>
          ) : (
            <ul className="public-landing-grid">
              {visible.map((p) => (
                <li key={p.id} className="public-landing-product">
                  {p.photoUrls?.[0] ? <img src={p.photoUrls[0]} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <span className="public-landing-product-ph" aria-hidden="true"><PawPrint size={26} /></span>}
                  <strong>{p.name}</strong>
                  {providerName.get(p.providerId) ? <span>{providerName.get(p.providerId)}</span> : null}
                  <span className="public-landing-price">{formatCopPrice(p.priceCop)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {(onStartDemo || onOpenHelpCenter) ? (
          <section className="public-landing-demo" aria-label="Demostración del piloto">
            <div><strong>¿Solo quieres mirar?</strong><span>Prueba la demostración con datos de ejemplo aislados, sin crear cuenta.</span></div>
            <div className="public-landing-demo-actions">
              {onStartDemo ? <>
                <button type="button" id="launchOwnerDemoBtn" className="pp-btn alt" onClick={() => onStartDemo('owner')}>Demo Propietario</button>
                <button type="button" id="launchVetDemoBtn" className="pp-btn alt" onClick={() => onStartDemo('vet')}>Demo Veterinaria</button>
                <button type="button" id="launchStoreDemoBtn" className="pp-btn alt" onClick={() => onStartStoreDemo?.()}>Demo Tienda</button>
              </> : null}
              {onOpenHelpCenter ? <button type="button" id="openHelpFromLandingBtn" className="pp-btn alt" onClick={onOpenHelpCenter}><BookOpen size={14} aria-hidden="true" /> Centro de ayuda</button> : null}
            </div>
          </section>
        ) : null}
      </main>
      <AppFooter compact />
    </div>
  );
}

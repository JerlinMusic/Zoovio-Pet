import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Building2,
  Copy,
  Store,
  Eye,
  EyeOff,
  ExternalLink,
  KeyRound,
  Loader2,
  LockKeyhole,
  Moon,
  Phone,
  ShieldCheck,
  Sun,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import {
  auth,
  ENABLED_AUTH_PROVIDERS,
  facebookProvider,
  getSafeStandaloneAppUrl,
  googleProvider,
  isCrossSiteWebKitRedirectBlocked,
  isEmbeddedFrame,
  isPopupBlockedMessage,
  isVerifiedAuthUser,
  mapFirebaseAuthError,
  microsoftProvider,
  RecaptchaVerifier,
  sendEmailVerification,
  signInWithPhoneNumber,
  signInWithProviderRedirect,
  signInWithProviderSafe,
  updateProfile,
  type ConfirmationResult,
} from '../lib/firebase';
import { createExclusiveAttempt } from '../lib/operationalRefinement';
import { validateE164PhoneNumber } from '../lib/authValidation';
import type { AccountType } from '../types/zoovioPet';
import { AppFooter } from './shell/AppFooter';

interface AuthLandingProps {
  selectedProfile: AccountType;
  mobileOwnerOnly?: boolean;
  onSelectProfile: (profile: AccountType) => void;
  onEmailSignIn: (email: string, password: string, profile: AccountType) => Promise<void>;
  onGoogleSignIn: (profile: AccountType) => Promise<void>;
  onPhoneProfilePrepare?: (profile: AccountType, displayNameHint?: string) => void;
  onPhoneAuthFeedback?: (msg: string) => void;
  onOpenCreateAccount: (profile: AccountType) => void;
  onOpenPasswordRecovery: (email: string) => void;
  onOpenHelpCenter?: () => void;
  signingIn: boolean;
  authError: string;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

interface AuthButtonSpinnerProps {
  size?: number;
}

export function AuthButtonSpinner({ size = 16 }: AuthButtonSpinnerProps) {
  return (
    <span className="auth-btn-spinner" aria-hidden="true">
      <Loader2 size={size} className="petbot-spin" />
    </span>
  );
}

export function AuthLanding({
  selectedProfile: initialProfile,
  mobileOwnerOnly = false,
  onSelectProfile,
  onEmailSignIn,
  onGoogleSignIn,
  onPhoneProfilePrepare,
  onPhoneAuthFeedback,
  onOpenCreateAccount,
  onOpenPasswordRecovery,
  onOpenHelpCenter,
  signingIn,
  authError,
  theme,
  onToggleTheme,
}: AuthLandingProps) {
  // Keep changes to the access screen local: the full workspace does not need to re-render.
  const [selectedProfile, setSelectedProfile] = useState<AccountType>(mobileOwnerOnly ? 'owner' : initialProfile);
  const [attempt] = useState(createExclusiveAttempt);
  const selectProfile = (profile: AccountType) => {
    if ((mobileOwnerOnly && profile !== 'owner') || profile === selectedProfile || attempt.isActive() || signingIn) return;
    setSelectedProfile(profile);
    onSelectProfile(profile);
    setLocalError('');
    setLocalInfo('');
    if (smsConfirmation) {
      clearGateRecaptcha();
      setSmsConfirmation(null);
      setSmsCode('');
    }
  };
  const gateRecaptchaRef = useRef<RecaptchaVerifier | null>(null);
  const smsCodeInputRef = useRef<HTMLInputElement | null>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState('');
  const [localInfo, setLocalInfo] = useState('');

  const [smsOpen, setSmsOpen] = useState(false);
  const [smsDisplayName, setSmsDisplayName] = useState('');
  const [smsPhone, setSmsPhone] = useState('');
  const [smsCode, setSmsCode] = useState('');
  const [smsConfirmation, setSmsConfirmation] = useState<ConfirmationResult | null>(null);
  const [smsAction, setSmsAction] = useState<'' | 'send' | 'verify'>('');
  const [pendingMethod, setPendingMethod] = useState<'' | 'email' | 'google' | 'microsoft' | 'facebook'>('');
  const [linkCopied, setLinkCopied] = useState(false);

  const clearGateRecaptcha = () => {
    if (gateRecaptchaRef.current) {
      try {
        gateRecaptchaRef.current.clear();
      } catch {
        // ignore recaptcha cleanup error
      }
      gateRecaptchaRef.current = null;
    }
    if (typeof document !== 'undefined') {
      const container = document.getElementById('gate-recaptcha-container');
      if (container) container.innerHTML = '';
    }
  };

  useEffect(() => {
    if (mobileOwnerOnly && selectedProfile !== 'owner') {
      setSelectedProfile('owner');
      onSelectProfile('owner');
    }
  }, [mobileOwnerOnly, selectedProfile, onSelectProfile]);

  useEffect(() => {
    return () => {
      clearGateRecaptcha();
    };
  }, []);

  useEffect(() => {
    if (smsConfirmation) {
      smsCodeInputRef.current?.focus();
    }
  }, [smsConfirmation]);

  const displayError = localError || authError;
  const standaloneAuthUrl = getSafeStandaloneAppUrl();
  const shouldOpenStandaloneAuth = Boolean(
    standaloneAuthUrl &&
    typeof window !== 'undefined' &&
    (isEmbeddedFrame() || window.location.origin !== new URL(standaloneAuthUrl).origin)
  );
  const emailPending = pendingMethod === 'email' || (signingIn && !pendingMethod);
  const googlePending = pendingMethod === 'google';
  const microsoftPending = pendingMethod === 'microsoft';
  const facebookPending = pendingMethod === 'facebook';
  const phonePending = Boolean(smsAction);
  const isBusy = signingIn || Boolean(pendingMethod) || phonePending;
  const hasExternalProviders = (
    ENABLED_AUTH_PROVIDERS.google ||
    ENABLED_AUTH_PROVIDERS.microsoft ||
    ENABLED_AUTH_PROVIDERS.facebook ||
    ENABLED_AUTH_PROVIDERS.phoneSms
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBusy) return;
    setLocalError('');
    setLocalInfo('');
    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setLocalError(
        selectedProfile === 'vet'
          ? 'Ingresa el correo electrónico empresarial de tu clínica.'
          : 'Ingresa un correo electrónico válido.'
      );
      return;
    }
    if (!password) {
      setLocalError('Ingresa tu contraseña para continuar.');
      return;
    }
    if (!attempt.begin()) return;
    setPendingMethod('email');
    try {
      await onEmailSignIn(cleanEmail, password, selectedProfile);
    } finally {
      attempt.end();
      setPendingMethod('');
    }
  };

  const handleGoogleProviderClick = async () => {
    if (isBusy) return;
    setLocalError('');
    setLocalInfo('');
    if (!attempt.begin()) return;
    setPendingMethod('google');
    try {
      await onGoogleSignIn(selectedProfile);
    } finally {
      attempt.end();
      setPendingMethod('');
    }
  };

  const handleGoogleRedirectClick = async () => {
    if (isBusy) return;
    setLocalError('');
    setLocalInfo('');
    if (!attempt.begin()) return;
    setPendingMethod('google');
    try {
      setLocalInfo('Redirigiendo de forma segura a Google para iniciar sesión…');
      await signInWithProviderRedirect(googleProvider, {
        providerName: 'google',
        role: selectedProfile,
      });
    } catch (err) {
      setLocalInfo('');
      setLocalError(mapFirebaseAuthError(err));
    } finally {
      attempt.end();
      setPendingMethod('');
    }
  };

  const handleCopyStandaloneUrl = async () => {
    const url = getSafeStandaloneAppUrl();
    if (!url) return;
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        copied = true;
      }
    } catch {
      copied = false;
    }
    if (!copied && typeof document !== 'undefined') {
      try {
        const el = document.createElement('textarea');
        el.value = url;
        el.setAttribute('readonly', '');
        el.style.position = 'fixed';
        el.style.opacity = '0';
        document.body.appendChild(el);
        el.select();
        copied = document.execCommand('copy');
        document.body.removeChild(el);
      } catch {
        copied = false;
      }
    }
    if (copied) {
      setLinkCopied(true);
      setLocalInfo('Enlace copiado. Pégalo en Safari o Chrome para iniciar sesión con Google.');
      window.setTimeout(() => setLinkCopied(false), 3000);
    } else {
      setLocalInfo(`Abre esta dirección en Safari o Chrome: ${url}`);
    }
  };

  const handleSendGateSms = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBusy) return;
    setLocalError('');
    setLocalInfo('');

    const phoneValidation = validateE164PhoneNumber(smsPhone);
    if (!phoneValidation.valid) {
      setLocalError(
        phoneValidation.error ||
          'Ingresa tu número celular con indicativo de país en formato internacional (ej. +573001234567).'
      );
      return;
    }

    if (!attempt.begin()) return;
    const cleanPhone = phoneValidation.normalized;
    setSmsPhone(cleanPhone);
    onPhoneProfilePrepare?.(selectedProfile, smsDisplayName.trim());
    setSmsAction('send');
    try {
      clearGateRecaptcha();
      const verifier = new RecaptchaVerifier(auth, 'gate-recaptcha-container', {
        size: 'invisible',
      });
      gateRecaptchaRef.current = verifier;
      const confirmation = await signInWithPhoneNumber(auth, cleanPhone, verifier);
      setSmsConfirmation(confirmation);
      setLocalInfo(
        `Enviamos un código SMS de 6 dígitos a ${cleanPhone}. Ingrésalo abajo para iniciar sesión o completar tu registro.`
      );
    } catch (err) {
      clearGateRecaptcha();
      setLocalError(mapFirebaseAuthError(err));
    } finally {
      attempt.end();
      setSmsAction('');
    }
  };

  const handleConfirmGateSms = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!smsConfirmation || isBusy) return;
    setLocalError('');
    setLocalInfo('');

    const cleanCode = smsCode.replace(/\D/g, '').trim();
    if (!/^\d{6}$/.test(cleanCode)) {
      setLocalError('Ingresa el código numérico de 6 dígitos recibido por SMS.');
      return;
    }

    if (!attempt.begin()) return;
    const cleanName = smsDisplayName.trim().slice(0, 80);
    onPhoneProfilePrepare?.(selectedProfile, cleanName);
    setSmsAction('verify');
    try {
      const cred = await smsConfirmation.confirm(cleanCode);
      if (cleanName && !cred.user.displayName) {
        await updateProfile(cred.user, { displayName: cleanName }).catch(() => {});
      }
      clearGateRecaptcha();
      setSmsConfirmation(null);
      setSmsCode('');
      setSmsOpen(false);
      onPhoneAuthFeedback?.(
        `Sesión verificada por SMS para ${cred.user.phoneNumber || smsPhone.trim()}.`
      );
    } catch (err) {
      setLocalError(mapFirebaseAuthError(err));
    } finally {
      attempt.end();
      setSmsAction('');
    }
  };

  const handleMicrosoftSignIn = async () => {
    if (isBusy) return;
    setLocalError('');
    setLocalInfo('');
    if (!attempt.begin()) return;
    onPhoneProfilePrepare?.(selectedProfile, '');
    setPendingMethod('microsoft');
    try {
      const outcome = await signInWithProviderSafe(microsoftProvider, {
        providerName: 'microsoft',
        role: selectedProfile,
      });
      if (outcome.redirected || !outcome.credential) {
        setLocalInfo('Redirigiendo de forma segura a Microsoft para iniciar sesión…');
        return;
      }
      const cred = outcome.credential;
      if (!isVerifiedAuthUser(cred.user) && cred.user.email) {
        await sendEmailVerification(cred.user).catch(() => {});
        onPhoneAuthFeedback?.(
          `Sesión iniciada con Microsoft. Verifica tu correo electrónico (${cred.user.email}) para habilitar tu historial clínico.`
        );
      } else {
        onPhoneAuthFeedback?.(
          `Sesión iniciada con Microsoft como ${cred.user.displayName || cred.user.email || 'usuario Zoovio Pet'}.`
        );
      }
    } catch (err) {
      setLocalError(mapFirebaseAuthError(err));
    } finally {
      attempt.end();
      setPendingMethod('');
    }
  };

  const handleFacebookSignIn = async () => {
    if (isBusy) return;
    setLocalError('');
    setLocalInfo('');
    if (!attempt.begin()) return;
    onPhoneProfilePrepare?.(selectedProfile, '');
    setPendingMethod('facebook');
    try {
      const outcome = await signInWithProviderSafe(facebookProvider, {
        providerName: 'facebook',
        role: selectedProfile,
      });
      if (outcome.redirected || !outcome.credential) {
        setLocalInfo('Redirigiendo de forma segura a Facebook para iniciar sesión…');
        return;
      }
      const cred = outcome.credential;
      if (!isVerifiedAuthUser(cred.user) && cred.user.email) {
        await sendEmailVerification(cred.user).catch(() => {});
        onPhoneAuthFeedback?.(
          `Sesión iniciada con Facebook. Verifica tu correo electrónico (${cred.user.email}) para habilitar tu historial clínico.`
        );
      } else {
        onPhoneAuthFeedback?.(
          `Sesión iniciada con Facebook como ${cred.user.displayName || cred.user.email || 'usuario Zoovio Pet'}.`
        );
      }
    } catch (err) {
      setLocalError(mapFirebaseAuthError(err));
    } finally {
      attempt.end();
      setPendingMethod('');
    }
  };

  return (
    <div className="auth-gate-shell">
      <header className="zoovio-header auth-gate-header">
        <div className="zoovio-brand-lockup">
          <img
            src="/assets/zoovio-isotipo-transparent.png"
            alt="Isotipo oficial de Zoovio Pet"
            className="zoovio-brand-logo"
            referrerPolicy="no-referrer"
          />
          <span className="zoovio-brand">
            <span className="zoovio-brand-pet">Zoovio </span>
            <span className="zoovio-brand-pass">Pet</span>
          </span>
        </div>

        <button
          type="button"
          id="authThemeToggle"
          className="theme-toggle-btn"
          aria-pressed={theme === 'dark'}
          aria-label={theme === 'dark' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
          onClick={onToggleTheme}
        >
          {theme === 'dark' ? (
            <>
              <Sun size={16} aria-hidden="true" />
              <span>Tema claro</span>
            </>
          ) : (
            <>
              <Moon size={16} aria-hidden="true" />
              <span>Tema oscuro</span>
            </>
          )}
        </button>
      </header>

      <main className="auth-gate-main" id="main-content" tabIndex={-1}>
        <section className="auth-gate-layout" aria-labelledby="authGateWelcomeTitle">
          <div className="auth-gate-intro">
            <div className="auth-gate-brand-mark" aria-hidden="true">
              <ShieldCheck size={20} />
              <span>Acceso seguro por perfil</span>
            </div>
            <h1 id="authGateWelcomeTitle" className="auth-gate-title">
              Bienvenido a Zoovio Pet
            </h1>
            <p className="auth-gate-subtitle">
              Tu plataforma privada de salud animal y coordinación veterinaria. Inicia sesión según
              tu perfil y accede de forma segura a tu espacio.
            </p>

            <ul className="auth-gate-pillars" aria-label="Principios de acceso">
              <li>
                <LockKeyhole size={18} aria-hidden="true" />
                <div>
                  <strong>Información clínica protegida</strong>
                  <span>
                    Los historiales de salud, documentos y pasaportes de tu mascota permanecen
                    privados en tu cuenta.
                  </span>
                </div>
              </li>
              <li>
                <UserCheck size={18} aria-hidden="true" />
                <div>
                  <strong>Paneles separados por perfil</strong>
                  <span>
                    El acceso está estrictamente controlado para garantizar que cada usuario solo
                    pueda consultar y gestionar la información, las funciones y los recursos que le
                    corresponden, protegiendo la privacidad y evitando accesos no autorizados.
                  </span>
                </div>
              </li>
            </ul>

            {onOpenHelpCenter ? (
              <div className="auth-gate-help-row">
                <button
                  type="button"
                  id="openHelpFromLandingBtn"
                  className="pp-btn alt"
                  onClick={onOpenHelpCenter}
                >
                  <BookOpen size={15} aria-hidden="true" />
                  <span>Centro de ayuda</span>
                </button>
              </div>
            ) : null}
          </div>

          <div className="card auth-gate-card">
            <div className="auth-gate-card-head">
              <h2><span>Inicia sesión en</span><span className="auth-gate-heading-brand">Zoovio Pet</span></h2>
              <p className="muted">{mobileOwnerOnly ? 'Accede a tu espacio personal como propietario de mascota.' : 'Elige tu tipo de perfil para continuar.'}</p>
            </div>

            {!mobileOwnerOnly ? (
            <div
              className="account-type-selector auth-gate-role-selector"
              role="radiogroup"
              aria-label="Selecciona cómo deseas ingresar"
              onKeyDown={event => {
                if (isBusy || event.nativeEvent.isComposing || !["ArrowLeft","ArrowRight","ArrowUp","ArrowDown","Home","End"].includes(event.key)) return;
                event.preventDefault();
                const order: AccountType[] = ['owner', 'vet', 'store'];
                const currentIndex = Math.max(0, order.indexOf(selectedProfile));
                const profile = event.key === 'Home'
                  ? 'owner'
                  : event.key === 'End'
                    ? 'store'
                    : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
                      ? order[(currentIndex + order.length - 1) % order.length]
                      : order[(currentIndex + 1) % order.length];
                selectProfile(profile);
                const focusId = profile === 'owner' ? '#loginRoleOwner' : profile === 'vet' ? '#loginRoleVet' : '#loginRoleStore';
                event.currentTarget.querySelector<HTMLButtonElement>(focusId)?.focus();
              }}
            >
              <button
                type="button"
                role="radio"
                id="loginRoleOwner"
                aria-checked={selectedProfile === 'owner'}
                tabIndex={selectedProfile === 'owner' ? 0 : -1}
                className={`account-type-card ${selectedProfile === 'owner' ? 'active' : ''}`}
                disabled={isBusy}
                onClick={() => selectProfile('owner')}
              >
                <UserCheck size={20} aria-hidden="true" />
                <div>
                  <strong>Soy propietario de mascota</strong>
                  <span>Accede a tus mascotas, vacunas, historial y citas.</span>
                </div>
              </button>

              <button
                type="button"
                role="radio"
                id="loginRoleVet"
                aria-checked={selectedProfile === 'vet'}
                tabIndex={selectedProfile === 'vet' ? 0 : -1}
                className={`account-type-card ${selectedProfile === 'vet' ? 'active' : ''}`}
                disabled={isBusy}
                onClick={() => selectProfile('vet')}
              >
                <Building2 size={20} aria-hidden="true" />
                <div>
                  <strong>Soy clínica veterinaria</strong>
                  <span>Ingresa a tu panel profesional o revisa tu habilitación.</span>
                </div>
              </button>

              <button
                type="button"
                role="radio"
                id="loginRoleStore"
                aria-checked={selectedProfile === 'store'}
                tabIndex={selectedProfile === 'store' ? 0 : -1}
                className={`account-type-card ${selectedProfile === 'store' ? 'active' : ''}`}
                disabled={isBusy}
                onClick={() => selectProfile('store')}
              >
                <Store size={20} aria-hidden="true" />
                <div>
                  <strong>Soy tienda · Socio Market</strong>
                  <span>Administra tu comercio, catálogo y servicios en Zoovio Market.</span>
                </div>
              </button>
            </div>
            ) : null}

            {displayError ? (
              <div
                className={isPopupBlockedMessage(displayError) ? 'auth-feedback-info' : 'auth-feedback-error'}
                role="alert"
                id="zop-auth-error"
                aria-live="assertive"
              >
                <p>{displayError}</p>
                {isPopupBlockedMessage(displayError) ? (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {shouldOpenStandaloneAuth ? (
                      <>
                        <a
                          href={standaloneAuthUrl || '#'}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="pp-btn auth-login-btn inline-flex items-center justify-center gap-2"
                        >
                          <ExternalLink size={15} aria-hidden="true" />
                          <span>Abrir en pestaña nueva</span>
                        </a>
                        <button
                          type="button"
                          className="pp-btn alt auth-login-btn inline-flex items-center justify-center gap-2"
                          onClick={() => void handleCopyStandaloneUrl()}
                        >
                          <Copy size={15} aria-hidden="true" />
                          <span>{linkCopied ? 'Enlace copiado' : 'Copiar enlace'}</span>
                        </button>
                      </>
                    ) : !isCrossSiteWebKitRedirectBlocked() ? (
                      <button
                        type="button"
                        className="pp-btn auth-login-btn inline-flex items-center justify-center gap-2"
                        disabled={isBusy}
                        onClick={() => void handleGoogleRedirectClick()}
                      >
                        <span>Continuar sin ventana emergente</span>
                      </button>
                    ) : null}
                    {!shouldOpenStandaloneAuth ? (
                      <button
                        type="button"
                        className="pp-btn alt auth-login-btn inline-flex items-center justify-center gap-2"
                        disabled={isBusy}
                        onClick={() => void handleGoogleProviderClick()}
                      >
                        <span>Reintentar con Google</span>
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ) : null}

            {localInfo ? (
              <p className="auth-feedback-info" role="status" aria-live="polite">
                {localInfo}
              </p>
            ) : null}

            <form onSubmit={(e) => void handleSubmit(e)} className="auth-form-grid" aria-busy={isBusy} aria-describedby={displayError ? "zop-auth-error" : undefined} noValidate>
              <label className="pp-label" htmlFor="gateEmailInput">
                {selectedProfile === 'vet'
                  ? 'Correo electrónico empresarial'
                  : selectedProfile === 'store'
                    ? 'Correo electrónico de la tienda'
                    : 'Correo electrónico'}
                <input
                  id="gateEmailInput"
                  disabled={isBusy}
                  autoCapitalize="none"
                  spellCheck={false}
                  type="email"
                  className="pp-input"
                  required
                  autoComplete="email"
                  placeholder={
                    selectedProfile === 'vet'
                      ? 'contacto@clinicaveterinaria.com'
                      : selectedProfile === 'store'
                        ? 'tienda@comercio.com'
                        : 'nombre@correo.com'
                  }
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (localError) setLocalError('');
                  }}
                />
              </label>

              <label className="pp-label" htmlFor="gatePasswordInput">
                {selectedProfile === 'vet' ? 'Contraseña empresarial' : 'Contraseña'}
                <div className="auth-password-wrap">
                  <input
                    id="gatePasswordInput"
                    disabled={isBusy}
                    type={showPassword ? 'text' : 'password'}
                    className="pp-input auth-password-input"
                    required
                    autoComplete="current-password"
                    placeholder="Ingresa tu contraseña"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (localError) setLocalError('');
                    }}
                  />
                  <button
                    type="button"
                    className="auth-password-toggle"
                    aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    aria-pressed={showPassword}
                    onClick={() => setShowPassword((prev) => !prev)}
                  >
                    {showPassword ? (
                      <EyeOff size={17} aria-hidden="true" />
                    ) : (
                      <Eye size={17} aria-hidden="true" />
                    )}
                  </button>
                </div>
              </label>

              <div className="auth-gate-forgot-row">
                <button
                  type="button"
                  id="gateForgotPwdBtn"
                  className="auth-text-link"
                  onClick={() => onOpenPasswordRecovery(email.trim())}
                >
                  <KeyRound size={14} aria-hidden="true" />
                  ¿Olvidaste tu contraseña?
                </button>
              </div>

              <button
                type="submit"
                id="gateSubmitLoginBtn"
                className={`pp-btn auth-login-btn auth-gate-submit-btn ${
                  emailPending ? 'is-loading' : ''
                }`}
                aria-busy={emailPending}
                disabled={isBusy}
              >
                {emailPending ? (
                  <>
                    <AuthButtonSpinner size={17} />
                    <span>Iniciando sesión…</span>
                  </>
                ) : (
                  <span>Iniciar sesión</span>
                )}
              </button>
            </form>

            {hasExternalProviders ? (
              <>
                <div className="auth-divider">
                  <span>o continúa con un proveedor</span>
                </div>

                <div className="auth-gate-provider-grid">
                  {ENABLED_AUTH_PROVIDERS.google ? (
                    <button
                      type="button"
                      id="gateGoogleSignInBtn"
                      className={`pp-btn alt auth-login-btn auth-gate-provider-btn ${
                        googlePending ? 'is-loading' : ''
                      }`}
                      aria-busy={googlePending}
                      disabled={isBusy}
                      onClick={() => void handleGoogleProviderClick()}
                    >
                      {googlePending ? (
                        <>
                          <AuthButtonSpinner size={16} />
                          <span>Conectando con Google…</span>
                        </>
                      ) : (
                        <>
                          <svg
                            className="auth-provider-icon"
                            viewBox="0 0 24 24"
                            width="18"
                            height="18"
                            aria-hidden="true"
                          >
                            <path
                              fill="#4285F4"
                              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                            />
                            <path
                              fill="#34A853"
                              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                            />
                            <path
                              fill="#FBBC05"
                              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                            />
                            <path
                              fill="#EA4335"
                              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                            />
                          </svg>
                          <span>Continuar con Google</span>
                        </>
                      )}
                    </button>
                  ) : null}

                  {ENABLED_AUTH_PROVIDERS.microsoft ? (
                    <button
                      type="button"
                      id="gateMicrosoftSignInBtn"
                      className={`pp-btn alt auth-login-btn auth-gate-provider-btn ${
                        microsoftPending ? 'is-loading' : ''
                      }`}
                      aria-busy={microsoftPending}
                      disabled={isBusy}
                      onClick={() => void handleMicrosoftSignIn()}
                    >
                      {microsoftPending ? (
                        <>
                          <AuthButtonSpinner size={16} />
                          <span>Conectando con Microsoft…</span>
                        </>
                      ) : (
                        <>
                          <svg
                            className="auth-provider-icon"
                            viewBox="0 0 24 24"
                            width="18"
                            height="18"
                            aria-hidden="true"
                          >
                            <path fill="#f25022" d="M2 2h9.5v9.5H2z" />
                            <path fill="#7fba00" d="M12.5 2H22v9.5h-9.5z" />
                            <path fill="#00a4ef" d="M2 12.5h9.5V22H2z" />
                            <path fill="#ffb900" d="M12.5 12.5H22V22h-9.5z" />
                          </svg>
                          <span>Continuar con Microsoft</span>
                        </>
                      )}
                    </button>
                  ) : null}

                  {ENABLED_AUTH_PROVIDERS.facebook ? (
                    <button
                      type="button"
                      id="gateFacebookSignInBtn"
                      className={`pp-btn alt auth-login-btn auth-gate-provider-btn ${
                        facebookPending ? 'is-loading' : ''
                      }`}
                      aria-busy={facebookPending}
                      disabled={isBusy}
                      onClick={() => void handleFacebookSignIn()}
                    >
                      {facebookPending ? (
                        <>
                          <AuthButtonSpinner size={16} />
                          <span>Conectando con Facebook…</span>
                        </>
                      ) : (
                        <>
                          <svg
                            className="auth-provider-icon"
                            viewBox="0 0 24 24"
                            width="18"
                            height="18"
                            aria-hidden="true"
                          >
                            <path
                              fill="#1877F2"
                              d="M24 12.073C24 5.405 18.627 0 12 0S0 5.405 0 12.073C0 18.1 4.388 23.094 10.125 24v-8.437H7.078v-3.49h3.047v-2.66c0-3.025 1.792-4.697 4.533-4.697 1.313 0 2.686.234 2.686.234v2.971H15.83c-1.491 0-1.956.93-1.956 1.886v2.262h3.328l-.532 3.49h-2.796V24C19.612 23.094 24 18.1 24 12.073z"
                            />
                          </svg>
                          <span>Continuar con Facebook</span>
                        </>
                      )}
                    </button>
                  ) : null}

                  {ENABLED_AUTH_PROVIDERS.phoneSms ? (
                    <button
                      type="button"
                      id="gatePhoneSignInBtn"
                      className={`pp-btn alt auth-login-btn auth-gate-provider-btn ${
                        phonePending ? 'is-loading' : ''
                      }`}
                      aria-expanded={smsOpen}
                      aria-busy={phonePending}
                      disabled={isBusy}
                      onClick={() => {
                        setLocalError('');
                        setLocalInfo('');
                        setSmsOpen((prev) => !prev);
                      }}
                    >
                      {phonePending ? (
                        <>
                          <AuthButtonSpinner size={16} />
                          <span>
                            {smsAction === 'send'
                              ? 'Enviando código SMS…'
                              : 'Verificando código SMS…'}
                          </span>
                        </>
                      ) : (
                        <>
                          <Phone size={16} aria-hidden="true" />
                          <span>Continuar con Teléfono (SMS)</span>
                        </>
                      )}
                    </button>
                  ) : null}
                </div>

                {smsOpen && ENABLED_AUTH_PROVIDERS.phoneSms ? (
                  <div className="auth-sms-box auth-gate-sms-box">
                    <p className="auth-sms-header-note">
                      Ingresa con tu celular mediante código SMS. Si es tu primera vez, tu cuenta
                      se creará automáticamente al verificar el código.
                    </p>
                    <form onSubmit={(e) => void handleSendGateSms(e)} className="auth-sms-form">
                      <label className="pp-label" htmlFor="gateSmsDisplayNameInput">
                        {selectedProfile === 'vet'
                          ? 'Nombre de la clínica (opcional si es cuenta nueva)'
                          : 'Nombre completo (opcional si es cuenta nueva)'}
                        <input
                          id="gateSmsDisplayNameInput"
                          type="text"
                          className="pp-input"
                          maxLength={80}
                          autoComplete="name"
                          disabled={Boolean(smsConfirmation) || isBusy}
                          placeholder={
                            selectedProfile === 'vet' ? 'Ej. Clínica Bosque Verde' : 'Ej. Laura Pérez'
                          }
                          value={smsDisplayName}
                          onChange={(e) => setSmsDisplayName(e.target.value)}
                        />
                      </label>
                      <div className="auth-sms-row">
                        <label className="pp-label" htmlFor="gateSmsPhoneInput">
                          Número celular con indicativo *
                          <input
                            id="gateSmsPhoneInput"
                            type="tel"
                            className="pp-input"
                            autoComplete="tel"
                            disabled={isBusy}
                            placeholder="+573001234567"
                            value={smsPhone}
                            onChange={(e) => {
                              setSmsPhone(e.target.value);
                              if (localError) setLocalError('');
                            }}
                          />
                        </label>
                        <button
                          type="submit"
                          id="gateSendSmsCodeBtn"
                          className={`pp-btn auth-login-btn auth-sms-action-btn ${
                            smsAction === 'send' ? 'is-loading' : ''
                          }`}
                          aria-busy={smsAction === 'send'}
                          disabled={isBusy}
                        >
                          {smsAction === 'send' ? <AuthButtonSpinner size={15} /> : null}
                          <span>
                            {smsAction === 'send'
                              ? 'Enviando…'
                              : smsConfirmation
                              ? 'Reenviar SMS'
                              : 'Enviar código'}
                          </span>
                        </button>
                      </div>
                    </form>

                    {smsConfirmation ? (
                      <form onSubmit={(e) => void handleConfirmGateSms(e)} className="auth-sms-row">
                        <label className="pp-label" htmlFor="gateSmsCodeInput">
                          Código SMS (6 dígitos)
                          <input
                            ref={smsCodeInputRef}
                            id="gateSmsCodeInput"
                            type="text"
                            className="pp-input tabular-nums"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            maxLength={6}
                            disabled={isBusy}
                            placeholder="123456"
                            value={smsCode}
                            onChange={(e) => {
                              setSmsCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                              if (localError) setLocalError('');
                            }}
                          />
                        </label>
                        <div className="auth-sms-actions">
                          <button
                            type="submit"
                            id="gateConfirmSmsCodeBtn"
                            className={`pp-btn auth-login-btn auth-sms-action-btn ${
                              smsAction === 'verify' ? 'is-loading' : ''
                            }`}
                            aria-busy={smsAction === 'verify'}
                            disabled={isBusy}
                          >
                            {smsAction === 'verify' ? <AuthButtonSpinner size={15} /> : null}
                            <span>
                              {smsAction === 'verify' ? 'Verificando…' : 'Confirmar código'}
                            </span>
                          </button>
                          <button
                            type="button"
                            className="pp-btn alt auth-login-btn auth-sms-change-btn"
                            disabled={isBusy}
                            onClick={() => {
                              clearGateRecaptcha();
                              setSmsConfirmation(null);
                              setSmsCode('');
                              setLocalError('');
                              setLocalInfo('');
                            }}
                          >
                            Cambiar número
                          </button>
                        </div>
                      </form>
                    ) : null}
                  </div>
                ) : null}
              </>
            ) : null}

            <div className="auth-gate-create-footer">
              <span>
                {selectedProfile === 'vet'
                  ? '¿Tu clínica aún no hace parte de Zoovio Pet?'
                  : '¿Aún no tienes una cuenta en Zoovio Pet?'}
              </span>
              <button
                type="button"
                id="gateCreateAccountBtn"
                className="pp-btn alt auth-login-btn"
                disabled={isBusy}
                onClick={() => onOpenCreateAccount(selectedProfile)}
              >
                <UserPlus size={16} aria-hidden="true" />
                Crear cuenta nueva
              </button>
            </div>
          </div>
        </section>
      </main>
      <div id="gate-recaptcha-container" />
      <AppFooter compact />
    </div>
  );
}


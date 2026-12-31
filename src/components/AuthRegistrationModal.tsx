import { DocumentPreviewAction } from './DocumentPreviewAction';
import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Copy,
  Eye,
  EyeOff,
  ExternalLink,
  FileUp,
  KeyRound,
  Loader2,
  Lock,
  MailCheck,
  Phone,
  ShieldCheck,
  Store,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { doc, getDoc, runTransaction, serverTimestamp, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import { useAccessibleModal } from '../hooks/useAccessibleModal';
import { evaluatePasswordSecurity, validateEmailFormat } from '../lib/authValidation';
import { processUploadedFile, sanitizeDocId } from '../lib/files';
import { rememberPilotCode, validAdmissionCode } from '../lib/pilotAdmission';
import {
  auth,
  createUserWithEmailAndPassword,
  db,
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
  PRIVACY_POLICY_VERSION,
  PUBLIC_REGISTRATION_STAGING,
  RecaptchaVerifier,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithProviderRedirect,
  signInWithProviderSafe,
  updateProfile,
  validatePasswordStrength,
  type ConfirmationResult,
} from '../lib/firebase';
import type { AccountType, VetSupportingDoc } from '../types/zoovioPet';

export type AuthModalView = 'register' | 'login' | 'recovery';

interface AuthRegistrationModalProps {
  open: boolean;
  initialView: AuthModalView;
  initialAccountType?: AccountType;
  mobileOwnerOnly?: boolean;
  initialRecoveryEmail?: string;
  currentUser: User | null;
  onClose: () => void;
  onAuthFeedback: (msg: string) => void;
  onEmailVerifiedRefresh?: () => Promise<void>;
  onVetApplicationSubmitted?: () => void;
}

export function AuthRegistrationModal({
  open,
  initialView,
  initialAccountType = 'owner',
  mobileOwnerOnly = false,
  initialRecoveryEmail = '',
  currentUser,
  onClose,
  onAuthFeedback,
  onEmailVerifiedRefresh,
  onVetApplicationSubmitted,
}: AuthRegistrationModalProps) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const recaptchaVerifierRef = useRef<RecaptchaVerifier | null>(null);
  const vetDocInputRef = useRef<HTMLInputElement | null>(null);

  const [view, setView] = useState<AuthModalView>(initialView);
  const [accountType, setAccountType] = useState<AccountType>(mobileOwnerOnly ? 'owner' : initialAccountType);
  const [loadingAction, setLoadingAction] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  // Owner/store progressive registration: step 1 basic data, step 2 security + pilot code
  const [ownerStep, setOwnerStep] = useState<1 | 2>(1);

  // Owner Registration fields
  const [ownerFullName, setOwnerFullName] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');
  const [ownerPasswordConfirm, setOwnerPasswordConfirm] = useState('');
  const [ownerAcceptPolicy, setOwnerAcceptPolicy] = useState(false);
  const [pilotInviteCode, setPilotInviteCode] = useState('');
  const [showOwnerPwd, setShowOwnerPwd] = useState(false);
  const [showOwnerPwdConfirm, setShowOwnerPwdConfirm] = useState(false);
  const [showVetPwd, setShowVetPwd] = useState(false);
  const [showVetPwdConfirm, setShowVetPwdConfirm] = useState(false);
  const [focusedPwdField, setFocusedPwdField] = useState<'' | 'owner' | 'vet'>('');
  const [touchedFields, setTouchedFields] = useState<Record<string, boolean>>({});

  // Login fields
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Password Recovery
  const [recoveryEmail, setRecoveryEmail] = useState('');

  // SMS Phone OTP state
  const [smsModeOpen, setSmsModeOpen] = useState(false);
  const [smsPhone, setSmsPhone] = useState('');
  const [smsCode, setSmsCode] = useState('');
  const [smsConfirmation, setSmsConfirmation] = useState<ConfirmationResult | null>(null);

  // Vet Establishment 3-Stage Onboarding
  const [vetStage, setVetStage] = useState<1 | 2 | 3>(1);
  const [vetCommercialName, setVetCommercialName] = useState('');
  const [vetNit, setVetNit] = useState('');
  const [vetCorporateEmail, setVetCorporateEmail] = useState('');
  const [vetPassword, setVetPassword] = useState('');
  const [vetPasswordConfirm, setVetPasswordConfirm] = useState('');
  const [vetAddress, setVetAddress] = useState('');
  const [vetCity, setVetCity] = useState('');
  const [vetBusinessPhone, setVetBusinessPhone] = useState('');

  const [vetContactName, setVetContactName] = useState('');
  const [vetContactEmail, setVetContactEmail] = useState('');
  const [vetContactPhone, setVetContactPhone] = useState('');
  const [vetResponsibleName, setVetResponsibleName] = useState('');
  const [vetResponsibleProfession, setVetResponsibleProfession] = useState(
    'Médico Veterinario'
  );
  const [vetLicenseNumber, setVetLicenseNumber] = useState('');
  const [vetLicenseEntity, setVetLicenseEntity] = useState('');
  const [vetSupportingDocs, setVetSupportingDocs] = useState<VetSupportingDoc[]>([]);
  const [vetAcceptPolicy, setVetAcceptPolicy] = useState(false);

  useAccessibleModal(open, panelRef, onClose);

  useEffect(() => {
    if (open) {
      setView(initialView);
      setAccountType(mobileOwnerOnly ? 'owner' : initialAccountType);
      if (initialRecoveryEmail) {
        setRecoveryEmail(initialRecoveryEmail);
      }
      if (currentUser?.email) {
        setVetCorporateEmail((prev) => prev || currentUser.email || '');
        setVetContactEmail((prev) => prev || currentUser.email || '');
      }
      setErrorMsg('');
      setInfoMsg('');
      setSmsModeOpen(false);
      setSmsConfirmation(null);
      setSmsCode('');
      setOwnerStep(1);
      setTouchedFields({});
      setFocusedPwdField('');
      setShowOwnerPwd(false);
      setShowOwnerPwdConfirm(false);
      setShowVetPwd(false);
      setShowVetPwdConfirm(false);
    } else if (recaptchaVerifierRef.current) {
      try {
        recaptchaVerifierRef.current.clear();
      } catch {
        // ignore recaptcha cleanup error
      }
      recaptchaVerifierRef.current = null;
    }
  }, [open, initialView, initialAccountType, initialRecoveryEmail, currentUser, mobileOwnerOnly]);

  useEffect(() => {
    return () => {
      if (recaptchaVerifierRef.current) {
        try {
          recaptchaVerifierRef.current.clear();
        } catch {
          // ignore
        }
        recaptchaVerifierRef.current = null;
      }
    };
  }, []);

  if (!open) return null;

  const isBusy = Boolean(loadingAction);

  const ownerEmailValidation = validateEmailFormat(ownerEmail);
  const ownerPwdSecurity = evaluatePasswordSecurity(ownerPassword);
  const ownerPwdMatch =
    ownerPasswordConfirm.length > 0 && ownerPassword === ownerPasswordConfirm;
  const ownerCanSubmit =
    ownerFullName.trim().length >= 2 &&
    ownerEmailValidation.valid &&
    ownerPwdSecurity.valid &&
    ownerPwdMatch &&
    ownerAcceptPolicy &&
    validAdmissionCode(pilotInviteCode, 'owner');

  const vetEmailValue = (vetCorporateEmail || currentUser?.email || '').trim();
  const vetEmailValidation = validateEmailFormat(vetEmailValue);
  const vetPwdSecurity = evaluatePasswordSecurity(vetPassword);
  const vetPwdMatch = vetPasswordConfirm.length > 0 && vetPassword === vetPasswordConfirm;
  // Stage 1 asks only for identity/access data; NIT and physical address
  // are collected in stage 2, before the final submission.
  const vetStage1CanSubmit =
    vetCommercialName.trim().length >= 2 &&
    vetEmailValidation.valid &&
    vetCity.trim().length >= 2 &&
    vetBusinessPhone.trim().length >= 5 &&
    (Boolean(currentUser) || (vetPwdSecurity.valid && vetPwdMatch));

  const markTouched = (field: string) => {
    setTouchedFields((prev) => (prev[field] ? prev : { ...prev, [field]: true }));
  };

  const vetContactEmailValidation = validateEmailFormat(vetContactEmail);
  const ownerNameValid = ownerFullName.trim().length >= 2;
  const ownerStep1CanContinue = ownerNameValid && ownerEmailValidation.valid;
  const ownerStep1BlockReason = !ownerNameValid
    ? 'Ingresa tu nombre completo (mín. 2 caracteres).'
    : !ownerEmailValidation.valid
    ? ownerEmailValidation.error || 'Valida el formato del correo electrónico.'
    : '';
  const showOwnerEmailFeedback =
    ownerEmail.trim().length > 0 || Boolean(touchedFields.ownerEmail);
  const showOwnerPwdConfirmFeedback =
    ownerPasswordConfirm.length > 0 || Boolean(touchedFields.ownerPwdConfirm);
  const showVetEmailFeedback =
    vetEmailValue.length > 0 || Boolean(touchedFields.vetEmail);
  const showVetContactEmailFeedback =
    vetContactEmail.trim().length > 0 || Boolean(touchedFields.vetContactEmail);
  const showVetPwdConfirmFeedback =
    vetPasswordConfirm.length > 0 || Boolean(touchedFields.vetPwdConfirm);

  const vetStage2CanSubmit =
    vetNit.trim().length >= 5 &&
    vetAddress.trim().length >= 3 &&
    vetContactName.trim().length >= 2 &&
    vetContactEmailValidation.valid &&
    vetContactPhone.trim().length >= 5 &&
    vetResponsibleName.trim().length >= 2 &&
    vetResponsibleProfession.trim().length >= 2 &&
    vetLicenseNumber.trim().length >= 2 &&
    vetLicenseEntity.trim().length >= 2 &&
    vetSupportingDocs.length > 0;

  const ownerBlockReason = !ownerNameValid
    ? 'Ingresa tu nombre completo (mín. 2 caracteres).'
    : !ownerEmailValidation.valid
    ? ownerEmailValidation.error || 'Valida el formato del correo electrónico.'
    : !ownerPwdSecurity.valid
    ? ownerPwdSecurity.firstError || 'Completa los 5 requisitos de seguridad de la contraseña.'
    : !ownerPwdMatch
    ? 'Confirma que ambas contraseñas coincidan.'
    : !ownerAcceptPolicy
    ? 'Marca la aceptación de tratamiento de datos personales.'
    : !validAdmissionCode(pilotInviteCode, 'owner')
    ? 'Ingresa un código vigente de invitación.'
    : '';

  const vetStage1BlockReason =
    vetCommercialName.trim().length < 2
      ? 'Completa el nombre comercial del establecimiento.'
      : !vetEmailValidation.valid
      ? vetEmailValidation.error || 'Ingresa un correo empresarial con formato válido.'
      : vetCity.trim().length < 2 || vetBusinessPhone.trim().length < 5
      ? 'Completa ciudad y teléfono comercial.'
      : !currentUser && !vetPwdSecurity.valid
      ? vetPwdSecurity.firstError || 'La contraseña empresarial debe cumplir los 5 requisitos.'
      : !currentUser && !vetPwdMatch
      ? 'Confirma que ambas contraseñas empresariales coincidan.'
      : '';

  const persistUserProfile = async (params: {
    signedUser: User;
    displayName: string;
    role: AccountType;
    phone: string;
    email: string;
    privacyAccepted: boolean;
    authProvider: string;
    vetStatus?: 'none' | 'pendiente_revision';
    preserveExistingRole?: boolean;
  }) => {
    const cleanName = (params.displayName.trim() || 'Usuario Zoovio Pet').slice(0, 80);
    const cleanPhoto = (params.signedUser.photoURL || '').slice(0, 500);
    const userRef = doc(db, 'users', params.signedUser.uid);
    const privateRef = doc(db, 'users', params.signedUser.uid, 'private', 'info');
    // The auth listener may create default documents immediately after sign-in.
    // Transaction retries reconcile both writers without losing explicit consent.
    await runTransaction(db, async (tx) => {
      const existingSnap = await tx.get(userRef);
      const privateSnap = await tx.get(privateRef);

      if (!existingSnap.exists()) {
        // New profiles are created only by PilotAdmissionGate, atomically with
        // the pilot admission proof that firestore.rules require (RC3).
        try {
          const normalizedEmail = (params.email || params.signedUser.email || '').trim().toLowerCase();
          if (normalizedEmail) {
            sessionStorage.setItem(
              'zoovio_pending_signup_role',
              JSON.stringify({ email: normalizedEmail, role: params.role })
            );
          }
        } catch {
          // ignore storage errors
        }
        return;
      } else if (!params.preserveExistingRole) {
        const existingData = existingSnap.data() as {
          vetApprovalStatus?: string;
          accountType?: AccountType;
          privacyPolicyAccepted?: boolean;
          privacyPolicyVersion?: string;
        };
        const existingVetStatus = existingData.vetApprovalStatus || 'none';
        const nextVetStatus =
          existingVetStatus === 'aprobado'
            ? 'aprobado'
            : params.vetStatus || (params.role === 'vet' ? 'pendiente_revision' : existingVetStatus);

        tx.update(userRef, {
          displayName: cleanName,
          photoURL: cleanPhoto,
          preferredPortal: 'owner',
          accountType: existingData.accountType === 'vet'
            ? 'vet'
            : existingData.accountType === 'store'
              ? 'store'
              : params.role,
          vetApprovalStatus:
            nextVetStatus === 'aprobado' || nextVetStatus === 'none' || nextVetStatus === 'pendiente_revision'
              ? nextVetStatus
              : 'none',
          ...(params.privacyAccepted || !existingData.privacyPolicyAccepted
            ? { privacyPolicyAccepted: params.privacyAccepted, privacyPolicyVersion: PRIVACY_POLICY_VERSION }
            : {}),
          authProvider: params.authProvider.slice(0, 40),
          updatedAt: serverTimestamp(),
        });
      }

      const privatePayload = {
        email: (params.email || params.signedUser.email || '').trim().slice(0, 160),
        phone: (params.phone || params.signedUser.phoneNumber || '').trim().slice(0, 40),
        updatedAt: serverTimestamp(),
      };
      if (!privateSnap.exists()) {
        tx.set(privateRef, {
          uid: params.signedUser.uid,
          ...privatePayload,
        });
      } else {
        tx.update(privateRef, privatePayload);
      }
    });
  };

  const handleOwnerStep1Continue = (e: React.FormEvent) => {
    e.preventDefault();
    markTouched('ownerName');
    markTouched('ownerEmail');
    if (ownerFullName.trim().length < 2) {
      setErrorMsg('Ingresa tu nombre completo.');
      return;
    }
    const emailCheck = validateEmailFormat(ownerEmail.trim());
    if (!emailCheck.valid) {
      setErrorMsg(emailCheck.error || 'Ingresa un correo electrónico válido.');
      return;
    }
    setErrorMsg('');
    setOwnerStep(2);
  };

  const handleOwnerEmailRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');

    const cleanName = ownerFullName.trim();
    const cleanEmail = ownerEmail.trim();
    if (cleanName.length < 2) {
      setErrorMsg('Ingresa tu nombre completo.');
      return;
    }
    const emailCheck = validateEmailFormat(cleanEmail);
    if (!emailCheck.valid) {
      setErrorMsg(emailCheck.error || 'Ingresa un correo electrónico válido.');
      return;
    }
    const pwdIssue = validatePasswordStrength(ownerPassword);
    if (pwdIssue) {
      setErrorMsg(pwdIssue);
      return;
    }
    if (ownerPassword !== ownerPasswordConfirm) {
      setErrorMsg('Las contraseñas no coinciden.');
      return;
    }
    if (!ownerAcceptPolicy) {
      setErrorMsg(
        'Debes confirmar la aceptación del aviso de tratamiento de datos personales para crear tu cuenta.'
      );
      return;
    }

    const registerRole: AccountType = mobileOwnerOnly ? 'owner' : accountType === 'store' ? 'store' : 'owner';
    if (!validAdmissionCode(pilotInviteCode, 'owner')) {
      setErrorMsg('Ingresa un código válido de invitación.');
      return;
    }
    rememberPilotCode(cleanEmail, 'owner', pilotInviteCode);
    try {
      sessionStorage.setItem(
        'zoovio_pending_signup_role',
        JSON.stringify({ email: cleanEmail.toLowerCase(), role: registerRole })
      );
    } catch {
      // ignore storage errors
    }
    setLoadingAction('owner_email_register');
    try {
      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, ownerPassword);
      await updateProfile(cred.user, { displayName: cleanName.slice(0, 80) });
      await persistUserProfile({
        signedUser: cred.user,
        displayName: cleanName,
        role: registerRole,
        phone: ownerPhone.trim(),
        email: cleanEmail,
        privacyAccepted: true,
        authProvider: 'password',
      });
      await sendEmailVerification(cred.user);
      setOwnerPassword('');
      setOwnerPasswordConfirm('');
      setInfoMsg(
        `Cuenta creada para ${cleanEmail}. Enviamos un correo de verificación: confirma el enlace antes de acceder al historial clínico.`
      );
      onAuthFeedback(
        `Registro iniciado para ${cleanEmail}. Verifica tu correo para habilitar el acceso clínico.`
      );
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setLoadingAction('');
    }
  };

  const handleOAuthSignIn = async (
    providerName: 'google' | 'facebook' | 'microsoft',
    targetRole: AccountType
  ) => {
    setErrorMsg('');
    setInfoMsg('');
    if (view === 'register' && (targetRole === 'owner' || targetRole === 'store') && !ownerAcceptPolicy) {
      setErrorMsg(
        'Marca primero la casilla de tratamiento de datos personales antes de registrarte con un proveedor externo.'
      );
      return;
    }

    const provider =
      providerName === 'google'
        ? googleProvider
        : providerName === 'facebook'
        ? facebookProvider
        : microsoftProvider;
    const providerLabel =
      providerName === 'google'
        ? 'Google'
        : providerName === 'microsoft'
        ? 'Microsoft'
        : 'Facebook';

    setLoadingAction(`oauth_${providerName}`);
    try {
      const outcome = await signInWithProviderSafe(provider, {
        providerName,
        role: targetRole,
      });
      if (outcome.redirected || !outcome.credential) {
        setInfoMsg(`Redirigiendo de forma segura a ${providerLabel}…`);
        return;
      }
      const cred = outcome.credential;
      await persistUserProfile({
        signedUser: cred.user,
        displayName:
          cred.user.displayName ||
          (targetRole === 'vet' ? vetCommercialName || 'Clínica Zoovio Pet' : 'Tutor Zoovio Pet'),
        role: targetRole,
        phone: cred.user.phoneNumber || '',
        email: cred.user.email || '',
        privacyAccepted: view === 'register' && (targetRole === 'owner' || targetRole === 'store' ? ownerAcceptPolicy : vetAcceptPolicy),
        authProvider: providerName,
        vetStatus: view === 'register' && targetRole === 'vet' ? 'pendiente_revision' : 'none',
        preserveExistingRole: view === 'login',
      });

      if (!isVerifiedAuthUser(cred.user) && cred.user.email) {
        await sendEmailVerification(cred.user).catch(() => {});
        setInfoMsg(
          `Sesión iniciada con ${providerLabel}. Verifica tu correo electrónico (${cred.user.email}) para habilitar información clínica.`
        );
      } else if (targetRole === 'vet' && view === 'register') {
        setVetCorporateEmail((prev) => prev || cred.user.email || '');
        setInfoMsg(
          `Autenticación empresarial con ${providerLabel} lista. Completa las etapas 2 y 3 para enviar tu establecimiento a aprobación administrativa.`
        );
        return;
      } else {
        onAuthFeedback(
          `Sesión activa como ${cred.user.displayName || cred.user.email || 'usuario Zoovio Pet'}.`
        );
        onClose();
      }
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setLoadingAction('');
    }
  };

  const handleSendSmsCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');

    if (view === 'register' && accountType === 'owner' && !ownerAcceptPolicy) {
      setErrorMsg(
        'Acepta primero la casilla de tratamiento de datos personales antes de verificar por SMS.'
      );
      return;
    }

    const cleanPhone = smsPhone.trim();
    if (!/^\+[1-9]\d{7,14}$/.test(cleanPhone)) {
      setErrorMsg('Ingresa el número celular en formato internacional E.164 (ej. +573001234567).');
      return;
    }

    setLoadingAction('sms_send');
    try {
      if (recaptchaVerifierRef.current) {
        recaptchaVerifierRef.current.clear();
        recaptchaVerifierRef.current = null;
      }
      const verifier = new RecaptchaVerifier(auth, 'petpass-recaptcha-container', {
        size: 'invisible',
      });
      recaptchaVerifierRef.current = verifier;
      const confirmation = await signInWithPhoneNumber(auth, cleanPhone, verifier);
      setSmsConfirmation(confirmation);
      setInfoMsg(`Código SMS enviado a ${cleanPhone}. Ingrésalo a continuación.`);
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setLoadingAction('');
    }
  };

  const handleConfirmSmsOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!smsConfirmation) return;
    setErrorMsg('');
    setInfoMsg('');
    if (!/^\d{6}$/.test(smsCode.trim())) {
      setErrorMsg('Ingresa el código numérico de 6 dígitos recibido por SMS.');
      return;
    }

    setLoadingAction('sms_verify');
    try {
      const cred = await smsConfirmation.confirm(smsCode.trim());
      const targetRole: AccountType = accountType;
      const cleanName =
        (view === 'register' && targetRole === 'owner' ? ownerFullName.trim() : '') ||
        (view === 'register' && targetRole === 'vet' ? vetCommercialName.trim() : '') ||
        cred.user.displayName ||
        `Tutor ${smsPhone.trim().slice(-4)}`;
      if (!cred.user.displayName && cleanName) {
        await updateProfile(cred.user, { displayName: cleanName.slice(0, 80) }).catch(() => {});
      }
      await persistUserProfile({
        signedUser: cred.user,
        displayName: cleanName,
        role: targetRole,
        phone: smsPhone.trim() || cred.user.phoneNumber || '',
        email:
          cred.user.email ||
          (targetRole === 'owner' ? ownerEmail.trim() : vetCorporateEmail.trim()),
        privacyAccepted: view === 'register' && (targetRole === 'owner' ? ownerAcceptPolicy : vetAcceptPolicy),
        authProvider: 'phone',
        vetStatus: view === 'register' && targetRole === 'vet' ? 'pendiente_revision' : 'none',
        preserveExistingRole: view === 'login',
      });
      setSmsConfirmation(null);
      setSmsCode('');
      setSmsModeOpen(false);

      if (targetRole === 'vet' && view === 'register') {
        setVetBusinessPhone((prev) => prev || smsPhone.trim());
        setInfoMsg(
          `Teléfono ${smsPhone.trim()} verificado por SMS. Completa los datos del establecimiento y continúa con las etapas 2 y 3.`
        );
        return;
      }

      onAuthFeedback(
        `Sesión verificada por SMS para ${cred.user.phoneNumber || smsPhone.trim()}.`
      );
      onClose();
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setLoadingAction('');
    }
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');

    if (!loginEmail.trim() || !loginPassword) {
      setErrorMsg('Ingresa tu correo electrónico y contraseña.');
      return;
    }

    setLoadingAction('email_login');
    try {
      const cred = await signInWithEmailAndPassword(auth, loginEmail.trim(), loginPassword);
      setLoginPassword('');
      if (!cred.user.emailVerified) {
        setInfoMsg(
          `Iniciaste sesión como ${cred.user.email}, pero tu correo aún no está verificado. Confirma el enlace en tu bandeja antes de acceder a información clínica.`
        );
        return;
      }
      onAuthFeedback(`Sesión iniciada como ${cred.user.displayName || cred.user.email}.`);
      onClose();
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setLoadingAction('');
    }
  };

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    const targetEmail = recoveryEmail.trim();
    if (!targetEmail || !targetEmail.includes('@')) {
      setErrorMsg('Ingresa el correo electrónico de tu cuenta para enviarte el enlace.');
      return;
    }

    setLoadingAction('password_reset');
    try {
      await sendPasswordResetEmail(auth, targetEmail);
      setInfoMsg(
        `Si existe una cuenta asociada a ${targetEmail}, enviamos un correo con instrucciones para restablecer tu contraseña.`
      );
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setLoadingAction('');
    }
  };

  const handleResendVerification = async () => {
    if (!auth.currentUser) return;
    setErrorMsg('');
    setInfoMsg('');
    setLoadingAction('resend_verification');
    try {
      await sendEmailVerification(auth.currentUser);
      setInfoMsg(
        `Correo de verificación reenviado a ${auth.currentUser.email || 'tu correo'}. Revisa spam si no aparece en unos minutos.`
      );
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setLoadingAction('');
    }
  };

  const handleRefreshVerificationState = async () => {
    if (!auth.currentUser) return;
    setErrorMsg('');
    setInfoMsg('');
    setLoadingAction('reload_verification');
    try {
      await auth.currentUser.reload();
      await auth.currentUser.getIdToken(true);
      await onEmailVerifiedRefresh?.();
      if (isVerifiedAuthUser(auth.currentUser)) {
        setInfoMsg('Cuenta verificada correctamente. Ya puedes continuar.');
        onAuthFeedback('Cuenta verificada correctamente.');
      } else {
        setErrorMsg(
          'Tu correo todavía figura como pendiente de verificación. Abre el enlace enviado a tu correo y vuelve a comprobar.'
        );
      }
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setLoadingAction('');
    }
  };

  const handleUploadVetSupportingDoc = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg('');

    if (vetSupportingDocs.length >= 4) {
      setErrorMsg('Puedes adjuntar hasta 4 documentos de soporte en la solicitud.');
      return;
    }
    if (!['application/pdf', 'image/png', 'image/jpeg'].includes(file.type) || file.size > 2_000_000) {
      setErrorMsg('Cada documento de soporte debe ser PDF, JPG o PNG de máximo 2 MB.');
      return;
    }

    setLoadingAction('vet_doc_upload');
    try {
      const processed = await processUploadedFile(file);
      setVetSupportingDocs((prev) => [
        ...prev,
        {
          fileName: processed.fileName.slice(0, 160),
          mimeType: (processed.mimeType || 'application/octet-stream').slice(0, 80),
          fileDataUrl: processed.fileDataUrl.slice(0, 700000),
        },
      ]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo procesar el documento.');
    } finally {
      setLoadingAction('');
    }
  };

  const handleVetStage1Next = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');

    if (vetCommercialName.trim().length < 2) {
      setErrorMsg('Ingresa el nombre comercial o razón social del establecimiento.');
      return;
    }
    const emailToUse = (vetCorporateEmail || currentUser?.email || '').trim();
    const vetEmailCheck = validateEmailFormat(emailToUse);
    if (!vetEmailCheck.valid) {
      setErrorMsg(vetEmailCheck.error || 'Ingresa el correo electrónico empresarial válido.');
      return;
    }
    if (vetCity.trim().length < 2 || vetBusinessPhone.trim().length < 5) {
      setErrorMsg('Completa ciudad y teléfono del establecimiento.');
      return;
    }

    // Create account with email/password if not already authenticated
    if (!auth.currentUser) {
      const pwdIssue = validatePasswordStrength(vetPassword);
      if (pwdIssue) {
        setErrorMsg(pwdIssue);
        return;
      }
      if (vetPassword !== vetPasswordConfirm) {
        setErrorMsg('Las contraseñas empresariales no coinciden.');
        return;
      }

      try {
        sessionStorage.setItem(
          'zoovio_pending_signup_role',
          JSON.stringify({ email: emailToUse.toLowerCase(), role: 'vet' })
        );
      } catch {
        // ignore storage errors
      }
      setLoadingAction('vet_stage1_create');
      try {
        const cred = await createUserWithEmailAndPassword(auth, emailToUse, vetPassword);
        await updateProfile(cred.user, { displayName: vetCommercialName.trim().slice(0, 80) });
        await persistUserProfile({
          signedUser: cred.user,
          displayName: vetCommercialName.trim(),
          role: 'vet',
          phone: vetBusinessPhone.trim(),
          email: emailToUse,
          privacyAccepted: false,
          authProvider: 'password',
          vetStatus: 'pendiente_revision',
        });
        await sendEmailVerification(cred.user);
        setVetPassword('');
        setVetPasswordConfirm('');
        setInfoMsg(
          `Cuenta empresarial creada para ${emailToUse}. Enviamos un correo de verificación; confirma el enlace antes de finalizar el envío en la Etapa 3.`
        );
      } catch (err) {
        setErrorMsg(mapFirebaseAuthError(err));
        setLoadingAction('');
        return;
      }
      setLoadingAction('');
    }

    setVetStage(2);
  };

  const handleVetStage2Next = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');

    if (vetNit.trim().length < 5) {
      setErrorMsg('Ingresa un NIT válido del establecimiento.');
      return;
    }
    if (vetAddress.trim().length < 3) {
      setErrorMsg('Ingresa la dirección física del establecimiento.');
      return;
    }

    if (
      vetContactName.trim().length < 2 ||
      !vetContactEmailValidation.valid ||
      vetContactPhone.trim().length < 5
    ) {
      setErrorMsg(
        !vetContactEmailValidation.valid
          ? vetContactEmailValidation.error || 'Ingresa un correo de contacto válido.'
          : 'Completa los datos completos del contacto responsable.'
      );
      return;
    }
    if (
      vetResponsibleName.trim().length < 2 ||
      vetResponsibleProfession.trim().length < 2 ||
      vetLicenseNumber.trim().length < 2 ||
      vetLicenseEntity.trim().length < 2
    ) {
      setErrorMsg(
        'Completa nombre, profesión, matrícula/registro profesional y entidad que expide del médico veterinario responsable.'
      );
      return;
    }
    if (vetSupportingDocs.length === 0) {
      setErrorMsg('Adjunta al menos un documento de soporte (RUT, cámara de comercio o tarjeta profesional).');
      return;
    }

    setVetStage(3);
  };

  const handleSubmitVetApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');

    if (vetNit.trim().length < 5 || vetAddress.trim().length < 3) {
      setErrorMsg(
        'Completa el NIT y la dirección física del establecimiento en la Etapa 2 antes de enviar.'
      );
      return;
    }
    if (!vetAcceptPolicy) {
      setErrorMsg('Debes aceptar la política de tratamiento de datos personales antes de enviar.');
      return;
    }

    const signed = auth.currentUser;
    if (!signed) {
      setErrorMsg('Debes autenticarte primero con el correo empresarial o proveedor autorizado.');
      return;
    }

    await signed.reload();
    await signed.getIdToken(true);
    await onEmailVerifiedRefresh?.();
    if (!isVerifiedAuthUser(signed)) {
      setErrorMsg(
        'Verifica primero el correo electrónico o teléfono SMS de la cuenta antes de enviar la solicitud a aprobación administrativa.'
      );
      return;
    }

    setLoadingAction('vet_submit_app');
    try {
      const regId = signed.uid;
      const now = serverTimestamp();
      const regRef = doc(db, 'vetRegistrations', regId);
      const existingRegSnap = await getDoc(regRef);

      const corePayload = {
        commercialName: vetCommercialName.trim().slice(0, 120),
        nit: vetNit.trim().slice(0, 40),
        corporateEmail: (vetCorporateEmail.trim() || signed.email || '').slice(0, 160),
        address: vetAddress.trim().slice(0, 160),
        city: vetCity.trim().slice(0, 80),
        businessPhone: vetBusinessPhone.trim().slice(0, 40),
        contactName: vetContactName.trim().slice(0, 80),
        contactEmail: vetContactEmail.trim().slice(0, 160),
        contactPhone: vetContactPhone.trim().slice(0, 40),
        responsibleVetName: vetResponsibleName.trim().slice(0, 80),
        responsibleVetProfession: vetResponsibleProfession.trim().slice(0, 80),
        professionalLicenseNumber: vetLicenseNumber.trim().slice(0, 60),
        licenseIssuingEntity: vetLicenseEntity.trim().slice(0, 120),
        supportingDocNames: vetSupportingDocs.map((d) => d.fileName.slice(0, 160)).slice(0, 5),
        privacyPolicyAccepted: true,
        privacyPolicyVersion: PRIVACY_POLICY_VERSION,
        approvalStatus: 'pendiente_revision' as const,
        updatedAt: now,
      };

      if (!existingRegSnap.exists()) {
        await setDoc(regRef, {
          ownerId: regId,
          ...corePayload,
          reviewedByUid: '',
          reviewNotes: '',
          createdAt: now,
        });
      } else {
        const prevStatus = (existingRegSnap.data() as { approvalStatus?: string }).approvalStatus;
        if (prevStatus === 'aprobado') {
          setInfoMsg('Tu establecimiento veterinario ya cuenta con aprobación administrativa vigente.');
          setLoadingAction('');
          return;
        }
        if (prevStatus === 'rechazado') {
          setErrorMsg(
            'Tu solicitud anterior fue rechazada administrativamente. Contacta al administrador de Zoovio Pet para revisión.'
          );
          setLoadingAction('');
          return;
        }
        await updateDoc(regRef, corePayload);
      }

      const docBatch = writeBatch(db);
      for (const sDoc of vetSupportingDocs.slice(0, 4)) {
        const sDocId = sanitizeDocId('vdoc');
        docBatch.set(doc(db, 'vetRegistrations', regId, 'documents', sDocId), {
          registrationId: regId,
          ownerId: regId,
          fileName: sDoc.fileName.slice(0, 160),
          mimeType: sDoc.mimeType.slice(0, 80),
          fileDataUrl: sDoc.fileDataUrl.slice(0, 700000),
          createdAt: now,
        });
      }
      await docBatch.commit();

      await persistUserProfile({
        signedUser: signed,
        displayName: vetCommercialName.trim(),
        role: 'vet',
        phone: vetBusinessPhone.trim(),
        email: vetCorporateEmail.trim() || signed.email || '',
        privacyAccepted: true,
        authProvider: signed.providerData[0]?.providerId || 'password',
        vetStatus: 'pendiente_revision',
      });

      setInfoMsg(
        'Solicitud empresarial enviada en estado «Pendiente de revisión administrativa». El acceso veterinario profesional permanecerá restringido hasta su validación oficial.'
      );
      onAuthFeedback(
        'Solicitud veterinaria enviada. Estado actual: Pendiente de aprobación administrativa.'
      );
      onVetApplicationSubmitted?.();
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setLoadingAction('');
    }
  };

  const activeUnverifiedEmailUser =
    auth.currentUser && !isVerifiedAuthUser(auth.currentUser) ? auth.currentUser : null;

  return (
    <div
      className="pp-modal-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        className="pp-modal-panel pp-modal-wide"
        role="dialog"
        aria-modal="true"
        aria-labelledby="authRegModalTitle"
        tabIndex={-1}
      >
        <div className="pp-modal-header">
          <div>
            <h2 id="authRegModalTitle" className="pp-modal-title">
              <ShieldCheck size={20} aria-hidden="true" />
              {view === 'register'
                ? 'Registrarse en Zoovio Pet'
                : view === 'login'
                ? 'Iniciar sesión en Zoovio Pet'
                : 'Recuperar contraseña'}
            </h2>
            <p className="muted pp-modal-subtitle">
              Acceso seguro para propietarios y establecimientos veterinarios.
            </p>
          </div>
          <button
            type="button"
            className="pp-modal-close-btn"
            aria-label="Cerrar ventana de acceso y registro"
            onClick={onClose}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="pp-modal-body">
          {/* Pre-launch readiness / staging transparency notice */}
          {!PUBLIC_REGISTRATION_STAGING.publicLaunchEnabled ? (
            <details className="auth-staging-notice">
              <summary>
                Estado de pre-lanzamiento: implementación lista para validación interna (registro público aún pendiente de habilitación externa)
              </summary>
              <ul>
                {PUBLIC_REGISTRATION_STAGING.pendingItems.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </details>
          ) : null}

          {view === 'register' ? (
            <div className="auth-mode-tabs" role="tablist" aria-label="Opciones de registro">
              <button
                type="button"
                role="tab"
                aria-selected={true}
                className="pp-btn"
                onClick={() => {
                  setErrorMsg('');
                  setInfoMsg('');
                }}
              >
                Crear cuenta nueva
              </button>
            </div>
          ) : null}

          {activeUnverifiedEmailUser ? (
            <div className="auth-verify-banner" role="status" aria-live="polite">
              <MailCheck size={18} aria-hidden="true" />
              <div className="auth-verify-copy">
                <strong>Correo pendiente de verificación ({activeUnverifiedEmailUser.email})</strong>
                <p>
                  El acceso a historiales clínicos y funciones veterinarias permanece bloqueado hasta confirmar el enlace de verificación.
                </p>
                <div className="controls">
                  <button
                    type="button"
                    className="pp-btn"
                    disabled={isBusy}
                    onClick={() => void handleRefreshVerificationState()}
                  >
                    {loadingAction === 'reload_verification' ? (
                      <Loader2 size={15} className="petbot-spin" aria-hidden="true" />
                    ) : (
                      <CheckCircle2 size={15} aria-hidden="true" />
                    )}
                    Ya verifiqué mi correo
                  </button>
                  <button
                    type="button"
                    className="pp-btn alt"
                    disabled={isBusy}
                    onClick={() => void handleResendVerification()}
                  >
                    Reenviar correo
                  </button>
                </div>
              </div>
            </div>
          ) : null}

          {errorMsg ? (
            <div
              className={isPopupBlockedMessage(errorMsg) ? 'auth-feedback-info' : 'auth-feedback-error'}
              role="alert"
              aria-live="assertive"
            >
              <p>{errorMsg}</p>
              {isPopupBlockedMessage(errorMsg) ? (
                <div className="mt-2 flex flex-wrap gap-2">
                  {isEmbeddedFrame() && getSafeStandaloneAppUrl() ? (
                    <>
                      <a
                        href={getSafeStandaloneAppUrl() || '#'}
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
                        onClick={async () => {
                          const url = getSafeStandaloneAppUrl();
                          if (!url) return;
                          try {
                            await navigator.clipboard.writeText(url);
                            setInfoMsg('Enlace copiado. Pégalo en Safari o Chrome para iniciar sesión con Google.');
                          } catch {
                            setInfoMsg(`Abre esta dirección en Safari o Chrome: ${url}`);
                          }
                        }}
                      >
                        <Copy size={15} aria-hidden="true" />
                        <span>Copiar enlace</span>
                      </button>
                    </>
                  ) : !isCrossSiteWebKitRedirectBlocked() ? (
                    <button
                      type="button"
                      className="pp-btn auth-login-btn inline-flex items-center justify-center gap-2"
                      disabled={isBusy}
                      onClick={async () => {
                        setErrorMsg('');
                        setLoadingAction('oauth_google_redirect');
                        try {
                          setInfoMsg('Redirigiendo de forma segura a Google…');
                          await signInWithProviderRedirect(googleProvider, {
                            providerName: 'google',
                            role: accountType,
                          });
                        } catch (err) {
                          setInfoMsg('');
                          setErrorMsg(mapFirebaseAuthError(err));
                        } finally {
                          setLoadingAction('');
                        }
                      }}
                    >
                      <span>Continuar sin ventana emergente</span>
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}

          {infoMsg ? (
            <p className="auth-feedback-info" role="status" aria-live="polite">
              {infoMsg}
            </p>
          ) : null}

          {/* VIEW: REGISTER */}
          {view === 'register' ? (
            <div className="auth-register-wrap">
              {!mobileOwnerOnly ? (
              <div
                className="account-type-selector"
                role="radiogroup"
                aria-label="Selecciona el tipo de cuenta"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={accountType === 'owner'}
                  className={`account-type-card ${accountType === 'owner' ? 'active' : ''}`}
                  onClick={() => {
                    setAccountType('owner');
                    setErrorMsg('');
                  }}
                >
                  <UserCheck size={20} aria-hidden="true" />
                  <div>
                    <strong>Propietario de mascota</strong>
                    <span>Gestiona el historial de salud, vacunas, identificación QR y citas.</span>
                  </div>
                </button>

                <button
                  type="button"
                  role="radio"
                  aria-checked={accountType === 'vet'}
                  className={`account-type-card ${accountType === 'vet' ? 'active' : ''}`}
                  onClick={() => {
                    setAccountType('vet');
                    setErrorMsg('');
                  }}
                >
                  <Building2 size={20} aria-hidden="true" />
                  <div>
                  <strong>Empresa o establecimiento veterinario</strong>
                  <span>Incorporación por etapas con validación documental y aprobación administrativa.</span>
                </div>
              </button>

              <button
                type="button"
                role="radio"
                aria-checked={accountType === 'store'}
                className={`account-type-card ${accountType === 'store' ? 'active' : ''}`}
                onClick={() => {
                  setAccountType('store');
                  setErrorMsg('');
                }}
              >
                <Store size={20} aria-hidden="true" />
                <div>
                  <strong>Tienda · Socio Market</strong>
                  <span>Registra tu comercio para publicar productos y servicios tras la aprobación.</span>
                </div>
              </button>
            </div>
              ) : null}

              {accountType === 'owner' || accountType === 'store' ? (
                <div className="auth-owner-stack">
                  <div
                    className="vet-stage-indicator"
                    style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}
                    aria-label="Pasos de registro"
                  >
                    <span
                      className={`vet-stage-step ${ownerStep === 1 ? 'active' : 'done'}`}
                      aria-current={ownerStep === 1 ? 'step' : undefined}
                    >
                      1. Tus datos
                    </span>
                    <span
                      className={`vet-stage-step ${ownerStep === 2 ? 'active' : ''}`}
                      aria-current={ownerStep === 2 ? 'step' : undefined}
                    >
                      2. Seguridad y acceso
                    </span>
                  </div>
                  <form
                    onSubmit={(e) =>
                      ownerStep === 1
                        ? handleOwnerStep1Continue(e)
                        : void handleOwnerEmailRegister(e)
                    }
                    className="auth-form-grid"
                    noValidate
                  >
                    {ownerStep === 1 ? (
                      <>
                        <p className="muted">
                          {accountType === 'store'
                            ? 'Registra tu comercio para publicar productos y servicios en Zoovio Market tras la aprobación, con pedidos y seguimiento en un solo lugar.'
                            : 'Reúne el historial de salud de tu mascota, sus vacunas e identificación QR y coordina citas con clínicas aliadas desde un solo lugar.'}
                        </p>
                    <label className="pp-label" htmlFor="regOwnerName">
                      Nombre completo *
                      <input
                        id="regOwnerName"
                        type="text"
                        className="pp-input"
                        required
                        maxLength={80}
                        placeholder="Ej. Laura Gómez"
                        aria-invalid={Boolean(touchedFields.ownerName) && !ownerNameValid}
                        value={ownerFullName}
                        onBlur={() => markTouched('ownerName')}
                        onChange={(e) => setOwnerFullName(e.target.value)}
                      />
                      {touchedFields.ownerName && !ownerNameValid ? (
                        <span className="auth-field-feedback is-error">
                          <AlertCircle size={13} aria-hidden="true" />
                          Ingresa tu nombre completo (mínimo 2 caracteres).
                        </span>
                      ) : null}
                    </label>

                    <div className="wizard-two-col">
                      <label className="pp-label" htmlFor="regOwnerEmail">
                        Correo electrónico *
                        <div className="auth-input-status-wrap">
                          <input
                            id="regOwnerEmail"
                            type="email"
                            className={`pp-input auth-input-with-status ${
                              ownerEmailValidation.valid ? 'is-valid' : ''
                            }`}
                            required
                            maxLength={160}
                            placeholder="nombre@correo.com"
                            aria-invalid={showOwnerEmailFeedback && !ownerEmailValidation.valid}
                            aria-describedby="regOwnerEmailFeedback"
                            value={ownerEmail}
                            onBlur={() => markTouched('ownerEmail')}
                            onChange={(e) => setOwnerEmail(e.target.value)}
                          />
                          {ownerEmailValidation.valid ? (
                            <CheckCircle2
                              size={17}
                              className="auth-input-status-icon is-valid"
                              aria-hidden="true"
                            />
                          ) : showOwnerEmailFeedback ? (
                            <AlertCircle
                              size={17}
                              className="auth-input-status-icon is-error"
                              aria-hidden="true"
                            />
                          ) : null}
                        </div>
                        {showOwnerEmailFeedback ? (
                          <span
                            id="regOwnerEmailFeedback"
                            className={`auth-field-feedback ${
                              ownerEmailValidation.valid ? 'is-valid' : 'is-error'
                            }`}
                          >
                            {ownerEmailValidation.valid ? (
                              <>
                                <CheckCircle2 size={13} aria-hidden="true" />
                                Formato de correo válido
                              </>
                            ) : (
                              <>
                                <AlertCircle size={13} aria-hidden="true" />
                                {ownerEmailValidation.error}
                              </>
                            )}
                          </span>
                        ) : null}
                      </label>

                      <label className="pp-label" htmlFor="regOwnerPhone">
                        Número celular (opcional / para SMS)
                        <input
                          id="regOwnerPhone"
                          type="tel"
                          className="pp-input"
                          maxLength={30}
                          placeholder="+573001234567"
                          value={ownerPhone}
                          onChange={(e) => setOwnerPhone(e.target.value)}
                        />
                      </label>
                    </div>

                    <div className="auth-submit-row">
                      <button
                        id="regOwnerContinueBtn"
                        type="submit"
                        className="pp-btn"
                        disabled={isBusy || !ownerStep1CanContinue}
                        aria-describedby="ownerStep1GuardNote"
                      >
                        Continuar
                        <ChevronRight size={16} aria-hidden="true" />
                      </button>
                      <span
                        id="ownerStep1GuardNote"
                        className={`auth-submit-guard-note ${
                          ownerStep1CanContinue ? 'is-ready' : 'is-blocked'
                        }`}
                      >
                        {ownerStep1CanContinue ? (
                          <>
                            <CheckCircle2 size={14} aria-hidden="true" />
                            Datos básicos verificados. Sigue para crear tu contraseña.
                          </>
                        ) : (
                          <>
                            <Lock size={13} aria-hidden="true" />
                            {ownerStep1BlockReason}
                          </>
                        )}
                      </span>
                    </div>
                      </>
                    ) : (
                      <>
                    <div className="wizard-two-col">
                      <label className="pp-label" htmlFor="regOwnerPwd">
                        Contraseña *
                        <div className="auth-password-wrap">
                          <input
                            id="regOwnerPwd"
                            type={showOwnerPwd ? 'text' : 'password'}
                            className={`pp-input auth-password-input ${
                              ownerPwdSecurity.valid ? 'is-valid' : ''
                            }`}
                            required
                            minLength={8}
                            autoComplete="new-password"
                            placeholder="Mín. 8 caracteres, mayús., minús., número y símbolo"
                            aria-invalid={
                              (ownerPassword.length > 0 || Boolean(touchedFields.ownerPwd)) &&
                              !ownerPwdSecurity.valid
                            }
                            aria-describedby="regOwnerPwdRules"
                            value={ownerPassword}
                            onFocus={() => setFocusedPwdField('owner')}
                            onBlur={() => {
                              setFocusedPwdField('');
                              markTouched('ownerPwd');
                            }}
                            onChange={(e) => setOwnerPassword(e.target.value)}
                          />
                          <button
                            type="button"
                            className="auth-password-toggle"
                            aria-label={showOwnerPwd ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                            aria-pressed={showOwnerPwd}
                            onClick={() => setShowOwnerPwd((prev) => !prev)}
                          >
                            {showOwnerPwd ? (
                              <EyeOff size={17} aria-hidden="true" />
                            ) : (
                              <Eye size={17} aria-hidden="true" />
                            )}
                          </button>
                        </div>
                        <div
                          id="regOwnerPwdRules"
                          className={`auth-pwd-security-box ${
                            focusedPwdField === 'owner' ? 'is-focused' : ''
                          }`}
                        >
                          <div className="auth-pwd-meter-row">
                            <div
                              className={`auth-pwd-meter level-${ownerPwdSecurity.level}`}
                              role="progressbar"
                              aria-label="Medidor de fuerza de contraseña"
                              aria-valuenow={ownerPwdSecurity.score}
                              aria-valuemin={0}
                              aria-valuemax={ownerPwdSecurity.maxScore}
                              aria-valuetext={`${ownerPwdSecurity.levelLabel}: ${ownerPwdSecurity.score} de ${ownerPwdSecurity.maxScore} requisitos`}
                            >
                              {Array.from({ length: ownerPwdSecurity.maxScore }).map((_, idx) => (
                                <span
                                  key={idx}
                                  className={idx < ownerPwdSecurity.score ? 'is-filled' : ''}
                                />
                              ))}
                            </div>
                            <span
                              className={`auth-pwd-level-label level-${ownerPwdSecurity.level} tabular-nums`}
                            >
                              {ownerPwdSecurity.levelLabel} · {ownerPwdSecurity.score}/
                              {ownerPwdSecurity.maxScore}
                            </span>
                          </div>
                          <ul className="auth-pwd-checklist">
                            {ownerPwdSecurity.criteria.map((c) => (
                              <li key={c.id} className={c.met ? 'is-met' : 'is-pending'}>
                                {c.met ? (
                                  <CheckCircle2 size={12} aria-hidden="true" />
                                ) : (
                                  <Circle size={12} aria-hidden="true" />
                                )}
                                <span>{c.label}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      </label>

                      <label className="pp-label" htmlFor="regOwnerPwdConfirm">
                        Confirmar contraseña *
                        <div className="auth-password-wrap">
                          <input
                            id="regOwnerPwdConfirm"
                            type={showOwnerPwdConfirm ? 'text' : 'password'}
                            className={`pp-input auth-password-input ${
                              ownerPwdMatch ? 'is-valid' : ''
                            }`}
                            required
                            minLength={8}
                            autoComplete="new-password"
                            placeholder="Repite tu contraseña"
                            aria-invalid={showOwnerPwdConfirmFeedback && !ownerPwdMatch}
                            aria-describedby="regOwnerPwdConfirmFeedback"
                            value={ownerPasswordConfirm}
                            onBlur={() => markTouched('ownerPwdConfirm')}
                            onChange={(e) => setOwnerPasswordConfirm(e.target.value)}
                          />
                          <button
                            type="button"
                            className="auth-password-toggle"
                            aria-label={
                              showOwnerPwdConfirm
                                ? 'Ocultar confirmación de contraseña'
                                : 'Mostrar confirmación de contraseña'
                            }
                            aria-pressed={showOwnerPwdConfirm}
                            onClick={() => setShowOwnerPwdConfirm((prev) => !prev)}
                          >
                            {showOwnerPwdConfirm ? (
                              <EyeOff size={17} aria-hidden="true" />
                            ) : (
                              <Eye size={17} aria-hidden="true" />
                            )}
                          </button>
                        </div>
                        {showOwnerPwdConfirmFeedback ? (
                          <span
                            id="regOwnerPwdConfirmFeedback"
                            className={`auth-field-feedback ${
                              ownerPwdMatch ? 'is-valid' : 'is-error'
                            }`}
                          >
                            {ownerPwdMatch ? (
                              <>
                                <CheckCircle2 size={13} aria-hidden="true" />
                                Las contraseñas coinciden
                              </>
                            ) : (
                              <>
                                <AlertCircle size={13} aria-hidden="true" />
                                {ownerPasswordConfirm.length === 0
                                  ? 'Repite tu contraseña para confirmarla.'
                                  : 'Las contraseñas no coinciden'}
                              </>
                            )}
                          </span>
                        ) : null}
                      </label>
                    </div>

                    <label className="pp-label" htmlFor="regPilotInviteCode">
                      Código de invitación *
                      <input
                        id="regPilotInviteCode"
                        type="text"
                        className="pp-input"
                        maxLength={24}
                        placeholder="ZV-TUT-… (16 caracteres)"
                        required
                        autoComplete="off"
                        value={pilotInviteCode}
                        onChange={(e) => setPilotInviteCode(e.target.value.toUpperCase())}
                      />
                    </label>

                    <label className="wizard-checkbox-row auth-policy-check">
                      <input
                        type="checkbox"
                        checked={ownerAcceptPolicy}
                        onChange={(e) => setOwnerAcceptPolicy(e.target.checked)}
                      />
                      <span>
                        Acepto el tratamiento de datos personales conforme a la política de Zoovio Pet{' '}
                      </span>
                    </label>

                    <div className="auth-submit-row">
                      <button
                        id="regOwnerBackBtn"
                        type="button"
                        className="pp-btn alt"
                        disabled={isBusy}
                        onClick={() => {
                          setErrorMsg('');
                          setOwnerStep(1);
                        }}
                      >
                        <ChevronLeft size={16} aria-hidden="true" />
                        Atrás
                      </button>
                      <button
                        type="submit"
                        className="pp-btn"
                        disabled={isBusy || !ownerCanSubmit}
                        aria-describedby="ownerRegisterGuardNote"
                      >
                        {loadingAction === 'owner_email_register' ? (
                          <Loader2 size={16} className="petbot-spin" aria-hidden="true" />
                        ) : !ownerCanSubmit ? (
                          <Lock size={15} aria-hidden="true" />
                        ) : (
                          <ShieldCheck size={16} aria-hidden="true" />
                        )}
                        Registrarme con correo
                      </button>
                      <span
                        id="ownerRegisterGuardNote"
                        className={`auth-submit-guard-note ${
                          ownerCanSubmit ? 'is-ready' : 'is-blocked'
                        }`}
                      >
                        {ownerCanSubmit ? (
                          <>
                            <CheckCircle2 size={14} aria-hidden="true" />
                            Correo válido y contraseña segura verificados.
                          </>
                        ) : (
                          <>
                            <Lock size={13} aria-hidden="true" />
                            {ownerBlockReason}
                          </>
                        )}
                      </span>
                    </div>
                      </>
                    )}
                  </form>

                  {ownerStep === 1 ? (
                    <>
                  {!mobileOwnerOnly ? (
                    <div className="auth-divider">
                      <span>O regístrate mediante proveedor oficial (sin capturar tu contraseña externa)</span>
                    </div>
                  ) : null}

                  {/* Same consent state as step 2: OAuth/SMS require it before proceeding. */}
                  <label className="wizard-checkbox-row auth-policy-check">
                    <input
                      type="checkbox"
                      checked={ownerAcceptPolicy}
                      onChange={(e) => setOwnerAcceptPolicy(e.target.checked)}
                    />
                    <span>
                      Acepto el tratamiento de datos personales conforme a la política de Zoovio Pet{' '}
                    </span>
                  </label>

                  <div className="auth-provider-grid">
                    {!mobileOwnerOnly && ENABLED_AUTH_PROVIDERS.google ? (
                      <button
                        type="button"
                        className="pp-btn alt"
                        disabled={isBusy}
                        onClick={() => void handleOAuthSignIn('google', 'owner')}
                      >
                        Continuar con Google
                      </button>
                    ) : null}
                    {!mobileOwnerOnly && ENABLED_AUTH_PROVIDERS.facebook ? (
                      <button
                        type="button"
                        className="pp-btn alt"
                        disabled={isBusy}
                        onClick={() => void handleOAuthSignIn('facebook', 'owner')}
                      >
                        Facebook
                      </button>
                    ) : null}
                    {!mobileOwnerOnly && ENABLED_AUTH_PROVIDERS.microsoft ? (
                      <button
                        type="button"
                        className="pp-btn alt"
                        disabled={isBusy}
                        onClick={() => void handleOAuthSignIn('microsoft', 'owner')}
                      >
                        Microsoft / Outlook
                      </button>
                    ) : null}
                    {!mobileOwnerOnly && ENABLED_AUTH_PROVIDERS.phoneSms ? (
                      <button
                        type="button"
                        className="pp-btn alt"
                        disabled={isBusy}
                        onClick={() => setSmsModeOpen((prev) => !prev)}
                      >
                        <Phone size={15} aria-hidden="true" />
                        Celular (SMS)
                      </button>
                    ) : null}
                  </div>

                  {smsModeOpen ? (
                    <div className="auth-sms-box">
                      <form onSubmit={(e) => void handleSendSmsCode(e)} className="auth-sms-row">
                        <label className="pp-label">
                          Número celular con indicativo *
                          <input
                            type="tel"
                            className="pp-input"
                            placeholder="+573001234567"
                            value={smsPhone}
                            onChange={(e) => setSmsPhone(e.target.value)}
                          />
                        </label>
                        <button type="submit" className="pp-btn" disabled={isBusy}>
                          {loadingAction === 'sms_send' ? 'Enviando…' : 'Enviar SMS'}
                        </button>
                      </form>

                      {smsConfirmation ? (
                        <form onSubmit={(e) => void handleConfirmSmsOtp(e)} className="auth-sms-row">
                          <label className="pp-label">
                            Código de 6 dígitos
                            <input
                              type="text"
                              className="pp-input"
                              inputMode="numeric"
                              maxLength={6}
                              placeholder="123456"
                              value={smsCode}
                              onChange={(e) => setSmsCode(e.target.value)}
                            />
                          </label>
                          <button type="submit" className="pp-btn" disabled={isBusy}>
                            {loadingAction === 'sms_verify' ? 'Verificando…' : 'Confirmar código'}
                          </button>
                        </form>
                      ) : null}
                    </div>
                  ) : null}
                    </>
                  ) : null}
                </div>
              ) : (
                /* VET ESTABLISHMENT STAGED ONBOARDING */
                <div className="auth-vet-wizard">
                  <div className="vet-stage-indicator" aria-label="Etapas de incorporación veterinaria">
                    <span
                      className={`vet-stage-step ${vetStage === 1 ? 'active' : vetStage > 1 ? 'done' : ''}`}
                      aria-current={vetStage === 1 ? 'step' : undefined}
                    >
                      1. Establecimiento y acceso
                    </span>
                    <span
                      className={`vet-stage-step ${vetStage === 2 ? 'active' : vetStage > 2 ? 'done' : ''}`}
                      aria-current={vetStage === 2 ? 'step' : undefined}
                    >
                      2. Responsable y matrícula
                    </span>
                    <span
                      className={`vet-stage-step ${vetStage === 3 ? 'active' : ''}`}
                      aria-current={vetStage === 3 ? 'step' : undefined}
                    >
                      3. Verificación y revisión
                    </span>
                  </div>

                  {vetStage === 1 ? (
                    <>
                      <form
                        onSubmit={(e) => void handleVetStage1Next(e)}
                        className="auth-form-grid"
                        noValidate
                      >
                        <p className="muted">
                          Gestiona citas, historiales clínicos y la coordinación con tutores desde
                          un solo espacio. Los datos legales y la dirección física los pediremos en
                          la siguiente etapa.
                        </p>
                        <label className="pp-label" htmlFor="vetCommName">
                          Nombre comercial o razón social *
                          <input
                            id="vetCommName"
                            type="text"
                            className="pp-input"
                            required
                            maxLength={120}
                            value={vetCommercialName}
                            onChange={(e) => setVetCommercialName(e.target.value)}
                          />
                        </label>

                        <div className="wizard-two-col">
                          <label className="pp-label" htmlFor="vetEmail">
                            Correo electrónico empresarial *
                            <div className="auth-input-status-wrap">
                              <input
                                id="vetEmail"
                                type="email"
                                className={`pp-input auth-input-with-status ${
                                  vetEmailValidation.valid ? 'is-valid' : ''
                                }`}
                                required
                                maxLength={160}
                                aria-invalid={showVetEmailFeedback && !vetEmailValidation.valid}
                                aria-describedby="vetEmailFeedback"
                                value={vetCorporateEmail}
                                onBlur={() => markTouched('vetEmail')}
                                onChange={(e) => setVetCorporateEmail(e.target.value)}
                              />
                              {vetEmailValidation.valid ? (
                                <CheckCircle2
                                  size={17}
                                  className="auth-input-status-icon is-valid"
                                  aria-hidden="true"
                                />
                              ) : showVetEmailFeedback ? (
                                <AlertCircle
                                  size={17}
                                  className="auth-input-status-icon is-error"
                                  aria-hidden="true"
                                />
                              ) : null}
                            </div>
                            {showVetEmailFeedback ? (
                              <span
                                id="vetEmailFeedback"
                                className={`auth-field-feedback ${
                                  vetEmailValidation.valid ? 'is-valid' : 'is-error'
                                }`}
                              >
                                {vetEmailValidation.valid ? (
                                  <>
                                    <CheckCircle2 size={13} aria-hidden="true" />
                                    Formato de correo válido
                                  </>
                                ) : (
                                  <>
                                    <AlertCircle size={13} aria-hidden="true" />
                                    {vetEmailValidation.error}
                                  </>
                                )}
                              </span>
                            ) : null}
                          </label>
                          <label className="pp-label" htmlFor="vetCity">
                            Ciudad *
                            <input
                              id="vetCity"
                              type="text"
                              className="pp-input"
                              required
                              maxLength={80}
                              value={vetCity}
                              onChange={(e) => setVetCity(e.target.value)}
                            />
                          </label>
                        </div>

                        <div className="wizard-two-col">
                          <label className="pp-label" htmlFor="vetPhone">
                            Teléfono comercial *
                            <input
                              id="vetPhone"
                              type="tel"
                              className="pp-input"
                              required
                              maxLength={40}
                              value={vetBusinessPhone}
                              onChange={(e) => setVetBusinessPhone(e.target.value)}
                            />
                          </label>
                        </div>

                        {!currentUser ? (
                          <>
                            <div className="wizard-two-col">
                              <label className="pp-label" htmlFor="vetPwd">
                                Contraseña de acceso *
                                <div className="auth-password-wrap">
                                  <input
                                    id="vetPwd"
                                    type={showVetPwd ? 'text' : 'password'}
                                    className={`pp-input auth-password-input ${
                                      vetPwdSecurity.valid ? 'is-valid' : ''
                                    }`}
                                    required
                                    minLength={8}
                                    autoComplete="new-password"
                                    aria-invalid={
                                      (vetPassword.length > 0 || Boolean(touchedFields.vetPwd)) &&
                                      !vetPwdSecurity.valid
                                    }
                                    aria-describedby="vetPwdRules"
                                    value={vetPassword}
                                    onFocus={() => setFocusedPwdField('vet')}
                                    onBlur={() => {
                                      setFocusedPwdField('');
                                      markTouched('vetPwd');
                                    }}
                                    onChange={(e) => setVetPassword(e.target.value)}
                                  />
                                  <button
                                    type="button"
                                    className="auth-password-toggle"
                                    aria-label={
                                      showVetPwd ? 'Ocultar contraseña' : 'Mostrar contraseña'
                                    }
                                    aria-pressed={showVetPwd}
                                    onClick={() => setShowVetPwd((prev) => !prev)}
                                  >
                                    {showVetPwd ? (
                                      <EyeOff size={17} aria-hidden="true" />
                                    ) : (
                                      <Eye size={17} aria-hidden="true" />
                                    )}
                                  </button>
                                </div>
                                <div
                                  id="vetPwdRules"
                                  className={`auth-pwd-security-box ${
                                    focusedPwdField === 'vet' ? 'is-focused' : ''
                                  }`}
                                >
                                  <div className="auth-pwd-meter-row">
                                    <div
                                      className={`auth-pwd-meter level-${vetPwdSecurity.level}`}
                                      role="progressbar"
                                      aria-label="Medidor de fuerza de contraseña empresarial"
                                      aria-valuenow={vetPwdSecurity.score}
                                      aria-valuemin={0}
                                      aria-valuemax={vetPwdSecurity.maxScore}
                                      aria-valuetext={`${vetPwdSecurity.levelLabel}: ${vetPwdSecurity.score} de ${vetPwdSecurity.maxScore} requisitos`}
                                    >
                                      {Array.from({ length: vetPwdSecurity.maxScore }).map((_, idx) => (
                                        <span
                                          key={idx}
                                          className={idx < vetPwdSecurity.score ? 'is-filled' : ''}
                                        />
                                      ))}
                                    </div>
                                    <span
                                      className={`auth-pwd-level-label level-${vetPwdSecurity.level} tabular-nums`}
                                    >
                                      {vetPwdSecurity.levelLabel} · {vetPwdSecurity.score}/
                                      {vetPwdSecurity.maxScore}
                                    </span>
                                  </div>
                                  <ul className="auth-pwd-checklist">
                                    {vetPwdSecurity.criteria.map((c) => (
                                      <li key={c.id} className={c.met ? 'is-met' : 'is-pending'}>
                                        {c.met ? (
                                          <CheckCircle2 size={12} aria-hidden="true" />
                                        ) : (
                                          <Circle size={12} aria-hidden="true" />
                                        )}
                                        <span>{c.label}</span>
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              </label>
                              <label className="pp-label" htmlFor="vetPwdConfirm">
                                Confirmar contraseña *
                                <div className="auth-password-wrap">
                                  <input
                                    id="vetPwdConfirm"
                                    type={showVetPwdConfirm ? 'text' : 'password'}
                                    className={`pp-input auth-password-input ${
                                      vetPwdMatch ? 'is-valid' : ''
                                    }`}
                                    required
                                    minLength={8}
                                    autoComplete="new-password"
                                    aria-invalid={showVetPwdConfirmFeedback && !vetPwdMatch}
                                    aria-describedby="vetPwdConfirmFeedback"
                                    value={vetPasswordConfirm}
                                    onBlur={() => markTouched('vetPwdConfirm')}
                                    onChange={(e) => setVetPasswordConfirm(e.target.value)}
                                  />
                                  <button
                                    type="button"
                                    className="auth-password-toggle"
                                    aria-label={
                                      showVetPwdConfirm
                                        ? 'Ocultar confirmación de contraseña'
                                        : 'Mostrar confirmación de contraseña'
                                    }
                                    aria-pressed={showVetPwdConfirm}
                                    onClick={() => setShowVetPwdConfirm((prev) => !prev)}
                                  >
                                    {showVetPwdConfirm ? (
                                      <EyeOff size={17} aria-hidden="true" />
                                    ) : (
                                      <Eye size={17} aria-hidden="true" />
                                    )}
                                  </button>
                                </div>
                                {showVetPwdConfirmFeedback ? (
                                  <span
                                    id="vetPwdConfirmFeedback"
                                    className={`auth-field-feedback ${
                                      vetPwdMatch ? 'is-valid' : 'is-error'
                                    }`}
                                  >
                                    {vetPwdMatch ? (
                                      <>
                                        <CheckCircle2 size={13} aria-hidden="true" />
                                        Las contraseñas coinciden
                                      </>
                                    ) : (
                                      <>
                                        <AlertCircle size={13} aria-hidden="true" />
                                        {vetPasswordConfirm.length === 0
                                          ? 'Repite tu contraseña para confirmarla.'
                                          : 'Las contraseñas no coinciden'}
                                      </>
                                    )}
                                  </span>
                                ) : null}
                              </label>
                            </div>

                            <div className="controls">
                              {!mobileOwnerOnly && ENABLED_AUTH_PROVIDERS.google ? (
                                <button
                                  type="button"
                                  className="pp-btn alt"
                                  disabled={isBusy}
                                  onClick={() => void handleOAuthSignIn('google', 'vet')}
                                >
                                  Autenticar establecimiento con Google
                                </button>
                              ) : null}
                              {!mobileOwnerOnly && ENABLED_AUTH_PROVIDERS.microsoft ? (
                                <button
                                  type="button"
                                  className="pp-btn alt"
                                  disabled={isBusy}
                                  onClick={() => void handleOAuthSignIn('microsoft', 'vet')}
                                >
                                  Conectar Microsoft / Outlook
                                </button>
                              ) : null}
                              {!mobileOwnerOnly && ENABLED_AUTH_PROVIDERS.phoneSms ? (
                                <button
                                  type="button"
                                  className="pp-btn alt"
                                  disabled={isBusy}
                                  onClick={() => setSmsModeOpen((prev) => !prev)}
                                >
                                  <Phone size={15} aria-hidden="true" />
                                  Celular (SMS)
                                </button>
                              ) : null}
                            </div>
                          </>
                        ) : (
                          <p className="muted">
                            Cuenta autenticada lista:{' '}
                            <strong>{currentUser.email || currentUser.phoneNumber || currentUser.uid}</strong>.
                          </p>
                        )}

                        <div className="auth-submit-row">
                          <button
                            type="submit"
                            className="pp-btn"
                            disabled={isBusy || !vetStage1CanSubmit}
                            aria-describedby="vetStage1GuardNote"
                          >
                            {loadingAction === 'vet_stage1_create' ? (
                              <Loader2 size={16} className="petbot-spin" aria-hidden="true" />
                            ) : !vetStage1CanSubmit ? (
                              <Lock size={15} aria-hidden="true" />
                            ) : null}
                            {loadingAction === 'vet_stage1_create'
                              ? 'Registrando…'
                              : 'Continuar a Etapa 2'}
                            <ChevronRight size={16} aria-hidden="true" />
                          </button>
                          <span
                            id="vetStage1GuardNote"
                            className={`auth-submit-guard-note ${
                              vetStage1CanSubmit ? 'is-ready' : 'is-blocked'
                            }`}
                          >
                            {vetStage1CanSubmit ? (
                              <>
                                <CheckCircle2 size={14} aria-hidden="true" />
                                Estándares de acceso empresarial verificados.
                              </>
                            ) : (
                              <>
                                <Lock size={13} aria-hidden="true" />
                                {vetStage1BlockReason}
                              </>
                            )}
                          </span>
                        </div>
                      </form>

                      {!currentUser && smsModeOpen && ENABLED_AUTH_PROVIDERS.phoneSms ? (
                        <div className="auth-sms-box">
                          <form onSubmit={(e) => void handleSendSmsCode(e)} className="auth-sms-row">
                            <label className="pp-label">
                              Número celular con indicativo *
                              <input
                                type="tel"
                                className="pp-input"
                                placeholder="+573001234567"
                                value={smsPhone}
                                onChange={(e) => setSmsPhone(e.target.value)}
                              />
                            </label>
                            <button type="submit" className="pp-btn" disabled={isBusy}>
                              {loadingAction === 'sms_send' ? 'Enviando…' : 'Enviar SMS'}
                            </button>
                          </form>

                          {smsConfirmation ? (
                            <form onSubmit={(e) => void handleConfirmSmsOtp(e)} className="auth-sms-row">
                              <label className="pp-label">
                                Código SMS (6 dígitos)
                                <input
                                  type="text"
                                  className="pp-input"
                                  inputMode="numeric"
                                  maxLength={6}
                                  placeholder="123456"
                                  value={smsCode}
                                  onChange={(e) => setSmsCode(e.target.value)}
                                />
                              </label>
                              <button type="submit" className="pp-btn" disabled={isBusy}>
                                {loadingAction === 'sms_verify' ? 'Verificando…' : 'Confirmar código'}
                              </button>
                            </form>
                          ) : null}
                        </div>
                      ) : null}
                    </>
                  ) : null}

                  {vetStage === 2 ? (
                    <form onSubmit={handleVetStage2Next} className="auth-form-grid" noValidate>
                      <h3>Contacto responsable del establecimiento</h3>
                      <div className="wizard-three-col">
                        <label className="pp-label">
                          Nombre completo *
                          <input
                            type="text"
                            className="pp-input"
                            required
                            maxLength={80}
                            value={vetContactName}
                            onChange={(e) => setVetContactName(e.target.value)}
                          />
                        </label>
                        <label className="pp-label" htmlFor="vetContactEmailInput">
                          Correo de contacto *
                          <div className="auth-input-status-wrap">
                            <input
                              id="vetContactEmailInput"
                              type="email"
                              className={`pp-input auth-input-with-status ${
                                vetContactEmailValidation.valid ? 'is-valid' : ''
                              }`}
                              required
                              maxLength={160}
                              aria-invalid={
                                showVetContactEmailFeedback && !vetContactEmailValidation.valid
                              }
                              aria-describedby="vetContactEmailFeedback"
                              value={vetContactEmail}
                              onBlur={() => markTouched('vetContactEmail')}
                              onChange={(e) => setVetContactEmail(e.target.value)}
                            />
                            {vetContactEmailValidation.valid ? (
                              <CheckCircle2
                                size={17}
                                className="auth-input-status-icon is-valid"
                                aria-hidden="true"
                              />
                            ) : showVetContactEmailFeedback ? (
                              <AlertCircle
                                size={17}
                                className="auth-input-status-icon is-error"
                                aria-hidden="true"
                              />
                            ) : null}
                          </div>
                          {showVetContactEmailFeedback ? (
                            <span
                              id="vetContactEmailFeedback"
                              className={`auth-field-feedback ${
                                vetContactEmailValidation.valid ? 'is-valid' : 'is-error'
                              }`}
                            >
                              {vetContactEmailValidation.valid ? (
                                <>
                                  <CheckCircle2 size={13} aria-hidden="true" />
                                  Formato de correo válido
                                </>
                              ) : (
                                <>
                                  <AlertCircle size={13} aria-hidden="true" />
                                  {vetContactEmailValidation.error}
                                </>
                              )}
                            </span>
                          ) : null}
                        </label>
                        <label className="pp-label">
                          Teléfono *
                          <input
                            type="tel"
                            className="pp-input"
                            required
                            maxLength={40}
                            value={vetContactPhone}
                            onChange={(e) => setVetContactPhone(e.target.value)}
                          />
                        </label>
                      </div>

                      <h3>Datos legales y ubicación del establecimiento</h3>
                      <div className="wizard-two-col">
                        <label className="pp-label" htmlFor="vetNit">
                          NIT *
                          <input
                            id="vetNit"
                            type="text"
                            className="pp-input"
                            required
                            maxLength={40}
                            placeholder="Ej. 901234567-8"
                            value={vetNit}
                            onChange={(e) => setVetNit(e.target.value)}
                          />
                        </label>
                        <label className="pp-label" htmlFor="vetAddress">
                          Dirección física *
                          <input
                            id="vetAddress"
                            type="text"
                            className="pp-input"
                            required
                            maxLength={160}
                            value={vetAddress}
                            onChange={(e) => setVetAddress(e.target.value)}
                          />
                        </label>
                      </div>

                      <h3>Médico veterinario responsable</h3>
                      <div className="wizard-two-col">
                        <label className="pp-label">
                          Nombre del médico veterinario *
                          <input
                            type="text"
                            className="pp-input"
                            required
                            maxLength={80}
                            value={vetResponsibleName}
                            onChange={(e) => setVetResponsibleName(e.target.value)}
                          />
                        </label>
                        <label className="pp-label">
                          Profesión *
                          <input
                            type="text"
                            className="pp-input"
                            required
                            maxLength={80}
                            value={vetResponsibleProfession}
                            onChange={(e) => setVetResponsibleProfession(e.target.value)}
                          />
                        </label>
                      </div>

                      <div className="wizard-two-col">
                        <label className="pp-label">
                          Número de matrícula / registro profesional *
                          <input
                            type="text"
                            className="pp-input"
                            required
                            maxLength={60}
                            placeholder="Ej. COMVEZCOL 12345"
                            value={vetLicenseNumber}
                            onChange={(e) => setVetLicenseNumber(e.target.value)}
                          />
                        </label>
                        <label className="pp-label">
                          Entidad que expide *
                          <input
                            type="text"
                            className="pp-input"
                            required
                            maxLength={120}
                            placeholder="Ej. Consejo Profesional COMVEZCOL"
                            value={vetLicenseEntity}
                            onChange={(e) => setVetLicenseEntity(e.target.value)}
                          />
                        </label>
                      </div>

                      <div className="vet-docs-upload-box">
                        <div className="bar">
                          <div>
                            <strong>Documentos de soporte *</strong>
                            <small className="muted">
                              RUT, certificado de existencia y tarjeta profesional (PDF, JPG o PNG, máx. 2 MB c/u).
                            </small>
                          </div>
                          <input
                            ref={vetDocInputRef}
                            type="file"
                            className="pet-photo-input-hidden"
                            accept="application/pdf,image/jpeg,image/png"
                            onChange={(e) => void handleUploadVetSupportingDoc(e)}
                          />
                          <button
                            type="button"
                            className="pp-btn alt"
                            disabled={isBusy}
                            onClick={() => vetDocInputRef.current?.click()}
                          >
                            <FileUp size={16} aria-hidden="true" />
                            Adjuntar documento
                          </button>
                        </div>

                        {vetSupportingDocs.length > 0 ? (
                          <ul className="vet-supporting-doc-list">
                            {vetSupportingDocs.map((sDoc, idx) => (
                              <li key={`${sDoc.fileName}-${idx}`} className="vet-supporting-doc-item">
                                <span>{sDoc.fileName}</span>
                                <DocumentPreviewAction source={sDoc} />
                                <button
                                  type="button"
                                  className="pp-btn alt"
                                  aria-label={`Quitar ${sDoc.fileName}`}
                                  onClick={() =>
                                    setVetSupportingDocs((prev) =>
                                      prev.filter((_, i) => i !== idx)
                                    )
                                  }
                                >
                                  <Trash2 size={14} aria-hidden="true" />
                                </button>
                              </li>
                            ))}
                          </ul>
                        ) : null}
                      </div>

                      <div className="controls">
                        <button
                          type="button"
                          className="pp-btn alt"
                          onClick={() => setVetStage(1)}
                        >
                          <ChevronLeft size={16} aria-hidden="true" />
                          Volver a Etapa 1
                        </button>
                        <button
                          type="submit"
                          className="pp-btn"
                          disabled={isBusy || !vetStage2CanSubmit}
                        >
                          {!vetStage2CanSubmit ? <Lock size={15} aria-hidden="true" /> : null}
                          Continuar a Etapa 3
                          <ChevronRight size={16} aria-hidden="true" />
                        </button>
                      </div>
                    </form>
                  ) : null}

                  {vetStage === 3 ? (
                    <form onSubmit={(e) => void handleSubmitVetApplication(e)} className="auth-form-grid">
                      <div className="vet-review-summary">
                        <h3>Resumen antes de enviar a revisión administrativa</h3>
                        <p>
                          <strong>Establecimiento:</strong> {vetCommercialName} · NIT {vetNit}
                        </p>
                        <p>
                          <strong>Ubicación:</strong> {vetAddress}, {vetCity} · {vetBusinessPhone}
                        </p>
                        <p>
                          <strong>Médico responsable:</strong> {vetResponsibleName} ({vetResponsibleProfession}) ·
                          Matrícula {vetLicenseNumber} ({vetLicenseEntity})
                        </p>
                        <p>
                          <strong>Documentos adjuntos:</strong> {vetSupportingDocs.map((d) => d.fileName).join(', ')}
                        </p>
                        <p className="muted">
                          Estado inicial al enviar: <strong>Pendiente de revisión administrativa</strong>. Los
                          privilegios veterinarios profesionales solo se activan tras aprobación oficial del equipo administrador.
                        </p>
                      </div>

                      <label className="wizard-checkbox-row auth-policy-check">
                        <input
                          type="checkbox"
                          checked={vetAcceptPolicy}
                          onChange={(e) => setVetAcceptPolicy(e.target.checked)}
                        />
                        <span>
                          Acepto el tratamiento de datos personales y empresariales de Zoovio Pet{' '}
                          <em className="muted">(política oficial pendiente de publicación)</em>.
                        </span>
                      </label>

                      <div className="controls">
                        <button
                          type="button"
                          className="pp-btn alt"
                          onClick={() => setVetStage(2)}
                        >
                          <ChevronLeft size={16} aria-hidden="true" />
                          Volver a Etapa 2
                        </button>
                        <button
                          type="submit"
                          className="pp-btn"
                          disabled={isBusy || !vetAcceptPolicy}
                        >
                          {loadingAction === 'vet_submit_app' ? (
                            <Loader2 size={16} className="petbot-spin" aria-hidden="true" />
                          ) : !vetAcceptPolicy ? (
                            <Lock size={15} aria-hidden="true" />
                          ) : null}
                          Enviar solicitud para validación
                        </button>
                      </div>
                    </form>
                  ) : null}
                </div>
              )}
            </div>
          ) : null}

          {/* VIEW: LOGIN */}
          {view === 'login' ? (
            <div className="auth-owner-stack">
              <form onSubmit={(e) => void handleEmailLogin(e)} className="auth-form-grid">
                <div className="wizard-two-col">
                  <label className="pp-label" htmlFor="loginEmailInput">
                    Correo electrónico
                    <input
                      id="loginEmailInput"
                      type="email"
                      className="pp-input"
                      required
                      autoComplete="email"
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                    />
                  </label>
                  <label className="pp-label" htmlFor="loginPwdInput">
                    Contraseña
                    <input
                      id="loginPwdInput"
                      type="password"
                      className="pp-input"
                      required
                      autoComplete="current-password"
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                    />
                  </label>
                </div>
                <div className="controls">
                  <button type="submit" className="pp-btn" disabled={isBusy}>
                    {loadingAction === 'email_login' ? (
                      <Loader2 size={16} className="petbot-spin" aria-hidden="true" />
                    ) : null}
                    Iniciar sesión
                  </button>
                  <button
                    type="button"
                    className="pp-btn alt"
                    onClick={() => {
                      setRecoveryEmail(loginEmail);
                      setView('recovery');
                      setErrorMsg('');
                      setInfoMsg('');
                    }}
                  >
                    <KeyRound size={15} aria-hidden="true" />
                    ¿Olvidaste tu contraseña?
                  </button>
                </div>
              </form>

              {!mobileOwnerOnly ? (
                <div className="auth-divider">
                  <span>O ingresa con tu proveedor autorizado</span>
                </div>
              ) : (
                <p className="muted auth-mobile-provider-note" role="note">
                  El acceso nativo con proveedores externos estará disponible cuando finalicemos su integración segura. Por ahora utiliza correo y contraseña.
                </p>
              )}

              <div className="auth-provider-grid">
                {!mobileOwnerOnly && ENABLED_AUTH_PROVIDERS.google ? (
                  <button
                    type="button"
                    className="pp-btn alt"
                    disabled={isBusy}
                    onClick={() => void handleOAuthSignIn('google', accountType)}
                  >
                    Continuar con Google
                  </button>
                ) : null}
                {!mobileOwnerOnly && ENABLED_AUTH_PROVIDERS.facebook ? (
                  <button
                    type="button"
                    className="pp-btn alt"
                    disabled={isBusy}
                    onClick={() => void handleOAuthSignIn('facebook', accountType)}
                  >
                    Facebook
                  </button>
                ) : null}
                {!mobileOwnerOnly && ENABLED_AUTH_PROVIDERS.microsoft ? (
                  <button
                    type="button"
                    className="pp-btn alt"
                    disabled={isBusy}
                    onClick={() => void handleOAuthSignIn('microsoft', accountType)}
                  >
                    Microsoft / Outlook
                  </button>
                ) : null}
                {!mobileOwnerOnly && ENABLED_AUTH_PROVIDERS.phoneSms ? (
                  <button
                    type="button"
                    className="pp-btn alt"
                    disabled={isBusy}
                    onClick={() => setSmsModeOpen((prev) => !prev)}
                  >
                    <Phone size={15} aria-hidden="true" />
                    Celular (SMS)
                  </button>
                ) : null}
              </div>

              {smsModeOpen ? (
                <div className="auth-sms-box">
                  <form onSubmit={(e) => void handleSendSmsCode(e)} className="auth-sms-row">
                    <label className="pp-label">
                      Número celular con indicativo *
                      <input
                        type="tel"
                        className="pp-input"
                        placeholder="+573001234567"
                        value={smsPhone}
                        onChange={(e) => setSmsPhone(e.target.value)}
                      />
                    </label>
                    <button type="submit" className="pp-btn" disabled={isBusy}>
                      {loadingAction === 'sms_send' ? 'Enviando…' : 'Enviar SMS'}
                    </button>
                  </form>

                  {smsConfirmation ? (
                    <form onSubmit={(e) => void handleConfirmSmsOtp(e)} className="auth-sms-row">
                      <label className="pp-label">
                        Código SMS (6 dígitos)
                        <input
                          type="text"
                          className="pp-input"
                          inputMode="numeric"
                          maxLength={6}
                          value={smsCode}
                          onChange={(e) => setSmsCode(e.target.value)}
                        />
                      </label>
                      <button type="submit" className="pp-btn" disabled={isBusy}>
                        {loadingAction === 'sms_verify' ? 'Verificando…' : 'Confirmar código'}
                      </button>
                    </form>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}

          {/* VIEW: PASSWORD RECOVERY */}
          {view === 'recovery' ? (
            <form onSubmit={(e) => void handlePasswordReset(e)} className="auth-form-grid">
              <p className="muted">
                Ingresa el correo registrado con contraseña en Zoovio Pet. Te enviaremos un enlace seguro
                a tu correo para crear una nueva contraseña.
              </p>
              <label className="pp-label" htmlFor="recoveryEmailInput">
                Correo electrónico *
                <input
                  id="recoveryEmailInput"
                  type="email"
                  className="pp-input"
                  required
                  placeholder="nombre@correo.com"
                  value={recoveryEmail}
                  onChange={(e) => setRecoveryEmail(e.target.value)}
                />
              </label>
              <div className="controls">
                <button type="submit" className="pp-btn" disabled={isBusy}>
                  {loadingAction === 'password_reset' ? 'Enviando enlace…' : 'Enviar enlace de recuperación'}
                </button>
                <button
                  type="button"
                  className="pp-btn alt"
                  onClick={onClose}
                >
                  Volver a iniciar sesión
                </button>
              </div>
            </form>
          ) : null}

          <div id="petpass-recaptcha-container" />
        </div>
      </div>
    </div>
  );
}

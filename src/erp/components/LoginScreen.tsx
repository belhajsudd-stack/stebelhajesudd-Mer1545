import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  Fingerprint,
  KeyRound,
  ShieldCheck,
  Truck,
  Wrench,
} from 'lucide-react';
import { useApp } from '../store';
import { isRtlLanguage } from '../i18n';
import { findPrimaryUserForRole } from '../utils/rolesStore';
import { LanguageSwitcher } from './LanguageSwitcher';
import { MotorxiaLogo } from './Brand';

export const LoginScreen: React.FC = () => {
  const { loginWithPin, state, rolesStore, language, t } = useApp();
  const [pin, setPin] = useState<string>('');
  const [showPin, setShowPin] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [error, setError] = useState<string>('');
  const [hintOpen, setHintOpen] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [pending2fa, setPending2fa] = useState<{ code: string; method: 'PIN' | 'Empreinte'; expectedOtp: string } | null>(null);
  const [otpInput, setOtpInput] = useState('');

  const finalizeLogin = (code: string, method: 'PIN' | 'Empreinte') => {
    const res = loginWithPin(code, method);
    if (!res.ok) {
      setError(res.error || t('Code PIN incorrect', 'رمز PIN غير صحيح', 'Incorrect PIN code'));
    } else {
      setError('');
      setPending2fa(null);
      setOtpInput('');
    }
  };

  const attemptLogin = (code: string, method: 'PIN' | 'Empreinte' = 'PIN') => {
    const clean = code.trim();
    if (clean.length !== 4) {
      setError(t('Entrez 4 chiffres pour votre code PIN.', 'أدخل 4 أرقام لرمز PIN الخاص بك.', 'Enter 4 digits for your PIN code.'));
      return;
    }
    const matched = state.users.find((u) => u.pin === clean);
    if (matched && !matched.blocked && state.settings.twoFactorEnabled) {
      setPending2fa({ code: clean, method, expectedOtp: '2027' });
      setOtpInput('');
      setError('');
      return;
    }
    finalizeLogin(clean, method);
  };

  const verifyOtp = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pending2fa) return;
    if (otpInput.trim() === pending2fa.expectedOtp) {
      finalizeLogin(pending2fa.code, pending2fa.method);
    } else {
      setError(t('Code 2FA incorrect (démo : 2027)', 'رمز التحقق غير صحيح (تجريبي: 2027)', 'Incorrect 2FA code (demo: 2027)'));
    }
  };

  const ownerRole = rolesStore.roles.find((r) => r.isOwner || r.id === 'owner');
  const ownerPin = ownerRole?.pin || '1111';

  const handleFingerprint = () => {
    setScanning(true);
    setError('');
    window.setTimeout(() => {
      setScanning(false);
      // Fingerprint strictly logs in as Propriétaire only
      attemptLogin(ownerPin, 'Empreinte');
    }, 550);
  };

  const isArabic = isRtlLanguage(language);

  return (
    <div dir="ltr" className="min-h-[100dvh] w-full flex flex-col lg:flex-row bg-[#FFFFFF] overflow-x-hidden">
      {/* Left 50%: Clean corporate white brand showcase */}
      <section className="w-full lg:w-1/2 min-h-[380px] lg:min-h-[100dvh] bg-[#FFFFFF] border-b lg:border-b-0 lg:border-r border-[#D6E2F0] flex flex-col justify-between items-center text-center px-8 py-12 lg:px-16 lg:py-16">
        <div className="w-full flex items-center justify-between text-xs font-semibold text-[#64748B]">
          <span className="text-[#1A3A7A]">STE BELHAJ SUD</span>
          <span>{t('Maroc', 'المغرب', 'Morocco')}</span>
        </div>

        {/* Center Brand Identity with big transparent logo */}
        <div className="flex flex-col items-center max-w-md my-8 lg:my-0 space-y-6">
          <div className="flex justify-center">
            <MotorxiaLogo centered large />
          </div>

          <div className="space-y-2.5 text-center">
            <h1 className="text-[28px] font-bold text-[#0F2A4A] leading-[1.5] text-center">
              STE BELHAJ SUD
            </h1>
            <p className="text-[14px] text-[#5A6B7A] font-normal">
              {t('La puissance au service de votre route', 'القوة في خدمة طريقك', 'Power at the service of your road')}
            </p>
          </div>

          {/* 3 Clean Trust Badges */}
          <div className="w-full pt-8 mt-2 border-t border-[#E2EAF4] grid grid-cols-1 sm:grid-cols-3 gap-6">
            <div className="flex flex-col items-center gap-2 text-center">
              <div className="w-10 h-10 rounded-full bg-[#F2F6FC] border border-[#1A3A7A]/20 flex items-center justify-center text-[#FF7A00]">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <span className="text-xs font-semibold text-[#1A3A7A] whitespace-nowrap">
                {t('Qualité Certifiée', 'جودة معتمدة', 'Certified Quality')}
              </span>
            </div>

            <div className="flex flex-col items-center gap-2 text-center">
              <div className="w-10 h-10 rounded-full bg-[#F2F6FC] border border-[#1A3A7A]/20 flex items-center justify-center text-[#FF7A00]">
                <Truck className="w-5 h-5" />
              </div>
              <span className="text-xs font-semibold text-[#1A3A7A] whitespace-nowrap">
                {t('Livraison Rapide', 'توصيل سريع', 'Fast Delivery')}
              </span>
            </div>

            <div className="flex flex-col items-center gap-2 text-center">
              <div className="w-10 h-10 rounded-full bg-[#F2F6FC] border border-[#1A3A7A]/20 flex items-center justify-center text-[#FF7A00]">
                <Wrench className="w-5 h-5" />
              </div>
              <span className="text-xs font-semibold text-[#1A3A7A] whitespace-nowrap">
                {t('Service Pro', 'خدمة احترافية', 'Pro Service')}
              </span>
            </div>
          </div>
        </div>

        <p className="text-xs text-[#64748B]">
          © {new Date().getFullYear()} STE BELHAJ SUD — {t('Distribution officielle lubrifiants', 'التوزيع الرسمي للزيوت ومواد التشحيم', 'Official lubricants distribution')}
        </p>
      </section>

      {/* Right 50%: Clean light blue-grey #F2F6FC with wide rounded white card */}
      <section
        dir={isArabic ? 'rtl' : 'ltr'}
        className="relative w-full lg:w-1/2 min-h-[600px] lg:min-h-[100dvh] bg-[#F2F6FC] flex flex-col justify-center items-center px-5 py-12 sm:px-10 lg:px-14"
      >
        {/* Language dropdown top-end */}
        <div className="absolute top-6 end-6 z-20">
          <LanguageSwitcher compact align={isArabic ? 'left' : 'right'} />
        </div>

        {/* Wide White Login Card */}
        <div className="w-full max-w-[520px] bg-[#FFFFFF] rounded-[20px] shadow-[0_18px_45px_rgba(26,58,122,0.1)] border border-[#E2EAF4] p-8 sm:p-11">
          <div className="text-center mb-8">
            <h2 className="text-[18px] font-semibold text-[#0F2A4A] leading-[1.5] text-start">
              {t('Bienvenue', 'مرحبًا بيك', 'Welcome')}
            </h2>
            <p className="text-sm text-[#64748B] mt-2">
              {t(
                'Connectez-vous à votre espace STE BELHAJ SUD pour continuer.',
                'سجّل الدخول إلى حسابك في STE BELHAJ SUD للمتابعة.',
                'Sign in to your STE BELHAJ SUD workspace to continue.'
              )}
            </p>
          </div>

          {pending2fa ? (
            <form onSubmit={verifyOtp} className="space-y-5 text-center">
              <div className="text-xl font-bold text-[#1A3A7A]">
                {t('Vérification 2FA (OTP)', 'التحقق بخطوتين (2FA)', '2FA Verification (OTP)')}
              </div>
              <p className="text-sm text-[#64748B]">
                {t('Code envoyé par WhatsApp (démo : 2027)', 'تم إرسال الرمز عبر واتساب (تجريبي: 2027)', 'Code sent via WhatsApp (demo: 2027)')}
              </p>
              <input
                autoFocus
                maxLength={4}
                value={otpInput}
                onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, ''))}
                placeholder="••••"
                dir="ltr"
                className="w-full bg-[#FFFFFF] border-2 border-[#1A3A7A] rounded-xl py-4 px-4 text-center text-[24px] font-bold text-[#1A3A7A] tabular-nums focus:outline-none focus:border-[#FF7A00] focus:ring-4 focus:ring-[#FF7A00]/15"
              />
              {error && (
                <div className="text-xs text-[#FF7A00] font-semibold bg-[#FFF4E8] border border-[#FF7A00]/35 rounded-lg py-2 px-3">
                  {error}
                </div>
              )}
              <div className="flex gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setPending2fa(null);
                    setPin('');
                    setError('');
                  }}
                  className="flex-1 py-3.5 rounded-xl bg-[#F2F6FC] border border-[#C7D6EA] text-[#1A3A7A] text-sm font-semibold hover:bg-[#E2EAF4] transition-colors cursor-pointer"
                >
                  {t('Retour', 'رجوع', 'Back')}
                </button>
                <button
                  type="submit"
                  className="flex-1 py-3.5 rounded-xl bg-[#FF7A00] hover:bg-[#E86E00] text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  {t('Valider', 'تأكيد', 'Verify')}
                </button>
              </div>
            </form>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                attemptLogin(pin || '1111', 'PIN');
              }}
              className="space-y-5"
            >
              <div>
                <label
                  htmlFor="mx-pin-input"
                  className="flex items-center gap-2 text-xs font-semibold text-[#1A3A7A] uppercase mb-2.5"
                >
                  <KeyRound className="w-4 h-4 text-[#FF7A00]" />
                  {t('Entrez votre code PIN', 'أدخل رمز PIN الخاص بك', 'Enter your PIN')}
                </label>

                <div className="bg-[#FFFFFF] border-2 border-[#1A3A7A] rounded-xl flex items-center justify-between px-4 py-4 focus-within:border-[#FF7A00] focus-within:ring-4 focus-within:ring-[#FF7A00]/15 transition-all">
                  <input
                    id="mx-pin-input"
                    type={showPin ? 'text' : 'password'}
                    inputMode="numeric"
                    maxLength={4}
                    value={pin}
                    onChange={(e) => {
                      setError('');
                      setPin(e.target.value.replace(/\D/g, '').slice(0, 4));
                    }}
                    placeholder="••••"
                    dir="ltr"
                    className="w-full border-none outline-none bg-transparent text-[26px] text-[#1A3A7A] font-bold tabular-nums placeholder:text-[#94A3B8]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPin((v) => !v)}
                    aria-label={showPin ? t('Masquer PIN', 'إخفاء الرمز', 'Hide PIN') : t('Afficher PIN', 'إظهار الرمز', 'Show PIN')}
                    className="text-[#64748B] hover:text-[#1A3A7A] p-1 shrink-0 cursor-pointer"
                  >
                    {showPin ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>

                {error && (
                  <p className="text-xs text-[#FF7A00] font-semibold mt-2.5 bg-[#FFF4E8] border border-[#FF7A00]/35 rounded-lg py-2 px-3">
                    {error}
                  </p>
                )}
                {scanning && (
                  <p className="text-xs text-[#FF7A00] font-semibold mt-2.5">
                    {t('Lecture de l’empreinte...', 'جاري قراءة البصمة...', 'Reading fingerprint...')}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between text-sm px-0.5">
                <label className="inline-flex items-center gap-2 text-[#475569] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="w-4 h-4 accent-[#FF7A00] rounded"
                  />
                  <span>{t('Se souvenir', 'تذكّرني', 'Remember me')}</span>
                </label>
                <button
                  type="button"
                  onClick={() => setHintOpen((v) => !v)}
                  className="text-[#1A3A7A] font-semibold hover:text-[#FF7A00] hover:underline cursor-pointer"
                >
                  {t('Code oublié ?', 'نسيت الرمز؟', 'Forgot PIN?')}
                </button>
              </div>

              {hintOpen && (
                <div className="p-3.5 rounded-xl bg-[#F2F6FC] border border-[#D6E2F0] text-xs text-[#475569]">
                  {t(
                    'Contactez le gérant pour réinitialiser votre PIN. Codes démo : ',
                    'اتصل بالمدير لإعادة تعيين رمز PIN. الرموز التجريبية: ',
                    'Contact the manager to reset your PIN. Demo codes: '
                  )}
                  <strong className="text-[#FF7A00] tabular-nums">
                    {rolesStore.roles.map((r) => r.pin).join(' · ')}
                  </strong>
                </div>
              )}

              <button
                type="submit"
                className="w-full cursor-pointer bg-[#FF7A00] hover:bg-[#E86E00] text-white text-lg font-bold py-4 rounded-xl flex items-center justify-center gap-2.5 shadow-[0_10px_24px_rgba(255,122,0,0.28)] active:scale-[0.99] transition-all"
              >
                <span>{t('Connexion', 'دخول', 'Sign In')}</span>
                {isArabic ? <ArrowLeft className="w-5 h-5" /> : <ArrowRight className="w-5 h-5" />}
              </button>

              <div className="flex items-center gap-3 text-[#64748B] text-xs pt-1">
                <span className="flex-1 h-px bg-[#E2EAF4]" />
                <span>{t('ou continuer avec', 'أو المتابعة عبر', 'or continue with')}</span>
                <span className="flex-1 h-px bg-[#E2EAF4]" />
              </div>

              <div className="flex flex-col items-center">
                <button
                  type="button"
                  onClick={handleFingerprint}
                  aria-label={t('Utiliser l’empreinte', 'استخدام البصمة', 'Use fingerprint')}
                  className={`w-16 h-16 rounded-full border-2 bg-[#F2F6FC] flex items-center justify-center text-[#1A3A7A] hover:border-[#FF7A00] hover:text-[#FF7A00] active:scale-95 transition-all cursor-pointer ${ scanning ? 'border-[#FF7A00] ring-4 ring-[#FF7A00]/20 text-[#FF7A00]' : 'border-[#C7D6EA]' }`}
                >
                  <Fingerprint className="w-7 h-7" strokeWidth={1.7} />
                </button>
                <div className="text-sm font-medium text-[#1A3A7A] mt-2">
                  {t('Utiliser l’empreinte', 'استخدام البصمة', 'Use fingerprint')}
                </div>
                <div className="text-xs text-[#64748B]">
                  {t('Réservé au Propriétaire uniquement', 'خاص بالمالك فقط', 'Owner only')}
                </div>
              </div>
            </form>
          )}

          {/* Quick Demo Role Switcher — Single unified list synced with Paramètres > Rôles & Permissions */}
          <div className="mt-8 pt-6 border-t border-[#E2EAF4]">
            <div className="text-xs font-semibold text-[#64748B] text-center mb-3">
              {t(
                `Accès rapide (${rolesStore.roles.length} rôles)`,
                `دخول سريع (${rolesStore.roles.length} أدوار)`,
                `Quick access (${rolesStore.roles.length} roles)`
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {rolesStore.roles.map((role) => {
                const matchedUser = findPrimaryUserForRole(role, state.users, rolesStore);
                const isBlocked = Boolean(matchedUser?.blocked);
                const isActive = pin === role.pin && !isBlocked;
                const label = isArabic && role.arName ? role.arName : role.name;
                return (
                  <button
                    key={role.id}
                    type="button"
                    onClick={() => attemptLogin(role.pin, 'PIN')}
                    className={`group px-3 py-2.5 rounded-xl border text-xs font-semibold flex flex-col sm:flex-row items-center justify-between gap-1 transition-all cursor-pointer ${
                      isActive
                        ? 'bg-[#FF7A00] border-[#FF7A00] text-white'
                        : isBlocked
                        ? 'bg-[#F2F6FC] border-[#E2EAF4] text-[#94A3B8]'
                        : 'bg-[#F2F6FC] border-[#D6E2F0] text-[#1A3A7A] hover:bg-[#1A3A7A] hover:border-[#1A3A7A] hover:text-white'
                    }`}
                  >
                    <span className="truncate max-w-full">{label}</span>
                    <span
                      className={`tabular-nums font-bold shrink-0 ${
                        isActive ? 'text-white' : 'text-[#FF7A00] group-hover:text-white'
                      }`}
                    >
                      {isBlocked ? t('BLQ', 'محظور', 'BLK') : role.pin}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

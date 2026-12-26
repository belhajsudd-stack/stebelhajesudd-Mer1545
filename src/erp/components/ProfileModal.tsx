import React, { useEffect, useState } from 'react';
import { Camera, Lock, ShieldCheck, X } from 'lucide-react';
import { useApp } from '../store';
import { PermissionMatrix, UserAccount } from '../types';
import { getRoleLabel, translateTerm } from '../i18n';

interface ProfileModalProps {
  open: boolean;
  onClose: () => void;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({ open, onClose }) => {
  const { currentUser, isOwner, requireOwner, setState, addSecurityLog, showToast, t, language } = useApp();

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pin, setPin] = useState('');
  const [photo, setPhoto] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (open && currentUser) {
      setName(currentUser.name);
      setPhone(currentUser.phone);
      setEmail(currentUser.email || '');
      setPassword(currentUser.password || '');
      setPin(currentUser.pin);
      setPhoto(currentUser.photo);
    }
  }, [open, currentUser]);

  if (!open || !currentUser) return null;

  const initials = currentUser.name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!requireOwner()) return;
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setPhoto(String(reader.result));
    reader.readAsDataURL(file);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!requireOwner()) return;
    const cleanPin = pin.replace(/\D/g, '');
    if (cleanPin.length !== 4) {
      showToast(t('Entrez un code PIN de 4 chiffres', 'أدخل رمز PIN من 4 أرقام', 'Enter a 4-digit PIN code'), 'error');
      return;
    }
    if (!name.trim()) {
      showToast(t('Le nom est requis', 'الاسم مطلوب', 'Name is required'), 'error');
      return;
    }
    setState((prev) => ({
      ...prev,
      users: prev.users.map((u): UserAccount =>
        u.id === currentUser.id
          ? {
              ...u,
              name: name.trim(),
              phone: phone.trim(),
              email: email.trim(),
              password,
              pin: cleanPin,
              photo,
            }
          : u
      ),
    }));
    addSecurityLog('Profil Propriétaire modifié', name.trim());
    showToast(t('Profil enregistré', 'تم حفظ الملف الشخصي', 'Profile saved'), 'success');
    onClose();
  };

  const permKeys: (keyof PermissionMatrix)[] = ['dashboard', 'products', 'stock', 'orders', 'clients', 'money', 'salary', 'settings'];

  return (
    <div className="no-print fixed inset-0 z-50 bg-[#000000]/35 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <form onSubmit={handleSave} className="mx-card w-full max-w-md p-6 space-y-4 my-auto text-xs">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {isOwner && <ShieldCheck className="w-5 h-5 text-[#FF7A00]" />}
            <h3 className="text-[16px] font-semibold text-[#0F2A4A] dark:text-white leading-[1.5]">
              {isOwner
                ? t('Mon Profil (Propriétaire)', 'ملفي الشخصي (المالك)', 'My Profile (Owner)')
                : t('Mon Profil', 'ملفي الشخصي', 'My Profile')}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('Fermer', 'إغلاق', 'Close')}
            className="w-8 h-8 rounded-full bg-[#F2F6FC] text-[#0F2A4A] flex items-center justify-center hover:bg-[#E2EAF4]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {isOwner && (
          <div className="p-3 rounded-xl bg-[#FFF4E8] border border-[#FF7A00]/35 text-[#0F2A4A] font-semibold flex items-center gap-2">
            <Lock className="w-4 h-4 text-[#FF7A00] shrink-0" />
            <span>
              {t('Seul le Propriétaire peut modifier.', 'المالك فقط يمكنه التعديل.', 'Only the Owner can edit.')}
            </span>
          </div>
        )}

        {/* Avatar / Photo */}
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-full bg-[#0F2A4A] text-white text-lg font-bold flex items-center justify-center overflow-hidden shrink-0 ring-2 ring-[#FF7A00]/30">
            {photo ? (
              <img src={photo} alt={currentUser.name} className="w-full h-full object-cover" />
            ) : (
              initials || 'SB'
            )}
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <div className="font-bold text-sm text-[#0F2A4A] dark:text-white truncate">{currentUser.name}</div>
            <div className="text-[11px] text-[#64748B]">
              {getRoleLabel(currentUser.role, currentUser.roleLabel, language)}
              {isOwner && ` · ${t('Maître', 'الرئيسي', 'Master')}`}
            </div>
            {isOwner && (
              <div className="flex items-center gap-2 pt-1">
                <label className="mx-btn-outline px-2.5 py-1 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer">
                  <Camera className="w-3 h-3" /> {t('Changer photo', 'تغيير الصورة', 'Change photo')}
                  <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                </label>
                {photo && (
                  <button type="button" onClick={() => setPhoto(undefined)} className="text-[11px] text-[#FF7A00] font-semibold hover:underline">
                    {t('Retirer', 'إزالة', 'Remove')}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Profile Fields */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="space-y-1 sm:col-span-2">
            <span className="font-semibold text-[#000000] dark:text-white">{t('Nom', 'الاسم', 'Name')}</span>
            <input
              value={name}
              readOnly={!isOwner}
              onChange={(e) => { if (isOwner) setName(e.target.value); }}
              className={`mx-input w-full px-3 py-2 ${!isOwner ? 'bg-[#F8FAFD] text-[#0F2A4A] cursor-default' : ''}`}
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-[#000000] dark:text-white">{t('Téléphone', 'الهاتف', 'Phone')}</span>
            <input
              value={phone}
              readOnly={!isOwner}
              onChange={(e) => { if (isOwner) setPhone(e.target.value); }}
              className={`mx-input w-full px-3 py-2 ${!isOwner ? 'bg-[#F8FAFD] text-[#0F2A4A] cursor-default' : ''}`}
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-[#000000] dark:text-white">{t('Email', 'البريد الإلكتروني', 'Email')}</span>
            <input
              type="email"
              value={email}
              readOnly={!isOwner}
              onChange={(e) => { if (isOwner) setEmail(e.target.value); }}
              className={`mx-input w-full px-3 py-2 ${!isOwner ? 'bg-[#F8FAFD] text-[#0F2A4A] cursor-default' : ''}`}
            />
          </label>
          {isOwner ? (
            <>
              <label className="space-y-1">
                <span className="font-semibold text-[#000000] dark:text-white">{t('Mot de passe', 'كلمة المرور', 'Password')}</span>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="mx-input w-full px-3 py-2"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-[#000000] dark:text-white">PIN (4)</span>
                <input
                  maxLength={4}
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  className="mx-input w-full px-3 py-2 tabular-nums"
                />
              </label>
            </>
          ) : (
            <label className="space-y-1 sm:col-span-2">
              <span className="font-semibold text-[#000000] dark:text-white">{t('Rôle', 'الدور', 'Role')}</span>
              <input
                value={getRoleLabel(currentUser.role, currentUser.roleLabel, language)}
                readOnly
                className="mx-input w-full px-3 py-2 bg-[#F8FAFD] text-[#0F2A4A] cursor-default"
              />
            </label>
          )}
        </div>

        {/* Permissions overview: Owner ONLY */}
        {isOwner && (
          <div className="pt-1 space-y-2">
            <div className="font-semibold text-[#000000] dark:text-white">
              {t('Mes autorisations', 'صلاحياتي', 'My permissions')}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {permKeys.map((k) => (
                <div
                  key={k}
                  className="px-2 py-1.5 rounded-lg bg-[#F8FAFD] border border-[#E2EAF4] flex items-center justify-between text-[11px]"
                >
                  <span className="truncate">{translateTerm(k, language)}</span>
                  <span>{currentUser.permissions[k] ? '✅' : '❌'}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2 border-t border-[#E2EAF4]">
          <button type="button" onClick={onClose} className="mx-btn-outline px-4 py-2 font-semibold">
            {t('Fermer', 'إغلاق', 'Close')}
          </button>
          {isOwner && (
            <button type="submit" className="mx-btn-primary px-5 py-2 font-semibold">
              {t('Modifier', 'تعديل', 'Edit')}
            </button>
          )}
        </div>
      </form>
    </div>
  );
};

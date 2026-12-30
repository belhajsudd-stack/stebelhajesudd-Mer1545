import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  KeyRound,
  Lock,
  Pencil,
  Plus,
  Save,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../store';
import { UserAccount } from '../types';
import { ModalCloseButton, ModalPortal } from './ModalPortal';
import {
  EMPTY_PERM,
  FULL_PERM,
  ModulePerm,
  PermAction,
  ROLE_MODULES,
  StoredRolesState,
  UnifiedRoleDef,
  buildEmptyModuleMap,
  findPrimaryUserForRole,
  getPermissionsForRole,
  resolveRoleIdForUser,
  saveRolesStore,
} from '../utils/rolesStore';

export const RolesPermissionsSection: React.FC = () => {
  const { state, setState, rolesStore, addSecurityLog, showToast, language, t } = useApp();

  const [selectedRoleId, setSelectedRoleId] = useState<string>(() =>
    rolesStore.roles.some((r) => r.id === 'owner') ? 'owner' : rolesStore.roles[0]?.id || 'owner'
  );

  // Role Create / Edit modal state
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<UnifiedRoleDef | null>(null);
  const [roleNameDraft, setRoleNameDraft] = useState('');
  const [rolePinDraft, setRolePinDraft] = useState('');
  const [roleDescDraft, setRoleDescDraft] = useState('');
  const [roleError, setRoleError] = useState('');

  // Assign user modal state
  const [assignModalOpen, setAssignModalOpen] = useState(false);

  const selectedRole = useMemo(
    () => rolesStore.roles.find((r) => r.id === selectedRoleId) || rolesStore.roles[0],
    [rolesStore.roles, selectedRoleId]
  );

  const selectedPerms = useMemo(
    () => getPermissionsForRole(selectedRole.id, rolesStore),
    [rolesStore, selectedRole.id]
  );

  const [draftPerms, setDraftPerms] = useState<Record<string, ModulePerm>>(selectedPerms);

  useEffect(() => {
    setDraftPerms(selectedPerms);
  }, [selectedRole.id, selectedPerms]);

  const isArabic = language === 'ar' || language === 'darija';

  const displayRoleName = (r: UnifiedRoleDef) => (isArabic && r.arName ? r.arName : r.name);

  const usersForRole = (roleId: string): UserAccount[] =>
    state.users.filter((u) => resolveRoleIdForUser(u, rolesStore) === roleId);

  const selectedRoleUsers = useMemo(
    () => usersForRole(selectedRole.id),
    [state.users, selectedRole.id, rolesStore]
  );

  const getLastAccess = (u: UserAccount): string => {
    if (u.lastLogin) return u.lastLogin;
    const match = state.securityLogs.find(
      (l) => l.user && l.user.trim().toLowerCase() === u.name.trim().toLowerCase()
    );
    return match?.timestamp || '—';
  };

  const togglePerm = (moduleId: string, action: PermAction) => {
    if (selectedRole.isOwner && moduleId === 'settings') {
      showToast(
        t(
          'Impossible de décocher Paramètres pour Propriétaire',
          'لا يمكن إلغاء الإعدادات لدور المالك',
          'Cannot uncheck Settings for Owner'
        ),
        'error'
      );
      return;
    }

    setDraftPerms((prev) => {
      const current = prev[moduleId] ? { ...prev[moduleId] } : { ...EMPTY_PERM };
      const nextVal = !current[action];

      if (action === 'view' && !nextVal) {
        return {
          ...prev,
          [moduleId]: { ...EMPTY_PERM },
        };
      }

      const updated: ModulePerm = { ...current, [action]: nextVal };
      if (action !== 'view' && nextVal) {
        updated.view = true;
      }

      return {
        ...prev,
        [moduleId]: updated,
      };
    });
  };

  const checkAll = () => {
    const next: Record<string, ModulePerm> = {};
    for (const m of ROLE_MODULES) {
      next[m.id] = { ...FULL_PERM };
    }
    setDraftPerms(next);
  };

  const uncheckAll = () => {
    const next: Record<string, ModulePerm> = {};
    for (const m of ROLE_MODULES) {
      if (selectedRole.isOwner && m.id === 'settings') {
        next[m.id] = { ...FULL_PERM };
      } else {
        next[m.id] = { ...EMPTY_PERM };
      }
    }
    setDraftPerms(next);
  };

  const savePermissions = () => {
    const finalMap: Record<string, ModulePerm> = {};
    for (const m of ROLE_MODULES) {
      finalMap[m.id] =
        selectedRole.isOwner && m.id === 'settings'
          ? { ...FULL_PERM }
          : { ...(draftPerms[m.id] || EMPTY_PERM) };
    }
    const next: StoredRolesState = {
      ...rolesStore,
      permissions: {
        ...rolesStore.permissions,
        [selectedRole.id]: finalMap,
      },
    };
    saveRolesStore(next);
    addSecurityLog('Rôles & Permissions', `Permissions enregistrées pour le rôle ${selectedRole.name}`);
    showToast(
      t(
        `Permissions enregistrées pour ${selectedRole.name} (actif immédiatement)`,
        `تم حفظ صلاحيات الدور ${displayRoleName(selectedRole)} (مفعّل فورًا)`,
        `Permissions saved for ${selectedRole.name}`
      ),
      'success'
    );
  };

  const openCreateRole = () => {
    setEditingRole(null);
    setRoleNameDraft('');
    setRolePinDraft('');
    setRoleDescDraft('');
    setRoleError('');
    setRoleModalOpen(true);
  };

  const openEditRole = (role: UnifiedRoleDef) => {
    setEditingRole(role);
    setRoleNameDraft(role.name);
    setRolePinDraft(role.pin);
    setRoleDescDraft(role.description);
    setRoleError('');
    setRoleModalOpen(true);
  };

  const saveRoleModal = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = roleNameDraft.trim();
    const cleanPin = rolePinDraft.replace(/\D/g, '').slice(0, 4);

    if (!cleanName) {
      setRoleError(t('Veuillez saisir un nom de rôle.', 'يرجى إدخال اسم الدور.', 'Please enter a role name.'));
      return;
    }
    if (cleanPin.length !== 4) {
      setRoleError(t('Le code PIN doit contenir exactement 4 chiffres.', 'يجب أن يتكون رمز PIN من 4 أرقام.', 'PIN must be exactly 4 digits.'));
      return;
    }

    const pinTakenByRole = rolesStore.roles.some(
      (r) => r.pin === cleanPin && (!editingRole || r.id !== editingRole.id)
    );
    if (pinTakenByRole) {
      setRoleError(t('Ce code PIN est déjà utilisé par un autre rôle.', 'رمز PIN مستعمل بالفعل لدور آخر.', 'This PIN is already used by another role.'));
      return;
    }

    if (editingRole) {
      const oldPin = editingRole.pin;
      const primaryUser = findPrimaryUserForRole(editingRole, state.users, rolesStore);

      const next: StoredRolesState = {
        ...rolesStore,
        roles: rolesStore.roles.map((r) =>
          r.id === editingRole.id
            ? {
                ...r,
                name: cleanName,
                arName: cleanName !== r.name ? undefined : r.arName,
                pin: cleanPin,
                description: roleDescDraft.trim() || r.description,
              }
            : r
        ),
      };
      saveRolesStore(next);

      // Sync matching user(s) PIN and roleLabel so LoginScreen and Header stay 100% unified
      setState((prev) => ({
        ...prev,
        users: prev.users.map((u) => {
          const isPrimary = primaryUser ? u.id === primaryUser.id : u.pin === oldPin;
          const isSameRole = resolveRoleIdForUser(u, rolesStore) === editingRole.id;
          if (isPrimary) {
            return { ...u, pin: cleanPin, roleLabel: cleanName };
          }
          if (isSameRole) {
            return { ...u, roleLabel: cleanName };
          }
          return u;
        }),
      }));

      addSecurityLog('Rôles & Permissions', `Rôle modifié : ${cleanName} (PIN ${cleanPin})`);
      showToast(t('Rôle et PIN mis à jour partout', 'تم تحديث الدور ورمز PIN في كل الصفحات', 'Role and PIN updated everywhere'), 'success');
    } else {
      const newId = `role-${Date.now()}`;
      const newUserId = `u-${newId}`;
      const newRole: UnifiedRoleDef = {
        id: newId,
        name: cleanName,
        pin: cleanPin,
        description: roleDescDraft.trim() || 'Rôle personnalisé.',
        mappedUserRole: 'worker',
        isSystem: false,
        isOwner: false,
      };
      const newUser: UserAccount = {
        id: newUserId,
        name: cleanName,
        role: 'worker',
        roleLabel: cleanName,
        pin: cleanPin,
        phone: '',
        city: 'Agadir',
        blocked: false,
        fingerprintEnabled: false,
        lastLogin: '—',
        permissions: {
          dashboard: false,
          products: false,
          stock: false,
          orders: false,
          clients: false,
          money: false,
          salary: false,
          settings: false,
        },
      };

      const next: StoredRolesState = {
        ...rolesStore,
        roles: [...rolesStore.roles, newRole],
        permissions: {
          ...rolesStore.permissions,
          [newId]: buildEmptyModuleMap(),
        },
        userRoleAssignments: {
          ...rolesStore.userRoleAssignments,
          [newUserId]: newId,
        },
      };
      saveRolesStore(next);

      setState((prev) => ({
        ...prev,
        users: [...prev.users, newUser],
      }));

      setSelectedRoleId(newId);
      addSecurityLog('Rôles & Permissions', `Nouveau rôle créé : ${cleanName} (PIN ${cleanPin})`);
      showToast(
        t(
          `Rôle « ${cleanName} » créé avec PIN ${cleanPin} (ajouté au Login)`,
          `تم إنشاء دور « ${cleanName} » برمز ${cleanPin} (أُضيف لصفحة الدخول)`,
          `Role "${cleanName}" created with PIN ${cleanPin}`
        ),
        'success'
      );
    }

    setRoleModalOpen(false);
    setEditingRole(null);
    setRoleError('');
  };

  const deleteCustomRole = (role: UnifiedRoleDef) => {
    if (role.isSystem || role.isOwner) return;
    const remainingRoles = rolesStore.roles.filter((r) => r.id !== role.id);
    const nextPerms = { ...rolesStore.permissions };
    delete nextPerms[role.id];
    const nextAssign = { ...rolesStore.userRoleAssignments };
    Object.keys(nextAssign).forEach((uid) => {
      if (nextAssign[uid] === role.id) delete nextAssign[uid];
    });
    const next: StoredRolesState = {
      roles: remainingRoles,
      permissions: nextPerms,
      userRoleAssignments: nextAssign,
    };
    saveRolesStore(next);
    setState((prev) => ({
      ...prev,
      users: prev.users.filter((u) => u.id !== `u-${role.id}`),
    }));
    setSelectedRoleId(remainingRoles[0]?.id || 'owner');
    showToast(t('Rôle supprimé', 'تم حذف الدور', 'Role deleted'), 'info');
  };

  const assignUserToSelectedRole = (user: UserAccount) => {
    const next: StoredRolesState = {
      ...rolesStore,
      userRoleAssignments: {
        ...rolesStore.userRoleAssignments,
        [user.id]: selectedRole.id,
      },
    };
    saveRolesStore(next);
    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) =>
        u.id === user.id ? { ...u, roleLabel: selectedRole.name } : u
      ),
    }));
    addSecurityLog('Rôles & Permissions', `${user.name} affecté au rôle ${selectedRole.name}`);
    showToast(
      t(
        `${user.name} affecté au rôle ${selectedRole.name}`,
        `تم تعيين ${user.name} في دور ${displayRoleName(selectedRole)}`,
        `${user.name} assigned to ${selectedRole.name}`
      ),
      'success'
    );
    setAssignModalOpen(false);
  };

  const actionCols: { key: PermAction; label: string; ar: string }[] = [
    { key: 'view', label: 'Voir', ar: 'عرض' },
    { key: 'create', label: 'Créer', ar: 'إنشاء' },
    { key: 'edit', label: 'Modifier', ar: 'تعديل' },
    { key: 'delete', label: 'Supprimer', ar: 'حذف' },
    { key: 'export', label: 'Exporter / Imprimer', ar: 'تصدير / طباعة' },
  ];

  return (
    <div className="space-y-4 text-[13px] leading-[1.5] text-[#000000]">
      {/* BLOC 1 : LES 6 RÔLES UNIFIÉS (+ RÔLES PERSONNALISÉS) */}
      <div className="bg-white rounded-[12px] border border-[#E2EAF4] shadow-[0_4px_16px_rgba(15,42,74,0.06)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[18px] font-bold text-[#0F2A4A]">
              {t('Rôles & Permissions', 'الأدوار والصلاحيات', 'Roles & Permissions')}
            </h2>
            <p className="text-[13px] text-[#5A6B7A]">
              {t(
                'Liste unique synchronisée avec la page de connexion (PIN + permissions appliquées immédiatement).',
                'قائمة موحّدة مرتبطة مباشرة بصفحة الدخول (الرمز والصلاحيات تُطبَّق فورًا).',
                'Single list synced directly with the Login page (PINs & permissions apply immediately).'
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateRole}
            className="h-9 px-4 rounded-[8px] bg-[#FF7A00] hover:opacity-95 text-white text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-opacity shrink-0"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>{t('Nouveau rôle', 'دور جديد', 'New role')}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {rolesStore.roles.map((r) => {
            const active = r.id === selectedRole.id;
            const userCount = usersForRole(r.id).length;
            return (
              <div
                key={r.id}
                role="button"
                tabIndex={0}
                onClick={() => setSelectedRoleId(r.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedRoleId(r.id);
                  }
                }}
                className={`rounded-[12px] border p-4 flex flex-col justify-between gap-3 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#0F2A4A] text-white border-[#0F2A4A]'
                    : 'bg-white text-[#0F2A4A] border-[#E2EAF4] hover:bg-[#F2F6FC]'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[15px] font-bold truncate">{displayRoleName(r)}</span>
                    <span
                      className={`px-2 py-0.5 rounded-[6px] text-[12px] font-bold tabular-nums shrink-0 inline-flex items-center gap-1 ${
                        active ? 'bg-[#FF7A00] text-white' : 'bg-[#FFF4E8] text-[#FF7A00] border border-[#FF7A00]/30'
                      }`}
                    >
                      <KeyRound className="w-3 h-3 shrink-0" />
                      {r.pin}
                    </span>
                  </div>
                  <div className={`text-[12px] font-medium flex items-center gap-2 ${active ? 'text-white/80' : 'text-[#5A6B7A]'}`}>
                    <span>
                      {userCount} {t(userCount > 1 ? 'utilisateurs' : 'utilisateur', 'مستخدم', userCount > 1 ? 'users' : 'user')}
                    </span>
                    {r.isOwner && (
                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${active ? 'bg-white/20 text-white' : 'bg-[#F2F6FC] text-[#0F2A4A]'}`}>
                        {t('Empreinte', 'البصمة', 'Fingerprint')}
                      </span>
                    )}
                  </div>
                  <p className={`text-[12px] leading-snug ${active ? 'text-white/85' : 'text-[#5A6B7A]'}`}>
                    {r.description}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      openEditRole(r);
                    }}
                    className={`h-8 px-3 rounded-[8px] border text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors flex-1 ${
                      active
                        ? 'bg-white text-[#0F2A4A] border-white hover:bg-[#F2F6FC]'
                        : 'bg-[#F2F6FC] text-[#0F2A4A] border-[#E2EAF4] hover:bg-[#E8F0FA]'
                    }`}
                  >
                    <Pencil className="w-3.5 h-3.5 shrink-0" />
                    <span>{t('Modifier', 'تعديل', 'Edit')}</span>
                  </button>
                  {!r.isSystem && !r.isOwner && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteCustomRole(r);
                      }}
                      title={t('Supprimer ce rôle', 'حذف هذا الدور', 'Delete role')}
                      className={`h-8 w-8 rounded-[8px] border inline-flex items-center justify-center cursor-pointer transition-colors shrink-0 ${
                        active
                          ? 'bg-white/15 text-white border-white/30 hover:bg-red-500 hover:border-red-500'
                          : 'bg-[#F2F6FC] text-red-600 border-[#E2EAF4] hover:bg-red-50'
                      }`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* BLOC 2 : TABLEAU DES PERMISSIONS */}
      <div className="bg-white rounded-[12px] border border-[#E2EAF4] shadow-[0_4px_16px_rgba(15,42,74,0.06)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[18px] font-bold text-[#0F2A4A] inline-flex flex-wrap items-center gap-2">
              <span>
                {t(
                  `Permissions pour le rôle : ${selectedRole.name}`,
                  `صلاحيات الدور : ${displayRoleName(selectedRole)}`,
                  `Permissions for role: ${selectedRole.name}`
                )}
              </span>
              <span className="px-2 py-0.5 rounded-[6px] bg-[#FFF4E8] text-[#FF7A00] border border-[#FF7A00]/30 text-[12px] font-bold tabular-nums">
                PIN {selectedRole.pin}
              </span>
            </h2>
            {selectedRole.id === 'driver' && (
              <p className="text-[12px] font-semibold text-[#FF7A00]">
                {t('Le Chauffeur voit uniquement ses Livraisons et Commandes.', 'السائق يرى فقط توصيلاته وطلباته.', 'Driver sees only their Deliveries and Orders.')}
              </p>
            )}
            {selectedRole.id === 'worker' && (
              <p className="text-[12px] font-semibold text-[#FF7A00]">
                {t('Le Gardien est en lecture seule sur Tableau de bord et Stock.', 'الحارس يملك حق العرض فقط في لوحة التحكم والمخزون.', 'Guard has read-only access to Dashboard and Stock.')}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={checkAll}
              className="h-8 px-3 rounded-[8px] border border-[#E2EAF4] bg-[#F2F6FC] hover:bg-[#E8F0FA] text-[#0F2A4A] text-[12px] font-semibold cursor-pointer transition-colors"
            >
              {t('Tout cocher', 'تحديد الكل', 'Check all')}
            </button>
            <button
              type="button"
              onClick={uncheckAll}
              className="h-8 px-3 rounded-[8px] border border-[#E2EAF4] bg-[#F2F6FC] hover:bg-[#E8F0FA] text-[#0F2A4A] text-[12px] font-semibold cursor-pointer transition-colors"
            >
              {t('Tout décocher', 'إلغاء تحديد الكل', 'Uncheck all')}
            </button>
          </div>
        </div>

        <div className="overflow-x-auto rounded-[8px] border border-[#E2EAF4]">
          <table className="w-full text-start border-collapse text-[13px]">
            <thead>
              <tr className="bg-[#0F2A4A]">
                <th className="py-2.5 px-4 text-start text-[12px] font-bold text-white min-w-[180px]">
                  {t('Module', 'الوحدة', 'Module')}
                </th>
                {actionCols.map((col) => (
                  <th key={col.key} className="py-2.5 px-3 text-center text-[12px] font-bold text-white whitespace-nowrap">
                    {t(col.label, col.ar, col.label)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ROLE_MODULES.map((mod, idx) => {
                const rowPerm = draftPerms[mod.id] || EMPTY_PERM;
                const lockedRow = Boolean(selectedRole.isOwner && mod.id === 'settings');
                return (
                  <tr
                    key={mod.id}
                    className={`border-b border-[#E2EAF4] last:border-0 ${idx % 2 === 0 ? 'bg-white' : 'bg-[#F2F6FC]'}`}
                  >
                    <td className="py-3 px-4 font-semibold text-[#0F2A4A]">
                      <div className="inline-flex items-center gap-2">
                        <span>{t(mod.label, mod.ar, mod.label)}</span>
                        {lockedRow && (
                          <Lock className="w-3.5 h-3.5 text-[#FF7A00] shrink-0" />
                        )}
                      </div>
                    </td>
                    {actionCols.map((col) => {
                      const checked = Boolean(rowPerm[col.key]);
                      return (
                        <td key={col.key} className="py-3 px-3 text-center">
                          <button
                            type="button"
                            disabled={lockedRow}
                            onClick={() => togglePerm(mod.id, col.key)}
                            aria-label={`${mod.label} — ${col.label}`}
                            title={lockedRow ? 'Verrouillé pour Propriétaire' : `${mod.label} : ${col.label}`}
                            className={`w-7 h-7 mx-auto rounded-[8px] border-2 inline-flex items-center justify-center transition-colors ${
                              checked
                                ? 'bg-[#FF7A00] border-[#FF7A00] text-white'
                                : 'bg-white border-[#CBD5E1] hover:border-[#FF7A00]'
                            } ${lockedRow ? 'cursor-not-allowed opacity-85' : 'cursor-pointer'}`}
                          >
                            {checked && <Check className="w-4 h-4 stroke-[3]" />}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex justify-end pt-1">
          <button
            type="button"
            onClick={savePermissions}
            className="h-9 px-5 rounded-[8px] bg-[#FF7A00] hover:opacity-95 text-white text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-opacity"
          >
            <Save className="w-4 h-4 shrink-0" />
            <span>{t('Enregistrer les permissions', 'حفظ الصلاحيات', 'Save permissions')}</span>
          </button>
        </div>
      </div>

      {/* BLOC 3 : UTILISATEURS DE CE RÔLE */}
      <div className="bg-white rounded-[12px] border border-[#E2EAF4] shadow-[0_4px_16px_rgba(15,42,74,0.06)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-[18px] font-bold text-[#0F2A4A] inline-flex items-center gap-2">
            <Users className="w-5 h-5 text-[#FF7A00] shrink-0" />
            <span>
              {t(
                `Utilisateurs avec le rôle ${selectedRole.name}`,
                `المستخدمون بدور ${displayRoleName(selectedRole)}`,
                `Users with role ${selectedRole.name}`
              )}
            </span>
          </h2>
          <button
            type="button"
            onClick={() => setAssignModalOpen(true)}
            className="h-9 px-4 rounded-[8px] border border-[#0F2A4A] bg-white hover:bg-[#F2F6FC] text-[#0F2A4A] text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors shrink-0"
          >
            <UserPlus className="w-4 h-4 shrink-0" />
            <span>{t('Affecter un utilisateur à ce rôle', 'تعيين مستخدم لهذا الدور', 'Assign user to this role')}</span>
          </button>
        </div>

        <div className="overflow-x-auto rounded-[8px] border border-[#E2EAF4]">
          <table className="w-full text-start border-collapse text-[13px]">
            <thead>
              <tr className="bg-[#0F2A4A]">
                <th className="py-2.5 px-4 text-center text-[12px] font-bold text-white w-16">
                  {t('Photo', 'صورة', 'Photo')}
                </th>
                <th className="py-2.5 px-4 text-start text-[12px] font-bold text-white">
                  {t('Nom', 'الاسم', 'Name')}
                </th>
                <th className="py-2.5 px-4 text-center text-[12px] font-bold text-white">
                  {t('PIN', 'الرمز', 'PIN')}
                </th>
                <th className="py-2.5 px-4 text-start text-[12px] font-bold text-white">
                  {t('Email / Tél', 'البريد / الهاتف', 'Email / Phone')}
                </th>
                <th className="py-2.5 px-4 text-start text-[12px] font-bold text-white whitespace-nowrap">
                  {t('Dernier accès', 'آخر دخول', 'Last Access')}
                </th>
                <th className="py-2.5 px-4 text-center text-[12px] font-bold text-white whitespace-nowrap">
                  {t('Statut', 'الحالة', 'Status')}
                </th>
              </tr>
            </thead>
            <tbody>
              {selectedRoleUsers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 px-4 text-center text-[#5A6B7A]">
                    {t(
                      'Aucun utilisateur affecté à ce rôle.',
                      'لا يوجد مستخدمون في هذا الدور.',
                      'No users assigned to this role.'
                    )}
                  </td>
                </tr>
              ) : (
                selectedRoleUsers.map((u, idx) => {
                  const initials = u.name
                    .split(' ')
                    .filter(Boolean)
                    .slice(0, 2)
                    .map((p) => p[0]?.toUpperCase() || '')
                    .join('');
                  return (
                    <tr
                      key={u.id}
                      className={`border-b border-[#E2EAF4] last:border-0 ${idx % 2 === 0 ? 'bg-white' : 'bg-[#F2F6FC]'}`}
                    >
                      <td className="py-2.5 px-4 text-center">
                        <div className="w-8 h-8 mx-auto rounded-full bg-[#0F2A4A] text-white text-[11px] font-bold flex items-center justify-center overflow-hidden">
                          {u.photo ? (
                            <img src={u.photo} alt={u.name} className="w-full h-full object-cover" />
                          ) : (
                            initials || 'U'
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 font-semibold text-[#0F2A4A]">{u.name}</td>
                      <td className="py-2.5 px-4 text-center tabular-nums font-bold text-[#FF7A00]">{u.pin}</td>
                      <td className="py-2.5 px-4 text-[#5A6B7A]">{u.email || u.phone || '—'}</td>
                      <td className="py-2.5 px-4 text-[#5A6B7A] tabular-nums whitespace-nowrap">
                        {getLastAccess(u)}
                      </td>
                      <td className="py-2.5 px-4 text-center whitespace-nowrap">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            u.blocked
                              ? 'bg-[#F2F6FC] text-[#5A6B7A] border border-[#E2EAF4]'
                              : 'bg-[#FF7A00] text-white'
                          }`}
                        >
                          {u.blocked ? t('Bloqué', 'محظور', 'Blocked') : t('Actif', 'نشط', 'Active')}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Role Modal (with PIN!) */}
      {roleModalOpen && (
        <ModalPortal
          onClose={() => setRoleModalOpen(false)}
          ariaLabel={editingRole ? 'Modifier le rôle' : 'Nouveau rôle'}
          overlayClassName="bg-[#0F2A4A]/55 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <form
            onSubmit={saveRoleModal}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-[12px] border border-[#E2EAF4] shadow-2xl w-full max-w-md p-5 space-y-4 text-[13px]"
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E2EAF4]">
              <h3 className="text-[18px] font-bold text-[#0F2A4A]">
                {editingRole ? t('Modifier le rôle', 'تعديل الدور', 'Edit role') : t('Nouveau rôle', 'دور جديد', 'New role')}
              </h3>
              <ModalCloseButton onClick={() => setRoleModalOpen(false)} label={t('Fermer', 'إغلاق', 'Close')} />
            </div>

            <label className="block space-y-1.5">
              <span className="text-[13px] font-medium text-[#475569]">
                {t('Nom du rôle', 'اسم الدور', 'Role name')}
              </span>
              <input
                required
                value={roleNameDraft}
                onChange={(e) => {
                  setRoleNameDraft(e.target.value);
                  setRoleError('');
                }}
                placeholder={t('Ex : Comptable, Livreur...', 'مثال: محاسب...', 'e.g. Accountant...')}
                className="w-full h-9 px-3 rounded-[8px] border border-[#E2EAF4] bg-white text-[13px] text-[#000000] focus:outline-none focus:border-[#0F2A4A]"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-[13px] font-medium text-[#475569] inline-flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-[#FF7A00]" />
                {t('Code PIN de connexion (4 chiffres)', 'رمز PIN للدخول (4 أرقام)', 'Login PIN code (4 digits)')}
              </span>
              <input
                required
                maxLength={4}
                inputMode="numeric"
                dir="ltr"
                value={rolePinDraft}
                onChange={(e) => {
                  setRolePinDraft(e.target.value.replace(/\D/g, '').slice(0, 4));
                  setRoleError('');
                }}
                placeholder="7777"
                className="w-full h-10 px-3 rounded-[8px] border border-[#E2EAF4] bg-white text-[16px] font-bold tracking-[0.25em] tabular-nums text-[#0F2A4A] focus:outline-none focus:border-[#FF7A00]"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-[13px] font-medium text-[#475569]">
                {t('Description', 'الوصف', 'Description')}
              </span>
              <textarea
                rows={2}
                value={roleDescDraft}
                onChange={(e) => setRoleDescDraft(e.target.value)}
                className="w-full px-3 py-2 rounded-[8px] border border-[#E2EAF4] bg-white text-[13px] text-[#000000] focus:outline-none focus:border-[#0F2A4A]"
              />
            </label>

            {roleError && (
              <div className="px-3 py-2 rounded-[8px] bg-[#FFF4E8] border border-[#FF7A00]/40 text-[#FF7A00] text-[12px] font-semibold">
                {roleError}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-[#E2EAF4]">
              <button
                type="button"
                onClick={() => setRoleModalOpen(false)}
                className="h-9 px-4 rounded-[8px] border border-[#0F2A4A] bg-white text-[#0F2A4A] text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <X className="w-4 h-4" />
                <span>{t('Annuler', 'إلغاء', 'Cancel')}</span>
              </button>
              <button
                type="submit"
                className="h-9 px-5 rounded-[8px] bg-[#FF7A00] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>{t('Enregistrer', 'حفظ', 'Save')}</span>
              </button>
            </div>
          </form>
        </ModalPortal>
      )}

      {/* Assign User Modal */}
      {assignModalOpen && (
        <ModalPortal
          onClose={() => setAssignModalOpen(false)}
          ariaLabel={t('Affecter un utilisateur', 'تعيين مستخدم', 'Assign user')}
          overlayClassName="bg-[#0F2A4A]/55 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-[12px] border border-[#E2EAF4] shadow-2xl w-full max-w-md p-5 space-y-4 text-[13px]"
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E2EAF4]">
              <h3 className="text-[18px] font-bold text-[#0F2A4A]">
                {t(`Affecter au rôle ${selectedRole.name}`, `تعيين في دور ${displayRoleName(selectedRole)}`, `Assign to ${selectedRole.name}`)}
              </h3>
              <ModalCloseButton onClick={() => setAssignModalOpen(false)} label={t('Fermer', 'إغلاق', 'Close')} />
            </div>
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {state.users.map((u) => {
                const currentRoleId = resolveRoleIdForUser(u, rolesStore);
                const alreadyHere = currentRoleId === selectedRole.id;
                const currentRoleObj = rolesStore.roles.find((r) => r.id === currentRoleId);
                const currentRoleName = currentRoleObj ? displayRoleName(currentRoleObj) : '—';
                return (
                  <button
                    key={u.id}
                    type="button"
                    disabled={alreadyHere}
                    onClick={() => assignUserToSelectedRole(u)}
                    className={`w-full px-3.5 py-2.5 rounded-[8px] border text-start flex items-center justify-between gap-3 transition-colors ${
                      alreadyHere
                        ? 'bg-[#F2F6FC] border-[#E2EAF4] text-[#5A6B7A] cursor-not-allowed'
                        : 'bg-white border-[#E2EAF4] hover:border-[#FF7A00] hover:bg-[#FFF4E8] cursor-pointer'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-[#0F2A4A] truncate">{u.name}</div>
                      <div className="text-[11px] text-[#5A6B7A] truncate">
                        PIN {u.pin} · {u.email || u.phone || '—'} · {currentRoleName}
                      </div>
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${
                        alreadyHere ? 'bg-[#0F2A4A] text-white' : 'bg-[#FF7A00] text-white'
                      }`}
                    >
                      {alreadyHere ? t('Affecté', 'مُعيَّن', 'Assigned') : t('Choisir', 'اختيار', 'Select')}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
};

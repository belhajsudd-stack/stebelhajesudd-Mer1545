import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Lock,
  Pencil,
  Plus,
  Save,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../store';
import { UserAccount, UserRole } from '../types';
import { ModalCloseButton, ModalPortal } from './ModalPortal';

const ROLES_STORAGE_KEY = 'motorxia_erp_roles_permissions_v1';

type PermAction = 'view' | 'create' | 'edit' | 'delete' | 'export';

interface ModulePerm {
  view: boolean;
  create: boolean;
  edit: boolean;
  delete: boolean;
  export: boolean;
}

interface RoleDef {
  id: string;
  name: string;
  description: string;
  mappedUserRole?: UserRole;
  isSystem?: boolean;
  isAdmin?: boolean;
}

interface StoredRolesState {
  roles: RoleDef[];
  permissions: Record<string, Record<string, ModulePerm>>;
  userRoleAssignments: Record<string, string>;
}

const MODULES: { id: string; label: string; ar: string }[] = [
  { id: 'products', label: 'Produits', ar: 'المنتجات' },
  { id: 'sales', label: 'Ventes', ar: 'المبيعات' },
  { id: 'clients', label: 'Clients', ar: 'العملاء' },
  { id: 'stock', label: 'Stock', ar: 'المخزون' },
  { id: 'workers', label: 'Employés', ar: 'الموظفون' },
  { id: 'targets', label: 'Objectifs', ar: 'الأهداف' },
  { id: 'accounting', label: 'Comptabilité', ar: 'المحاسبة' },
  { id: 'settings', label: 'Paramètres', ar: 'الإعدادات' },
  { id: 'backup', label: 'Sauvegarde', ar: 'النسخ الاحتياطي' },
  { id: 'printing', label: 'Impression', ar: 'الطباعة' },
  { id: 'notifications', label: 'Notifications', ar: 'الإشعارات' },
];

const EMPTY_PERM: ModulePerm = {
  view: false,
  create: false,
  edit: false,
  delete: false,
  export: false,
};

const FULL_PERM: ModulePerm = {
  view: true,
  create: true,
  edit: true,
  delete: true,
  export: true,
};

const DEFAULT_ROLES: RoleDef[] = [
  {
    id: 'admin',
    name: 'Admin',
    description: 'Accès complet à tous les modules et paramètres.',
    mappedUserRole: 'owner',
    isSystem: true,
    isAdmin: true,
  },
  {
    id: 'magasin',
    name: 'Magasin',
    description: 'Gestion des produits et mouvements de stock.',
    mappedUserRole: 'warehouse',
    isSystem: true,
  },
  {
    id: 'vente',
    name: 'Vente',
    description: 'Création des ventes et suivi des clients.',
    mappedUserRole: 'commercial',
    isSystem: true,
  },
  {
    id: 'comptable',
    name: 'Comptable',
    description: 'Suivi financier, exports et rapports.',
    mappedUserRole: 'secretary',
    isSystem: true,
  },
  {
    id: 'client',
    name: 'Client',
    description: 'Consultation de ses propres commandes uniquement.',
    mappedUserRole: 'worker',
    isSystem: true,
  },
];

function buildEmptyModuleMap(): Record<string, ModulePerm> {
  const map: Record<string, ModulePerm> = {};
  for (const m of MODULES) {
    map[m.id] = { ...EMPTY_PERM };
  }
  return map;
}

function buildDefaultPermissions(): Record<string, Record<string, ModulePerm>> {
  const adminMap: Record<string, ModulePerm> = {};
  for (const m of MODULES) {
    adminMap[m.id] = { ...FULL_PERM };
  }

  const magasinMap = buildEmptyModuleMap();
  magasinMap.products = { view: true, create: true, edit: true, delete: false, export: false };
  magasinMap.stock = { view: true, create: true, edit: true, delete: false, export: false };

  const venteMap = buildEmptyModuleMap();
  venteMap.sales = { view: true, create: true, edit: false, delete: false, export: false };
  venteMap.clients = { view: true, create: true, edit: false, delete: false, export: false };

  const comptableMap = buildEmptyModuleMap();
  comptableMap.accounting = { view: true, create: true, edit: true, delete: false, export: true };
  comptableMap.sales = { view: true, create: false, edit: false, delete: false, export: true };
  comptableMap.clients = { view: true, create: false, edit: false, delete: false, export: true };
  comptableMap.workers = { view: true, create: false, edit: false, delete: false, export: true };

  const clientMap = buildEmptyModuleMap();
  clientMap.sales = { view: true, create: false, edit: false, delete: false, export: false };

  return {
    admin: adminMap,
    magasin: magasinMap,
    vente: venteMap,
    comptable: comptableMap,
    client: clientMap,
  };
}

function loadStoredRolesState(): StoredRolesState {
  const fallback: StoredRolesState = {
    roles: DEFAULT_ROLES,
    permissions: buildDefaultPermissions(),
    userRoleAssignments: {},
  };
  try {
    const raw = localStorage.getItem(ROLES_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<StoredRolesState>;
    const roles = Array.isArray(parsed.roles) && parsed.roles.length > 0 ? parsed.roles : DEFAULT_ROLES;
    const permissions = parsed.permissions && typeof parsed.permissions === 'object'
      ? { ...buildDefaultPermissions(), ...parsed.permissions }
      : buildDefaultPermissions();
    const userRoleAssignments = parsed.userRoleAssignments && typeof parsed.userRoleAssignments === 'object'
      ? parsed.userRoleAssignments
      : {};
    return { roles, permissions, userRoleAssignments };
  } catch {
    return fallback;
  }
}

export const RolesPermissionsSection: React.FC = () => {
  const { state, addSecurityLog, showToast, t } = useApp();

  const [storeData, setStoreData] = useState<StoredRolesState>(() => loadStoredRolesState());
  const [selectedRoleId, setSelectedRoleId] = useState<string>('admin');

  // Role Create / Edit modal state
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<RoleDef | null>(null);
  const [roleNameDraft, setRoleNameDraft] = useState('');
  const [roleDescDraft, setRoleDescDraft] = useState('');

  // Assign user modal state
  const [assignModalOpen, setAssignModalOpen] = useState(false);

  const selectedRole = useMemo(
    () => storeData.roles.find((r) => r.id === selectedRoleId) || storeData.roles[0],
    [storeData.roles, selectedRoleId]
  );

  const selectedPerms = useMemo(() => {
    const existing = storeData.permissions[selectedRole.id] || {};
    const merged: Record<string, ModulePerm> = {};
    for (const m of MODULES) {
      merged[m.id] = existing[m.id] ? { ...EMPTY_PERM, ...existing[m.id] } : { ...EMPTY_PERM };
    }
    if (selectedRole.isAdmin) {
      merged.settings = { ...FULL_PERM };
    }
    return merged;
  }, [storeData.permissions, selectedRole]);

  const [draftPerms, setDraftPerms] = useState<Record<string, ModulePerm>>(selectedPerms);

  useEffect(() => {
    setDraftPerms(selectedPerms);
  }, [selectedRole.id, selectedPerms]);

  const persistStore = (next: StoredRolesState) => {
    setStoreData(next);
    try {
      localStorage.setItem(ROLES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  };

  const getUserAssignedRoleId = (u: UserAccount): string => {
    const explicit = storeData.userRoleAssignments[u.id];
    if (explicit && storeData.roles.some((r) => r.id === explicit)) return explicit;
    if (u.role === 'owner') return 'admin';
    if (u.role === 'warehouse') return 'magasin';
    if (u.role === 'commercial') return 'vente';
    if (u.role === 'secretary') return 'comptable';
    return 'client';
  };

  const usersForRole = (roleId: string): UserAccount[] =>
    state.users.filter((u) => getUserAssignedRoleId(u) === roleId);

  const selectedRoleUsers = useMemo(
    () => usersForRole(selectedRole.id),
    [state.users, selectedRole.id, storeData.userRoleAssignments, storeData.roles]
  );

  const getLastAccess = (u: UserAccount): string => {
    const match = state.securityLogs.find(
      (l) => l.user && l.user.trim().toLowerCase() === u.name.trim().toLowerCase()
    );
    return match?.timestamp || '—';
  };

  const togglePerm = (moduleId: string, action: PermAction) => {
    if (selectedRole.isAdmin && moduleId === 'settings') {
      showToast(
        t(
          'Impossible de décocher Paramètres pour Admin',
          'لا يمكن إلغاء الإعدادات لدور Admin',
          'Cannot uncheck Settings for Admin'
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
    for (const m of MODULES) {
      next[m.id] = { ...FULL_PERM };
    }
    setDraftPerms(next);
  };

  const uncheckAll = () => {
    const next: Record<string, ModulePerm> = {};
    for (const m of MODULES) {
      if (selectedRole.isAdmin && m.id === 'settings') {
        next[m.id] = { ...FULL_PERM };
      } else {
        next[m.id] = { ...EMPTY_PERM };
      }
    }
    setDraftPerms(next);
  };

  const savePermissions = () => {
    const finalMap: Record<string, ModulePerm> = {};
    for (const m of MODULES) {
      finalMap[m.id] =
        selectedRole.isAdmin && m.id === 'settings'
          ? { ...FULL_PERM }
          : { ...(draftPerms[m.id] || EMPTY_PERM) };
    }
    const next: StoredRolesState = {
      ...storeData,
      permissions: {
        ...storeData.permissions,
        [selectedRole.id]: finalMap,
      },
    };
    persistStore(next);
    addSecurityLog('Rôles & Permissions', `Permissions enregistrées pour le rôle ${selectedRole.name}`);
    showToast(
      t(
        `Permissions enregistrées pour ${selectedRole.name}`,
        `تم حفظ صلاحيات الدور ${selectedRole.name}`,
        `Permissions saved for ${selectedRole.name}`
      ),
      'success'
    );
  };

  const openCreateRole = () => {
    setEditingRole(null);
    setRoleNameDraft('');
    setRoleDescDraft('');
    setRoleModalOpen(true);
  };

  const openEditRole = (role: RoleDef) => {
    setEditingRole(role);
    setRoleNameDraft(role.name);
    setRoleDescDraft(role.description);
    setRoleModalOpen(true);
  };

  const saveRoleModal = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = roleNameDraft.trim();
    if (!cleanName) return;

    if (editingRole) {
      const next: StoredRolesState = {
        ...storeData,
        roles: storeData.roles.map((r) =>
          r.id === editingRole.id
            ? { ...r, name: cleanName, description: roleDescDraft.trim() || r.description }
            : r
        ),
      };
      persistStore(next);
      showToast(t('Rôle modifié', 'تم تعديل الدور', 'Role updated'), 'success');
    } else {
      const newId = `role-${Date.now()}`;
      const newRole: RoleDef = {
        id: newId,
        name: cleanName,
        description: roleDescDraft.trim() || 'Rôle personnalisé.',
      };
      const next: StoredRolesState = {
        ...storeData,
        roles: [...storeData.roles, newRole],
        permissions: {
          ...storeData.permissions,
          [newId]: buildEmptyModuleMap(),
        },
      };
      persistStore(next);
      setSelectedRoleId(newId);
      showToast(t('Nouveau rôle créé', 'تم إنشاء دور جديد', 'New role created'), 'success');
    }
    setRoleModalOpen(false);
    setEditingRole(null);
  };

  const assignUserToSelectedRole = (user: UserAccount) => {
    const next: StoredRolesState = {
      ...storeData,
      userRoleAssignments: {
        ...storeData.userRoleAssignments,
        [user.id]: selectedRole.id,
      },
    };
    persistStore(next);
    addSecurityLog('Rôles & Permissions', `${user.name} affecté au rôle ${selectedRole.name}`);
    showToast(
      t(
        `${user.name} affecté au rôle ${selectedRole.name}`,
        `تم تعيين ${user.name} في دور ${selectedRole.name}`,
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
      {/* BLOC 1 : LES RÔLES */}
      <div className="bg-white rounded-[12px] border border-[#E2EAF4] shadow-[0_4px_16px_rgba(15,42,74,0.06)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[18px] font-bold text-[#0F2A4A]">
              {t('Rôles & Permissions', 'الأدوار والصلاحيات', 'Roles & Permissions')}
            </h2>
            <p className="text-[13px] text-[#5A6B7A]">
              {t(
                'Sélectionnez un rôle pour configurer ses droits d’accès par module.',
                'اختر دورًا لتعديل صلاحيات الوصول لكل وحدة.',
                'Select a role to configure its permissions by module.'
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

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {storeData.roles.map((r) => {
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
                    <span className="text-[15px] font-bold">{r.name}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums shrink-0 ${
                        active ? 'bg-[#FF7A00] text-white' : 'bg-[#F2F6FC] text-[#0F2A4A] border border-[#E2EAF4]'
                      }`}
                    >
                      {userCount}
                    </span>
                  </div>
                  <div className={`text-[12px] font-medium ${active ? 'text-white/80' : 'text-[#5A6B7A]'}`}>
                    {userCount} {t(userCount > 1 ? 'utilisateurs' : 'utilisateur', 'مستخدم', userCount > 1 ? 'users' : 'user')}
                  </div>
                  <p className={`text-[12px] leading-snug ${active ? 'text-white/85' : 'text-[#5A6B7A]'}`}>
                    {r.description}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    openEditRole(r);
                  }}
                  className={`h-8 px-3 rounded-[8px] border text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors w-full ${
                    active
                      ? 'bg-white text-[#0F2A4A] border-white hover:bg-[#F2F6FC]'
                      : 'bg-[#F2F6FC] text-[#0F2A4A] border-[#E2EAF4] hover:bg-[#E8F0FA]'
                  }`}
                >
                  <Pencil className="w-3.5 h-3.5 shrink-0" />
                  <span>{t('Modifier', 'تعديل', 'Edit')}</span>
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* BLOC 2 : TABLEAU DES PERMISSIONS */}
      <div className="bg-white rounded-[12px] border border-[#E2EAF4] shadow-[0_4px_16px_rgba(15,42,74,0.06)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[18px] font-bold text-[#0F2A4A]">
              {t(`Permissions pour le rôle : ${selectedRole.name}`, `صلاحيات الدور : ${selectedRole.name}`, `Permissions for role: ${selectedRole.name}`)}
            </h2>
            {selectedRole.id === 'client' && (
              <p className="text-[12px] font-semibold text-[#FF7A00]">
                {t('Le rôle Client voit uniquement ses propres commandes.', 'يرى العميل طلباته الخاصة فقط.', 'Client sees only their own orders.')}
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
              {MODULES.map((mod, idx) => {
                const rowPerm = draftPerms[mod.id] || EMPTY_PERM;
                const lockedRow = Boolean(selectedRole.isAdmin && mod.id === 'settings');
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
                            title={lockedRow ? 'Verrouillé pour Admin' : `${mod.label} : ${col.label}`}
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
            <span>{t(`Utilisateurs avec le rôle ${selectedRole.name}`, `المستخدمون بدور ${selectedRole.name}`, `Users with role ${selectedRole.name}`)}</span>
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
                <th className="py-2.5 px-4 text-start text-[12px] font-bold text-white">
                  {t('Email', 'البريد الإلكتروني', 'Email')}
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
                  <td colSpan={5} className="py-6 px-4 text-center text-[#5A6B7A]">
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

      {/* Create / Edit Role Modal */}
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
              <span className="text-[13px] font-medium text-[#475569]">{t('Nom du rôle', 'اسم الدور', 'Role name')}</span>
              <input
                required
                value={roleNameDraft}
                onChange={(e) => setRoleNameDraft(e.target.value)}
                className="w-full h-9 px-3 rounded-[8px] border border-[#E2EAF4] bg-white text-[13px] text-[#000000] focus:outline-none focus:border-[#0F2A4A]"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-[13px] font-medium text-[#475569]">{t('Description', 'الوصف', 'Description')}</span>
              <textarea
                rows={2}
                value={roleDescDraft}
                onChange={(e) => setRoleDescDraft(e.target.value)}
                className="w-full px-3 py-2 rounded-[8px] border border-[#E2EAF4] bg-white text-[13px] text-[#000000] focus:outline-none focus:border-[#0F2A4A]"
              />
            </label>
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
                {t(`Affecter au rôle ${selectedRole.name}`, `تعيين في دور ${selectedRole.name}`, `Assign to ${selectedRole.name}`)}
              </h3>
              <ModalCloseButton onClick={() => setAssignModalOpen(false)} label={t('Fermer', 'إغلاق', 'Close')} />
            </div>
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {state.users.map((u) => {
                const currentRoleId = getUserAssignedRoleId(u);
                const alreadyHere = currentRoleId === selectedRole.id;
                const currentRoleName = storeData.roles.find((r) => r.id === currentRoleId)?.name || '—';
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
                      <div className="text-[11px] text-[#5A6B7A] truncate">{u.email || u.phone || '—'} · {currentRoleName}</div>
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

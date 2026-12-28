import {
  PageId,
  PermissionMatrix,
  TaskPermissionKey,
  TaskPermissionsMap,
  UserAccount,
  UserRole,
} from '../types';

export interface RoleDefinition {
  role: UserRole;
  shortLabel: string;
  label: string;
  description: string;
  lockedOwner?: boolean;
}

export const ALL_ROLES: RoleDefinition[] = [
  {
    role: 'owner',
    shortLabel: 'Gérant',
    label: 'Propriétaire / Gérant',
    description: 'Accès total — choisit qui fait chaque tâche',
    lockedOwner: true,
  },
  {
    role: 'secretary',
    shortLabel: 'Secrétaire',
    label: 'Secrétaire / KATEBA',
    description: 'Tâches administratives selon choix du Gérant',
  },
  {
    role: 'commercial',
    shortLabel: 'Vendeur',
    label: 'Vendeur / Commercial',
    description: 'Ventes, clients et terrain selon choix du Gérant',
  },
  {
    role: 'warehouse',
    shortLabel: 'Magasinier',
    label: 'Magasinier',
    description: 'Dépôt et mouvements stock selon choix du Gérant',
  },
  {
    role: 'driver',
    shortLabel: 'Chauffeur',
    label: 'Chauffeur / Livreur',
    description: 'Tournées et livraisons selon choix du Gérant',
  },
  {
    role: 'worker',
    shortLabel: 'Ouvrier',
    label: 'Gardien / Ouvrier',
    description: 'Tâches assignées par le Gérant',
  },
];

export interface TaskDefinition {
  key: TaskPermissionKey;
  label: string;
  arLabel: string;
  enLabel: string;
  description: string;
  arDescription: string;
  enDescription: string;
  sensitive?: boolean;
  pages: PageId[];
  legacyPermKey?: keyof PermissionMatrix;
}

export const TASK_DEFINITIONS: TaskDefinition[] = [
  {
    key: 'attendance',
    label: 'Présence / Absence',
    arLabel: 'الحضور والغياب',
    enLabel: 'Attendance',
    description: 'Pointer Présent / Absent / Congé chaque matin (sans voir les salaires)',
    arDescription: 'تسجيل الحاضر والغائب كل صباح بدون رؤية الرواتب',
    enDescription: 'Mark staff Present / Absent / Leave daily (no salary access)',
    pages: ['attendance'],
  },
  {
    key: 'stock_io',
    label: 'Stock Entrée / Sortie',
    arLabel: 'دخول وخروج المخزون',
    enLabel: 'Stock In / Out',
    description: 'Enregistrer les entrées et sorties magasin / dépôt',
    arDescription: 'تسجيل عمليات دخول وخروج السلع في المخزن والمتجر',
    enDescription: 'Record shop and warehouse stock movements',
    pages: ['stock'],
    legacyPermKey: 'stock',
  },
  {
    key: 'sales_caisse',
    label: 'Caisse / Vente',
    arLabel: 'الصندوق والمبيعات',
    enLabel: 'Sales / Cash Register',
    description: 'Effectuer des ventes rapides, encaissements et clôture caisse',
    arDescription: 'إجراء المبيعات السريعة وتحصيل الأموال وإغلاق الصندوق',
    enDescription: 'Quick sales, payments and register closing',
    pages: ['sales', 'caisse'],
    legacyPermKey: 'money',
  },
  {
    key: 'clients',
    label: 'Clients',
    arLabel: 'العملاء',
    enLabel: 'Clients',
    description: 'Voir, ajouter et modifier les fiches clients (sans supprimer)',
    arDescription: 'عرض وإضافة وتعديل ملفات العملاء بدون الحذف',
    enDescription: 'View, add and edit client profiles (no delete)',
    pages: ['clients'],
    legacyPermKey: 'clients',
  },
  {
    key: 'orders',
    label: 'Commandes Site 1',
    arLabel: 'طلبات الموقع 1',
    enLabel: 'Website Orders',
    description: 'Consulter et traiter les commandes reçues',
    arDescription: 'عرض ومعالجة الطلبات الواردة',
    enDescription: 'View and process incoming orders',
    pages: ['orders'],
    legacyPermKey: 'orders',
  },
  {
    key: 'products_view',
    label: 'Produits (Catalogue)',
    arLabel: 'المنتجات (الكتالوج)',
    enLabel: 'Products (Catalog)',
    description: 'Consulter les produits et niveaux de stock',
    arDescription: 'الاطلاع على المنتجات ومستويات المخزون',
    enDescription: 'View product catalog and stock levels',
    pages: ['products'],
    legacyPermKey: 'products',
  },
  {
    key: 'delivery',
    label: 'Livraisons',
    arLabel: 'التوصيل',
    enLabel: 'Deliveries',
    description: 'Suivre et valider les bons de livraison',
    arDescription: 'تتبع وتأكيد عمليات التوصيل',
    enDescription: 'Track and confirm deliveries',
    pages: ['delivery'],
  },
  {
    key: 'documents',
    label: 'Documents / Factures',
    arLabel: 'المستندات والفواتير',
    enLabel: 'Documents / Invoices',
    description: 'Créer devis, BL, factures, retours et impressions',
    arDescription: 'إنشاء الفواتير وعروض الأسعار والمرتجعات والطباعة',
    enDescription: 'Create quotes, delivery notes, invoices, returns and print',
    pages: ['documents', 'returns', 'printing'],
  },
  {
    key: 'salary',
    label: 'Paie / Salaires',
    arLabel: 'الرواتب والأجور',
    enLabel: 'Payroll / Salaries',
    description: 'Voir les salaires, avances, primes et payer les employés',
    arDescription: 'رؤية الرواتب والسلف والمكافآت ودفع أجور الموظفين',
    enDescription: 'View salaries, advances, bonuses and pay staff',
    sensitive: true,
    pages: ['workers'],
    legacyPermKey: 'salary',
  },
  {
    key: 'delete_records',
    label: 'Supprimer Produit / Client',
    arLabel: 'حذف منتج / عميل',
    enLabel: 'Delete Product / Client',
    description: 'Autoriser la suppression définitive de produits ou clients',
    arDescription: 'السماح بالحذف النهائي للمنتجات أو العملاء',
    enDescription: 'Allow permanent deletion of products or clients',
    sensitive: true,
    pages: [],
  },
  {
    key: 'edit_prices',
    label: 'Modifier Prix',
    arLabel: 'تعديل الأسعار',
    enLabel: 'Edit Prices',
    description: 'Changer les prix de vente ou d’achat des produits',
    arDescription: 'تغيير أسعار البيع أو الشراء للمنتجات',
    enDescription: 'Modify product sale or purchase prices',
    sensitive: true,
    pages: ['price-review'],
  },
];

export const DEFAULT_TASK_PERMISSIONS: TaskPermissionsMap = {
  attendance: ['owner'],
  stock_io: ['owner'],
  sales_caisse: ['owner'],
  clients: ['owner'],
  orders: ['owner'],
  products_view: ['owner'],
  delivery: ['owner'],
  documents: ['owner'],
  salary: ['owner'],
  delete_records: ['owner'],
  edit_prices: ['owner'],
};

const VALID_ROLES = new Set<UserRole>(ALL_ROLES.map((r) => r.role));

export function normalizeTaskPermissions(
  raw?: Partial<Record<TaskPermissionKey, unknown>> | null
): TaskPermissionsMap {
  const result = {} as TaskPermissionsMap;
  for (const def of TASK_DEFINITIONS) {
    const entry = raw?.[def.key];
    const clean = new Set<UserRole>(['owner']);
    if (Array.isArray(entry)) {
      for (const item of entry) {
        if (typeof item === 'string' && VALID_ROLES.has(item as UserRole)) {
          clean.add(item as UserRole);
        }
      }
    }
    result[def.key] = Array.from(clean);
  }
  return result;
}

export function hasTaskPermission(
  user: UserAccount | null | undefined,
  taskPermissions: TaskPermissionsMap | undefined,
  task: TaskPermissionKey
): boolean {
  if (!user || user.blocked) return false;
  if (user.role === 'owner') return true;
  if (!taskPermissions) return false;
  return Boolean(taskPermissions[task]?.includes(user.role));
}

export function getRoleShortTitle(role: UserRole): string {
  return ALL_ROLES.find((r) => r.role === role)?.shortLabel || role;
}

export function getTaskDef(key: TaskPermissionKey): TaskDefinition {
  return TASK_DEFINITIONS.find((t) => t.key === key) || TASK_DEFINITIONS[0];
}

export function getAssignedTasksForRole(
  role: UserRole,
  taskPermissions: TaskPermissionsMap
): TaskDefinition[] {
  if (role === 'owner') return TASK_DEFINITIONS;
  return TASK_DEFINITIONS.filter((t) => taskPermissions[t.key]?.includes(role));
}

export function getLegacyMatrixForRole(
  role: UserRole,
  taskPermissions: TaskPermissionsMap
): PermissionMatrix {
  if (role === 'owner') {
    return {
      dashboard: true,
      products: true,
      stock: true,
      orders: true,
      clients: true,
      money: true,
      salary: true,
      settings: true,
    };
  }
  return {
    dashboard: false,
    products: Boolean(taskPermissions.products_view?.includes(role)),
    stock: Boolean(taskPermissions.stock_io?.includes(role)),
    orders: Boolean(taskPermissions.orders?.includes(role)),
    clients: Boolean(taskPermissions.clients?.includes(role)),
    money: Boolean(taskPermissions.sales_caisse?.includes(role)),
    salary: Boolean(taskPermissions.salary?.includes(role)),
    settings: false,
  };
}

export function canRoleAccessPageWithTasks(
  user: UserAccount | null,
  page: PageId,
  taskPermissions: TaskPermissionsMap
): boolean {
  if (!user || user.blocked) return false;
  if (user.role === 'owner') return true;

  // Owner-only management pages
  if (
    page === 'settings' ||
    page === 'company' ||
    page === 'advice' ||
    page === 'growth-2027' ||
    page === 'backup' ||
    page === 'dashboard' ||
    page === 'expenses' ||
    page === 'debts' ||
    page === 'reports' ||
    page === 'contracts' ||
    page === 'offers' ||
    page === 'targets' ||
    page === 'suppliers' ||
    page === 'distributors' ||
    page === 'security'
  ) {
    return false;
  }

  switch (page) {
    case 'attendance':
      return hasTaskPermission(user, taskPermissions, 'attendance');
    case 'stock':
      return hasTaskPermission(user, taskPermissions, 'stock_io');
    case 'sales':
    case 'caisse':
      return hasTaskPermission(user, taskPermissions, 'sales_caisse');
    case 'clients':
      return hasTaskPermission(user, taskPermissions, 'clients');
    case 'orders':
      return hasTaskPermission(user, taskPermissions, 'orders');
    case 'products':
      return hasTaskPermission(user, taskPermissions, 'products_view');
    case 'delivery':
      return hasTaskPermission(user, taskPermissions, 'delivery');
    case 'documents':
    case 'returns':
    case 'printing':
      return hasTaskPermission(user, taskPermissions, 'documents');
    case 'workers':
      return hasTaskPermission(user, taskPermissions, 'salary');
    case 'price-review':
      return hasTaskPermission(user, taskPermissions, 'edit_prices');
    case 'notifications':
    case 'notes':
      return true;
    default:
      return false;
  }
}

export const LANDING_PRIORITY: PageId[] = [
  'attendance',
  'sales',
  'stock',
  'clients',
  'orders',
  'products',
  'delivery',
  'documents',
  'workers',
  'price-review',
  'caisse',
  'returns',
  'printing',
];

export function getFirstTaskPage(
  user: UserAccount | null,
  taskPermissions: TaskPermissionsMap
): PageId | null {
  if (!user) return null;
  if (user.role === 'owner') return 'dashboard';
  for (const page of LANDING_PRIORITY) {
    if (canRoleAccessPageWithTasks(user, page, taskPermissions)) {
      return page;
    }
  }
  return null;
}

export function formatShortTime(date: Date = new Date()): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function buildActorLabel(user: UserAccount | null): string {
  if (!user) return 'Utilisateur';
  const roleShort = getRoleShortTitle(user.role);
  if (user.name.toLowerCase().includes(roleShort.toLowerCase())) {
    return user.name;
  }
  return `${roleShort} ${user.name}`;
}

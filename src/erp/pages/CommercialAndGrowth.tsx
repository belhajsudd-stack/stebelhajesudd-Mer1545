import React, { useEffect, useRef, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import {
  Truck,
  MapPin,
  Clock,
  Tag,
  Trophy,
  Download,
  Printer,
  RefreshCw,
  AlertTriangle,
  FileText,
} from 'lucide-react';
import { useApp } from '../store';
import { DeliveryStatus } from '../types';
import { formatMAD, nowTimestamp } from '../components/Brand';
import { formatDocNumberDisplay } from '../utils/docCounters';
import { translateTerm } from '../i18n';
import { DeliveryView } from '../components/DeliveryView';
import { ContractsView } from '../components/ContractsView';
import { OffersView } from '../components/OffersView';
import { TargetsView } from '../components/TargetsView';
import { ReportsView } from '../components/ReportsView';
import { PriceReviewView } from '../components/PriceReviewView';

/* ---------------- 15. DELIVERY & ZONES (Driver = Today Only, Zero Prices) ---------------- */
export const DeliveryPage: React.FC = () => <DeliveryView />;

/* ---------------- 16. CONTRACTS ---------------- */
export const ContractsPage: React.FC = () => <ContractsView />;

/* ---------------- 17. OFFERS ---------------- */
export const OffersPage: React.FC = () => <OffersView />;

/* ---------------- 18. TARGETS ---------------- */
export const TargetsPage: React.FC = () => <TargetsView />;

/* ---------------- 19. REPORTS ---------------- */
export const ReportsPage: React.FC = () => <ReportsView />;

/* ---------------- 20. PRICE REVIEW ---------------- */
export const PriceReviewPage: React.FC = () => <PriceReviewView />;

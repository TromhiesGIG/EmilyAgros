// src/screens/promotions/MyPromotionsScreen.tsx

import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useFocusEffect } from '@react-navigation/native';
import { ArrowLeft, Eye, TrendingUp, Search, LayoutDashboard, Package, Clock, CheckCircle2, XCircle } from 'lucide-react-native';
import { PromotionsStackParamList } from '../../navigation/types';
import { getMyPromotions } from '../../services/promotionService';
import { SellerPromotionSummary, PLAN_DURATION_LABELS } from '../../types/promotions';
import { useAuth } from '../../providers/AuthProvider';

type Props = {
  navigation: NativeStackNavigationProp<PromotionsStackParamList, 'MyPromotions'>;
};

const GREEN = '#008102';
const GRAY  = '#6B7280';

type Tab = 'active' | 'pending' | 'expired';

const TYPE_ICONS: Record<string, React.ReactNode> = {
  carousel:  <LayoutDashboard size={16} color="#E65100" />,
  trending:  <TrendingUp size={16} color={GREEN} />,
  search_ad: <Search size={16} color="#1565C0" />,
  bundle:    <Package size={16} color="#6D28D9" />,
};

const TYPE_LABELS: Record<string, string> = {
  carousel:  'Carousel',
  trending:  'Trending',
  search_ad: 'Search Ads',
  bundle:    'Bundle',
};

const STATUS_CONFIG: Record<string, { label: string; color: string; bg: string }> = {
  active:    { label: 'Active',    color: GREEN,     bg: '#D1FAE5' },
  pending:   { label: 'Pending',   color: '#D97706', bg: '#FEF3C7' },
  expired:   { label: 'Expired',   color: '#6B7280', bg: '#F3F4F6' },
  rejected:  { label: 'Rejected',  color: '#DC2626', bg: '#FEE2E2' },
  cancelled: { label: 'Cancelled', color: '#6B7280', bg: '#F3F4F6' },
};

export const MyPromotionsScreen: React.FC<Props> = ({ navigation }) => {
  const { user } = useAuth();
  const [promotions, setPromotions] = useState<SellerPromotionSummary[]>([]);
  const [loading, setLoading]       = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab]   = useState<Tab>('active');

  const fetchPromotions = async (isRefresh = false) => {
    if (!user) return;
    if (isRefresh) setRefreshing(true); else setLoading(true);
    try {
      const data = await getMyPromotions(user.id);
      setPromotions(data);
    } catch (err) {
      console.error('MyPromotions fetch error:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(useCallback(() => { fetchPromotions(); }, [user]));

  const filtered = promotions.filter((p) => {
    if (activeTab === 'active')  return p.status === 'active';
    if (activeTab === 'pending') return p.status === 'pending';
    if (activeTab === 'expired') return ['expired', 'rejected', 'cancelled'].includes(p.status);
    return false;
  });

  const counts = {
    active:  promotions.filter((p) => p.status === 'active').length,
    pending: promotions.filter((p) => p.status === 'pending').length,
    expired: promotions.filter((p) => ['expired', 'rejected', 'cancelled'].includes(p.status)).length,
  };

  const formatDate = (iso: string | null) => {
    if (!iso) return '—';
    return new Date(iso).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' });
  };

    const daysLeft = (iso: string | null): number => {
    if (!iso) return 0;
    return Math.max(0, Math.floor((new Date(iso).getTime() - Date.now()) / (1000 * 60 * 60 * 24)));
  };

  const formatDateShort = (iso: string | null): string => {
    if (!iso) return '';
    return new Date(iso).toLocaleDateString('en-NG', { day: 'numeric', month: 'short' });
  };

  const getTypeLabel = (item: SellerPromotionSummary): string => {
    const base = TYPE_LABELS[item.promotion_type] ?? item.promotion_type;
    if (Number(item.amount_paid) === 0 && item.bundle_name) {
      const plan = item.bundle_name
        .replace(/_/g, ' ')
        .replace(/\b\w/g, (c: string) => c.toUpperCase());
      return `${base} (${plan})`;
    }
    return base;
  };

  const renderPromotion = ({ item, index }: { item: SellerPromotionSummary; index: number }) => {
    const days        = daysLeft(item.expires_at);
    const isExpiring  = days <= 3 && item.status === 'active';
    const isPaid      = Number(item.amount_paid) > 0;
    const isLast      = index === filtered.length - 1;

    return (
      <View style={[styles.row, !isLast && styles.rowBorder]}>
        {item.product_image ? (
          <Image source={{ uri: item.product_image }} style={styles.productImage} resizeMode="cover" />
        ) : (
          <View style={[styles.productImage, styles.productImagePlaceholder]} />
        )}
        <View style={styles.rowRight}>
          <Text style={styles.productName} numberOfLines={1}>{item.product_title ?? 'Product'}</Text>
          <View style={styles.badgeRow}>
            <View style={styles.typeBadge}>
              <Text style={styles.typeBadgeText}>{getTypeLabel(item)}</Text>
            </View>
            {isPaid && (
              <Text style={styles.paidLabel}>₦{Number(item.amount_paid).toLocaleString()}</Text>
            )}
          </View>
          {item.status === 'active' && item.expires_at && (
            <Text style={styles.dateText}>
              Ends {formatDateShort(item.expires_at)}{' '}
              <Text style={{ color: isExpiring ? '#D97706' : GREEN }}>
                · {days} day{days !== 1 ? 's' : ''} left
              </Text>
            </Text>
          )}
          {['expired', 'rejected', 'cancelled'].includes(item.status) && item.expires_at && (
            <Text style={styles.dateText}>
              Ended {formatDateShort(item.expires_at)}
            </Text>
          )}
          {item.status === 'pending' && (
            <Text style={[styles.dateText, { color: '#D97706' }]}>Under review</Text>
          )}
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safe}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <ArrowLeft size={22} color="#1A1A1A" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>My Promotions</Text>
        <TouchableOpacity
          style={styles.boostBtn}
          onPress={() => navigation.navigate('PromotionType', {})}
        >
          <Text style={styles.boostBtnText}>+ Boost</Text>
        </TouchableOpacity>
      </View>

      {/* Tabs */}
      <View style={styles.tabs}>
        {(['active', 'pending', 'expired'] as Tab[]).map((tab) => (
          <TouchableOpacity
            key={tab}
            style={[styles.tab, activeTab === tab && styles.tabActive]}
            onPress={() => setActiveTab(tab)}
          >
            <Text style={[styles.tabText, activeTab === tab && styles.tabTextActive]}>
              {tab.charAt(0).toUpperCase() + tab.slice(1)}
              {counts[tab] > 0 ? ` (${counts[tab]})` : ''}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={GREEN} />
        </View>
      ) : filtered.length === 0 ? (
        <View style={styles.center}>
          <Text style={styles.emptyText}>No {activeTab} promotions</Text>
          {activeTab === 'active' && (
            <TouchableOpacity
              style={styles.emptyBtn}
              onPress={() => navigation.navigate('PromotionType', {})}
            >
              <Text style={styles.emptyBtnText}>Boost an Ad</Text>
            </TouchableOpacity>
          )}
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          renderItem={renderPromotion}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => fetchPromotions(true)}
              tintColor={GREEN}
            />
          }
        />
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe:           { flex: 1, backgroundColor: '#FFFFFF' },
  header:         { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  backBtn:        { width: 38, height: 38, justifyContent: 'center' },
  headerTitle:    { fontSize: 17, fontWeight: '700', color: '#1A1A1A' },
  boostBtn:       { backgroundColor: GREEN, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
  boostBtnText:   { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  tabs:           { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  tab:            { flex: 1, paddingVertical: 12, alignItems: 'center' },
  tabActive:      { borderBottomWidth: 2, borderBottomColor: GREEN },
  tabText:        { fontSize: 13, color: GRAY, fontWeight: '500' },
  tabTextActive:  { color: GREEN, fontWeight: '700' },
  row:                     { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, paddingHorizontal: 16 },
  rowBorder:               { borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  productImage:            { width: 72, height: 72, borderRadius: 8, marginRight: 12, flexShrink: 0 },
  productImagePlaceholder: { backgroundColor: '#F3F4F6' },
  rowRight:                { flex: 1 },
  productName:             { fontSize: 15, fontWeight: '600', color: '#111827', marginBottom: 6 },
  badgeRow:                { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  typeBadge:               { backgroundColor: '#F3F4F6', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 6 },
  typeBadgeText:           { fontSize: 12, fontWeight: '600', color: '#374151' },
  paidLabel:               { fontSize: 12, color: GRAY },
  dateText:                { fontSize: 13, color: GRAY },
  center:         { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 32 },
  emptyText:      { fontSize: 15, color: GRAY, textAlign: 'center', marginBottom: 16 },
  emptyBtn:       { backgroundColor: GREEN, borderRadius: 10, paddingHorizontal: 24, paddingVertical: 12 },
  emptyBtnText:   { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  list:           { padding: 16, gap: 12 },
  card:           { backgroundColor: '#FFFFFF', borderRadius: 14, borderWidth: 1, borderColor: '#E5E7EB', padding: 14 },
  cardTopRow:     { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  typeRow:        { flexDirection: 'row', alignItems: 'center', gap: 6 },
  typeLabel:      { fontSize: 13, fontWeight: '700', color: '#1A1A1A' },
  bundleLabel:    { fontSize: 11, color: GRAY, textTransform: 'capitalize' },
  statusBadge:    { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20 },
  statusText:     { fontSize: 11, fontWeight: '700' },
  durationText:   { fontSize: 12, color: GRAY, marginBottom: 10 },
  datesRow:       { flexDirection: 'row', gap: 8, marginBottom: 10 },
  dateCol:        { flex: 1 },
  dateLabel:      { fontSize: 10, color: GRAY, fontWeight: '600', textTransform: 'uppercase', marginBottom: 2 },
  dateValue:      { fontSize: 12, color: '#374151', fontWeight: '500' },
  viewsRow:       { flexDirection: 'row', alignItems: 'center', gap: 5, paddingTop: 8, borderTopWidth: 1, borderTopColor: '#F3F4F6' },
  viewsText:      { fontSize: 12, color: GRAY },
  renewBtn:       { marginTop: 10, borderWidth: 1.5, borderColor: GREEN, borderRadius: 8, paddingVertical: 8, alignItems: 'center' },
  renewBtnText:   { color: GREEN, fontWeight: '700', fontSize: 13 },
});
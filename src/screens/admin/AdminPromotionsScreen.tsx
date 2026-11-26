// src/screens/admin/AdminPromotionsScreen.tsx

import React, { useCallback, useState } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity,
  ActivityIndicator, RefreshControl, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Plus } from 'lucide-react-native';
import { supabase } from '../../services/supabase';

const GREEN = '#008102';
const GRAY  = '#6B7280';

type ViewMode   = 'boosts' | 'subscriptions';
type FilterTab  = 'all' | 'active' | 'pending' | 'expired';

const STATUS_CONFIG: Record<string, { label: string; color: string; bg: string }> = {
  active:    { label: 'Active',    color: GREEN,     bg: '#D1FAE5' },
  pending:   { label: 'Pending',   color: '#D97706', bg: '#FEF3C7' },
  expired:   { label: 'Expired',   color: GRAY,      bg: '#F3F4F6' },
  ended:     { label: 'Ended',     color: GRAY,      bg: '#F3F4F6' },
  rejected:  { label: 'Rejected',  color: '#DC2626', bg: '#FEE2E2' },
  cancelled: { label: 'Cancelled', color: GRAY,      bg: '#F3F4F6' },
};

const TYPE_LABELS: Record<string, string> = {
  carousel:  'Carousel',
  trending:  'Trending',
  search_ad: 'Search Ads',
  bundle:    'Bundle',
};

const PLAN_LABELS: Record<string, string> = {
  starter:       'Starter',
  grower:        'Grower',
  agri_pro:      'Agri Pro',
  market_leader: 'Market Leader',
};

const DURATION_LABELS: Record<string, string> = {
  '1_week': '1 Week', '1_month': '1 Month', '3_months': '3 Months',
};

export const AdminPromotionsScreen = ({ navigation }: any) => {
  const [viewMode, setViewMode]     = useState<ViewMode>('boosts');
  const [promotions, setPromotions] = useState<any[]>([]);
  const [subscriptions, setSubscriptions] = useState<any[]>([]);
  const [loading, setLoading]       = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab]               = useState<FilterTab>('active');

  useFocusEffect(useCallback(() => {
    fetchAll();
  }, []));

  const fetchAll = async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true); else setLoading(true);
    try {
      await Promise.all([fetchPromotions(), fetchSubscriptions()]);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const fetchPromotions = async () => {
    const { data: promoData, error } = await supabase
      .from('promotions')
      .select('*')
      .order('created_at', { ascending: false });

    if (error || !promoData) return;

    const productIds = [...new Set(promoData.map((p: any) => p.product_id).filter(Boolean))];
    const sellerIds  = [...new Set(promoData.map((p: any) => p.seller_id))];

    const [productsRes, sellersRes] = await Promise.all([
      supabase.from('products').select('id, title, price').in('id', productIds),
      supabase.from('profiles').select('id, full_name').in('id', sellerIds),
    ]);

    const productMap: Record<string, any> = {};
    (productsRes.data ?? []).forEach((p: any) => { productMap[p.id] = p; });

    const sellerMap: Record<string, any> = {};
    (sellersRes.data ?? []).forEach((s: any) => { sellerMap[s.id] = s; });

    setPromotions(promoData.map((p: any) => ({
      ...p,
      product: productMap[p.product_id] ?? null,
      seller:  sellerMap[p.seller_id] ?? null,
    })));
  };

  const fetchSubscriptions = async () => {
    const { data: subData, error } = await supabase
      .from('subscriptions')
      .select('*')
      .order('created_at', { ascending: false });

    if (error || !subData) return;

    const userIds = [...new Set(subData.map((s: any) => s.user_id))];

    const { data: profiles } = await supabase
      .from('profiles')
      .select('id, full_name, phone_number')
      .in('id', userIds);

    const profileMap: Record<string, any> = {};
    (profiles ?? []).forEach((p: any) => { profileMap[p.id] = p; });

    setSubscriptions(subData.map((s: any) => ({
      ...s,
      profile: profileMap[s.user_id] ?? null,
    })));
  };

  // ── Promotions actions ───────────────────────────────────────────────────

  const handleExpire = (item: any) => {
    Alert.alert(
      'Expire Promotion',
      `Expire ${item.seller?.full_name}'s ${TYPE_LABELS[item.promotion_type] ?? item.promotion_type} promotion?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Expire',
          style: 'destructive',
          onPress: async () => {
            try {
              await supabase
                .from('promotions')
                .update({ status: 'expired', updated_at: new Date().toISOString() })
                .eq('id', item.id);

              if (item.promotion_type === 'carousel' || item.promotion_type === 'bundle') {
                await supabase
                  .from('carousel_slots')
                  .update({
                    slot_type: 'empty', is_available: true,
                    promotion_id: null, product_id: null,
                    seller_id: null, expires_at: null,
                  })
                  .eq('promotion_id', item.id);
              }

              await fetchAll();
              Alert.alert('Done', 'Promotion expired.');
            } catch (e: any) {
              Alert.alert('Error', e.message ?? 'Something went wrong.');
            }
          },
        },
      ]
    );
  };

  const handleActivate = (item: any) => {
    Alert.alert(
      'Activate Promotion',
      `Activate ${item.seller?.full_name}'s ${TYPE_LABELS[item.promotion_type] ?? item.promotion_type}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Activate',
          onPress: async () => {
            try {
              const now        = new Date();
              const daysMap: Record<string, number> = { '1_week': 7, '1_month': 30, '3_months': 90 };
              const expiresAt  = new Date(now);
              expiresAt.setDate(expiresAt.getDate() + (daysMap[item.plan_duration] ?? 30));

              await supabase
                .from('promotions')
                .update({ status: 'active', starts_at: now.toISOString(), expires_at: expiresAt.toISOString() })
                .eq('id', item.id);

              await fetchAll();
              Alert.alert('Activated!', 'Promotion is now live.');
            } catch (e: any) {
              Alert.alert('Error', e.message ?? 'Something went wrong.');
            }
          },
        },
      ]
    );
  };

  // ── Subscription actions ─────────────────────────────────────────────────

  const handleExpireSubscription = (item: any) => {
    Alert.alert(
      'Expire Subscription',
      `Expire ${item.profile?.full_name}'s ${PLAN_LABELS[item.plan_name] ?? item.plan_name} plan? Their plan will end immediately.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Expire',
          style: 'destructive',
          onPress: async () => {
            try {
              const now = new Date().toISOString();

              await supabase
                .from('subscriptions')
                .update({ status: 'ended', ends_at: now })
                .eq('id', item.id);

              await supabase
                .from('profiles')
                .update({
                  active_plan_id:          'free',
                  subscription_expires_at: now,
                  auto_renewal:            false,
                })
                .eq('id', item.user_id);

              // Expire their bundle credits
              await supabase
                .from('bundle_credits')
                .update({ expires_at: now })
                .eq('seller_id', item.user_id)
                .gt('expires_at', now);

              // Expire all active promotions from subscription credits
              await supabase
                .from('promotions')
                .update({ status: 'expired', expires_at: now })
                .eq('seller_id', item.user_id)
                .eq('status', 'active')
                .eq('amount_paid', 0);

              await fetchAll();
              Alert.alert('Done', 'Subscription expired.');
            } catch (e: any) {
              Alert.alert('Error', e.message ?? 'Something went wrong.');
            }
          },
        },
      ]
    );
  };

  // ── Filter logic ─────────────────────────────────────────────────────────

  const filteredPromotions = promotions.filter(p => {
    if (tab === 'all')     return true;
    if (tab === 'active')  return p.status === 'active';
    if (tab === 'pending') return p.status === 'pending';
    return ['expired', 'rejected', 'cancelled'].includes(p.status);
  });

  const filteredSubscriptions = subscriptions.filter(s => {
    if (tab === 'all')    return true;
    if (tab === 'active') return s.status === 'active';
    if (tab === 'expired') return s.status === 'ended';
    return false;
  });

  const promotionCounts = {
    all:     promotions.length,
    active:  promotions.filter(p => p.status === 'active').length,
    pending: promotions.filter(p => p.status === 'pending').length,
    expired: promotions.filter(p => ['expired', 'rejected', 'cancelled'].includes(p.status)).length,
  };

  const subscriptionCounts = {
    all:     subscriptions.length,
    active:  subscriptions.filter(s => s.status === 'active').length,
    pending: 0,
    expired: subscriptions.filter(s => s.status === 'ended').length,
  };

  const counts = viewMode === 'boosts' ? promotionCounts : subscriptionCounts;

  const formatDate = (iso: string | null) =>
    iso ? new Date(iso).toLocaleDateString('en-NG', {
      day: 'numeric', month: 'short', year: 'numeric',
    }) : 'N/A';

  // ── Render subscription card ─────────────────────────────────────────────

  const renderSubscription = ({ item }: { item: any }) => {
    const cfg = STATUS_CONFIG[item.status] ?? STATUS_CONFIG.expired;
    return (
      <View style={styles.card}>
        <View style={styles.cardTop}>
          <Text style={styles.typeText}>
            {PLAN_LABELS[item.plan_name] ?? item.plan_name} Plan
          </Text>
          <View style={[styles.statusBadge, { backgroundColor: cfg.bg }]}>
            <Text style={[styles.statusText, { color: cfg.color }]}>{cfg.label}</Text>
          </View>
        </View>
        <Text style={styles.sellerName}>
          {item.profile?.full_name ?? 'Unknown user'}
        </Text>
        {item.profile?.phone_number && (
          <Text style={styles.metaText}>{item.profile.phone_number}</Text>
        )}
        <View style={styles.cardMid}>
          <Text style={styles.metaText}>
            Started {formatDate(item.starts_at)}
          </Text>
          <Text style={styles.metaText}>
            Ends {formatDate(item.ends_at)}
          </Text>
        </View>
        <View style={styles.cardMid}>
          <Text style={styles.metaText}>
            Auto-renew {item.auto_renew ? 'ON' : 'OFF'}
          </Text>
          {item.scheduled_plan_name && (
            <Text style={styles.metaText}>
              Switching to {PLAN_LABELS[item.scheduled_plan_name] ?? item.scheduled_plan_name}
            </Text>
          )}
        </View>
        {item.status === 'active' && (
          <View style={styles.actionRow}>
            <TouchableOpacity
              style={styles.expireBtn}
              onPress={() => handleExpireSubscription(item)}
            >
              <Text style={styles.expireBtnText}>Expire Now</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    );
  };

  // ── Render promotion card ────────────────────────────────────────────────

  const renderPromotion = ({ item }: { item: any }) => {
    const cfg = STATUS_CONFIG[item.status] ?? STATUS_CONFIG.expired;
    return (
      <View style={styles.card}>
        <View style={styles.cardTop}>
          <Text style={styles.typeText}>
            {TYPE_LABELS[item.promotion_type] ?? item.promotion_type}
            {item.bundle_name ? ` (${item.bundle_name.replace(/_/g, ' ')})` : ''}
          </Text>
          <View style={[styles.statusBadge, { backgroundColor: cfg.bg }]}>
            <Text style={[styles.statusText, { color: cfg.color }]}>{cfg.label}</Text>
          </View>
        </View>
        <Text style={styles.productTitle} numberOfLines={1}>
          {item.product?.title ?? 'No product'}
        </Text>
        <Text style={styles.sellerName}>
          {item.seller?.full_name ?? 'Unknown seller'}
        </Text>
        <View style={styles.cardMid}>
          <Text style={styles.metaText}>
            {DURATION_LABELS[item.plan_duration] ?? item.plan_duration} · ₦{Number(item.amount_paid).toLocaleString()}
          </Text>
          <Text style={styles.metaText}>Expires {formatDate(item.expires_at)}</Text>
        </View>
        <View style={styles.actionRow}>
          {item.status === 'active' && (
            <TouchableOpacity style={styles.expireBtn} onPress={() => handleExpire(item)}>
              <Text style={styles.expireBtnText}>Expire Now</Text>
            </TouchableOpacity>
          )}
          {item.status === 'pending' && (
            <TouchableOpacity style={styles.activateBtn} onPress={() => handleActivate(item)}>
              <Text style={styles.activateBtnText}>Activate</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Promotions</Text>
        <TouchableOpacity
          style={styles.addBtn}
          onPress={() => navigation.navigate('AdminMarketLeader')}
        >
          <Plus size={18} color="#FFFFFF" />
          <Text style={styles.addBtnText}>Market Leader</Text>
        </TouchableOpacity>
      </View>

      {/* Switch */}
      <View style={styles.switchRow}>
        <TouchableOpacity
          style={[styles.switchBtn, viewMode === 'boosts' && styles.switchBtnActive]}
          onPress={() => { setViewMode('boosts'); setTab('active'); }}
        >
          <Text style={[styles.switchBtnText, viewMode === 'boosts' && styles.switchBtnTextActive]}>
            Boosts
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.switchBtn, viewMode === 'subscriptions' && styles.switchBtnActive]}
          onPress={() => { setViewMode('subscriptions'); setTab('active'); }}
        >
          <Text style={[styles.switchBtnText, viewMode === 'subscriptions' && styles.switchBtnTextActive]}>
            Subscriptions
          </Text>
        </TouchableOpacity>
      </View>

      {/* Filter tabs */}
      <View style={styles.tabs}>
        {(['all', 'active', 'pending', 'expired'] as FilterTab[]).map(t => {
          if (viewMode === 'subscriptions' && t === 'pending') return null;
          return (
            <TouchableOpacity
              key={t}
              style={[styles.tab, tab === t && styles.tabActive]}
              onPress={() => setTab(t)}
            >
              <Text style={[styles.tabText, tab === t && styles.tabTextActive]}>
                {t.charAt(0).toUpperCase() + t.slice(1)} ({counts[t]})
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={GREEN} style={{ marginTop: 60 }} />
      ) : (
        <FlatList
          data={viewMode === 'boosts' ? filteredPromotions : filteredSubscriptions}
          keyExtractor={item => item.id}
          contentContainerStyle={{ padding: 16 }}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => fetchAll(true)}
              tintColor={GREEN}
            />
          }
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={styles.emptyText}>
                No {tab} {viewMode === 'boosts' ? 'promotions' : 'subscriptions'}
              </Text>
            </View>
          }
          renderItem={viewMode === 'boosts' ? renderPromotion : renderSubscription}
        />
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe:                { flex: 1, backgroundColor: '#FFFFFF' },
  header:              { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  headerTitle:         { fontSize: 18, fontWeight: '700', color: '#111827' },
  addBtn:              { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: GREEN, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 20 },
  addBtnText:          { color: '#FFFFFF', fontWeight: '700', fontSize: 12 },
  switchRow:           { flexDirection: 'row', margin: 16, backgroundColor: '#F3F4F6', borderRadius: 12, padding: 4 },
  switchBtn:           { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 10 },
  switchBtnActive:     { backgroundColor: '#FFFFFF' },
  switchBtnText:       { fontSize: 14, fontWeight: '600', color: GRAY },
  switchBtnTextActive: { color: '#111827', fontWeight: '700' },
  tabs:                { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: '#F3F4F6', paddingHorizontal: 16 },
  tab:                 { flex: 1, paddingVertical: 11, alignItems: 'center' },
  tabActive:           { borderBottomWidth: 3, borderBottomColor: GREEN },
  tabText:             { fontSize: 11, color: GRAY, fontWeight: '500' },
  tabTextActive:       { color: GREEN, fontWeight: '700' },
  card:                { borderRadius: 12, borderWidth: 1, borderColor: '#E5E7EB', padding: 14, marginBottom: 10 },
  cardTop:             { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  typeText:            { fontSize: 14, fontWeight: '700', color: '#111827' },
  statusBadge:         { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20 },
  statusText:          { fontSize: 11, fontWeight: '700' },
  productTitle:        { fontSize: 14, fontWeight: '600', color: '#111827', marginBottom: 2 },
  sellerName:          { fontSize: 13, color: GRAY, marginBottom: 4 },
  cardMid:             { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  metaText:            { fontSize: 12, color: GRAY },
  actionRow:           { flexDirection: 'row', gap: 8, marginTop: 4 },
  expireBtn:           { flex: 1, height: 36, borderRadius: 18, borderWidth: 1.5, borderColor: '#DC2626', justifyContent: 'center', alignItems: 'center' },
  expireBtnText:       { color: '#DC2626', fontWeight: '600', fontSize: 13 },
  activateBtn:         { flex: 1, height: 36, borderRadius: 18, backgroundColor: GREEN, justifyContent: 'center', alignItems: 'center' },
  activateBtnText:     { color: '#FFFFFF', fontWeight: '600', fontSize: 13 },
  empty:               { alignItems: 'center', marginTop: 60 },
  emptyText:           { fontSize: 15, color: GRAY },
});
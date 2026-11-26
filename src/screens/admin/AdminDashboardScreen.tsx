// src/screens/admin/AdminDashboardScreen.tsx

import React, { useCallback, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView,
  TouchableOpacity, ActivityIndicator, RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import {
  Wallet, CalendarClock, Megaphone, Repeat, Clock,
  Image as ImageIcon, Flame, Search, Users,
  TrendingUp, TrendingDown, Minus, CheckCircle2,
} from 'lucide-react-native';
import { supabase } from '../../services/supabase';
import { useAuth } from '../../providers/AuthProvider';

const GREEN  = '#008102';
const GRAY   = '#6B7280';
const RED    = '#DC2626';
const BLUE   = '#2563EB';

// Same prices used in SubscriptionsScreen.tsx's BUNDLE_CARDS — used here to value
// currently-active subscriptions by plan, since subscription_payments has no
// reliable link back to "is this payment's subscription still active".
const PLAN_PRICES: Record<string, number> = {
  starter:       5999,
  grower:        17999,
  agri_pro:      29999,
  market_leader: 59999,
};

export const AdminDashboardScreen = ({ navigation }: any) => {
  const { signOut } = useAuth();
  const [stats, setStats] = useState({
    pendingQueue:          0,
    activeCarousel:        0,
    activeTrending:        0,
    activeSearchAds:       0,
    activeSubscriptions:   0,
    // All time — every naira ever paid, regardless of current status
    allTimeBoostRevenue:   0,
    allTimeSubRevenue:     0,
    // This calendar month so far
    monthBoostRevenue:     0,
    monthSubRevenue:       0,
    // Today, with yesterday kept for the trend badge
    todayBoostRevenue:     0,
    todaySubRevenue:       0,
    yesterdayBoostRevenue: 0,
    yesterdaySubRevenue:   0,
    // Active items — boost revenue currently in-flight + active subs valued at plan price
    activeBoostRevenue:    0,
    activeSubRevenue:      0,
  });
  const [loading, setLoading]       = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  useFocusEffect(useCallback(() => {
    fetchStats();
  }, []));

  const fetchStats = async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true); else setLoading(true);
    try {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const yesterday = new Date(today);
      yesterday.setDate(yesterday.getDate() - 1);
      const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);

      const [
        queueRes,
        carouselRes,
        trendingRes,
        searchRes,
        activeSubsRes,
        activeSubsListRes,
        allTimeBoostRes,
        activeBoostRes,
        monthBoostRes,
        todayBoostRes,
        yesterdayBoostRes,
        allTimeSubRes,
        monthSubRes,
        todaySubRes,
        yesterdaySubRes,
      ] = await Promise.all([
        supabase.from('admin_queue').select('id', { count: 'exact' }).eq('status', 'pending'),
        supabase.from('promotions').select('id', { count: 'exact' }).eq('promotion_type', 'carousel').eq('status', 'active'),
        supabase.from('promotions').select('id', { count: 'exact' }).eq('promotion_type', 'trending').eq('status', 'active'),
        supabase.from('promotions').select('id', { count: 'exact' }).eq('promotion_type', 'search_ad').eq('status', 'active'),
        supabase.from('subscriptions').select('id', { count: 'exact' }).eq('status', 'active'),
        supabase.from('subscriptions').select('plan_name').eq('status', 'active'),
        // All time — no status filter, every boost payment ever made
        supabase.from('promotions').select('amount_paid'),
        // Active items — only promotions still in-flight right now
        supabase.from('promotions').select('amount_paid').eq('status', 'active'),
        supabase.from('promotions').select('amount_paid').gte('created_at', monthStart.toISOString()),
        supabase.from('promotions').select('amount_paid').gte('created_at', today.toISOString()),
        supabase.from('promotions').select('amount_paid').gte('created_at', yesterday.toISOString()).lt('created_at', today.toISOString()),
        supabase.from('subscription_payments').select('amount_paid').eq('flw_status', 'successful'),
        supabase.from('subscription_payments').select('amount_paid').eq('flw_status', 'successful').gte('created_at', monthStart.toISOString()),
        supabase.from('subscription_payments').select('amount_paid').eq('flw_status', 'successful').gte('created_at', today.toISOString()),
        supabase.from('subscription_payments').select('amount_paid').eq('flw_status', 'successful').gte('created_at', yesterday.toISOString()).lt('created_at', today.toISOString()),
      ]);

      const sum = (rows: any[] | null) => (rows ?? []).reduce((s: number, r: any) => s + Number(r.amount_paid), 0);
      const activeSubRevenue = (activeSubsListRes.data ?? []).reduce(
        (s: number, r: any) => s + (PLAN_PRICES[r.plan_name] ?? 0), 0
      );

      setStats({
        pendingQueue:          queueRes.count ?? 0,
        activeCarousel:        carouselRes.count ?? 0,
        activeTrending:        trendingRes.count ?? 0,
        activeSearchAds:       searchRes.count ?? 0,
        activeSubscriptions:   activeSubsRes.count ?? 0,
        allTimeBoostRevenue:   sum(allTimeBoostRes.data),
        allTimeSubRevenue:     sum(allTimeSubRes.data),
        monthBoostRevenue:     sum(monthBoostRes.data),
        monthSubRevenue:       sum(monthSubRes.data),
        todayBoostRevenue:     sum(todayBoostRes.data),
        todaySubRevenue:       sum(todaySubRes.data),
        yesterdayBoostRevenue: sum(yesterdayBoostRes.data),
        yesterdaySubRevenue:   sum(yesterdaySubRes.data),
        activeBoostRevenue:    sum(activeBoostRes.data),
        activeSubRevenue,
      });
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const allTimeRevenue     = stats.allTimeBoostRevenue + stats.allTimeSubRevenue;
  const monthRevenue       = stats.monthBoostRevenue + stats.monthSubRevenue;
  const todayTotalRevenue  = stats.todayBoostRevenue + stats.todaySubRevenue;
  const yesterdayTotal     = stats.yesterdayBoostRevenue + stats.yesterdaySubRevenue;
  const activeItemsRevenue = stats.activeBoostRevenue + stats.activeSubRevenue;

  // Trend vs yesterday — null means "nothing to compare" (no badge shown)
  const trend: { dir: 'up' | 'down' | 'flat' | 'new'; pct: number } | null = (() => {
    if (yesterdayTotal === 0 && todayTotalRevenue === 0) return null;
    if (yesterdayTotal === 0) return { dir: 'new', pct: 0 };
    const pct = Math.round(((todayTotalRevenue - yesterdayTotal) / yesterdayTotal) * 100);
    if (pct === 0) return { dir: 'flat', pct: 0 };
    return { dir: pct > 0 ? 'up' : 'down', pct: Math.abs(pct) };
  })();

  const TrendBadge = () => {
    if (!trend) return null;
    if (trend.dir === 'new') {
      return (
        <View style={[styles.trendPill, { backgroundColor: '#F0FDF4' }]}>
          <Text style={[styles.trendText, { color: GREEN }]}>New</Text>
        </View>
      );
    }
    const Icon  = trend.dir === 'up' ? TrendingUp : trend.dir === 'down' ? TrendingDown : Minus;
    const color = trend.dir === 'up' ? GREEN : trend.dir === 'down' ? RED : GRAY;
    const bg    = trend.dir === 'up' ? '#F0FDF4' : trend.dir === 'down' ? '#FEF2F2' : '#F9FAFB';
    return (
      <View style={[styles.trendPill, { backgroundColor: bg }]}>
        <Icon size={12} color={color} strokeWidth={2.5} />
        <Text style={[styles.trendText, { color }]}>
          {trend.dir === 'flat' ? 'Flat' : `${trend.pct}%`}
        </Text>
      </View>
    );
  };

  const StatCard = ({ icon: Icon, label, value, accent = GRAY, onPress, trailing, fullWidth }: any) => (
    <TouchableOpacity
      style={[styles.statCard, fullWidth && styles.statCardFull, { borderLeftColor: accent }]}
      onPress={onPress}
      disabled={!onPress}
      activeOpacity={onPress ? 0.8 : 1}
    >
      <View style={styles.statCardTop}>
        <View style={[styles.iconWrap, { backgroundColor: accent + '1A' }]}>
          <Icon size={16} color={accent} />
        </View>
        {trailing}
      </View>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>Admin Panel</Text>
          <Text style={styles.headerSub}>EmilyAgros</Text>
        </View>
        <TouchableOpacity style={styles.signOutBtn} onPress={signOut}>
          <Text style={styles.signOutText}>Sign Out</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={GREEN} style={{ marginTop: 60 }} />
      ) : (
        <ScrollView
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => fetchStats(true)}
              tintColor={GREEN}
            />
          }
        >
          {/* Revenue */}
          <Text style={styles.sectionTitle}>Revenue</Text>
          <View style={styles.row}>
            <StatCard
              icon={Wallet}
              label="All Time Revenue"
              value={`₦${allTimeRevenue.toLocaleString()}`}
              accent={GREEN}
            />
            <StatCard
              icon={CalendarClock}
              label="This Month"
              value={`₦${monthRevenue.toLocaleString()}`}
              accent={GREEN}
            />
          </View>

          <View style={styles.row}>
            <StatCard
              icon={Clock}
              label="Today"
              value={`₦${todayTotalRevenue.toLocaleString()}`}
              accent={GREEN}
              trailing={<TrendBadge />}
            />
            <StatCard
              icon={Repeat}
              label="Active Items"
              value={`₦${activeItemsRevenue.toLocaleString()}`}
              accent={GREEN}
            />
          </View>

          <Text style={styles.subLabel}>Breakdown (all time)</Text>
          <View style={styles.row}>
            <StatCard
              icon={Megaphone}
              label="Boost Revenue"
              value={`₦${stats.allTimeBoostRevenue.toLocaleString()}`}
              accent={BLUE}
            />
            <StatCard
              icon={Repeat}
              label="Subscription Revenue"
              value={`₦${stats.allTimeSubRevenue.toLocaleString()}`}
              accent={BLUE}
            />
          </View>

          {/* Action required */}
          <Text style={styles.sectionTitle}>Action Required</Text>
          <StatCard
            icon={stats.pendingQueue > 0 ? Clock : CheckCircle2}
            label="Pending Carousel Approvals"
            value={stats.pendingQueue}
            accent={stats.pendingQueue > 0 ? RED : GREEN}
            onPress={() => navigation.navigate('Queue')}
            fullWidth
          />

          {/* Active Boosts */}
          <Text style={styles.sectionTitle}>Active Boosts</Text>
          <View style={styles.row}>
            <StatCard icon={ImageIcon} label="Carousel Slots" value={`${stats.activeCarousel}/5`} accent={BLUE} />
            <StatCard icon={Flame}     label="Trending"       value={stats.activeTrending}        accent={BLUE} />
          </View>
          <StatCard icon={Search} label="Search Ads" value={stats.activeSearchAds} accent={BLUE} fullWidth />

          {/* Subscriptions */}
          <Text style={styles.sectionTitle}>Subscriptions</Text>
          <StatCard
            icon={Users}
            label="Active Subscriptions"
            value={stats.activeSubscriptions}
            accent={GREEN}
            onPress={() => navigation.navigate('Promotions')}
            fullWidth
          />
        </ScrollView>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe:         { flex: 1, backgroundColor: '#FFFFFF' },
  header:       { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  headerTitle:  { fontSize: 20, fontWeight: '700', color: '#111827' },
  headerSub:    { fontSize: 13, color: GRAY, marginTop: 2 },
  signOutBtn:   { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, borderWidth: 1, borderColor: '#E5E7EB' },
  signOutText:  { fontSize: 13, fontWeight: '600', color: '#DC2626' },
  scroll:       { padding: 16, paddingBottom: 32 },
  sectionTitle: { fontSize: 14, fontWeight: '700', color: GRAY, textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 10, marginTop: 20 },
  subLabel:     { fontSize: 12, color: GRAY, marginBottom: 8, marginTop: 2 },
  row:          { flexDirection: 'row', gap: 12 },
  statCard:     {
    flex: 1, backgroundColor: '#F9FAFB', borderRadius: 12,
    borderWidth: 1, borderColor: '#E5E7EB', borderLeftWidth: 3,
    padding: 16, marginBottom: 12,
  },
  statCardFull: { flex: undefined, width: '100%' },
  statCardTop:  { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  iconWrap:     { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  trendPill:    { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 7, paddingVertical: 3, borderRadius: 20 },
  trendText:    { fontSize: 11, fontWeight: '700' },
  statValue:    { fontSize: 24, fontWeight: '800', color: '#111827', marginBottom: 4 },
  statLabel:    { fontSize: 13, color: GRAY },
});
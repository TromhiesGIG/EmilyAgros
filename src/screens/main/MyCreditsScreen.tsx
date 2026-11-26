// src/screens/main/MyCreditsScreen.tsx

import React, { useCallback, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView,
  TouchableOpacity, ActivityIndicator, RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, Zap, TrendingUp, Layout } from 'lucide-react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../../providers/AuthProvider';
import { getBundleCredits } from '../../services/promotionService';

const GREEN = '#008102';
const GRAY  = '#6B7280';

const BUNDLE_LABELS: Record<string, string> = {
  starter:       'Starter',
  grower:        'Grower',
  agri_pro:      'Agri Pro',
  market_leader: 'Market Leader',
};

const CREDIT_CONFIG = {
  search_ad: {
    label:       'Search Ads',
    description: 'Show your product at the top of search results',
    icon:        (color: string) => <Zap size={20} color={color} />,
    color:       '#1D4ED8',
    bg:          '#EFF6FF',
  },
  trending: {
    label:       'Trending Spot',
    description: 'Feature your product in the Trending section',
    icon:        (color: string) => <TrendingUp size={20} color={color} />,
    color:       '#D97706',
    bg:          '#FFFBEB',
  },
  carousel: {
    label:       'Carousel Slot',
    description: 'Rotate your product on the home screen carousel',
    icon:        (color: string) => <Layout size={20} color={color} />,
    color:       GREEN,
    bg:          '#F0FDF4',
  },
};

type CreditType = 'search_ad' | 'trending' | 'carousel';

interface CreditGroup {
  creditType:    CreditType;
  totalCredits:  number;
  usedCredits:   number;
  remaining:     number;
  expiresAt:     string;
  bundleName:    string;
  creditId:      string;
}

export const MyCreditsScreen = ({ navigation }: any) => {
  const { user }                          = useAuth();
  const [creditGroups, setCreditGroups]   = useState<CreditGroup[]>([]);
  const [loading, setLoading]             = useState(true);
  const [refreshing, setRefreshing]       = useState(false);

  useFocusEffect(useCallback(() => {
    fetchCredits();
  }, [user]));

  const fetchCredits = async (isRefresh = false) => {
    if (!user) return;
    if (isRefresh) setRefreshing(true); else setLoading(true);
    try {
      const credits = await getBundleCredits(user.id);

      // Group by credit_type, aggregate totals
      const grouped: Record<string, CreditGroup> = {};
      credits.forEach((c: any) => {
        const type = c.credit_type as CreditType;
        if (!grouped[type]) {
          grouped[type] = {
            creditType:   type,
            totalCredits: 0,
            usedCredits:  0,
            remaining:    0,
            expiresAt:    c.expires_at,
            bundleName:   c.bundle_name,
            creditId:     c.id,
          };
        }
        grouped[type].totalCredits += c.total_credits;
        grouped[type].usedCredits  += c.used_credits;
        grouped[type].remaining    += c.remaining;
        // Use the latest expiry
        if (new Date(c.expires_at) > new Date(grouped[type].expiresAt)) {
          grouped[type].expiresAt = c.expires_at;
          grouped[type].creditId  = c.id;
          grouped[type].bundleName = c.bundle_name;
        }
      });

      setCreditGroups(Object.values(grouped));
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const handleUse = (group: CreditGroup) => {
    navigation.navigate('AdSelection', {
      promotionType:  group.creditType,
      bundleName:     group.bundleName,
      creditId:       group.creditId,
      useCredit:      true,
      creditExpiresAt: group.expiresAt,
    });
  };

  const formatDate = (iso: string) =>
    new Date(iso).toLocaleDateString('en-NG', {
      day: 'numeric', month: 'short', year: 'numeric',
    });

  if (loading) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()}>
            <ArrowLeft size={24} color="#111827" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>My Credits</Text>
          <View style={{ width: 24 }} />
        </View>
        <ActivityIndicator size="large" color={GREEN} style={{ marginTop: 60 }} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <ArrowLeft size={24} color="#111827" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>My Credits</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchCredits(true)}
            tintColor={GREEN}
          />
        }
      >
        {creditGroups.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>No credits available</Text>
            <Text style={styles.emptySub}>
              Subscribe to a bundle to get carousel, trending and search ad credits.
            </Text>
            <TouchableOpacity
              style={styles.emptyBtn}
              onPress={() => navigation.navigate('Subscriptions')}
            >
              <Text style={styles.emptyBtnText}>View Bundles</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            <Text style={styles.pageSubtitle}>
              Use your included credits to promote your products.
            </Text>
            {creditGroups.map(group => {
              const config  = CREDIT_CONFIG[group.creditType];
              const isEmpty = group.remaining === 0;
              return (
                <View
                  key={group.creditType}
                  style={[styles.creditCard, isEmpty && styles.creditCardEmpty]}
                >
                  <View style={[styles.iconWrap, { backgroundColor: config.bg }]}>
                    {config.icon(isEmpty ? GRAY : config.color)}
                  </View>
                  <View style={styles.creditInfo}>
                    <View style={styles.creditTopRow}>
                      <Text style={styles.creditLabel}>{config.label}</Text>
                      <View style={[
                        styles.planBadge,
                        { backgroundColor: isEmpty ? '#F3F4F6' : config.bg },
                      ]}>
                        <Text style={[
                          styles.planBadgeText,
                          { color: isEmpty ? GRAY : config.color },
                        ]}>
                          {BUNDLE_LABELS[group.bundleName] ?? group.bundleName}
                        </Text>
                      </View>
                    </View>
                    <Text style={[
                      styles.creditCount,
                      isEmpty && styles.creditCountEmpty,
                    ]}>
                      {group.remaining} of {group.totalCredits} left
                    </Text>
                    <Text style={styles.creditDesc}>{config.description}</Text>
                    <Text style={styles.creditExpiry}>
                      Expires {formatDate(group.expiresAt)}
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={[
                      styles.useBtn,
                      isEmpty && styles.useBtnDisabled,
                    ]}
                    onPress={() => handleUse(group)}
                    disabled={isEmpty}
                  >
                    <Text style={[
                      styles.useBtnText,
                      isEmpty && styles.useBtnTextDisabled,
                    ]}>
                      {isEmpty ? 'Used' : 'Use'}
                    </Text>
                  </TouchableOpacity>
                </View>
              );
            })}
          </>
        )}
        <View style={{ height: 40 }} />
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe:              { flex: 1, backgroundColor: '#FFFFFF' },
  header:            { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  headerTitle:       { fontSize: 18, fontWeight: '700', color: '#111827' },
  scroll:            { padding: 20 },
  pageSubtitle:      { fontSize: 14, color: GRAY, marginBottom: 20, lineHeight: 20 },
  creditCard:        { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 14, padding: 16, marginBottom: 12, gap: 12 },
  creditCardEmpty:   { opacity: 0.6 },
  iconWrap:          { width: 44, height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center', flexShrink: 0 },
  creditInfo:        { flex: 1 },
  creditTopRow:      { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  creditLabel:       { fontSize: 15, fontWeight: '700', color: '#111827' },
  planBadge:         { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10 },
  planBadgeText:     { fontSize: 11, fontWeight: '700' },
  creditCount:       { fontSize: 13, fontWeight: '600', color: GREEN, marginBottom: 2 },
  creditCountEmpty:  { color: GRAY },
  creditDesc:        { fontSize: 12, color: GRAY, marginBottom: 2 },
  creditExpiry:      { fontSize: 11, color: '#9CA3AF' },
  useBtn:            { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, backgroundColor: GREEN },
  useBtnDisabled:    { backgroundColor: '#F3F4F6' },
  useBtnText:        { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
  useBtnTextDisabled:{ color: GRAY },
  empty:             { alignItems: 'center', paddingTop: 60, paddingHorizontal: 32 },
  emptyTitle:        { fontSize: 20, fontWeight: '700', color: '#111827', marginBottom: 8 },
  emptySub:          { fontSize: 14, color: GRAY, textAlign: 'center', lineHeight: 21, marginBottom: 24 },
  emptyBtn:          { height: 48, backgroundColor: GREEN, borderRadius: 24, paddingHorizontal: 32, justifyContent: 'center', alignItems: 'center' },
  emptyBtnText:      { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
});
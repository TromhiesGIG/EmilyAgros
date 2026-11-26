// src/screens/promotions/AdSelectionScreen.tsx

import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  Image,
  TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, Search } from 'lucide-react-native';
import { getSellerActiveAds, getBundleCredits } from '../../services/promotionService';
import { getBenefitUsage } from '../../services/subscriptionService';
import { supabase } from '../../services/supabase';
import { useAuth } from '../../providers/AuthProvider';

const GREEN = '#008102';
const GRAY  = '#6B7280';

const TYPE_LABELS: Record<string, string> = {
  carousel:  'Carousel',
  trending:  'Trending',
  search_ad: 'Search Ads',
};

const TYPE_ICONS: Record<string, string> = {
  carousel:  '🎠',
  trending:  '🔥',
  search_ad: '🔍',
};

interface Ad {
  id:     string;
  title:  string;
  price:  number;
  images: string[];
  status: string;
}

interface ActivePromo {
  product_id:     string;
  promotion_type: string;
  status:         string;
  expires_at:     string | null;
}

export const AdSelectionScreen = ({ navigation, route }: any) => {
  const { promotionType, bundleName, preselectedProductId, useCredit, creditId, creditExpiresAt, fromBoostTab } = route.params ?? {};
  const { user } = useAuth();

  const [ads, setAds]               = useState<Ad[]>([]);
  const [filtered, setFiltered]     = useState<Ad[]>([]);
  const [promos, setPromos]         = useState<ActivePromo[]>([]);
  const [benefitUsage, setBenefit]  = useState<any>(null);
  const [bundleCredits, setCredits] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(preselectedProductId ?? null);
  const [search, setSearch]         = useState('');
  const [loading, setLoading]       = useState(true);

  const typeLabel = TYPE_LABELS[promotionType] ?? promotionType;
  const typeIcon  = TYPE_ICONS[promotionType] ?? '';

  useEffect(() => {
    if (!user) return;
    fetchAll();
  }, [user]);

  useEffect(() => {
    if (!search.trim()) {
      setFiltered(ads);
    } else {
      setFiltered(ads.filter(a =>
        a.title.toLowerCase().includes(search.toLowerCase())
      ));
    }
  }, [search, ads]);

  const fetchAll = async () => {
    try {
      const [adsData, promosRes, usage, credits] = await Promise.all([
        getSellerActiveAds(user!.id),
        supabase
          .from('promotions')
          .select('product_id, promotion_type, status, expires_at')
          .eq('seller_id', user!.id)
          .in('status', ['active', 'pending']),
        getBenefitUsage(user!.id),
        getBundleCredits(user!.id),
      ]);
      setAds(adsData);
      setFiltered(adsData);
      setPromos(promosRes.data ?? []);
      setBenefit(usage);
      setCredits(credits);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const getProductPromoStatus = (productId: string): {
    state: 'available' | 'active' | 'pending';
    expiresAt: string | null;
  } => {
    const active = promos.find(
      p => p.product_id === productId &&
           p.promotion_type === promotionType &&
           p.status === 'active'
    );
    if (active) return { state: 'active', expiresAt: active.expires_at };

    const pending = promos.find(
      p => p.product_id === productId &&
           p.promotion_type === promotionType &&
           p.status === 'pending'
    );
    if (pending) return { state: 'pending', expiresAt: null };

    return { state: 'available', expiresAt: null };
  };

  const formatDate = (iso: string) =>
    new Date(iso).toLocaleDateString('en-NG', { day: 'numeric', month: 'short' });

  const getCreditsLeft = (): number => {
    if (!benefitUsage) return 0;
    if (promotionType === 'carousel')  return benefitUsage.carouselTotal  - benefitUsage.carouselUsed;
    if (promotionType === 'trending')  return benefitUsage.trendingTotal  - benefitUsage.trendingUsed;
    if (promotionType === 'search_ad') return benefitUsage.searchAdTotal  - benefitUsage.searchAdUsed;
    return 0;
  };

  const creditsLeft = getCreditsLeft();

  const handleContinue = () => {
    if (!selectedId) return;
    const ad = ads.find(a => a.id === selectedId);
    if (!ad) return;

    if (useCredit && creditId) {
      navigation.navigate('ApplyCredit', {
        promotionType,
        bundleName,
        productId:       selectedId,
        productTitle:    ad.title,
        creditId,
        creditExpiresAt,
      });
      return;
    }

    if (fromBoostTab) {
      navigation.navigate('BoostSummary', {
        productId:     selectedId,
        productTitle:  ad.title,
        productPrice:  ad.price,
        productImage:  ad.images?.[0] ?? null,
        promotionType,
      });
      return;
    }

    navigation.navigate('PlanSelection', {
      promotionType,
      bundleName,
      productId:    selectedId,
      productTitle: ad.title,
    });
  };

  const renderAd = ({ item }: { item: Ad }) => {
    const promoStatus = getProductPromoStatus(item.id);
    const isUnavailable = promoStatus.state !== 'available';
    const isSelected = item.id === selectedId && !isUnavailable;

    return (
      <TouchableOpacity
        style={[
          styles.adRow,
          isSelected && styles.adRowSelected,
        ]}
        onPress={() => {
          if (!isUnavailable) setSelectedId(item.id);
        }}
        activeOpacity={isUnavailable ? 1 : 0.85}
      >
        {item.images?.[0] ? (
          <Image
            source={{ uri: item.images[0] }}
            style={styles.adImage}
            resizeMode="cover"
          />
        ) : (
          <View style={[styles.adImage, styles.adImagePlaceholder]} />
        )}

        <View style={styles.adInfo}>
          <Text
            style={[styles.adTitle, isUnavailable && styles.adTitleDim]}
            numberOfLines={1}
          >
            {item.title}
          </Text>
          <Text style={[styles.adPrice, isUnavailable && styles.adTitleDim]}>
            ₦{Number(item.price).toLocaleString()} · In stock
          </Text>
          {promoStatus.state === 'pending' && (
            <Text style={styles.pendingText}>
              Under review. Boost it once it is approved
            </Text>
          )}
          {promoStatus.state === 'active' && promoStatus.expiresAt && (
            <Text style={styles.activeText}>
              Already in {typeLabel} till {formatDate(promoStatus.expiresAt)}
            </Text>
          )}
        </View>

        <View style={[
          styles.radio,
          isSelected && styles.radioSelected,
          isUnavailable && styles.radioHidden,
        ]}>
          {isSelected && <View style={styles.radioDot} />}
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <ArrowLeft size={24} color="#111827" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Choose a product</Text>
        <View style={{ width: 24 }} />
      </View>

      {/* Boosting in pill */}
      <View style={styles.boostingPill}>
        <Text style={styles.boostingIn}>Boosting in</Text>
        <Text style={styles.boostingType}> {typeIcon} {typeLabel}</Text>
      </View>

      {/* Plan credit banner */}
      {creditsLeft > 0 && (
        <View style={styles.creditBanner}>
          <Text style={styles.creditBannerLabel}>Plan Credit:</Text>
          <Text style={styles.creditBannerText}>
            {creditsLeft} {typeLabel} slot{creditsLeft !== 1 ? 's' : ''} left. It's free to use
          </Text>
        </View>
      )}

      {/* Search */}
      <View style={styles.searchBar}>
        <Search size={18} color={GRAY} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search your products"
          placeholderTextColor={GRAY}
          value={search}
          onChangeText={setSearch}
        />
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={GREEN} style={{ marginTop: 60 }} />
      ) : filtered.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyText}>No products found</Text>
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={item => item.id}
          renderItem={renderAd}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 100 }}
        />
      )}

      <View style={styles.footer}>
        <TouchableOpacity
          style={[styles.continueBtn, !selectedId && styles.continueBtnDisabled]}
          onPress={handleContinue}
          disabled={!selectedId}
        >
          <Text style={styles.continueBtnText}>Continue</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe:                 { flex: 1, backgroundColor: '#FFFFFF' },
  header:               { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  headerTitle:          { fontSize: 18, fontWeight: '700', color: '#111827' },
  boostingPill:         { flexDirection: 'row', alignItems: 'center', margin: 16, marginBottom: 12, borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8, alignSelf: 'flex-start' },
  boostingIn:           { fontSize: 13, color: GRAY },
  boostingType:         { fontSize: 13, fontWeight: '700', color: '#111827' },
  creditBanner:         { marginHorizontal: 16, marginBottom: 12, backgroundColor: '#F0FDF4', borderRadius: 10, padding: 12, borderWidth: 1, borderColor: '#D1FAE5' },
  creditBannerLabel:    { fontSize: 12, fontWeight: '700', color: GREEN, marginBottom: 2 },
  creditBannerText:     { fontSize: 14, fontWeight: '700', color: GREEN },
  searchBar:            { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 16, marginBottom: 8, backgroundColor: '#F3F4F6', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10 },
  searchInput:          { flex: 1, fontSize: 14, color: '#111827' },
  adRow:                { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  adRowSelected:        { backgroundColor: '#F0FDF4' },
  adImage:              { width: 56, height: 56, borderRadius: 8, marginRight: 12, flexShrink: 0 },
  adImagePlaceholder:   { backgroundColor: '#F3F4F6' },
  adInfo:               { flex: 1 },
  adTitle:              { fontSize: 15, fontWeight: '600', color: '#111827', marginBottom: 3 },
  adTitleDim:           { color: GRAY },
  adPrice:              { fontSize: 13, color: GRAY, marginBottom: 3 },
  pendingText:          { fontSize: 12, color: '#D97706' },
  activeText:           { fontSize: 12, color: '#D97706' },
  radio:                { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: '#9CA3AF', justifyContent: 'center', alignItems: 'center', flexShrink: 0 },
  radioSelected:        { borderColor: GREEN },
  radioDot:             { width: 12, height: 12, borderRadius: 6, backgroundColor: GREEN },
  radioHidden:          { opacity: 0 },
  empty:                { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyText:            { fontSize: 15, color: GRAY },
  footer:               { position: 'absolute', bottom: 0, left: 0, right: 0, padding: 16, paddingBottom: 32, backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: '#F3F4F6' },
  continueBtn:          { height: 52, backgroundColor: GREEN, borderRadius: 26, justifyContent: 'center', alignItems: 'center' },
  continueBtnDisabled:  { backgroundColor: '#9CA3AF' },
  continueBtnText:      { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
});
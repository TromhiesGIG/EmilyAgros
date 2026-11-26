// src/screens/promotions/ChoosePlacementScreen.tsx

import React, { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView,
  TouchableOpacity, Image, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft } from 'lucide-react-native';
import { useAuth } from '../../providers/AuthProvider';
import { supabase } from '../../services/supabase';
import { getBenefitUsage } from '../../services/subscriptionService';

const GREEN = '#008102';
const GRAY  = '#6B7280';

const PLACEMENTS = [
  {
    type:        'carousel',
    label:       'Carousel',
    description: 'The most visible spot in the app. Your product rotates on the home screen carousel.',
    price:       '₦2,999',
    pricePerDay: '₦428',
  },
  {
    type:        'trending',
    label:       'Trending',
    description: "List your product in the 'Trending' section with popular products.",
    price:       '₦1,499',
    pricePerDay: '₦214',
  },
  {
    type:        'search_ad',
    label:       'Search Ads',
    description: 'Show at the top of the search page before buyers type anything.',
    price:       '₦499',
    pricePerDay: '₦71',
  },
];

interface ActivePromotion {
  promotion_type: string;
  expires_at:     string;
  status:         string;
}

export const ChoosePlacementScreen = ({ navigation, route }: any) => {
  const { productId, productTitle, productPrice, productImage } = route.params;
  const { user } = useAuth();

  const [loading, setLoading]               = useState(true);
  const [activePromotions, setActivePromotions] = useState<ActivePromotion[]>([]);
  const [benefitUsage, setBenefitUsage]     = useState<any>(null);

  useEffect(() => {
    if (!user) return;
    fetchData();
  }, [user]);

  const fetchData = async () => {
    try {
      const [promosRes, usage] = await Promise.all([
        supabase
          .from('promotions')
          .select('promotion_type, expires_at, status')
          .eq('seller_id', user!.id)
          .eq('product_id', productId)
          .eq('status', 'active'),
        getBenefitUsage(user!.id),
      ]);

      setActivePromotions(promosRes.data ?? []);
      setBenefitUsage(usage);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const getActivePromotion = (type: string): ActivePromotion | null => {
    return activePromotions.find(p => p.promotion_type === type) ?? null;
  };

  const getCreditsLeft = (type: string): number => {
    if (!benefitUsage) return 0;
    if (type === 'carousel')  return benefitUsage.carouselTotal  - benefitUsage.carouselUsed;
    if (type === 'trending')  return benefitUsage.trendingTotal  - benefitUsage.trendingUsed;
    if (type === 'search_ad') return benefitUsage.searchAdTotal  - benefitUsage.searchAdUsed;
    return 0;
  };

  const formatDate = (iso: string) =>
    new Date(iso).toLocaleDateString('en-NG', { day: 'numeric', month: 'short' });

  if (loading) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()}>
            <ArrowLeft size={24} color="#111827" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Choose a placement</Text>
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
        <Text style={styles.headerTitle}>Choose a placement</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        {/* Product card */}
        <View style={styles.productCard}>
          {productImage ? (
            <Image
              source={{ uri: productImage }}
              style={styles.productImage}
              resizeMode="cover"
            />
          ) : (
            <View style={[styles.productImage, styles.productImagePlaceholder]} />
          )}
          <View style={styles.productInfo}>
            <Text style={styles.productTitle} numberOfLines={2}>{productTitle}</Text>
            <Text style={styles.productPrice}>
              ₦{Number(productPrice).toLocaleString()}
            </Text>
          </View>
        </View>

        <Text style={styles.sectionTitle}>Where do you want to boost it?</Text>

        {PLACEMENTS.map(placement => {
          const active      = getActivePromotion(placement.type);
          const credits     = getCreditsLeft(placement.type);
          const isActive    = !!active;

          return (
            <View key={placement.type} style={styles.placementCard}>
              <View style={styles.placementTop}>
                <Text style={styles.placementLabel}>{placement.label}</Text>
                {credits > 0 && (
                  <View style={styles.includedBadge}>
                    <Text style={styles.includedBadgeText}>
                      {credits} included in plan
                    </Text>
                  </View>
                )}
              </View>

              <Text style={styles.placementDesc}>{placement.description}</Text>

              <Text style={styles.placementPrice}>
                from <Text style={styles.placementPriceNum}>{placement.price}</Text>/week
              </Text>

              {isActive ? (
                <View style={styles.activeRow}>
                  <Text style={styles.activeText}>
                    Already in {placement.label} till {formatDate(active!.expires_at)}
                  </Text>
                </View>
              ) : (
                <TouchableOpacity
                  style={styles.chooseBtn}
                  onPress={() => navigation.navigate('BoostSummary', {
                    productId,
                    productTitle,
                    productPrice,
                    productImage,
                    promotionType: placement.type,
                  })}
                >
                  <Text style={styles.chooseBtnText}>Choose</Text>
                </TouchableOpacity>
              )}
            </View>
          );
        })}

        <View style={{ height: 40 }} />
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe:                    { flex: 1, backgroundColor: '#FFFFFF' },
  header:                  { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  headerTitle:             { fontSize: 18, fontWeight: '700', color: '#111827' },
  scroll:                  { padding: 20 },
  productCard:             { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 12, padding: 12, marginBottom: 24 },
  productImage:            { width: 64, height: 64, borderRadius: 8, marginRight: 12 },
  productImagePlaceholder: { backgroundColor: '#F3F4F6' },
  productInfo:             { flex: 1 },
  productTitle:            { fontSize: 15, fontWeight: '600', color: '#111827', marginBottom: 4 },
  productPrice:            { fontSize: 14, color: GRAY },
  sectionTitle:            { fontSize: 20, fontWeight: '700', color: '#111827', marginBottom: 16 },
  placementCard:           { borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 12, padding: 16, marginBottom: 12 },
  placementTop:            { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  placementLabel:          { fontSize: 16, fontWeight: '700', color: '#111827' },
  includedBadge:           { backgroundColor: '#EFF6FF', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 10 },
  includedBadgeText:       { fontSize: 11, fontWeight: '700', color: '#1D4ED8' },
  placementDesc:           { fontSize: 13, color: GRAY, lineHeight: 18, marginBottom: 8 },
  placementPrice:          { fontSize: 13, color: GRAY, marginBottom: 12 },
  placementPriceNum:       { fontSize: 16, fontWeight: '700', color: '#111827' },
  activeRow:               { backgroundColor: '#FFF7ED', borderRadius: 8, padding: 10 },
  activeText:              { fontSize: 13, color: '#D97706', fontWeight: '500' },
  chooseBtn:               { height: 44, borderRadius: 22, borderWidth: 1.5, borderColor: GREEN, justifyContent: 'center', alignItems: 'center' },
  chooseBtnText:           { fontSize: 14, fontWeight: '700', color: GREEN },
});
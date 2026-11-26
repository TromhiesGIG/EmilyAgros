// src/screens/promotions/PromotionDetailsScreen.tsx

import React, { useCallback, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView,
  TouchableOpacity, Image, Clipboard,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, Copy } from 'lucide-react-native';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../../services/supabase';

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

const TYPE_PLACEMENTS: Record<string, string> = {
  carousel:  'Carousel, Home screen',
  trending:  'Trending, Home screen',
  search_ad: 'Search page, Top placement',
};

const TYPE_DESCRIPTIONS: Record<string, string> = {
  carousel:  'Your product rotates on the home screen carousel.',
  trending:  'Appears in the trending section of the home screen.',
  search_ad: 'Shows at the top of the search page before buyers type anything.',
};

const DURATION_LABELS: Record<string, string> = {
  '1_week':   '1 week (7 days)',
  '1_month':  '1 month (30 days)',
  '3_months': '3 months (90 days)',
};

const STATUS_CONFIG: Record<string, { label: string; color: string; bg: string }> = {
  active:    { label: 'Active',      color: GREEN,     bg: '#DCFCE7' },
  pending:   { label: 'Under review', color: '#D97706', bg: '#FEF3C7' },
  expired:   { label: 'Ended',       color: GRAY,      bg: '#F3F4F6' },
  rejected:  { label: 'Rejected',    color: '#DC2626', bg: '#FEE2E2' },
  cancelled: { label: 'Cancelled',   color: GRAY,      bg: '#F3F4F6' },
};

export const PromotionDetailsScreen = ({ navigation, route }: any) => {
  const { promotionId } = route.params;
  const [promotion, setPromotion] = useState<any>(null);
  const [product, setProduct]     = useState<any>(null);
  const [copied, setCopied]       = useState(false);

  useFocusEffect(useCallback(() => {
    fetchPromotion();
  }, [promotionId]));

  const fetchPromotion = async () => {
    const { data: promo } = await supabase
      .from('promotions')
      .select('*')
      .eq('id', promotionId)
      .single();

    if (!promo) return;
    setPromotion(promo);

    const { data: prod } = await supabase
      .from('products')
      .select('id, title, price, images')
      .eq('id', promo.product_id)
      .single();

    setProduct(prod);
  };

  const formatDate = (iso: string | null) => {
    if (!iso) return 'N/A';
    return new Date(iso).toLocaleDateString('en-NG', {
      day: 'numeric', month: 'short', year: 'numeric',
    });
  };

  const formatDateTime = (iso: string | null) => {
    if (!iso) return 'N/A';
    return new Date(iso).toLocaleDateString('en-NG', {
      day: 'numeric', month: 'short',
    }) + ', ' + new Date(iso).toLocaleTimeString('en-NG', {
      hour: '2-digit', minute: '2-digit', hour12: true,
    });
  };

  const daysLeft = (iso: string | null): number => {
    if (!iso) return 0;
    return Math.max(0, Math.floor((new Date(iso).getTime() - Date.now()) / (1000 * 60 * 60 * 24)));
  };

  const getReference = (): string => {
    if (!promotion) return '';
    return promotion.flutterwave_tx_id ?? `EA-${promotion.id.slice(0, 7).toUpperCase()}`;
  };

  const getPaidWith = (): string => {
    if (!promotion) return '';
    if (Number(promotion.amount_paid) === 0 && promotion.bundle_name) {
      const plan = promotion.bundle_name
        .replace(/_/g, ' ')
        .replace(/\b\w/g, (c: string) => c.toUpperCase());
      return `Plan credit · ${plan}`;
    }
    if (promotion.payment_method === 'flutterwave') return 'Card';
    return 'Wallet';
  };

  const handleCopyRef = () => {
    Clipboard.setString(getReference());
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (!promotion || !product) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()}>
            <ArrowLeft size={24} color="#111827" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Promotion</Text>
          <View style={{ width: 24 }} />
        </View>
      </SafeAreaView>
    );
  }

  const statusCfg = STATUS_CONFIG[promotion.status] ?? STATUS_CONFIG.expired;
  const days      = daysLeft(promotion.expires_at);
  const isExpiring = days <= 3 && promotion.status === 'active';

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <ArrowLeft size={24} color="#111827" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Promotion</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        {/* Product card */}
        <View style={styles.productCard}>
          {product.images?.[0] ? (
            <Image
              source={{ uri: product.images[0] }}
              style={styles.productImage}
              resizeMode="cover"
            />
          ) : (
            <View style={[styles.productImage, styles.productImagePlaceholder]} />
          )}
          <View style={styles.productInfo}>
            <Text style={styles.productTitle} numberOfLines={2}>{product.title}</Text>
            <Text style={styles.productPrice}>
              ₦{Number(product.price).toLocaleString()}
            </Text>
          </View>
          <TouchableOpacity onPress={() => navigation.navigate('AdDetails', { adId: product.id })}>
            <Text style={styles.viewProduct}>View product</Text>
          </TouchableOpacity>
        </View>

        {/* Placement type card */}
        <View style={styles.placementCard}>
          <View style={styles.placementTop}>
            <View style={styles.placementLeft}>
              <Text style={styles.placementIcon}>{TYPE_ICONS[promotion.promotion_type]}</Text>
              <Text style={styles.placementLabel}>
                {TYPE_LABELS[promotion.promotion_type] ?? promotion.promotion_type}
              </Text>
            </View>
            <View style={[styles.statusBadge, { backgroundColor: statusCfg.bg }]}>
              <Text style={[styles.statusText, { color: statusCfg.color }]}>
                {statusCfg.label}
              </Text>
            </View>
          </View>
          <Text style={styles.placementDesc}>
            {TYPE_DESCRIPTIONS[promotion.promotion_type]}
          </Text>
          {promotion.status === 'active' && promotion.expires_at && (
            <Text style={[styles.placementDate, isExpiring && { color: '#D97706' }]}>
              Ends {formatDate(promotion.expires_at)} · {days} day{days !== 1 ? 's' : ''} left
            </Text>
          )}
          {promotion.status === 'expired' && promotion.expires_at && (
            <Text style={styles.placementDateGray}>
              Plan has expired · {days} days left
            </Text>
          )}
          {promotion.status === 'pending' && (
            <Text style={{ fontSize: 13, color: '#D97706', marginTop: 4 }}>
              Pending admin review
            </Text>
          )}
        </View>

        {/* Details table */}
        <Text style={styles.detailsTitle}>Details</Text>
        <View style={styles.detailsCard}>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Placement</Text>
            <Text style={styles.detailValue}>
              {TYPE_PLACEMENTS[promotion.promotion_type]}
            </Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Duration</Text>
            <Text style={styles.detailValue}>
              {DURATION_LABELS[promotion.plan_duration] ?? promotion.plan_duration}
            </Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Started</Text>
            <Text style={styles.detailValue}>
              {formatDateTime(promotion.starts_at)}
            </Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Ends</Text>
            <Text style={styles.detailValue}>
              {formatDate(promotion.expires_at)}
            </Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Paid with</Text>
            <Text style={styles.detailValue}>{getPaidWith()}</Text>
          </View>
          <View style={[styles.detailRow, { borderBottomWidth: 0 }]}>
            <Text style={styles.detailLabel}>Reference</Text>
            <TouchableOpacity style={styles.refRow} onPress={handleCopyRef}>
              <Text style={styles.refText}>{getReference()}</Text>
              <Copy size={14} color={copied ? GREEN : GRAY} />
            </TouchableOpacity>
          </View>
        </View>

        <Text style={styles.cancelNote}>Boosts cannot be cancelled once live</Text>
        <TouchableOpacity onPress={() => navigation.navigate('HelpSupport')}>
          <Text style={styles.helpLink}>Need help with this boost?</Text>
        </TouchableOpacity>

        <View style={{ height: 100 }} />
      </ScrollView>

      {['expired', 'rejected', 'cancelled'].includes(promotion.status) && (
        <View style={styles.footer}>
          <TouchableOpacity
            style={styles.boostAgainBtn}
            onPress={() => navigation.navigate('AdSelection', {
              promotionType:         promotion.promotion_type,
              bundleName:            undefined,
              preselectedProductId:  product.id,
              fromBoostTab:          true,
            })}
          >
            <Text style={styles.boostAgainBtnText}>Boost again</Text>
          </TouchableOpacity>
        </View>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe:                    { flex: 1, backgroundColor: '#FFFFFF' },
  header:                  { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  headerTitle:             { fontSize: 18, fontWeight: '700', color: '#111827' },
  scroll:                  { padding: 20 },
  productCard:             { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 12, padding: 12, marginBottom: 12 },
  productImage:            { width: 64, height: 64, borderRadius: 8, marginRight: 12, flexShrink: 0 },
  productImagePlaceholder: { backgroundColor: '#F3F4F6' },
  productInfo:             { flex: 1 },
  productTitle:            { fontSize: 15, fontWeight: '600', color: '#111827', marginBottom: 4 },
  productPrice:            { fontSize: 13, color: GRAY },
  viewProduct:             { fontSize: 13, fontWeight: '700', color: GREEN },
  placementCard:           { borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 12, padding: 14, marginBottom: 20 },
  placementTop:            { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  placementLeft:           { flexDirection: 'row', alignItems: 'center', gap: 8 },
  placementIcon:           { fontSize: 18 },
  placementLabel:          { fontSize: 15, fontWeight: '700', color: '#111827' },
  statusBadge:             { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 6 },
  statusText:              { fontSize: 12, fontWeight: '700' },
  placementDesc:           { fontSize: 13, color: GRAY, lineHeight: 18, marginBottom: 6 },
  placementDate:           { fontSize: 13, color: GREEN, fontWeight: '500' },
  placementDateGray:       { fontSize: 13, color: GRAY },
  detailsTitle:            { fontSize: 16, fontWeight: '700', color: '#111827', marginBottom: 10 },
  detailsCard:             { backgroundColor: '#F9FAFB', borderRadius: 12, paddingHorizontal: 16, marginBottom: 20 },
  detailRow:               { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  detailLabel:             { fontSize: 13, color: GRAY },
  detailValue:             { fontSize: 13, color: '#111827', fontWeight: '500', textAlign: 'right', flex: 1, marginLeft: 16 },
  refRow:                  { flexDirection: 'row', alignItems: 'center', gap: 6 },
  refText:                 { fontSize: 13, color: GRAY, fontWeight: '500' },
  cancelNote:              { fontSize: 12, color: GRAY, textAlign: 'center', marginBottom: 8 },
  helpLink:                { fontSize: 13, fontWeight: '600', color: GREEN, textAlign: 'center', textDecorationLine: 'underline' },
  footer:                  { padding: 16, paddingBottom: 32, borderTopWidth: 1, borderTopColor: '#F3F4F6', backgroundColor: '#FFFFFF' },
  boostAgainBtn:           { height: 52, backgroundColor: GREEN, borderRadius: 26, justifyContent: 'center', alignItems: 'center' },
  boostAgainBtnText:       { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
});
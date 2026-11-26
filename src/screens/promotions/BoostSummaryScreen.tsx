// src/screens/promotions/BoostSummaryScreen.tsx

import React, { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView,
  TouchableOpacity, Image, ActivityIndicator, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft } from 'lucide-react-native';
import { useAuth } from '../../providers/AuthProvider';
import { supabase } from '../../services/supabase';
import { getBenefitUsage, getWalletBalance } from '../../services/subscriptionService';
import { useBundleCredit, useSearchAdCredit, getBundleCredits } from '../../services/promotionService';

const GREEN = '#008102';
const GRAY  = '#6B7280';

const PLACEMENT_LABELS: Record<string, string> = {
  carousel:  'Carousel',
  trending:  'Trending',
  search_ad: 'Search Ads',
};

const PLACEMENT_DESCRIPTIONS: Record<string, string> = {
  carousel:  'The most visible spot in the app. Your product rotates on the home screen carousel.',
  trending:  'Appears in the trending section of the home screen.',
  search_ad: 'Show at the top of the search page before buyers type anything.',
};

const PLACEMENT_ICONS: Record<string, string> = {
  carousel:  '🎠',
  trending:  '🔥',
  search_ad: '🔍',
};

const DURATIONS = [
  { key: '1_week',   label: '1 Week',   days: 7,  savePct: null,  badge: null },
  { key: '1_month',  label: '1 Month',  days: 30, savePct: 30,   badge: 'Save 30%' },
  { key: '3_months', label: '3 Months', days: 90, savePct: 38,   badge: 'Best value · Save 38%' },
];

const PRICES: Record<string, Record<string, number>> = {
  carousel:  { '1_week': 2999,  '1_month': 8999,  '3_months': 23999 },
  trending:  { '1_week': 1499,  '1_month': 4499,  '3_months': 11999 },
  search_ad: { '1_week': 499,   '1_month': 1499,  '3_months': 3999  },
};

export const BoostSummaryScreen = ({ navigation, route }: any) => {
  const { productId, productTitle, productPrice, productImage, promotionType } = route.params;
  const { user } = useAuth();

  const [loading, setLoading]           = useState(true);
  const [processing, setProcessing]     = useState(false);
  const [walletBalance, setWalletBalance] = useState(0);
  const [benefitUsage, setBenefitUsage] = useState<any>(null);
  const [bundleCredits, setBundleCredits] = useState<any[]>([]);
  const [useCredit, setUseCredit]       = useState(false);
  const [selectedDuration, setSelectedDuration] = useState('1_week');
  const [payWith, setPayWith]           = useState<'wallet' | 'card'>('wallet');

  useEffect(() => {
    if (!user) return;
    fetchData();
  }, [user]);

  const fetchData = async () => {
    try {
      const [balance, usage, credits] = await Promise.all([
        getWalletBalance(user!.id),
        getBenefitUsage(user!.id),
        getBundleCredits(user!.id),
      ]);
      setWalletBalance(balance);
      setBenefitUsage(usage);
      setBundleCredits(credits);

      // Auto select use credit if available
      const creditsLeft = getCreditsLeft(usage);
      if (creditsLeft > 0) setUseCredit(true);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const getCreditsLeft = (usage: any): number => {
    if (!usage) return 0;
    if (promotionType === 'carousel')  return usage.carouselTotal  - usage.carouselUsed;
    if (promotionType === 'trending')  return usage.trendingTotal  - usage.trendingUsed;
    if (promotionType === 'search_ad') return usage.searchAdTotal  - usage.searchAdUsed;
    return 0;
  };

  const creditsLeft    = getCreditsLeft(benefitUsage);
  const hasCredits     = creditsLeft > 0;
  const amount         = useCredit ? 0 : PRICES[promotionType]?.[selectedDuration] ?? 0;
  const walletShort    = !useCredit && payWith === 'wallet' && walletBalance < amount;

    const getEndsDate = (): string => {
    if (useCredit) {
      const credit = bundleCredits.find(c => c.credit_type === promotionType && c.remaining > 0);
      if (credit?.expires_at) {
        return new Date(credit.expires_at).toLocaleDateString('en-NG', { day: 'numeric', month: 'short' });
      }
    }
    const days = DURATIONS.find(d => d.key === selectedDuration)?.days ?? 7;
    const end = new Date();
    end.setDate(end.getDate() + days);
    return end.toLocaleDateString('en-NG', { day: 'numeric', month: 'short' });
  };

  const getCreditId = (): string | null => {
    const credit = bundleCredits.find(c => c.credit_type === promotionType && c.remaining > 0);
    return credit?.id ?? null;
  };

  const getCreditExpiresAt = (): string | null => {
    const credit = bundleCredits.find(c => c.credit_type === promotionType && c.remaining > 0);
    return credit?.expires_at ?? null;
  };

  const getBundleName = (): string => {
    const credit = bundleCredits.find(c => c.credit_type === promotionType && c.remaining > 0);
    return credit?.bundle_name ?? '';
  };

  const handlePay = async () => {
    if (!user) return;
    setProcessing(true);

    try {
      if (useCredit) {
        const creditId      = getCreditId();
        const creditExpires = getCreditExpiresAt();
        const bundleName    = getBundleName();

        if (!creditId || !creditExpires) {
          Alert.alert('No credits', 'You have no credits available for this placement.');
          return;
        }

        if (promotionType === 'search_ad') {
          await useSearchAdCredit(creditId, user.id, productId, creditExpires);
        } else {
          await useBundleCredit(
            creditId, user.id, productId,
            promotionType as 'trending' | 'carousel',
            creditExpires, bundleName,
          );
        }
      } else {
        // Paid boost
                if (payWith === 'card') {
          navigation.navigate('PaymentGateway', {
            reviewData: {
              paymentType:       'new_plan',
              planName:          'starter',
              planPrice:         amount,
              creditApplied:     0,
              totalToday:        amount,
              nextChargeDate:    null,
              nextChargeAmount:  0,
              startsAt:          new Date().toISOString(),
              endsAt:            new Date(Date.now() + (DURATIONS.find(d => d.key === selectedDuration)?.days ?? 7) * 86400000).toISOString(),
              currentPlanEndsAt: null,
            },
            targetPlan:  'starter',
            autoRenew:   false,
            userEmail:   user.email ?? '',
            boostData:   {
              productId,
              promotionType,
              planDuration: selectedDuration,
              amount,
            },
          });
          return;
        }

        // Wallet payment
        if (walletBalance < amount) {
          Alert.alert('Insufficient balance', 'Please top up your wallet to continue.');
          return;
        }

        // Deduct wallet
        await supabase
          .from('profiles')
          .update({ wallet_balance: walletBalance - amount })
          .eq('id', user.id);

        // Create promotion
        const days      = DURATIONS.find(d => d.key === selectedDuration)?.days ?? 7;
        const now       = new Date();
        const expiresAt = new Date(now);
        expiresAt.setDate(expiresAt.getDate() + days);

        const needsReview = promotionType === 'carousel';

        const { error } = await supabase.from('promotions').insert({
          seller_id:      user.id,
          product_id:     productId,
          promotion_type: promotionType,
          plan_duration:  selectedDuration,
          status:         needsReview ? 'pending' : 'active',
          payment_method: 'wallet',
          amount_paid:    amount,
          starts_at:      needsReview ? null : now.toISOString(),
          expires_at:     needsReview ? null : expiresAt.toISOString(),
        });

        if (error) throw error;

        if (needsReview) {
          const { data: promo } = await supabase
            .from('promotions')
            .select('id')
            .eq('seller_id', user.id)
            .eq('product_id', productId)
            .eq('promotion_type', promotionType)
            .order('created_at', { ascending: false })
            .limit(1)
            .single();

          if (promo) {
            await supabase.from('admin_queue').insert({
              promotion_id: promo.id,
              seller_id:    user.id,
              product_id:   productId,
              status:       'pending',
            });
          }
        }
      }

      // Success
    setProcessing(false);
      navigation.replace('PaymentResult', {
        result:      'success',
        paymentType: 'new_plan',
        planName:    promotionType,
        autoRenew:   false,
        isBoost:     true,
        boostData:   {
          promotionType,
          planDuration: selectedDuration,
          amount,
          endsAt: getEndsDate(),
        },
      });
      return;
    } catch (e: any) {
      Alert.alert('Error', e.message ?? 'Something went wrong.');
    } finally {
      setProcessing(false);
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()}>
            <ArrowLeft size={24} color="#111827" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Boost summary</Text>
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
        <Text style={styles.headerTitle}>Boost summary</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        {/* Product card */}
        <View style={styles.productCard}>
          {productImage ? (
            <Image source={{ uri: productImage }} style={styles.productImage} resizeMode="cover" />
          ) : (
            <View style={[styles.productImage, styles.productImagePlaceholder]} />
          )}
          <View style={styles.productInfo}>
            <Text style={styles.productTitle} numberOfLines={1}>{productTitle}</Text>
            <Text style={styles.productPrice}>₦{Number(productPrice).toLocaleString()}</Text>
          </View>
          <TouchableOpacity onPress={() => navigation.goBack()}>
            <Text style={styles.changeText}>Change</Text>
          </TouchableOpacity>
        </View>

        {/* Placement type */}
        <View style={styles.placementBadge}>
          <Text style={styles.placementIcon}>{PLACEMENT_ICONS[promotionType]}</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.placementLabel}>{PLACEMENT_LABELS[promotionType]}</Text>
            <Text style={styles.placementDesc}>{PLACEMENT_DESCRIPTIONS[promotionType]}</Text>
          </View>
        </View>

        {/* How do you want to boost */}
        <Text style={styles.sectionTitle}>How do you want to boost?</Text>
        <View style={styles.optionCard}>
          {hasCredits && (
            <TouchableOpacity
              style={styles.optionRow}
              onPress={() => setUseCredit(true)}
            >
              <View style={[styles.radio, useCredit && styles.radioSelected]}>
                {useCredit && <View style={styles.radioDot} />}
              </View>
              <View style={styles.optionLeft}>
                <Text style={styles.optionLabel}>Use plan credit</Text>
                <Text style={styles.optionSub}>
                  {creditsLeft} {PLACEMENT_LABELS[promotionType]} slot · 1 month
                </Text>
              </View>
              <View style={styles.freeBadge}>
                <Text style={styles.freeBadgeText}>Free</Text>
              </View>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            style={[styles.optionRow, hasCredits && styles.optionRowBorder]}
            onPress={() => setUseCredit(false)}
          >
            <View style={[styles.radio, !useCredit && styles.radioSelected]}>
              {!useCredit && <View style={styles.radioDot} />}
            </View>
            <Text style={styles.optionLabel}>Pay for a boost instead</Text>
          </TouchableOpacity>
        </View>

        {/* Duration selector — only when paying */}
        {!useCredit && (
          <>
            <Text style={styles.sectionTitle}>Choose duration</Text>
            <View style={styles.durationCard}>
              {DURATIONS.map((d, i) => {
                const price     = PRICES[promotionType]?.[d.key] ?? 0;
                const perDay    = Math.round(price / d.days);
                const selected  = selectedDuration === d.key;
                const isLast    = i === DURATIONS.length - 1;

                return (
                  <TouchableOpacity
                    key={d.key}
                    style={[styles.durationRow, !isLast && styles.durationRowBorder]}
                    onPress={() => setSelectedDuration(d.key)}
                  >
                    <View style={[styles.radio, selected && styles.radioSelected]}>
                      {selected && <View style={styles.radioDot} />}
                    </View>
                    <View style={styles.durationLeft}>
                      <Text style={styles.durationLabel}>{d.label}</Text>
                      <Text style={styles.durationPerDay}>₦{perDay.toLocaleString()}/day</Text>
                    </View>
                    <View style={styles.durationRight}>
                      {d.badge && (
                        <View style={[
                          styles.saveBadge,
                          d.key === '3_months' && styles.saveBadgeBest,
                        ]}>
                          <Text style={[
                            styles.saveBadgeText,
                            d.key === '3_months' && styles.saveBadgeTextBest,
                          ]}>
                            {d.badge}
                          </Text>
                        </View>
                      )}
                      <Text style={styles.durationPrice}>
                        ₦{price.toLocaleString()}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          </>
        )}

        {/* Pay with */}
        {!useCredit && (
          <>
            <Text style={styles.sectionTitle}>Pay with</Text>
            <View style={styles.optionCard}>
              <TouchableOpacity
                style={styles.optionRow}
                onPress={() => setPayWith('wallet')}
              >
                <View style={[styles.radio, payWith === 'wallet' && styles.radioSelected]}>
                  {payWith === 'wallet' && <View style={styles.radioDot} />}
                </View>
                <View style={styles.optionLeft}>
                  <Text style={styles.optionLabel}>Wallet</Text>
                  {walletShort && (
                    <Text style={styles.walletShort}>
                      Add ₦{(amount - walletBalance).toLocaleString()} to use it
                    </Text>
                  )}
                  {!walletShort && (
                    <Text style={styles.optionSub}>
                      ₦{walletBalance.toLocaleString()}
                    </Text>
                  )}
                </View>
                {walletShort && (
                  <TouchableOpacity onPress={() => navigation.navigate('WalletRecharge')}>
                    <Text style={styles.topUpText}>Top up</Text>
                  </TouchableOpacity>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.optionRow, styles.optionRowBorder]}
                onPress={() => setPayWith('card')}
              >
                <View style={[styles.radio, payWith === 'card' && styles.radioSelected]}>
                  {payWith === 'card' && <View style={styles.radioDot} />}
                </View>
                <Text style={styles.optionLabel}>Card or bank transfer</Text>
              </TouchableOpacity>
            </View>
          </>
        )}

        {/* Starts / Ends */}
        <View style={styles.infoCard}>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Starts</Text>
            <Text style={styles.infoValue}>
              {useCredit ? 'Right after applying' : 'Right after payment'}
            </Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Ends</Text>
            <Text style={styles.infoValue}>{getEndsDate()}</Text>
          </View>
          <Text style={styles.infoNote}>One-time payment. Doesn't renew.</Text>
        </View>

        <View style={{ height: 100 }} />
      </ScrollView>

      {/* Footer */}
      <View style={styles.footer}>
        <View style={styles.footerLeft}>
          <Text style={styles.footerLabel}>Total today</Text>
          <Text style={styles.footerAmount}>
            {useCredit ? 'Free' : `₦${amount.toLocaleString()}`}
          </Text>
        </View>
        <TouchableOpacity
          style={[
            styles.payBtn,
            (processing || (walletShort && payWith === 'wallet' && !useCredit)) && styles.payBtnDisabled,
          ]}
          onPress={handlePay}
          disabled={processing || (walletShort && payWith === 'wallet' && !useCredit)}
        >
          {processing
            ? <ActivityIndicator color="#FFFFFF" />
            : <Text style={styles.payBtnText}>
                {useCredit
                  ? `Apply ${PLACEMENT_LABELS[promotionType]}`
                  : payWith === 'wallet'
                  ? 'Pay from Wallet'
                  : 'Continue to Payment'}
              </Text>}
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe:                    { flex: 1, backgroundColor: '#FFFFFF' },
  header:                  { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  headerTitle:             { fontSize: 18, fontWeight: '700', color: '#111827' },
  scroll:                  { padding: 20 },
  productCard:             { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 12, padding: 12, marginBottom: 16 },
  productImage:            { width: 56, height: 56, borderRadius: 8, marginRight: 12 },
  productImagePlaceholder: { backgroundColor: '#F3F4F6' },
  productInfo:             { flex: 1 },
  productTitle:            { fontSize: 14, fontWeight: '600', color: '#111827', marginBottom: 2 },
  productPrice:            { fontSize: 13, color: GRAY },
  changeText:              { fontSize: 14, fontWeight: '700', color: GREEN },
  placementBadge:          { flexDirection: 'row', alignItems: 'flex-start', gap: 10, backgroundColor: '#F9FAFB', borderRadius: 12, padding: 14, marginBottom: 20 },
  placementIcon:           { fontSize: 20, marginTop: 2 },
  placementLabel:          { fontSize: 15, fontWeight: '700', color: '#111827', marginBottom: 2 },
  placementDesc:           { fontSize: 13, color: GRAY, lineHeight: 18 },
  sectionTitle:            { fontSize: 16, fontWeight: '700', color: '#111827', marginBottom: 10 },
  optionCard:              { borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 12, marginBottom: 20, overflow: 'hidden' },
  optionRow:               { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  optionRowBorder:         { borderTopWidth: 1, borderTopColor: '#F3F4F6' },
  optionLeft:              { flex: 1 },
  optionLabel:             { fontSize: 14, fontWeight: '600', color: '#111827' },
  optionSub:               { fontSize: 12, color: GRAY, marginTop: 2 },
  freeBadge:               { backgroundColor: '#F0FDF4', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 10 },
  freeBadgeText:           { fontSize: 12, fontWeight: '700', color: GREEN },
  radio:                   { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: '#9CA3AF', justifyContent: 'center', alignItems: 'center', flexShrink: 0 },
  radioSelected:           { borderColor: GREEN },
  radioDot:                { width: 12, height: 12, borderRadius: 6, backgroundColor: GREEN },
  durationCard:            { borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 12, marginBottom: 20, overflow: 'hidden' },
  durationRow:             { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  durationRowBorder:       { borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  durationLeft:            { flex: 1 },
  durationLabel:           { fontSize: 14, fontWeight: '600', color: '#111827' },
  durationPerDay:          { fontSize: 12, color: GRAY, marginTop: 2 },
  durationRight:           { flexDirection: 'row', alignItems: 'center', gap: 8 },
  durationPrice:           { fontSize: 15, fontWeight: '700', color: '#111827' },
  saveBadge:               { backgroundColor: '#111827', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  saveBadgeBest:           { backgroundColor: '#1D4ED8' },
  saveBadgeText:           { fontSize: 10, fontWeight: '700', color: '#FFFFFF' },
  saveBadgeTextBest:       { color: '#FFFFFF' },
  walletShort:             { fontSize: 12, color: '#D97706', marginTop: 2 },
  topUpText:               { fontSize: 13, fontWeight: '700', color: GREEN },
  infoCard:                { borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 12, padding: 16, marginBottom: 12 },
  infoRow:                 { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 },
  infoLabel:               { fontSize: 14, color: GRAY },
  infoValue:               { fontSize: 14, color: '#111827', fontWeight: '500' },
  infoNote:                { fontSize: 12, color: GRAY, textAlign: 'center', marginTop: 8 },
  footer:                  { flexDirection: 'row', alignItems: 'center', padding: 16, paddingBottom: 24, borderTopWidth: 1, borderTopColor: '#F3F4F6', backgroundColor: '#FFFFFF', gap: 16 },
  footerLeft:              { flex: 1 },
  footerLabel:             { fontSize: 12, color: GRAY, marginBottom: 2 },
  footerAmount:            { fontSize: 16, fontWeight: '700', color: '#111827' },
  payBtn:                  { flex: 2, height: 52, backgroundColor: GREEN, borderRadius: 26, justifyContent: 'center', alignItems: 'center' },
  payBtnDisabled:          { backgroundColor: '#9CA3AF' },
  payBtnText:              { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
});
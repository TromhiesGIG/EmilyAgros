// src/screens/promotions/ApplyCreditScreen.tsx

import React, { useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity,
  ActivityIndicator, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, CheckCircle2 } from 'lucide-react-native';
import { useAuth } from '../../providers/AuthProvider';
import { useSearchAdCredit, useBundleCredit } from '../../services/promotionService';

const GREEN = '#008102';
const GRAY  = '#6B7280';

const TYPE_LABELS: Record<string, string> = {
  search_ad: 'Search Ad',
  trending:  'Trending Spot',
  carousel:  'Carousel Slot',
};

const TYPE_DESCRIPTIONS: Record<string, string> = {
  search_ad: 'Your product will appear at the top of search results.',
  trending:  'Your product will be featured in the Trending section.',
  carousel:  'Your product will be submitted for carousel review. Our team activates it within 24 hours.',
};

export const ApplyCreditScreen = ({ navigation, route }: any) => {
  const { user } = useAuth();
  const {
    promotionType, bundleName, productId,
    productTitle, creditId, creditExpiresAt,
  } = route.params;

  const [applying, setApplying] = useState(false);
  const [done, setDone]         = useState(false);

  const typeLabel       = TYPE_LABELS[promotionType] ?? promotionType;
  const typeDescription = TYPE_DESCRIPTIONS[promotionType] ?? '';
  const isCarousel      = promotionType === 'carousel';

  const handleApply = async () => {
    if (!user) return;
    setApplying(true);
    try {
      if (promotionType === 'search_ad') {
        await useSearchAdCredit(creditId, user.id, productId, creditExpiresAt);
      } else {
        await useBundleCredit(
          creditId, user.id, productId,
          promotionType as 'trending' | 'carousel',
          creditExpiresAt, bundleName,
        );
      }
      setDone(true);
    } catch (err: any) {
      const message =
        err?.message === 'NO_CREDITS_REMAINING'
          ? 'You have no credits remaining for this type.'
          : err?.message === 'ALREADY_ACTIVE'
          ? `This ad already has an active ${typeLabel} promotion.`
          : err?.message ?? 'Something went wrong.';
      Alert.alert('Failed', message);
    } finally {
      setApplying(false);
    }
  };

  if (done) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.successContent}>
          <View style={styles.successIcon}>
            <CheckCircle2 size={48} color={GREEN} />
          </View>
          <Text style={styles.successTitle}>
            {isCarousel ? 'Submitted for Review' : `${typeLabel} Applied`}
          </Text>
          <Text style={styles.successDesc}>
            {isCarousel
              ? `Your carousel submission for "${productTitle}" is being reviewed. We will activate it within 24 hours.`
              : `"${productTitle}" is now ${promotionType === 'trending' ? 'in the Trending section' : 'showing in Search Ads'}.`}
          </Text>
          <TouchableOpacity
            style={styles.doneBtn}
            onPress={() => navigation.navigate('Subscriptions', { initialTab: 'my_promotions' })}
          >
            <Text style={styles.doneBtnText}>View My Promotions</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.backLink}
            onPress={() => navigation.navigate('MyCredits')}
          >
            <Text style={styles.backLinkText}>Back to My Credits</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <ArrowLeft size={24} color="#111827" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Apply Credit</Text>
        <View style={{ width: 24 }} />
      </View>

      <View style={styles.content}>
        <View style={styles.summaryCard}>
          <Text style={styles.summaryLabel}>PROMOTION TYPE</Text>
          <Text style={styles.summaryValue}>{typeLabel}</Text>
          <View style={styles.divider} />
          <Text style={styles.summaryLabel}>AD</Text>
          <Text style={styles.summaryValue} numberOfLines={2}>{productTitle}</Text>
          <View style={styles.divider} />
          <Text style={styles.summaryLabel}>COST</Text>
          <Text style={[styles.summaryValue, { color: GREEN }]}>Free (included in your bundle)</Text>
        </View>

        <View style={styles.infoCard}>
          <Text style={styles.infoText}>{typeDescription}</Text>
        </View>

        <TouchableOpacity
          style={[styles.applyBtn, applying && { opacity: 0.6 }]}
          onPress={handleApply}
          disabled={applying}
        >
          {applying
            ? <ActivityIndicator color="#FFFFFF" />
            : <Text style={styles.applyBtnText}>
                {isCarousel ? 'Submit for Review' : `Apply ${typeLabel}`}
              </Text>}
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.cancelBtn}
          onPress={() => navigation.goBack()}
          disabled={applying}
        >
          <Text style={styles.cancelBtnText}>Cancel</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe:           { flex: 1, backgroundColor: '#FFFFFF' },
  header:         { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  headerTitle:    { fontSize: 18, fontWeight: '700', color: '#111827' },
  content:        { flex: 1, padding: 20 },
  summaryCard:    { borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 14, padding: 16, marginBottom: 16 },
  summaryLabel:   { fontSize: 11, fontWeight: '700', color: GRAY, letterSpacing: 0.5, textTransform: 'uppercase', marginBottom: 4 },
  summaryValue:   { fontSize: 16, fontWeight: '600', color: '#111827', marginBottom: 8 },
  divider:        { height: 1, backgroundColor: '#F3F4F6', marginVertical: 10 },
  infoCard:       { backgroundColor: '#F0FDF4', borderRadius: 12, padding: 14, marginBottom: 24, borderWidth: 1, borderColor: '#D1FAE5' },
  infoText:       { fontSize: 14, color: '#166534', lineHeight: 20 },
  applyBtn:       { height: 56, backgroundColor: GREEN, borderRadius: 28, justifyContent: 'center', alignItems: 'center', marginBottom: 12 },
  applyBtnText:   { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  cancelBtn:      { height: 48, justifyContent: 'center', alignItems: 'center' },
  cancelBtnText:  { fontSize: 15, fontWeight: '600', color: GRAY },
  successContent: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 40 },
  successIcon:    { width: 88, height: 88, borderRadius: 44, backgroundColor: '#F0FDF4', justifyContent: 'center', alignItems: 'center', marginBottom: 24 },
  successTitle:   { fontSize: 24, fontWeight: '700', color: '#111827', textAlign: 'center', marginBottom: 12 },
  successDesc:    { fontSize: 15, color: GRAY, textAlign: 'center', lineHeight: 22, marginBottom: 32 },
  doneBtn:        { height: 56, backgroundColor: GREEN, borderRadius: 28, paddingHorizontal: 40, justifyContent: 'center', alignItems: 'center', marginBottom: 12 },
  doneBtnText:    { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  backLink:       { height: 48, justifyContent: 'center', alignItems: 'center' },
  backLinkText:   { fontSize: 15, fontWeight: '600', color: GRAY },
});